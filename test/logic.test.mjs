import test from 'node:test';
import assert from 'node:assert/strict';
import { house } from './musterhaus.mjs';
import * as L from '../src/logic.js';

const NOW = Date.UTC(2026, 0, 10, 12);
const st = (state, attributes = {}, min = 60) => ({ state, attributes, last_changed: new Date(NOW - min * 60000).toISOString() });
const base = (extra = {}) => L.normalizeConfig({ model: 'x.svg', ...extra });
const mk = (states, reg = {}) => ({ states, entities: Object.fromEntries(Object.entries(reg).map(([id, [area, device]]) => [id, { entity_id: id, area_id: area, device_id: device }])), devices: { d1: { name: 'Sensor A' }, d2: { name: 'Sensor B' } }, areas: { kueche: { name: 'Küche' }, wz: { name: 'Wohnzimmer' }, hof: { name: 'Hof' } } });
const faults = (c, h) => L.findFaults(c, h, L.placer(c, house, h), NOW, house);

test('Konfiguration: fehlende Angaben werden erklärt', () => {
  assert.throws(() => L.normalizeConfig({}), /model/);
  assert.throws(() => base({ markers: [{ entity: 'light.a' }] }), /pos/);
  assert.equal(base().theme, 'auto');
});

test('Muster mit Stern', () => {
  assert.ok(L.matches('event.rcv_50_1', ['event.rcv_*']));
  assert.ok(!L.matches('sensor.event.rcv_1', ['event.rcv_*']));
});

test('Hausdatei: hin und zurück, auch mit Sonderzeichen', () => {
  const svg = L.packHouse({ ...house, rooms: [{ ...house.rooms[0], name: 'A <b> & "C"' }] });
  assert.equal(L.parseHouse(svg).rooms[0].name, 'A <b> & "C"');
  assert.equal(L.parseHouse(svg.replace('<metadata id="haus">', '<metadata id="haus"><x:info>AAA=</x:info>')).rooms.length, 1);
  assert.throws(() => L.parseHouse('{"version":9}'), /Format/);
});

test('Ort: über Bereich, Nebenname, YAML-Zuordnung und Pin', () => {
  const h = mk({}, { 'light.k': ['kueche'], 'light.w': ['wz'], 'light.h': ['hof'], 'light.p': ['hof'] });
  const p = L.placer(base({ areas: { Flur: ['Hof'] }, markers: [{ entity: 'light.p', pos: [1, 7] }] }), house, h);
  assert.equal(p('light.k').room.name, 'Küche');
  assert.equal(p('light.w').room.name, 'Wohnen');
  assert.equal(p('light.h').room.name, 'Flur');
  assert.equal(p('light.p').room.name, 'Küche');
  assert.equal(p('light.fremd').room, null);
});

test('Aktivität: Zeile mit Namen, Raum, Text und Auslöser', () => {
  const h = mk({ 'light.k': st('on', { friendly_name: 'Lampe' }) }, { 'light.k': ['kueche'] });
  const r = L.activityRow({ when: NOW / 1000, entity_id: 'light.k', state: 'on', context_domain: 'automation', context_name: 'Abendlicht' }, h, L.placer(base(), house, h));
  assert.deepEqual([r.at, r.name, r.text, r.room.name, r.by, r.tone], [NOW, 'Lampe', 'Licht an', 'Küche', 'durch „Abendlicht“', 'light']);
  const a = L.activityRow({ when: NOW / 1000, domain: 'automation', name: 'Abendlicht', message: 'triggered' }, h, L.placer(base(), house, h));
  assert.equal(a.text, 'Automation ausgelöst');
  assert.equal(a.placed, false);
});

test('Aktivität: sortiert, ohne Doppelte, alte fallen weg, Wiederholungen zusammen', () => {
  const r = (at, text = 'Bewegung') => ({ at, id: 'x', state: 'on', text, name: 'X', placed: true });
  const rows = L.mergeRows([r(20), r(30)], [r(30), r(25), r(5)], 10);
  assert.deepEqual(rows.map((x) => x.at), [20, 25, 30]);
  const v = L.visibleRows(rows);
  assert.equal(v.length, 1); assert.equal(v[0].count, 3); assert.equal(v[0].at, 30);
  assert.equal(rows[0].count, undefined);
  assert.equal(L.visibleRows(rows, { filter: 'ohne' }).length, 0);
});

test('Aktivität: Einstellungen eines Geräts mit Pin sind nebensächlich', () => {
  const h = mk({ 'switch.s': st('on'), 'switch.s_halb': st('off'), 'binary_sensor.s_tuer': st('off', { device_class: 'door' }), 'switch.andere': st('on') }, { 'switch.s': ['kueche', 'd1'], 'switch.s_halb': ['kueche', 'd1'], 'binary_sensor.s_tuer': ['kueche', 'd1'], 'switch.andere': ['kueche', 'd2'] });
  h.entities['switch.led'] = { entity_id: 'switch.led', area_id: 'kueche', entity_category: 'config' };
  const p = L.placer(base({ markers: [{ entity: 'switch.s', name: 'Spülmaschine', pos: [1, 7] }] }), house, h);
  const rows = ['switch.s', 'switch.s_halb', 'binary_sensor.s_tuer', 'switch.andere', 'switch.led', 'number.s_zeit'].map((id, i) => L.activityRow({ when: NOW / 1000 + i, entity_id: id, state: 'on' }, h, p));
  assert.deepEqual(L.visibleRows(rows).map((r) => r.id), ['switch.andere', 'binary_sensor.s_tuer', 'switch.s']);
  assert.equal(L.visibleRows(rows, { filter: 'alles' }).length, 6);
});

test('Aktivität: Neustart füllt die Liste nicht, alte Klingelzeiten zählen nicht als Klingeln', () => {
  const h = mk({}, { 'light.k': ['kueche'], 'event.haus_doorbell': ['kueche'] }); const p = L.placer(base(), house, h); const s = NOW / 1000;
  const row = (when, id, state, o = {}) => L.activityRow({ when, entity_id: id, state, ...o }, h, p);
  const rows = L.mergeRows([], [row(s - 600, 'light.k', 'on'), row(s + 20, 'light.k', 'off'), L.activityRow({ when: s, domain: 'homeassistant', name: 'Home Assistant', message: 'started' }, h, p), row(s + 900, 'event.haus_doorbell', new Date(NOW - 5 * 3600000).toISOString()), row(s + 1000, 'event.haus_doorbell', new Date(NOW + 1000000).toISOString())], 0);
  assert.deepEqual(L.visibleRows(rows).map((r) => [r.id, r.at]), [['event.haus_doorbell', NOW + 1000000], ['light.k', NOW - 600000]]);
  assert.deepEqual(L.activeAt(rows, NOW + 910000, h), []);
});

test('Rückblick: an, aus und schon vorher an', () => {
  const h = mk({ 'light.k': st('off'), 'light.w': st('off') }, { 'light.k': ['kueche'], 'light.w': ['wz'] });
  const p = L.placer(base(), house, h);
  const rows = [['light.k', 'on', 10], ['light.k', 'off', 30], ['light.w', 'off', 20]].map(([id, state, m]) => L.activityRow({ when: (NOW + m * 60000) / 1000, entity_id: id, state }, h, p)).sort((a, b) => a.at - b.at);
  const at = (m) => L.activeAt(rows, NOW + m * 60000, h).map((x) => x.id).sort();
  assert.deepEqual(at(5), ['light.k', 'light.w'].filter((x) => x === 'light.w'));
  assert.deepEqual(at(15), ['light.k', 'light.w']);
  assert.deepEqual(at(35), []);
});

test('Fehler: ein Gerät mit vielen Werten ist ein Fehler, ein einzelner fehlender Wert keiner', () => {
  const h = mk({ 'sensor.a1': st('unavailable'), 'sensor.a2': st('unavailable'), 'sensor.b1': st('unavailable'), 'sensor.b2': st('5') }, { 'sensor.a1': ['kueche', 'd1'], 'sensor.a2': ['kueche', 'd1'], 'sensor.b1': ['kueche', 'd2'], 'sensor.b2': ['kueche', 'd2'] });
  const f = faults(base(), h);
  assert.equal(f.length, 1); assert.equal(f[0].name, 'Sensor A'); assert.equal(f[0].ids.length, 2); assert.equal(f[0].tone, 'bad');
});

test('Fehler: gemeinsame Ursache statt vieler Einzelfehler', () => {
  const c = base({ markers: [{ entity: 'binary_sensor.tuer', name: 'Tür', pos: [2, 1] }], sources: [{ name: 'Funkdienst', entity: 'binary_sensor.funk', members: ['binary_sensor.tuer', 'sensor.tuer_*'], pos: [7, 9] }] });
  const s = { 'binary_sensor.tuer': st('unavailable', { device_class: 'door' }), 'sensor.tuer_batterie': st('unavailable'), 'binary_sensor.funk': st('unavailable', { device_class: 'connectivity' }) };
  const f = faults(c, mk(s));
  assert.equal(f.length, 1); assert.equal(f[0].name, 'Funkdienst'); assert.equal(f[0].also[0].name, 'Tür');
  s['binary_sensor.funk'] = st('on', { device_class: 'connectivity' });
  assert.ok(!faults(c, mk(s)).some((x) => x.name === 'Funkdienst'));
});

test('Fehler: Sicherung und Leitung stehen dabei, zwei Ausfälle an einer Sicherung', () => {
  const m = (n) => ({ entity: `switch.${n}`, name: n, pos: [1, 7], fuse: '4', cable: 'Dose 1' });
  const one = faults(base({ markers: [m('a')] }), mk({ 'switch.a': st('unavailable') }));
  assert.ok(one[0].cause.includes('Sicherung: 4') && one[0].cause.includes('Leitung: Dose 1'));
  const two = faults(base({ markers: [m('a'), m('b')] }), mk({ 'switch.a': st('unavailable'), 'switch.b': st('unavailable') }));
  assert.match(two[0].tip, /Sicherung 4 prüfen/);
});

test('Fehler: Hinweise am Pin gelten für das ganze Gerät', () => {
  const h = mk({ 'switch.w': st('unavailable'), 'binary_sensor.w_verbunden': st('unavailable', { device_class: 'connectivity' }) }, { 'switch.w': ['kueche', 'd1'], 'binary_sensor.w_verbunden': ['kueche', 'd1'] });
  const f = faults(base({ markers: [{ entity: 'switch.w', name: 'Waschmaschine', pos: [1, 7], offline: 'hint', tip: 'Aus ist normal' }] }), h);
  assert.deepEqual(f.map((x) => [x.name, x.title, x.level, x.tip]), [['Waschmaschine', 'nicht verbunden', 1, 'Aus ist normal']]);
});

test('Fehler: ausgeblendet, aus ist normal, schwache Batterie', () => {
  const c = base({ ignore_faults: ['sensor.x*'], markers: [{ entity: 'media_player.tv', name: 'TV', pos: [6, 4], offline_ok: true }] });
  const f = faults(c, mk({ 'sensor.x1': st('unavailable'), 'media_player.tv': st('unavailable'), 'sensor.b': st('8', { device_class: 'battery', friendly_name: 'Melder' }), 'sensor.mein_iphone_akku': st('5', { device_class: 'battery' }) }));
  assert.deepEqual(f.map((x) => x.title), ['Batterie bei 8 %']);
});

test('Verlauf: Zahlen als Linie, Zustände als Balken', () => {
  const pts = [{ s: '10', lu: 1000 }, { s: '20', lu: 1050 }];
  const l = L.historyStrip(pts, 1000000, 1100000, 'sensor.x', null, null);
  assert.deepEqual([l.type, l.lo, l.hi, l.points], ['line', 10, 20, [[0, 0], [0.5, 1]]]);
  const b = L.historyStrip([{ s: 'on', lu: 1000 }, { s: 'off', lu: 1050 }], 1000000, 1100000, 'light.x', null, null);
  assert.deepEqual(b.bars.map((x) => [x.a, x.b, x.tone]), [[0, 0.5, 'light'], [0.5, 1, 'off']]);
  assert.equal(L.historyStrip([], 0, 1, 'a.b').type, 'none');
});

test('Leitungen: Weg bis zum Schrank, „Dose 1“ ist nicht „Dose 10“', () => {
  const t = L.findCable(house.cables, 'Dose 1');
  assert.equal(t.name, 'Dose 1 Wohnen');
  const r = L.cableRoute(house.cables, t);
  assert.equal(r.target, 'Netzwerkschrank'); assert.equal(r.path.length, 2);
  assert.equal(L.findCable({ tubes: [{ name: 'Dose 10' }] }, 'Dose 1'), null);
});

test('Leitungen: Weg geht durch Geräte hindurch, Ringe eines Heizkreises gehören zusammen', () => {
  const box = (x) => [x - 0.1, -0.1, -0.1, x + 0.1, 0.1, 0.1];
  const tube = (kind, name, ...path) => ({ kind, name, path });
  const hubs = [{ name: 'Station', kinds: ['wasser'], box: box(0) }, { name: 'Speicher', kinds: [], via: ['wasser'], box: box(3) }, { name: 'Verteiler', kinds: ['kreis'], box: box(9) }];
  const tubes = [tube('wasser', 'Zuleitung', [0, 0, 0], [2.95, 0, 0]), tube('wasser', 'Bad', [3.09, 0.09, 0], [5, 4, 0]), tube('wasser', 'Lose', [20, 0, 0], [21, 0, 0]),
    tube('kreis', 'Zulauf', [9, 0, 0], [12, 0, 0]), tube('kreis', 'Außen', [12, 0, 0], [15, 0, 0], [15, 3, 0], [12, 3, 0], [12, 0, 0]), tube('kreis', 'Innen', [13, 1, 0], [14, 1, 0], [14, 2, 0], [13, 1, 0]), tube('kreis', 'Nachbar', [30, 0, 0], [31, 0, 0])];
  const go = (links, name) => { const r = L.cableRoute({ hubs, tubes, links }, tubes.find((t) => t.name === name)); return [r.target, r.path.map((t) => t.name).sort()]; };
  const links = [[[12, 0, 0], [13, 1, 0]]];
  assert.deepEqual(go(links, 'Bad'), ['Station', ['Bad', 'Zuleitung']]);
  assert.deepEqual(go(links, 'Lose'), [null, ['Lose']]);
  assert.deepEqual(go(links, 'Innen'), ['Verteiler', ['Außen', 'Innen', 'Zulauf']]);
  assert.deepEqual(go(links, 'Außen'), ['Verteiler', ['Außen', 'Innen', 'Zulauf']]);
  assert.deepEqual(go(undefined, 'Innen'), [null, ['Innen']]);
});

test('Texte sind geschützt', () => assert.equal(L.esc('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;'));

test('Bedienknöpfe: kleiner Schritt beim Antippen, beim Halten erst langsam', () => {
  assert.ok(Math.abs(L.navAmount(L.NAV_TAP) - 0.1) < 1e-9); assert.equal(L.navAmount(L.NAV_TAP), L.navAmount(350));
  const v = (t) => (L.navAmount(t + 10) - L.navAmount(t)) * 100;
  assert.ok(v(400) < 0.25 && v(1200) > v(400) && Math.abs(v(3000) - 0.6) < 1e-6);
});

test('Schilder bleiben an ihrer Nadel', () => {
  const E = [5, 700]; const w = 90;
  assert.deepEqual(L.labelSpot(300, 400, w, [], E), [0, 52]);
  // Andere Nadel mit Schild direkt darüber: neben das Symbol statt ein Stockwerk höher
  const [dx, o] = L.labelSpot(300, 400, w, [[300, 335, 40, 13, 1], [310, 340, 18, 18, 1]], E); assert.ok(o <= 52 && Math.abs(dx) > 0);
  assert.equal(L.labelSpot(30, 400, w, [], E)[0], 65);
  assert.ok(L.labelSpot(600, 400, w, [[600, 335, 40, 13, 1]], E)[0] < 0, 'nicht über den rechten Rand');
});
