// Bedientest im Browser und Vorschaubilder mit dem ausgedachten Musterhaus.
// Aufruf: npm run build && NODE_PATH=$(npm root -g) node test/preview.mjs
import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { house } from './musterhaus.mjs';
import { packHouse } from '../src/logic.js';

const { chromium } = createRequire(`${process.env.NODE_PATH || '/usr/lib/node_modules'}/`)('playwright');
const root = new URL('..', import.meta.url).pathname; const svg = packHouse(house);
const page0 = '<!doctype html><meta charset="utf-8"><style>body{margin:0;--header-height:0px;background:#0F1418}</style><body></body>';
const server = http.createServer((q, s) => {
  if (q.url === '/haus.svg') { s.setHeader('content-type', 'image/svg+xml'); return s.end(svg); }
  if (q.url === '/') { s.setHeader('content-type', 'text/html'); return s.end(page0); }
  try { s.setHeader('content-type', 'text/javascript'); s.end(fs.readFileSync(root + q.url.slice(1))); } catch (e) { s.statusCode = 404; s.end(); }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}`;

const boot = async ({ model }) => {
  const { fakeHass, st } = await import('/test/hass.mjs');
  const n = Date.now() / 1000; const H = 3600;
  const s = {
    'light.wohnen': st('on', { friendly_name: 'Stehlampe' }, 1500), 'light.kind': st('off', { friendly_name: 'Licht Kind A' }), 'switch.spuelmaschine': st('on', {}), 'sensor.spuelmaschine_status': st('run'), 'sensor.spuelmaschine_prozent': st('62'),
    'binary_sensor.terrassentuer': st('unavailable', { device_class: 'door', friendly_name: 'Terrassentür' }, 7 * H), 'binary_sensor.kellerfenster': st('unavailable', { device_class: 'window' }, 7 * H), 'binary_sensor.funk': st('unavailable', { device_class: 'connectivity', friendly_name: 'Funkdienst' }, 7 * H),
    'binary_sensor.flur_bewegung': st('on', { device_class: 'motion', friendly_name: 'Flur' }, 20), 'media_player.tv': st('unavailable', { friendly_name: 'Fernseher' }), 'binary_sensor.speicher': st('on', { device_class: 'problem', friendly_name: 'Speicher Zustand' }, 26 * H), 'sensor.melder_batterie': st('9', { device_class: 'battery', friendly_name: 'Melder oben' }, 50 * H), 'sensor.wetter': st('12'),
  };
  const ent = (area, extra) => ({ area_id: area, ...extra });
  const log = []; const add = (h, id, state, o = {}) => log.push({ when: n - h * H, entity_id: id, state, ...o });
  add(16, 'light.wohnen', 'off'); add(9, 'light.kind', 'on'); add(8.2, 'light.kind', 'off'); for (const h of [15, 11, 8.9, 8.3, 7.7, 4, 2.2, 0.8]) { add(h, 'binary_sensor.flur_bewegung', 'on'); add(h - 0.02, 'binary_sensor.flur_bewegung', 'off'); }
  add(5, 'switch.spuelmaschine', 'on'); add(3.5, 'person.a', 'not_home'); add(0.42, 'light.wohnen', 'on', { context_domain: 'automation', context_name: 'Abendlicht' }); log.push({ when: n - 0.42 * H, domain: 'automation', name: 'Abendlicht', message: 'triggered', entity_id: 'automation.abendlicht' });
  const fake = fakeHass({ modelUrl: model, states: s, areas: { wz: { name: 'Wohnzimmer' }, kueche: { name: 'Küche' }, flur: { name: 'Flur' }, kind: { name: 'Kind A' }, technik: { name: 'Technik' } }, entities: { 'light.wohnen': ent('wz'), 'light.kind': ent('kind'), 'switch.spuelmaschine': ent('kueche'), 'binary_sensor.flur_bewegung': ent('flur'), 'binary_sensor.speicher': ent('technik'), 'sensor.melder_batterie': ent('flur') },
    logbook: log.sort((a, b) => a.when - b.when), history: { 'light.wohnen': [{ s: 'on', lu: n - 24 * H }, { s: 'off', lu: n - 16 * H }, { s: 'on', lu: n - 0.42 * H }] }, syslog: [{ name: 'homeassistant.components.beispiel', message: ['Zeitüberschreitung beim Abruf'], level: 'ERROR', count: 4 }] });
  await import('/dist/ha-houselive-card.js');
  const c = document.createElement('ha-houselive-card');
  c.setConfig({ model: 'media-source://media_source/local/musterhaus.svg', markers: [
    { entity: 'light.wohnen', name: 'Stehlampe', pos: [6.8, 4.2], icon: 'bulb' }, { entity: 'switch.spuelmaschine', name: 'Spülmaschine', pos: [0.6, 7.2], icon: 'dishwasher', operation: 'sensor.spuelmaschine_status', progress: 'sensor.spuelmaschine_prozent', fuse: '1' }, { entity: 'media_player.tv', name: 'Fernseher', pos: [2, 0.6], icon: 'tv', offline_ok: true, cable: 'Dose 1' },
    { entity: 'binary_sensor.terrassentuer', name: 'Terrassentür', pos: [3.4, 0.2], z: 1.2, icon: 'door' }, { entity: 'light.kind', name: 'Licht Kind A', pos: [2, 2.5], floor: 1, icon: 'bulb' }],
    sources: [{ name: 'Funkdienst', entity: 'binary_sensor.funk', members: ['binary_sensor.terrassentuer', 'binary_sensor.kellerfenster'], pos: [7, 9], z: 1.8, icon: 'wifi', tip: 'Dienst neu starten' }] });
  c.hass = fake.hass; document.body.append(c); window.c = c; window.fake = fake;
};

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(viewport, scale = 1) {
  const p = await b.newPage({ viewport, deviceScaleFactor: scale }); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url); await p.evaluate(boot, { model: '/haus.svg' }); await p.waitForFunction(() => window.c._scene && window.c._scene.frames > 0, null, { timeout: 30000 }); await p.waitForTimeout(1000); return p;
}
const out = `${root}docs`; fs.mkdirSync(out, { recursive: true });
const p = await open({ width: 1280, height: 1024 });
const q = (sel) => p.evaluate((s) => window.c.shadowRoot.querySelector(s)?.innerText ?? null, sel); const tap = async (sel) => { await p.locator(`ha-houselive-card ${sel}`).first().click(); await p.waitForTimeout(250); };
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });

assert.match(await q('.ttl'), /Bewegung: Flur/); assert.match(await q('aside'), /Spülmaschine/); assert.match(await q('.last'), /Stehlampe/); await shot('vorschau-live');
// In Ruhe wird nicht gezeichnet
const f0 = await p.evaluate(() => window.c._scene.frames); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => window.c._scene.frames), f0, 'zeichnet ohne Anlass');
// Bedienknöpfe: Schritt beim Antippen, mehr beim Halten, zurück zur Ausgangsansicht, danach Ruhe
const cam = () => p.evaluate(() => { const s = window.c._scene; const v = s.cam.position.clone().sub(s.oc.target); return { d: v.length(), a: Math.atan2(v.z, v.x), t: s.oc.target.toArray(), x: s.project(s.at(4, 5, 0, 0)) }; });
const c0 = await cam(); await tap('[data-nav=in]'); await p.waitForTimeout(150); const c1 = await cam(); assert.ok(c1.d < c0.d * 0.93 && c1.d > c0.d * 0.88, 'Zoom'); await tap('[data-nav=left]'); await p.waitForTimeout(150); const dreh = Math.abs((await cam()).a - c1.a); assert.ok(dreh > 0.08 && dreh < 0.14, `Drehen ${dreh}`);
const c2 = await cam(); await tap('[data-nav=e]'); await p.waitForTimeout(150); const c3 = await cam(); assert.ok(c3.x[0] > c2.x[0] + 10, 'nach rechts'); await tap('[data-nav=n]'); await p.waitForTimeout(150); assert.ok((await cam()).x[1] < c3.x[1] - 10, 'nach oben');
const bb = await p.locator('ha-houselive-card [data-nav=out]').boundingBox(); await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down(); const h0 = await cam(); await p.waitForTimeout(1200); await p.mouse.up(); await p.waitForTimeout(100); const h1 = await cam(); assert.ok(h1.d > h0.d * 1.2, 'Halten'); await p.waitForTimeout(400); assert.equal((await cam()).d, h1.d, 'bleibt nach dem Loslassen stehen');
await tap('[data-nav=home]'); assert.ok(Math.abs((await cam()).d - c0.d) < 0.01); assert.equal(await p.evaluate(() => window.c._nv), null);
// Neuer Eintrag kommt live an
await p.evaluate(() => window.fake.push({ when: Date.now() / 1000, entity_id: 'light.kind', state: 'on' })); await p.waitForTimeout(1000); assert.match(await q('.last'), /Licht Kind A: Licht an/);
// Verlauf
await tap('aside .row[data-id="light.wohnen"]'); assert.match(await q('.info'), /Stehlampe/); assert.ok(await p.evaluate(() => window.c.shadowRoot.querySelectorAll('.info rect').length) >= 2); await tap('.info [data-x]');
await tap('nav [data-m=aktiv]'); assert.match(await q('aside'), /Live[\s\S]*durch „Abendlicht“/); assert.ok(!/person/.test(await q('aside')));
await tap('[data-f=ohne]'); assert.match(await q('aside'), /Automation ausgelöst/); await tap('[data-f=haus]');
await p.evaluate(() => { const r = window.c.shadowRoot.querySelector('.bar input'); r.value = String(Math.round((24 - 8.6) / 24 * 1000)); r.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(300); assert.match(await q('.pins'), /Licht Kind A/); await shot('vorschau-rueckblick');
const t0 = await q('.clk'); await tap('[data-play]'); await p.waitForTimeout(900); assert.notEqual(await q('.clk'), t0); await tap('[data-play]');
await tap('nav [data-m=fehler]'); assert.match(await q('aside'), /Funkdienst läuft nicht[\s\S]*Dadurch ohne Verbindung: Terrassentür[\s\S]*Dienst neu starten/); assert.match(await q('aside'), /Zeitüberschreitung/); assert.ok(!/Fernseher/.test(await q('aside'))); await shot('vorschau-fehler');
await tap('nav [data-m=leitungen]');
const at = await p.evaluate(() => { const c = window.c; const t = c._house.cables.tubes.find((x) => x.name === 'Dose 1 Wohnen'); const [x, y] = c._scene.project(c._scene.at(3.25, 3.8, -0.1, 0)); const r = c._scene.r.domElement.getBoundingClientRect(); return [x + r.left, y + r.top, t.name]; });
await p.mouse.click(at[0], at[1]); await p.waitForTimeout(400); assert.match(await q('.info'), /Dose 1 Wohnen → Netzwerkschrank/); await shot('vorschau-leitungen');
await tap('.pin[data-hub="Zählerschrank"]'); assert.match(await q('aside'), /Sicherungen[\s\S]*Küche/); await tap('aside [data-hub]'); assert.match(await q('aside'), /Schichten/);
await tap('nav [data-m=live]'); await tap('[data-v=section]'); await p.waitForTimeout(300); await shot('vorschau-schnitt');
// Hell und dunkel: Umschalten in Home Assistant wirkt sofort auf Karte und Haus, in jeder Ansicht
const luma = () => p.evaluate(() => { const c = window.c; const bg = getComputedStyle(c.shadowRoot.querySelector('.stage')).backgroundImage.match(/\d+/g).slice(-3).map(Number); return [c.dataset.theme, c._scene.dark, bg[0]]; });
await tap('[data-v=open]'); const theme = (dark) => p.evaluate((d) => { window.c.hass = { ...window.fake.hass, themes: { darkMode: d } }; }, dark).then(() => p.waitForTimeout(1000));
await theme(false); const hell = await luma(); assert.equal(hell[0], 'light'); assert.equal(hell[1], false); assert.ok(hell[2] > 190, `Hintergrund ${hell[2]}`); await shot('vorschau-hell');
await theme(true); const dunkel = await luma(); assert.equal(dunkel[0], 'dark'); assert.equal(dunkel[1], true); assert.ok(dunkel[2] < 40);
// Abmelden beim Entfernen, Neustart beim Wiederkommen
await p.evaluate(async () => { window.c.remove(); await new Promise((r) => setTimeout(r, 50)); }); assert.ok(await p.evaluate(() => window.fake.calls.includes('unsub'))); await p.evaluate(() => document.body.append(window.c)); await p.waitForFunction(() => window.c._scene && window.c._scene.frames > 0);
await p.close();
// Handy
const m = await open({ width: 390, height: 844 }, 2); assert.equal(await m.evaluate(() => document.documentElement.scrollWidth), 390); await m.screenshot({ path: `${out}/vorschau-handy.png` }); await m.close();
// Fehlende Datei wird erklärt
const x = await b.newPage(); await x.goto(url); await x.evaluate(boot, { model: '/gibtsnicht.svg' }); await x.waitForTimeout(500); assert.match(await x.evaluate(() => window.c.shadowRoot.querySelector('.msg').innerText), /Hausmodell fehlt noch/); await x.close();
assert.deepEqual(errors, []);
await b.close(); server.close(); console.log('Bedientest in Ordnung, Bilder in docs/');
