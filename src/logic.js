// Alles ohne Browser: Orte, Texte, Fehler, Rückblick. Wird von test/logic.test.mjs geprüft.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = (s) => String(s ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
export const clock = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
export const domainOf = (id) => String(id || '').split('.')[0];

export function ago(ms, now) {
  const m = Math.max(0, Math.round((now - ms) / 60000));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24);
  return d === 1 ? 'seit gestern' : `seit ${d} Tagen`;
}

const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

export function normalizeConfig(config) {
  if (!config || !config.model) throw new Error('ha-houselive-card: "model" fehlt (Datei mit dem Hausmodell), siehe README');
  const markers = list(config.markers).map((m, i) => {
    if (!m || (!m.entity && !m.name)) throw new Error(`ha-houselive-card: Eintrag ${i + 1} unter "markers" braucht "entity" oder "name"`);
    if (!Array.isArray(m.pos) || m.pos.length < 2 || !m.pos.every((n) => Number.isFinite(Number(n)))) throw new Error(`ha-houselive-card: "${m.name || m.entity}" braucht "pos: [x, y]"`);
    return { floor: 0, z: 1, ...m, pos: m.pos.map(Number) };
  });
  return {
    title: 'Lebendes Haus', theme: 'auto', hours: 24, return_s: 180, low_battery: 15,
    ...config, markers, areas: config.areas || {}, exclude: list(config.exclude), no_place: list(config.no_place), ignore_faults: list(config.ignore_faults), tips: config.tips || {},
    sources: list(config.sources).map((s) => ({ floor: 0, z: 1, ...s, members: list(s.members) })),
  };
}

export const matches = (id, patterns) => patterns.some((p) => new RegExp(`^${String(p).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(id));

// ---------- Orte ----------

const SETTING = ['number', 'select', 'button', 'text', 'time', 'date', 'datetime', 'update'];
const TELLS = ['opening', 'motion', 'motion_stamp', 'bell', 'alarm', 'battery', 'problem', 'light', 'cover'];

// Liefert zu jeder Entität ihren Platz: fester Pin aus der YAML oder Raum über den HA-Bereich.
export function placer(config, house, hass) {
  const pins = new Map();
  config.markers.forEach((m) => ['entity', 'operation', 'progress', 'finish', 'value', 'also'].forEach((k) => list(m[k]).forEach((id) => id && !pins.has(id) && pins.set(id, m))));
  const byName = new Map();
  house.rooms.forEach((r) => [r.name, ...(r.aliases || []), ...list(config.areas[r.name])].forEach((n) => byName.set(norm(n), r)));
  const pinned = new Set([...pins.keys()].map((id) => hass.entities && hass.entities[id] && hass.entities[id].device_id).filter(Boolean));
  const cache = new Map();
  // Einstellungen und Nebenwerte: Hat ein Gerät einen Pin, zählt nur, was dort steht
  const side = (id, ent) => !pins.has(id) && Boolean(ent) && (Boolean(ent.entity_category) || SETTING.includes(domainOf(id)) || (pinned.has(ent.device_id) && !TELLS.includes(kindOf(id, hass.states[id], null))));
  return (id) => {
    if (!id) return { room: null, marker: null };
    if (cache.has(id)) return cache.get(id);
    if (matches(id, config.no_place) && !pins.has(id)) {
      const none = { room: null, marker: null, area: null, device: null, deviceName: null, off: true };
      cache.set(id, none);
      return none;
    }
    const marker = pins.get(id) || null;
    const ent = hass.entities && hass.entities[id];
    const dev = ent && ent.device_id && hass.devices && hass.devices[ent.device_id];
    const areaId = (ent && ent.area_id) || (dev && dev.area_id) || null;
    const area = areaId && hass.areas && hass.areas[areaId];
    let room = area ? byName.get(norm(area.name)) || byName.get(norm(areaId)) || null : null;
    if (marker) room = (marker.room && byName.get(norm(marker.room))) || roomAt(house, marker) || (marker.outside === undefined ? room : null);
    const r = { room, marker, area: area ? area.name : null, minor: side(id, ent), device: (ent && ent.device_id) || null, deviceName: dev ? dev.name_by_user || dev.name : null };
    cache.set(id, r);
    return r;
  };
}

export const roomAt = (house, m) => house.rooms.find((r) => r.floor === m.floor && m.pos[0] >= r.rect[0] && m.pos[0] <= r.rect[2] && m.pos[1] >= r.rect[1] && m.pos[1] <= r.rect[3]) || null;

// ---------- Zustände in Alltagssprache ----------

const OPENING = ['door', 'window', 'opening', 'garage_door'];
const MOVING = ['motion', 'occupancy', 'presence', 'moving'];
const ALARM = { smoke: 'Rauch erkannt', moisture: 'Wasser erkannt', gas: 'Gas erkannt', carbon_monoxide: 'Kohlenmonoxid erkannt', tamper: 'Sabotage erkannt' };

// Art einer Entität: bestimmt Farbe, Text und Symbol
export function kindOf(id, st, marker) {
  if (marker && marker.type) return marker.type;
  const d = domainOf(id);
  const dc = st && st.attributes && st.attributes.device_class;
  if (d === 'light') return 'light';
  if (d === 'cover') return 'cover';
  if (d === 'person' || d === 'device_tracker') return 'person';
  if (d === 'binary_sensor') {
    if (OPENING.includes(dc)) return 'opening';
    if (MOVING.includes(dc)) return 'motion';
    if (ALARM[dc]) return 'alarm';
    if (dc === 'battery') return 'battery';
    if (dc === 'problem' || dc === 'safety') return 'problem';
    if (dc === 'connectivity') return 'connectivity';
    return 'binary';
  }
  if (['image', 'event'].includes(d)) return /klingel|doorbell|_ring(_|$)/i.test(id) ? 'bell' : /beweg|motion/i.test(id) ? 'motion_stamp' : 'stamp';
  if (['switch', 'input_boolean', 'fan', 'media_player', 'climate'].includes(d)) return 'device';
  return d;
}

const OP = { run: 'läuft', running: 'läuft', finished: 'fertig', ready: 'bereit', inactive: 'aus', pause: 'Pause', delayedstart: 'startet später', actionrequired: 'braucht dich', aborting: 'bricht ab' };

export function stateText(id, state, st, marker, hass) {
  if (state === 'unavailable') return 'nicht erreichbar';
  if (state === 'unknown' || state === undefined || state === null || state === '') return 'unbekannt';
  const on = state === 'on';
  switch (kindOf(id, st, marker)) {
    case 'light': return on ? 'Licht an' : 'Licht aus';
    case 'device': if (on || state === 'off') return on ? 'eingeschaltet' : 'ausgeschaltet'; break;
    case 'cover': return { open: 'offen', closed: 'zu', opening: 'fährt hoch', closing: 'fährt runter' }[state] || state;
    case 'opening': return on ? 'geöffnet' : 'geschlossen';
    case 'motion': return on ? 'Bewegung' : 'keine Bewegung mehr';
    case 'motion_stamp': return 'Bewegung';
    case 'bell': return 'Es klingelt';
    case 'stamp': return 'Ereignis';
    case 'alarm': return on ? ALARM[st.attributes.device_class] : 'wieder in Ordnung';
    case 'battery': return on ? 'Batterie schwach' : 'Batterie in Ordnung';
    case 'problem': return on ? 'meldet ein Problem' : 'wieder in Ordnung';
    case 'connectivity': return on ? 'verbunden' : 'Verbindung weg';
    case 'person': return state === 'home' ? 'zu Hause' : state === 'not_home' ? 'unterwegs' : state;
    default:
  }
  const op = OP[String(state).toLowerCase().split('.').pop().replace(/_/g, '')];
  if (op) return op;
  if (hass && typeof hass.formatEntityState === 'function' && st) {
    try { return hass.formatEntityState(st, state); } catch (e) { /* unten weiter */ }
  }
  return on ? 'an' : state === 'off' ? 'aus' : String(state);
}

const RUN = ['läuft', 'fährt hoch', 'fährt runter', 'eingeschaltet'];
// Farbe nach der gemeinsamen Farblogik: Gelb Licht, Orange Bewegung, Violett Klingel, Grün gut/läuft, Rot schlecht
export function toneOf(id, state, st, marker) {
  if (state === 'unavailable') return 'warn';
  const k = kindOf(id, st, marker);
  const on = state === 'on';
  if (k === 'light') return on ? 'light' : 'off';
  if (k === 'motion') return on ? 'motion' : 'off';
  if (k === 'motion_stamp') return 'motion';
  if (k === 'bell') return 'ring';
  if (k === 'opening') return on ? 'open' : 'off';
  if (k === 'alarm') return on ? 'bad' : 'good';
  if (k === 'battery' || k === 'problem') return on ? 'warn' : 'good';
  if (k === 'connectivity') return on ? 'good' : 'bad';
  return RUN.includes(stateText(id, state, st, marker)) ? 'good' : 'off';
}

// ---------- Aktivität ----------

const CALM = ['keine Bewegung mehr', 'unbekannt', 'wieder in Ordnung', 'Batterie in Ordnung'];

// Ein Eintrag der HA-Aktivität (logbook/event_stream) -> Zeile für die Liste
export function activityRow(e, hass, place) {
  const id = e.entity_id || null;
  const st = id ? hass.states[id] : null;
  const p = place(id);
  const at = typeof e.when === 'number' ? e.when * 1000 : new Date(e.when).getTime();
  const name = (p.marker && p.marker.name) || e.name || (st && st.attributes && st.attributes.friendly_name) || id || 'Home Assistant';
  const hasState = e.state !== undefined && e.state !== null;
  // Ereignisse tragen ihre Uhrzeit als Zustand. Liegt sie weit zurück, wurde der alte Wert nur wiederhergestellt.
  const stamp = hasState && ['event', 'image', 'button'].includes(domainOf(id)) ? new Date(e.state).getTime() : NaN;
  const old = Number.isFinite(stamp) && at - stamp > 120000;
  const text = hasState ? stateText(id, e.state, st, p.marker, hass)
    : e.domain === 'automation' ? 'Automation ausgelöst' : e.domain === 'script' ? 'Skript gestartet' : e.message || 'Ereignis';
  const by = e.context_domain === 'automation' || e.context_event_type === 'automation_triggered' ? `durch „${e.context_name || e.context_entity_id_name || 'Automation'}“` : '';
  return { at, id, name, text, by, state: hasState ? e.state : null, tone: hasState ? toneOf(id, e.state, st, p.marker) : 'off', room: p.room, marker: p.marker, area: p.area, placed: Boolean(p.room || p.marker), minor: Boolean(p.minor), restart: e.domain === 'homeassistant' && !hasState, old, calm: old || CALM.includes(text) };
}

export const keyOf = (r) => `${r.at}|${r.id}|${r.state}|${r.text}`;

// Neue Einträge einsortieren, doppelte weglassen, alte abschneiden
export function mergeRows(rows, add, from, max = 6000) {
  const seen = new Set(rows.map(keyOf));
  const out = rows.concat(add.filter((r) => Number.isFinite(r.at) && !seen.has(keyOf(r)) && seen.add(keyOf(r)))).filter((r) => r.at >= from);
  out.sort((a, b) => a.at - b.at);
  // Nach einem Neustart melden sich alle Geräte neu. Das ist keine Aktivität.
  const boots = out.filter((r) => r.restart).map((r) => r.at);
  if (boots.length) out.forEach((r) => { r.settle = !r.restart && r.state !== null && boots.some((b) => r.at > b - 180000 && r.at < b + 180000); });
  return out.length > max ? out.slice(-max) : out;
}

// Liste für die Anzeige: neueste zuerst, Ruhe-Meldungen weg, Wiederholungen desselben Geräts zusammengefasst
export function visibleRows(rows, { until = Infinity, filter = 'haus', limit = 40 } = {}) {
  const out = [];
  for (let i = rows.length - 1; i >= 0 && out.length < limit; i--) {
    const r = rows[i];
    if (r.at > until || r.calm) continue;
    if (filter !== 'alles' && (r.minor || r.settle)) continue;
    if (filter === 'haus' && !r.placed) continue;
    if (filter === 'ohne' && r.placed) continue;
    const last = out[out.length - 1];
    if (last && last.id === r.id && last.text === r.text && last.name === r.name) { last.count++; continue; }
    out.push({ ...r, count: 1 });
  }
  return out;
}

const KEEP_MS = { motion: 5 * 60000, motion_stamp: 5 * 60000, bell: 5 * 60000 };

// Was war zu einem Zeitpunkt los? Grundlage für den Rückblick.
export function activeAt(rows, t, hass) {
  const last = new Map();
  const next = new Map();
  for (const r of rows) {
    if (!r.id || r.state === null || !r.placed || r.minor || r.old) continue;
    if (r.at <= t) last.set(r.id, r);
    else if (!next.has(r.id)) next.set(r.id, r);
  }
  const out = [];
  for (const [id, r] of last) {
    const k = kindOf(id, hass.states[id], r.marker);
    const keep = KEEP_MS[k];
    if (r.tone !== 'off' && r.tone !== 'good' || r.tone === 'good' && RUN.includes(r.text)) {
      if ((k === 'bell' || k === 'motion_stamp') && t - r.at > keep) continue;
      out.push(r);
    }
  }
  // War etwas schon vor dem ersten Eintrag an, verrät es sein späteres Ausschalten.
  for (const [id, r] of next) {
    if (last.has(id) || r.state !== 'off') continue;
    const st = hass.states[id];
    if (!['light', 'device', 'opening'].includes(kindOf(id, st, r.marker))) continue;
    out.push({ ...r, state: 'on', text: stateText(id, 'on', st, r.marker, hass), tone: toneOf(id, 'on', st, r.marker), before: true });
  }
  return out;
}

// ---------- Live ----------

export function markerLive(m, states, now) {
  const st = m.entity ? states[m.entity] : null;
  const r = { active: false, tone: 'off', text: '', missing: false };
  const val = m.value && states[m.value] ? states[m.value] : null;
  const num = val && Number.isFinite(Number(val.state)) ? `${Math.round(Number(val.state))} ${(val.attributes && val.attributes.unit_of_measurement) || ''}`.trim() : '';
  if (!m.entity) return { ...r, text: num, tone: num ? 'good' : 'off', active: Boolean(num) };
  if (!st || st.state === 'unavailable') return { ...r, missing: true, tone: m.offline_ok ? 'off' : 'warn', text: st ? (m.offline_ok ? 'aus' : 'nicht erreichbar') : 'fehlt in HA' };
  const k = kindOf(m.entity, st, m);
  if (k === 'bell' || k === 'motion_stamp' || (k === 'motion' && ['image', 'event'].includes(domainOf(m.entity)))) {
    const at = new Date(st.state).getTime();
    if (Number.isFinite(at) && now - at < 5 * 60000) return { ...r, active: true, tone: k === 'bell' ? 'ring' : 'motion', text: k === 'bell' ? 'Es klingelt' : 'Bewegung' };
    return r;
  }
  if (m.operation) {
    const op = states[m.operation];
    const text = op ? stateText(m.operation, op.state, op, null, null) : '';
    const prog = m.progress && states[m.progress] && Number(states[m.progress].state);
    if (text === 'läuft') return { ...r, active: true, tone: 'good', text: Number.isFinite(prog) && prog > 0 ? `${Math.round(prog)} %` : 'läuft' };
    if (text === 'fertig' || text === 'braucht dich') return { ...r, active: true, tone: 'warn', text };
    return { ...r, text: '' };
  }
  const tone = toneOf(m.entity, st.state, st, m);
  const active = tone !== 'off' && !(tone === 'good' && !RUN.includes(stateText(m.entity, st.state, st, m)));
  let text = stateText(m.entity, st.state, st, m, null);
  if (k === 'cover') {
    const pos = Number(st.attributes && st.attributes.current_position);
    if (Number.isFinite(pos) && pos > 0 && pos < 100 && !/ing$/.test(st.state)) text = `${pos} % offen`;
  } else if (k === 'light' && active) text = num || 'an';
  return { ...r, active, tone: active ? tone : 'off', text: active || k === 'cover' ? text : '' };
}

// Alles, was gerade los ist: Pins aus der YAML und dazu Entitäten, die nur über ihren Bereich einen Raum haben
export function liveItems(config, hass, place, now) {
  const items = [];
  for (const m of config.markers) {
    const s = markerLive(m, hass.states, now);
    if (s.active) items.push({ id: m.entity || m.value, name: m.name || m.entity, ...s, room: place(m.entity || m.value).room, marker: m });
  }
  for (const id of Object.keys(hass.entities || {})) {
    const st = hass.states[id];
    if (!st || matches(id, config.exclude)) continue;
    const p = place(id);
    if (p.marker || !p.room || hass.entities[id].hidden || hass.entities[id].entity_category) continue;
    const k = kindOf(id, st, null);
    if (!['light', 'opening', 'motion', 'alarm'].includes(k) || st.state !== 'on') continue;
    items.push({ id, name: st.attributes.friendly_name || id, active: true, tone: toneOf(id, 'on', st), text: stateText(id, 'on', st), room: p.room, marker: null });
  }
  const order = ['bad', 'ring', 'open', 'motion', 'warn', 'light', 'good', 'off'];
  return items.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone));
}

// ---------- Fehler ----------

const SKIP = ['update', 'button', 'scene', 'script', 'automation', 'input_button', 'number', 'select', 'text', 'tts', 'stt', 'conversation', 'todo', 'calendar', 'weather', 'zone', 'notify', 'person'];

const wires = (m) => (m ? [...(m.cable ? [`Leitung: ${m.cable}`] : []), ...(m.fuse ? [`Sicherung: ${m.fuse}`] : [])] : []);

export function findFaults(config, hass, place, now, house) {
  const groups = new Map();
  const add = (key, f) => {
    const g = groups.get(key);
    if (!g) groups.set(key, { ...f, ids: [f.id] });
    else { g.ids.push(f.id); if (f.level > g.level) Object.assign(g, { ...f, ids: g.ids }); if (f.marker && !g.marker) g.marker = f.marker; g.since = Math.min(g.since, f.since); }
  };
  // Geräte, bei denen überhaupt noch etwas antwortet
  const taken = new Set();
  for (const s of config.sources) {
    const st = s.entity ? hass.states[s.entity] : null;
    if (st && !['unavailable', 'off', 'unknown'].includes(st.state)) continue;
    const down = Object.keys(hass.states).filter((id) => matches(id, s.members) && hass.states[id].state === 'unavailable');
    if (!down.length) continue; // Quelle meldet nichts, aber die Geräte laufen: kein Ausfall
    const pinned = config.markers.filter((m) => m.entity && down.includes(m.entity));
    down.forEach((id) => taken.add(id));
    if (s.entity) taken.add(s.entity);
    const since = Math.min(...(st ? [st] : down.map((id) => hass.states[id])).map((x) => new Date(x.last_changed).getTime() || now));
    const m = Array.isArray(s.pos) ? s : null;
    groups.set(`s${s.name}`, { id: s.entity || down[0], name: s.name, ids: down, level: 3, title: 'läuft nicht', since, marker: m, room: m ? roomAt(house, m) : null, also: pinned,
      cause: [`${s.name}: antwortet nicht`, ...pinned.map((p) => `Dadurch ohne Verbindung: ${p.name}`)], tip: s.tip || 'Dienst prüfen und neu starten' });
  }
  const alive = new Set();
  // Hat ein Gerät einen Pin, gelten dessen Name, Platz und Hinweise für alle seine Werte
  const pinOf = new Map();
  config.markers.forEach((m) => { const d = m.entity && place(m.entity).device; if (d && !pinOf.has(d)) pinOf.set(d, m); });
  const ids = new Set([...Object.keys(hass.states), ...config.markers.map((m) => m.entity).filter(Boolean)]);
  for (const id of ids) {
    const st = hass.states[id];
    const p = place(id);
    if (p.device && st && st.state !== 'unavailable' && !SKIP.includes(domainOf(id))) alive.add(p.device);
  }
  for (const id of ids) {
    if (taken.has(id) || matches(id, config.exclude) || matches(id, config.ignore_faults) || SKIP.includes(domainOf(id))) continue;
    const st = hass.states[id];
    const p = place(id);
    if (p.off) continue;
    const m = p.marker || pinOf.get(p.device) || null;
    const main = m && m.entity === id;
    const reg = hass.entities && hass.entities[id];
    if (!st) {
      if (main) add(id, { id, name: m.name || id, level: 1, title: 'fehlt in Home Assistant', cause: ['Entität: nicht vorhanden'], tip: 'Name in der Ansicht prüfen oder Integration neu laden', since: now, room: p.room, marker: m });
      continue;
    }
    if (reg && reg.hidden && !main) continue;
    const since = new Date(st.last_changed).getTime() || now;
    const name = (m && m.name) || p.deviceName || st.attributes.friendly_name || id;
    const base = { id, name, since, room: p.room || (m && roomAt(house, m)), marker: m };
    const key = p.device || id;
    if (st.state === 'unavailable') {
      if (m && m.offline_ok) continue;
      const partly = p.device && alive.has(p.device);
      if (partly && !main) continue; // einzelne Werte eines sonst lebendigen Geräts sind kein Ausfall
      const restored = st.attributes.restored;
      add(key, { ...base, level: m && m.offline === 'hint' ? 1 : m || p.room ? 2 : 1, title: m && m.offline === 'hint' ? 'nicht verbunden' : 'nicht erreichbar',
        cause: [restored ? 'Integration: liefert dieses Gerät nicht mehr' : 'Gerät: antwortet nicht', ...wires(m)],
        tip: m && m.tip ? m.tip : restored ? 'Integration neu laden, sonst Gerät neu anmelden' : 'Strom, Batterie oder Funk prüfen' });
      continue;
    }
    const k = kindOf(id, st, m);
    if (k === 'alarm' && st.state === 'on') add(`a${id}`, { ...base, level: 4, title: stateText(id, 'on', st), cause: ['Sensor: schlägt an'], tip: 'Sofort nachsehen' });
    else if (k === 'connectivity' && st.state === 'off' && !(m && m.offline_ok)) add(key, { ...base, level: 2, title: 'Verbindung weg', cause: ['Gerät: nicht verbunden', ...wires(m)], tip: (m && m.tip) || 'Strom und Netzwerk prüfen' });
    else if (k === 'problem' && st.state === 'on') add(key, { ...base, level: 2, title: 'meldet ein Problem', cause: [`Gerät: ${st.attributes.friendly_name || id}`], tip: config.tips[id] || 'Details in Home Assistant ansehen' });
    else if (k === 'battery' && st.state === 'on') add(`b${key}`, { ...base, level: 1, title: 'Batterie schwach', cause: ['Batterie: fast leer'], tip: 'Batterie wechseln' });
    else if (domainOf(id) === 'sensor' && st.attributes.device_class === 'battery' && !/phone|ipad|iphone|watch|tablet/i.test(`${id} ${name}`)) {
      const v = Number(st.state);
      if (st.state !== '' && Number.isFinite(v) && v <= config.low_battery && !(m && m.value === id)) add(`b${key}`, { ...base, level: 1, title: `Batterie bei ${Math.round(v)} %`, cause: ['Batterie: fast leer'], tip: 'Batterie wechseln' });
    }
  }
  // Fallen mehrere Geräte an derselben Sicherung aus, ist sie der erste Verdacht.
  const byFuse = new Map();
  for (const g of groups.values()) if (g.marker && g.marker.fuse && /erreichbar|verbunden|weg/.test(g.title)) byFuse.set(String(g.marker.fuse), [...(byFuse.get(String(g.marker.fuse)) || []), g]);
  for (const [fuse, gs] of byFuse) if (gs.length > 1) gs.forEach((g) => { g.level = 3; g.tip = `Sicherung ${fuse} prüfen: ${gs.map((x) => x.name).join(' und ')} sind gleichzeitig weg`; });
  const out = [...groups.values()].map((f) => ({ ...f, placed: Boolean(f.room || f.marker), tone: f.level >= 3 || (f.level === 2 && f.placed !== false && /weg|erreichbar/.test(f.title)) ? 'bad' : 'warn' }));
  return out.sort((a, b) => Number(b.placed) - Number(a.placed) || b.level - a.level || b.since - a.since);
}

// ---------- Verlauf einer Entität ----------

export function historyStrip(points, from, to, id, st, marker) {
  const pts = (points || []).map((p) => ({ s: p.s ?? p.state, t: (p.lc ?? p.lu) ? (p.lc ?? p.lu) * 1000 : new Date(p.last_changed || p.last_updated).getTime() })).filter((p) => p.t <= to);
  if (!pts.length) return { type: 'none' };
  const nums = pts.map((p) => (p.s === '' ? NaN : Number(p.s)));
  const good = nums.filter(Number.isFinite);
  const x = (t) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  if (good.length && good.length >= pts.filter((p) => !['unavailable', 'unknown'].includes(p.s)).length) {
    const lo = Math.min(...good); const hi = Math.max(...good);
    return { type: 'line', lo, hi, points: pts.map((p, i) => [x(p.t), nums[i]]).filter((p) => Number.isFinite(p[1])).map(([a, v]) => [a, hi === lo ? 0.5 : (v - lo) / (hi - lo)]) };
  }
  return { type: 'bars', bars: pts.map((p, i) => ({ a: x(p.t), b: i + 1 < pts.length ? x(pts[i + 1].t) : 1, tone: toneOf(id, p.s, st, marker), text: stateText(id, p.s, st, marker) })).filter((b) => b.b > b.a) };
}

// ---------- Leitungen ----------

const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Kürzester Weg von einer Leitung über angeschlossene Stücke bis zum Schrank.
// hub.via = Arten, die durch dieses Gerät nur hindurchgehen; cables.links = [[Punkt, Punkt], …] verbindet zwei Leitungen, die sich
// nicht berühren, aber eine sind (Ringe eines Heizkreises). Solche Leitungen gehören ganz zum Weg.
export function cableRoute(cables, start) {
  const kind = start.kind;
  const all = cables.tubes.filter((t) => t.kind === kind);
  const inBox = (p, b, tol = 0.15) => p[0] >= b[0] - tol && p[0] <= b[3] + tol && p[1] >= b[1] - tol && p[1] <= b[4] + tol && p[2] >= b[2] - tol && p[2] <= b[5] + tol;
  const hub = (t) => cables.hubs.find((h) => h.kinds.includes(kind) && t.path.some((p) => inBox(p, h.box)));
  const on = (t, p) => t.path.some((q, i) => {
    if (near(p, q) < 0.12) return true;
    if (!i) return false;
    const a = t.path[i - 1]; const l = near(a, q);
    return l > 0 && near(a, p) + near(p, q) - l < 0.02;
  });
  // Gruppen, deren Leitungen untereinander verbunden sind, ohne sich zu berühren
  const rings = (cables.links || []).map(([a, b]) => all.filter((t) => on(t, a) || on(t, b))).filter((g) => g.length > 1);
  const through = cables.hubs.filter((h) => (h.via || []).includes(kind)).map((h) => all.filter((t) => inBox(t.path[0], h.box, 0.06) || inBox(t.path.at(-1), h.box, 0.06)));
  const groups = new Map(all.map((t) => [t, new Set([...rings, ...through].filter((g) => g.includes(t)).flat())]));
  const whole = (path) => {
    const seen = new Set([start]);
    for (const t of seen) for (const g of rings) if (g.includes(t)) g.forEach((q) => seen.add(q));
    return [...new Set([...path, ...seen])];
  };
  const len = (t) => t.path.slice(1).reduce((s, q, i) => s + near(q, t.path[i]), 0);
  const dist = new Map([[start, 0]]); const prev = new Map(); const done = new Set();
  for (;;) {
    let u = null; let best = Infinity;
    for (const [t, d] of dist) if (!done.has(t) && d < best) { best = d; u = t; }
    if (!u) return { path: whole([start]), target: null };
    done.add(u);
    const h = hub(u);
    if (h) { const path = []; for (let t = u; t; t = prev.get(t)) path.push(t); return { path: whole(path), target: h.name }; }
    for (const t of all) if (!done.has(t) && (groups.get(u).has(t) || u.path.some((p) => on(t, p)) || t.path.some((p) => on(u, p)))) {
      const d = best + len(t);
      if (d < (dist.get(t) ?? Infinity)) { dist.set(t, d); prev.set(t, u); }
    }
  }
}

export const findCable = (cables, name) => cables.tubes.find((t) => new RegExp(`(^|\\W)${String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`).test(t.name)) || null;

// ---------- Hausdatei ----------

// Die Datei ist ein SVG mit eingebetteten Daten: So lässt sie sich in HA unter „Medien“ hochladen und bleibt hinter der Anmeldung.
export function parseHouse(text) {
  const m = /<metadata[^>]*id="haus"[^>]*>([\s\S]*?)<\/metadata>/.exec(text);
  // Bildprogramme und Ablagen schreiben manchmal eigene Angaben dazu, darum zählt nur der Teil in { }
  const raw = m ? m[1] : text;
  const house = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  if (house.version !== 1 || !Array.isArray(house.rooms) || !house.mesh) throw new Error('Hausdatei hat ein unbekanntes Format');
  return { cables: { tubes: [], hubs: [], kinds: {} }, slabs: [], gap: 7.2, ...house };
}
export const packHouse = (house) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" rx="12" fill="#182028"/><path d="M40 30 14 54h8v34h13V66h10v22h13V54h8z" fill="#E8EEF2"/><text x="82" y="58" fill="#E8EEF2" font-family="sans-serif" font-size="16" font-weight="700">Hausmodell</text><text x="82" y="78" fill="#9AA8B4" font-family="sans-serif" font-size="11">für ha-houselive-card</text><metadata id="haus">${JSON.stringify(house).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')}</metadata></svg>\n`;

export const isDark = (theme, themes, before = false) => (theme === 'light' || theme === 'dark' ? theme === 'dark' : themes && typeof themes.darkMode === 'boolean' ? themes.darkMode : Boolean(before));

// Bedienknöpfe: Weg nach t Millisekunden. Antippen ist ein kleiner fester Schritt, egal wie schnell das Gerät zeichnet;
// beim Halten geht es nach kurzer Pause langsam weiter und wird bis zum Doppelten bis Dreifachen schneller.
export const NAV_TAP = 160;
export function navAmount(t) {
  const h = Math.max(0, t - 350) / 1000; const r = 1.5; const [a, b] = [0.2, 0.6];
  return 0.1 * Math.min(1, t / NAV_TAP) + (h < r ? a * h + (b - a) * h * h / (2 * r) : (a + b) / 2 * r + b * (h - r));
}

// Platz für ein Schild (halbe Breite w) an der Nadel mit Fußpunkt x, y: möglichst dicht am Symbol, damit klar ist, wohin es gehört.
// taken = belegte Flächen [Mitte x, Mitte y, halbe Breite, halbe Höhe, Gewicht]; Gewicht 1 = nicht verdecken, kleiner = nur ungern.
// Liefert [Versatz x, Abstand der Unterkante vom Fußpunkt].
export function labelSpot(x, y, w, taken, [left, right]) {
  const c = [[0, 52, 0], [w - 18, 52, 12], [18 - w, 52, 12], [w + 22, 17, 14], [-w - 22, 17, 14], [w + 14, 37, 16], [-w - 14, 37, 16], [w + 14, -3, 18], [-w - 14, -3, 18]];
  for (let k = 1; k < 7; k++) c.push([0, 52 + 28 * k, 45 * k]);
  let best = null;
  for (const [dx0, o, base] of c) {
    const dx = dx0 || Math.max(0, left + w - x) || Math.min(0, right - w - x); const cx = x + dx; const cy = y - o - 13;
    let cost = base + (dx0 && (cx - w < left || cx + w > right) ? 1000 : 0);
    for (const [tx, ty, tw, th, g] of taken) if (Math.abs(tx - cx) < tw + w && Math.abs(ty - cy) < th + 13) cost += g < 1 ? 20 * g : 1000;
    if (!best || cost < best[2]) best = [dx, o, cost];
  }
  return best.slice(0, 2);
}
