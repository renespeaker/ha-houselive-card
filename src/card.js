import { HouseScene } from './scene.js';
import { ICONS } from './icons.js';
import { NAV_TAP, navAmount, esc, clock, ago, normalizeConfig, placer, liveItems, markerLive, findFaults, activityRow, mergeRows, visibleRows, activeAt, matches, historyStrip, cableRoute, findCable, parseHouse, isDark, stateText } from './logic.js';

const VERSION = '0.1.4';
const COL = { light: '#FFD43B', motion: '#FF9F5A', ring: '#B49CFF', open: '#FF6B6B', bad: '#FF6B6B', warn: '#F2B544', good: '#5FD4B1', off: '#6B7682' };
const COL_HELL = { light: '#E0A800', motion: '#E9813A', ring: '#8F63E8', open: '#E05252', bad: '#E05252', warn: '#DB9A0B', good: '#2BAE88', off: '#7C8792' };
// Leitungsfarben auf hellem Grund kräftiger
const deep = (hex) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('')}`;
const MODES = { live: 'Haus live', aktiv: 'Aktivität', fehler: 'Fehler finden', leitungen: 'Leitungen' };
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICONS[n] || ICONS.dot}"/></svg>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const KIND_ICON = { light: 'bulb', motion: 'walk', ring: 'bell', open: 'door', bad: 'alert', warn: 'alert', good: 'plug' };
// Bedienknöpfe fürs Wandpanel: antippen für einen Schritt, gedrückt halten für mehr
const arrow = (deg) => `<path transform="rotate(${deg} 12 12)" d="M12 19V6M6 11.500l6-6 6 6"/>`;
const turn = '<path d="M5 12a7 7 0 1 0 2.300-5.200M7 3v4.200h4.200"/>';
const PAD = [['left', 'Nach links drehen', turn], ['n', 'Nach oben schieben', arrow(0)], ['right', 'Nach rechts drehen', `<g transform="matrix(-1 0 0 1 24 0)">${turn}</g>`], ['w', 'Nach links schieben', arrow(-90)], ['home', 'Ganzes Haus zeigen', '<path d="M4 11.500 12 5l8 6.500M6.500 10v9h11v-9"/>'], ['e', 'Nach rechts schieben', arrow(90)], ['s', 'Nach unten schieben', arrow(180)]];
const lens = '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 20.500 20.500M7.500 10.500h6';
const ZOOM = [['out', 'Haus verkleinern', 'Kleiner', `${lens}"/>`], ['in', 'Haus vergrößern', 'Größer', `${lens}M10.500 7.500v6"/>`]];
const navBtn = ([k, l, p], t = '') => `<button data-nav="${k}" aria-label="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${t}</button>`;
const iconOf = (m, tone) => (m && m.icon && ICONS[m.icon] ? m.icon : KIND_ICON[tone] || 'dot');

const DARK = '--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--good:#5FD4B1;--warn:#F2B544;--bad:#FF6B6B;--motion:#FF9F5A;--ring:#B49CFF;--light:#FFD43B;--off:#6B7682;--stage:radial-gradient(circle at 50% 45%,#1d2831,#0b0f12);--ov:#0f1418e0;--halo:#000;color-scheme:dark';
const STYLE = `
:host{display:block;container-type:inline-size;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);color:var(--text);font-size:16px;line-height:1.35;
--bg:#F2F4F6;--card:#FFFFFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--good:#1E9E7A;--warn:#C98A00;--bad:#D64545;--motion:#E07B39;--ring:#7C4DDB;--light:#E0A800;--off:#7C8792;--stage:radial-gradient(circle at 50% 45%,#FBFCFD,#CFD7DE);--ov:#ffffffe6;--halo:#fff}
:host([data-theme=dark]){${DARK}}
*{box-sizing:border-box}h2,p{margin:0}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent;padding:0}
button:focus-visible,input:focus-visible{outline:2px solid var(--text);outline-offset:2px}
.app{height:100%;padding:16px;display:grid;gap:12px;grid-template:112px minmax(0,1fr) 80px/324px minmax(0,1fr)}
header{grid-column:1/-1;background:var(--card);border-radius:12px;display:flex;align-items:center;gap:22px;padding:0 24px;min-width:0}
.badge{width:64px;height:64px;border-radius:16px;display:grid;place-items:center;flex:none;color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent)}.badge svg{width:36px;fill:currentColor}
.ht{flex:1;min-width:0}.ttl{font-size:30px;font-weight:800;letter-spacing:-.5px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sub{color:var(--muted);font-size:15px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.last{width:360px;background:var(--inner);border-radius:10px;padding:10px 14px;display:flex;gap:12px;align-items:center;min-width:0}.last b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.last span{display:block;color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.last div{min-width:0}
aside{background:var(--card);border-radius:12px;padding:16px;overflow:auto;min-height:0;scrollbar-width:thin}
aside h2{font-size:20px}aside .s,.note{color:var(--muted);font-size:14px;margin:2px 0 12px}.note{font-size:13px;margin-top:10px}
.row{display:flex;gap:12px;align-items:center;width:100%;background:var(--inner);border-radius:10px;padding:8px 12px;margin-bottom:7px;min-height:52px;border:2px solid transparent}
.row.sel{border-color:var(--text)}.row.new{animation:neu 2s ease-out}@keyframes neu{from{background:color-mix(in srgb,var(--c) 45%,var(--inner))}}
.d{width:12px;height:12px;border-radius:50%;background:var(--c);flex:none}.row div{min-width:0;flex:1}.row b{display:block;font-size:15px;line-height:1.25;overflow-wrap:anywhere}.row span{color:var(--muted);font-size:13px;display:block;overflow-wrap:anywhere}.row time{color:var(--muted);font-size:14px;font-variant-numeric:tabular-nums;flex:none}
.row.offl{opacity:.55}
table{border-collapse:collapse;width:100%;margin-bottom:12px;font-size:14px}th{text-align:left;width:64px;font-weight:700;font-variant-numeric:tabular-nums}th,td{padding:6px 4px;border-top:1px solid var(--line);vertical-align:top}
aside .btn.q{background:var(--inner);color:var(--text)}.wide{width:100%;text-align:center}
.chips{display:flex;gap:6px;margin-bottom:12px}.chips button{flex:1;text-align:center;min-height:42px;border-radius:9px;background:var(--inner);font-size:14px;font-weight:600}.chips [aria-pressed=true]{background:var(--text);color:var(--card)}
.chain{border-left:3px solid var(--c);margin:2px 0 12px 5px;padding-left:14px;font-size:14px}.chain p{margin:6px 0}
.stage{position:relative;border-radius:12px;overflow:hidden;background:var(--stage);min-width:0;min-height:0}
canvas{display:block;touch-action:none}.pins{position:absolute;inset:0;pointer-events:none;overflow:hidden;color:var(--text)}
.fl{position:absolute;transform:translate(-50%,-50%);font-weight:700;font-size:15px;white-space:nowrap;text-shadow:0 1px 4px var(--halo),0 0 2px var(--halo),0 0 2px var(--halo)}
.pin{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;pointer-events:auto}.pin.on{z-index:1}
.pin i{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--inner);border:2px solid var(--off)}.pin svg{width:20px;fill:var(--off)}
.pin:after{content:"";width:2px;height:12px;background:var(--off)}.pin.on i{background:var(--c);border-color:var(--c)}.pin.on svg{fill:#10161b}.pin.on:after{background:var(--c)}
.pin.miss i{border-style:dashed}.pin.miss.on i{background:var(--inner)}.pin.miss.on svg{fill:var(--c)}
.pin b{position:absolute;bottom:52px;background:var(--ov);border:1px solid var(--border);border-radius:8px;padding:3px 8px;font-size:13px;font-weight:600;white-space:nowrap}
.sw{position:absolute;left:14px;top:14px;display:flex;gap:4px;background:var(--ov);color:var(--text);border-radius:12px;padding:5px}.sw button{padding:0 14px;min-height:42px;border-radius:8px;font-weight:600;font-size:15px}.sw [aria-pressed=true]{background:var(--text);color:var(--card)}
.cut{position:absolute;right:14px;top:14px;background:var(--ov);color:var(--muted);border-radius:12px;padding:0 14px;min-height:52px;display:flex;gap:12px;align-items:center;font-size:14px}
input[type=range]{accent-color:var(--text);width:170px;height:32px;margin:0}
.pad{position:absolute;right:14px;top:50%;transform:translateY(-50%);display:grid;gap:12px;color:var(--text);touch-action:none;user-select:none;-webkit-user-select:none}.mv,.zm{display:grid;gap:4px;padding:5px;background:var(--ov);border-radius:16px}.mv{grid-template-columns:repeat(3,56px);grid-auto-rows:56px}.mv [data-nav=s]{grid-column:2}.zm{grid-template-columns:1fr 1fr;grid-auto-rows:76px}
.pad button{border-radius:12px;display:grid;place-items:center;touch-action:none}.pad button.on{background:var(--text);color:var(--card)}.zm button{background:var(--inner);align-content:center;gap:3px;font-size:14px;font-weight:600}.zm button.on{background:var(--text)}.zm span{pointer-events:none}.zm svg{width:32px}
.pad svg{width:28px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.bar,.info{position:absolute;left:14px;right:14px;bottom:14px;background:var(--ov);color:var(--text);border:1px solid var(--border);border-radius:12px;padding:10px 16px}
.bar{display:flex;gap:16px;align-items:center}.bar .w{flex:1;min-width:0}.bar input{width:100%;display:block}.clk{font-size:26px;font-weight:800;min-width:78px;font-variant-numeric:tabular-nums}.clk.live{color:var(--good)}
.tk{position:relative;height:14px}.tk i{position:absolute;width:3px;height:12px;border-radius:2px;background:var(--c);transform:translateX(-1px)}
.ax{display:flex;justify-content:space-between;color:var(--muted);font-size:12px}
.btn{background:var(--text);color:var(--card);border-radius:10px;min-height:44px;padding:0 16px;font-weight:700;font-size:15px;white-space:nowrap}.btn.q{background:var(--inner);color:var(--text)}
.info .top{display:flex;gap:10px;align-items:center;margin-bottom:8px}.info .top div{flex:1;min-width:0}.info b{font-size:16px}.info small{display:block;color:var(--muted);font-size:13px}
.strip{height:34px;width:100%;display:block;border-radius:6px;background:var(--inner)}
.info.up{bottom:104px}
nav{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}nav button{background:var(--card);border-radius:12px;padding:0 18px;border:2px solid transparent}nav b{display:block;font-size:18px}nav span{color:var(--muted);font-size:14px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}nav [aria-pressed=true]{border-color:var(--text);background:var(--inner)}
.msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:40px;color:var(--text)}.msg p{max-width:460px}.msg b{display:block;font-size:20px;margin-bottom:8px}
[hidden]{display:none!important}
@container (max-width:900px){.app{height:auto;grid-template:auto 64vh auto auto/minmax(0,1fr);padding:10px}header{padding:14px;gap:14px;flex-wrap:wrap}.badge{width:48px;height:48px;border-radius:12px}.badge svg{width:28px}.ttl{font-size:23px;white-space:normal}.last{width:100%}
nav{grid-template-columns:1fr 1fr;order:1}nav button{padding:10px 14px}aside{order:2;overflow:visible}.pad{display:none}.cut{top:74px;right:auto;left:14px}.pin:not(.pick) b{display:none}.bar{flex-wrap:wrap;gap:8px 12px}.bar .w{flex-basis:100%}.info.up{bottom:150px}}
@media (prefers-reduced-motion:reduce){.row.new{animation:none}}
`;

class HaHouseliveCard extends HTMLElement {
  setConfig(config) {
    this._stop();
    this._c = normalizeConfig(config);
    this._mode = MODES[this._c.start_mode] ? this._c.start_mode : 'live';
    this._layers = null; this._rows = []; this._filter = 'haus'; this._at = null; this._view = 'open';
    if (this._hass && this.isConnected) this._start();
  }

  set hass(h) {
    const old = this._hass; this._hass = h;
    if (!this._c) return;
    if (this.isConnected && !this._on) { this._start(); return; }
    if (old && (old.entities !== h.entities || old.devices !== h.devices || old.areas !== h.areas)) this._place = null;
    this._queue();
  }

  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  static getStubConfig() { return { model: 'media-source://media_source/local/haus.svg' }; }
  connectedCallback() { if (this._hass && this._c && !this._on) this._start(); }
  disconnectedCallback() { this._stop(); }

  _start() {
    this._on = true; this._sig = {};
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="app"><header><div class="badge"></div><div class="ht"><div class="ttl"></div><div class="sub"></div></div><button class="last" data-m="aktiv" hidden></button></header>
      <aside></aside><section class="stage"><div class="pins"></div><div class="sw"><button data-v="open">Aufgeklappt</button><button data-v="section">Durchgeschnitten</button></div>
      <div class="pad" role="group" aria-label="Haus bewegen"><div class="mv">${PAD.map((x) => navBtn(x)).join('')}</div><div class="zm">${ZOOM.map(([k, l, t, p]) => navBtn([k, l, p], `<span>${t}</span>`)).join('')}</div></div>
      <label class="cut"><span></span><input type="range" min="0" max="100"></label>
      <div class="bar" hidden><button class="btn" data-play></button><div class="clk"></div><div class="w"><div class="tk"></div><input type="range" min="0" max="1000" aria-label="Uhrzeit im Rückblick"><div class="ax"></div></div></div>
      <div class="info" hidden></div><div class="msg"><p>Das Haus wird geladen …</p></div></section><nav></nav></div>`;
    const $ = (s) => this.shadowRoot.querySelector(s);
    this.$ = { app: $('.app'), badge: $('.badge'), ttl: $('.ttl'), sub: $('.sub'), last: $('.last'), side: $('aside'), stage: $('.stage'), pins: $('.pins'), cut: $('.cut input'), cutl: $('.cut span'), bar: $('.bar'), play: $('[data-play]'), clk: $('.clk'), tk: $('.tk'), time: $('.bar input'), ax: $('.ax'), info: $('.info'), msg: $('.msg'), nav: $('nav'), sw: $('.sw') };
    const root = this.shadowRoot;
    if (!this._wired) {
      this._wired = true;
      root.addEventListener('click', (e) => this._click(e));
      root.addEventListener('input', (e) => this._input(e));
      root.addEventListener('pointerdown', (e) => { this._touch(); const b = e.target.closest('[data-nav]'); if (b && e.button === 0) this._navStart(b); }, { passive: true });
      ['pointerup', 'pointercancel'].forEach((n) => root.addEventListener(n, () => this._navStop()));
      root.addEventListener('pointerout', (e) => { if (this._nv && e.target.closest('[data-nav]') === this._nv.b) this._navStop(); });
      root.addEventListener('contextmenu', (e) => { if (e.target.closest('.pad')) e.preventDefault(); });
    }
    this._ro = new ResizeObserver(() => this._fit()); this._ro.observe(this);
    this._tick = setInterval(() => { this._idle(); this._queue(); }, 10000);
    this._vis = () => { if (!document.hidden) { this._sig = {}; this._queue(); } };
    document.addEventListener('visibilitychange', this._vis);
    this._load();
    this._subscribe();
  }

  _stop() {
    if (!this._on) return;
    this._on = false; this._gen = (this._gen || 0) + 1;
    if (this._nv) { cancelAnimationFrame(this._nv.f); this._nv = null; }
    clearInterval(this._tick); clearTimeout(this._t); clearInterval(this._playing); this._playing = 0; clearTimeout(this._retry); clearTimeout(this._ft);
    if (this._ro) this._ro.disconnect();
    document.removeEventListener('visibilitychange', this._vis);
    if (this._unsub) this._unsub.then((u) => u && u()).catch(() => {});
    this._unsub = null; this._t = 0;
    if (this._scene) this._scene.dispose();
    this._scene = null; this._sel = null; this._cable = null;
  }

  async _load() {
    const gen = this._gen;
    try {
      let url = this._c.model;
      if (url.startsWith('media-source://')) url = (await this._hass.callWS({ type: 'media_source/resolve_media', media_content_id: url })).url;
      const r = await fetch(url, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(`Datei nicht gefunden (${r.status})`);
      const house = parseHouse(await r.text());
      if (gen !== this._gen || !this._on) return;
      this._house = house; this._place = null;
      this._layers = this._layers || Object.fromEntries(Object.entries(house.cables.kinds).map(([k, v]) => [k, v.on !== false]));
      this._fit();
      this._scene = new HouseScene(this.$.stage, house, { pixelRatio: this._c.pixel_ratio || 1.5, side: this._side(), points: this._c.markers.filter((m) => m.show !== false), onDraw: () => this._pos(), onCable: (t) => { this._cable = t; this._queue(true); } });
      this._scene.mode = this._view; this._scene.apply(); this._scene.size();
      this.$.msg.hidden = true;
      this._raw(); this._queue(true);
    } catch (e) {
      if (gen !== this._gen || !this._on) return;
      console.warn('ha-houselive-card:', e);
      const gl = /webgl/i.test(String(e && e.message));
      this.$.msg.hidden = false;
      this.$.msg.innerHTML = gl ? '<p><b>Dieses Gerät kann das 3-D-Haus nicht zeichnen</b>Der Browser hat kein WebGL. Die Listen links funktionieren trotzdem.</p>'
        : `<p><b>Das Hausmodell fehlt noch</b>Lade die Datei unter „Medien“ hoch und trage sie als „model“ ein. Gesucht: ${esc(this._c.model)}<br>${esc((e && e.message) || '')}</p>`;
      if (this._house) this._queue(true);
      if (!gl) this._retry = setTimeout(() => this._on && this._load(), 60000);
    }
  }

  // Dieselbe Quelle wie die Seite „Aktivität“ in Home Assistant: erst die letzten Stunden, danach jeder neue Eintrag sofort
  _subscribe() {
    const gen = this._gen; this._pend = []; this._actErr = null;
    this._unsub = this._hass.connection.subscribeMessage((m) => {
      if (gen !== this._gen) return;
      const live = !m.partial && !m.start_time;
      this._pend.push(...(m.events || [])); this._raw(live || this._loaded); if (!m.partial) this._loaded = true;
      this._queue();
    }, { type: 'logbook/event_stream', start_time: new Date(Date.now() - this._c.hours * 3600000).toISOString() });
    this._unsub.catch((e) => { this._actErr = (e && e.message) || 'nicht erreichbar'; this._queue(true); });
  }

  _raw(fresh) {
    if (!this._house || !this._pend || !this._pend.length) return;
    const now = Date.now();
    const add = this._pend.filter((e) => !e.entity_id || !matches(e.entity_id, this._c.exclude)).map((e) => activityRow(e, this._hass, this._placer()));
    this._pend = [];
    this._rows = mergeRows(this._rows, add, now - this._c.hours * 3600000);
    this._rev = (this._rev || 0) + 1;
    const hot = fresh ? add.filter((r) => !r.calm && !r.minor && !r.settle && r.placed && now - r.at < 20000).pop() : null;
    if (hot) { this._flash = hot; clearTimeout(this._ft); this._ft = setTimeout(() => { this._flash = null; this._queue(true); }, 8000); }
  }

  _placer() { return this._place || (this._place = placer(this._c, this._house, this._hass)); }

  _navStart(b) {
    const o = this._nv;
    if (o) { cancelAnimationFrame(o.f); o.b.classList.remove('on'); if (o.t < NAV_TAP && this._scene) this._scene.nav(o.what, navAmount(NAV_TAP) - navAmount(o.t)); }
    const what = b.dataset.nav; const nv = { b, what, t: 0, last: performance.now(), held: true }; this._nv = nv; b.classList.add('on');
    if (what === 'home') { if (this._scene) this._scene.home(); setTimeout(() => b.classList.remove('on'), 200); this._nv = null; return; }
    const step = (now) => {
      if (this._nv !== nv || !this._scene) return;
      // Losgelassen: nur noch den angefangenen Schritt zu Ende führen
      const t = Math.min(nv.t + Math.min(100, Math.max(0, now - nv.last)), nv.held ? Infinity : Math.max(nv.t, NAV_TAP)); nv.last = Math.max(now, nv.last);
      if (t > nv.t) this._scene.nav(what, navAmount(t) - navAmount(nv.t)); nv.t = t;
      if (nv.held || t < NAV_TAP) nv.f = requestAnimationFrame(step); else { b.classList.remove('on'); this._nv = null; }
    };
    nv.f = requestAnimationFrame(step);
  }
  _navStop() { if (this._nv) { this._nv.held = false; this._touch(); } }

  _touch() { this._last = Date.now(); }
  _idle() {
    if (!this._c.return_s || !this._last || Date.now() - this._last < this._c.return_s * 1000 || this._playing) return;
    this._last = 0; this._mode = MODES[this._c.start_mode] ? this._c.start_mode : 'live'; this._sel = null; this._cable = null; this._at = null;
    if (this._scene) { if (this._view !== 'open') { this._view = 'open'; this._scene.setMode('open'); } else this._scene.home(); }
    this._queue(true);
  }

  _click(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.nav) { if (e.detail === 0) { this._navStart(b); this._navStop(); } return; } // Tastatur
    if (d.m) { this._mode = d.m; this._sel = null; this._hub = null; this._cable = null; this._hold(); if (d.m !== 'aktiv') this._at = null; if (d.m === 'fehler') this._syslog(); }
    else if (d.v) { this._view = d.v; if (this._scene) this._scene.setMode(d.v); }
    else if (d.f) this._filter = d.f;
    else if (d.l) { this._layers[d.l] = !this._layers[d.l]; this._cable = null; }
    else if (d.t) { const id = d.id || null; this._hold(); this._select(id, Number(d.t)); }
    else if (d.id !== undefined) this._select(d.id);
    else if (d.fk) this._fk = this._fk === d.fk ? '' : d.fk;
    else if (d.more) this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: d.more } }));
    else if (d.hub !== undefined) { this._hub = this._hub === d.hub ? null : d.hub; }
    else if (d.x !== undefined) { this._sel = null; this._cable = null; }
    else if (d.play !== undefined) this._play();
    else return;
    this._queue(true);
  }

  _input(e) {
    if (e.target === this.$.cut && this._scene) { this._scene.setCut(Number(e.target.value) / 100); this._queue(true); }
    if (e.target === this.$.time) { this._hold(); const v = Number(e.target.value); this._at = v >= 998 ? null : this._from() + (v / 1000) * this._c.hours * 3600000; this._queue(true); }
  }

  _from() { return Date.now() - this._c.hours * 3600000; }
  _hold() { clearInterval(this._playing); this._playing = 0; }
  _play() {
    if (this._playing) { this._hold(); return; }
    if (this._at === null) this._at = this._from();
    // ein ganzer Tag in etwa 48 Sekunden
    this._playing = setInterval(() => { this._at += this._c.hours * 3600000 / 240; if (this._at >= Date.now()) { this._at = null; this._hold(); } this._queue(true); }, 200);
  }

  async _select(id, at) {
    if (at) { this._at = at + 1000; if (Date.now() - at < 60000) this._at = null; }
    this._sel = id ? { id } : null;
    if (!id) return;
    const sel = this._sel; const now = Date.now();
    try {
      const r = await this._hass.callWS({ type: 'history/history_during_period', start_time: new Date(this._from()).toISOString(), end_time: new Date(now).toISOString(), entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false });
      sel.strip = historyStrip(r[id], this._from(), now, id, this._hass.states[id], this._placer()(id).marker);
    } catch (e) { sel.strip = { type: 'none' }; }
    if (this._sel === sel) this._queue(true);
  }

  // Nur mit Administrator-Zugang lesbar; sonst fehlt der Abschnitt einfach
  async _syslog() {
    if (!this._hass.user || !this._hass.user.is_admin) return;
    try { this._sys = (await this._hass.callWS({ type: 'system_log/list' })).filter((x) => ['ERROR', 'CRITICAL'].includes(x.level)).slice(0, 5); this._queue(true); } catch (e) { this._sys = null; }
  }

  _side() { return this.clientWidth > 900 ? 196 : 0; }

  _fit() {
    const narrow = this.clientWidth <= 900;
    this.style.height = narrow ? 'auto' : String(this._c.height || 'calc(100vh - var(--header-height, 56px))');
    if (this._scene) { this._scene.side = this._side(); this._scene.size(false); }
  }

  _queue(now) {
    if (!this._on) return;
    if (now) { clearTimeout(this._t); this._t = 0; this._render(); return; }
    if (!this._t) this._t = setTimeout(() => { this._t = 0; this._render(); }, 700);
  }

  _put(key, el, html) { if (this._sig[key] === html) return false; this._sig[key] = html; el.innerHTML = html; return true; }

  _render() {
    if (!this._on || document.hidden) return;
    const h = this._hass; const e = this.$; const now = Date.now();
    this._dark = isDark(this._c.theme, h.themes, this._dark); this.setAttribute('data-theme', this._dark ? 'dark' : 'light'); this._pal = this._dark ? COL : COL_HELL;
    if (!this._house) { e.ttl.textContent = this._c.title; this._nav([], []); return; }
    const place = this._placer(); const mode = this._mode; const sc = this._scene;
    const items = liveItems(this._c, h, place, now);
    if (!this._faults || now - this._fAt > 5000 || this._fHass !== h && mode === 'fehler') { this._faults = findFaults(this._c, h, place, now, this._house); this._fAt = now; this._fHass = h; }
    const faults = this._faults; const placed = faults.filter((f) => f.placed);
    this._head(items, placed, now); this._nav(items, placed);

    const glow = []; const pins = []; const cables = [];
    const gl = (room, marker, tone, o) => (room || marker) && glow.push([room, marker, COL[tone], o]);
    if (mode === 'live') {
      this._sideLive(items, now);
      items.forEach((i) => { if (i.marker && !i.marker.entity) return; gl(i.room, i.marker, i.tone, i.tone === 'light' ? 0.38 : 0.3); });
      for (const m of this._c.markers) { const s = markerLive(m, h.states, now); if (m.show !== false) pins.push({ m, icon: iconOf(m, s.tone), text: s.active || s.missing && !m.offline_ok ? (s.missing ? '' : `${m.short || m.name}${s.text && s.text !== 'an' && s.text !== 'Licht an' ? `: ${s.text}` : ''}`) : '', tone: s.tone, on: s.active || (s.missing && s.tone !== 'off'), miss: s.missing, id: m.entity || m.value || '' }); }
      items.filter((i) => !i.marker).forEach((i) => pins.push({ m: this._mid(i.room), icon: iconOf(null, i.tone), text: i.name, tone: i.tone, on: true, id: i.id }));
    } else if (mode === 'aktiv') {
      const t = this._at ?? now; const act = activeAt(this._rows, t, h);
      this._sideActivity(t);
      act.forEach((r) => { gl(r.room, r.marker, r.tone, 0.45); pins.push({ m: r.marker || this._mid(r.room), icon: iconOf(r.marker, r.tone), text: `${(r.marker && r.marker.short) || r.name}: ${r.text}`, tone: r.tone, on: true, id: r.id }); });
    } else if (mode === 'fehler') {
      this._sideFaults(faults, now);
      const open = placed.find((f) => f.id === this._fk) || (this._fk === undefined ? placed[0] : null);
      placed.forEach((f) => pins.push({ m: f.marker || this._mid(f.room), icon: iconOf(f.marker, f.tone), text: f === open ? f.name : '', tone: f.tone, on: true, fk: f.id }));
      if (open) {
        gl(open.room, open.marker, open.tone, 0.45);
        (open.also || []).forEach((m) => { gl(null, m, 'warn', 0.4); pins.push({ m, icon: iconOf(m, 'warn'), text: m.name, tone: 'warn', on: true, miss: true, id: m.entity }); });
        const t = open.marker && open.marker.cable && findCable(this._house.cables, open.marker.cable);
        if (t) cableRoute(this._house.cables, t).path.forEach((p) => cables.push([p, this._pal[open.tone], 0.055, 1]));
      }
    } else {
      const k = this._house.cables.kinds; this._sideCables(k);
      const route = this._cable ? cableRoute(this._house.cables, this._cable) : { path: [] }; this._route = route;
      for (const t of this._house.cables.tubes) if (this._layers[t.kind] && k[t.kind]) { const on = route.path.includes(t); cables.push([t, on ? (this._dark ? '#ffffff' : '#10161b') : this._wire(k[t.kind].color), on ? 0.055 : k[t.kind].r || 0.028, this._cable && !on ? (this._dark ? 0.45 : 0.6) : 1]); }
      this._house.cables.hubs.filter((x) => x.pin).forEach((x) => { const kk = x.kinds.find((q) => k[q]); if (kk && this._layers[kk]) pins.push({ m: { pos: x.pin, z: x.pin[2], floor: x.floor || 0, abs: true }, hub: x.list ? x.name : '', icon: x.icon || 'plug', text: x.label || x.name, tone: 'off', color: this._wire(k[kk].color), on: true }); });
    }
    if (this._flash && (mode === 'live' || mode === 'aktiv') && this._at === null) { gl(this._flash.room, this._flash.marker, this._flash.tone === 'off' ? 'good' : this._flash.tone, 0.7); }
    if (this._sel && mode !== 'leitungen') { const p = place(this._sel.id); if (p.room || p.marker) glow.push([p.room, p.marker, '#FFFFFF', 0.28]); }

    e.sw.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === this._view)));
    e.cutl.textContent = this._view === 'open' ? 'Wände schneiden' : 'Schnitt durchs Haus';
    if (sc) {
      e.cut.value = String(Math.round(sc.cut[this._view] * 100));
      sc.setDark(this._dark); const sig = JSON.stringify([this._dark, mode, this._view, sc.cut, this._layers, this._cable && this._cable.name, glow.map(([r, m, c, o]) => [r && r.name, m && (m.entity || m.name), c, o]), mode === 'fehler' ? cables.length + (this._fk || '') : 0]);
      if (sig !== this._sig.scene) {
        this._sig.scene = sig; sc.look({ ghost: mode === 'fehler' || mode === 'leitungen', dim: mode === 'aktiv' }); sc.shift({ aktiv: 104, leitungen: 84 }[mode] || 0);
        sc.clear(); sc.guides();
        const seen = new Set();
        for (const [r, m, c, o] of glow) { const key = `${r ? r.name : `${m.pos}`}|${c}`; if (seen.has(key)) continue; seen.add(key); if (r) sc.room(r, c, o); else sc.spot(m, c, o); }
        cables.forEach((c) => sc.cable(...c)); sc.draw();
      }
      this._pinData = pins.filter((p) => p.m && sc.visible(p.m) && (this._view === 'open' || p.on));
      const fl = this._view === 'open' ? this._house.floors.map((f) => `<div class="fl">${esc(f.name)}</div>`).join('') : '';
      const html = fl + this._pinData.map((p) => `<button class="pin${p.on ? ' on' : ''}${p.miss ? ' miss' : ''}${this._sel && p.id && this._sel.id === p.id ? ' pick' : ''}" style="--c:${p.color || this._pal[p.tone]}" ${p.hub ? `data-hub="${esc(p.hub)}"` : p.fk ? `data-fk="${esc(p.fk)}"` : p.id ? `data-id="${esc(p.id)}"` : 'tabindex="-1"'} aria-label="${esc(p.text || p.m.name || '')}">${p.text ? `<b>${esc(p.text)}</b>` : ''}<i>${svg(p.icon)}</i></button>`).join('');
      if (this._put('pins', e.pins, html)) this._pos();
    }
    this._bar(now); this._info();
  }

  _wire(hex) { return this._dark || !/^#[0-9a-f]{6}$/i.test(hex) ? hex : deep(hex); }

  _mid(r) { return r ? { pos: [(r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2], z: 0.9, floor: r.floor } : null; }

  _pos() {
    const sc = this._scene; if (!sc || !sc.w || !this._pinData) return;
    const F = this._house.floors;
    const xy = this._pinData.map(({ m }) => sc.project(sc.at(m.pos[0], m.pos[1], m.abs ? m.z : F[m.floor].z + Number(m.z), m.floor)));
    // Beschriftungen weichen einander und den Symbolen aktiver Pins aus
    const boxes = xy.map(([x, y], i) => [x, y - 38, this._pinData[i].on ? 17 : -999, i]);
    this.$.pins.querySelectorAll('.fl').forEach((el, i) => { const [x, y] = sc.project(sc.at(0, this._house.size[1] * 0.7, F[i].z + (i ? 0.35 : 0.55), i)); el.style.left = `${x}px`; el.style.top = `${y}px`; boxes.push([x, y, el.offsetWidth / 2, -1]); });
    this.$.pins.querySelectorAll('.pin').forEach((el, i) => {
      const { m } = this._pinData[i] || {}; if (!m) return;
      const [x, y] = xy[i]; el.style.left = `${x}px`; el.style.top = `${y}px`;
      const b = el.querySelector('b'); if (!b) return; const w = b.offsetWidth / 2 + 3; let o = 52;
      for (let k = 0; k < 6 && boxes.some((q) => q[3] !== i && Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - (y - o)) < 28); k++) o += 29;
      const dx = Math.max(0, w + 5 - x) || Math.min(0, sc.w - w - 5 - x); // am Rand nicht abschneiden
      b.style.transform = Math.abs(dx) < 2 * w ? `translateX(${dx}px)` : ''; b.style.bottom = `${o}px`; boxes.push([x + dx, y - o, w]);
    });
  }

  _head(items, faults, now) {
    const e = this.$; const by = (t) => items.filter((i) => i.tone === t);
    const alarm = faults.find((f) => f.level >= 4); const ring = by('ring')[0]; const open = by('open'); const mv = by('motion'); const li = by('light'); const run = by('good').filter((i) => i.id && i.marker && i.marker.entity);
    let t = 'Alles ruhig'; let c = 'good'; let ic = 'home';
    const bad = faults.filter((f) => f.level >= 2);
    if (bad.length) { t = faults.length === 1 ? `${bad[0].name} ${bad[0].title}` : `${faults.length} Stellen melden sich`; c = bad.some((f) => f.tone === 'bad') ? 'bad' : 'warn'; ic = 'alert'; }
    const calm = !bad.length;
    if (li.length) { t = li.length === 1 ? `${li[0].name} an` : `${li.length} Lichter an`; c = 'light'; ic = 'bulb'; }
    if (mv.length) { t = `Bewegung: ${mv[0].name}`; c = 'motion'; ic = 'walk'; }
    if (open.length) { t = open.length === 1 ? `${open[0].name} offen` : `${open.length} Türen oder Fenster offen`; c = 'bad'; ic = 'door'; }
    if (ring) { t = 'Es klingelt'; c = 'ring'; ic = 'bell'; }
    if (alarm) { t = `${alarm.title}: ${alarm.name}`; c = 'bad'; ic = 'alert'; }
    const s = []; if (li.length && c !== 'light') s.push(plural(li.length, 'Licht an', 'Lichter an')); if (run.length) s.push(`${run.map((r) => r.name).join(', ')} läuft`); if (ic === 'alert' && !alarm) s.push(faults.map((f) => f.name).join(', ')); else if (faults.length) s.push(plural(faults.length, calm ? 'Hinweis' : 'Stelle meldet sich', calm ? 'Hinweise' : 'Stellen melden sich'));
    e.badge.style.setProperty('--c', `var(--${c})`); this._put('badge', e.badge, svg(ic)); e.ttl.textContent = t; e.sub.textContent = s.join(' · ') || 'Keine Fehler, nichts offen';
    const l = visibleRows(this._rows, { filter: 'haus', limit: 1 })[0]; e.last.hidden = !l;
    if (l) this._put('last', e.last, `<i class="d" style="--c:${this._pal[l.tone]}"></i><div><b>${esc(l.name)}: ${esc(l.text)}</b><span>zuletzt, ${esc(ago(l.at, now))}</span></div>`);
  }

  _nav(items, faults) {
    const sub = { live: items.length ? `${plural(items.length, 'Sache', 'Sachen')} gerade aktiv` : 'Alles ruhig', aktiv: this._actErr ? 'Nicht erreichbar' : 'Live und Rückblick', fehler: faults.length ? plural(faults.length, 'Stelle meldet sich', 'Stellen melden sich') : 'Alles in Ordnung', leitungen: this._house ? Object.values(this._house.cables.kinds).slice(0, 3).map((k) => k.name).join(', ') || 'Keine im Modell' : '' };
    this._put('nav', this.$.nav, Object.entries(MODES).map(([k, v]) => `<button data-m="${k}" aria-pressed="${k === this._mode}"><b>${v}</b><span>${esc(sub[k])}</span></button>`).join(''));
  }

  _row({ tone, color, title, sub, time, data = '', cls = '' }) { return `<button class="row ${cls}" style="--c:${color || `var(--${tone === 'open' ? 'bad' : tone})`}" ${data}><i class="d"></i><div><b>${esc(title)}</b><span>${esc(sub)}</span></div>${time ? `<time>${esc(time)}</time>` : ''}</button>`; }

  _sideLive(items, now) {
    const rows = items.map((i) => this._row({ tone: i.tone, title: i.name, sub: [i.text, i.room && i.room.name].filter(Boolean).join(', '), data: `data-id="${esc(i.id)}"`, cls: this._sel && this._sel.id === i.id ? 'sel' : '' })).join('');
    const last = visibleRows(this._rows, { filter: 'haus', limit: items.length > 5 ? 3 : 5 }).map((r) => this._actRow(r)).join('');
    this._put('side', this.$.side, `<h2>Gerade aktiv</h2><p class="s">Antippen zeigt den Verlauf</p>${rows || '<p class="note">Nichts an, nichts offen, keine Bewegung.</p>'}${last ? `<h2 style="margin-top:18px">Zuletzt passiert</h2><p class="s">Live aus der Aktivität</p>${last}` : ''}`);
  }

  _actRow(r) {
    const fresh = this._flash && r.id === this._flash.id && r.at === this._flash.at;
    return this._row({ tone: r.tone, title: r.name, sub: [r.text, r.count > 1 ? `${r.count}-mal` : '', r.room ? r.room.name : '', r.by].filter(Boolean).join(', '), time: clock(r.at), data: `data-t="${r.at}"${r.id ? ` data-id="${esc(r.id)}"` : ''}`, cls: `${fresh ? 'new' : ''}${this._sel && this._sel.id === r.id && r.id ? ' sel' : ''}` });
  }

  _sideActivity(t) {
    const live = this._at === null; const rows = visibleRows(this._rows, { until: t, filter: this._filter, limit: 40 });
    const chips = [['haus', 'Im Haus'], ['ohne', 'Ohne Ort'], ['alles', 'Alles']].map(([k, v]) => `<button data-f="${k}" aria-pressed="${k === this._filter}">${v}</button>`).join('');
    const none = this._actErr ? `Home Assistant liefert keine Aktivität (${this._actErr}).` : !this._loaded ? 'Die letzten Stunden werden geladen …' : 'Keine Einträge in diesem Zeitraum.';
    const top = this.$.side.scrollTop;
    if (this._put('side', this.$.side, `<h2>${live ? 'Live' : `Bis ${clock(t)} Uhr`}</h2><p class="s">${live ? 'Neue Einträge erscheinen von selbst' : 'Antippen springt zur Uhrzeit'}</p><div class="chips">${chips}</div>${rows.map((r) => this._actRow(r)).join('') || `<p class="note">${esc(none)}</p>`}`)) this.$.side.scrollTop = top;
  }

  _sideFaults(faults, now) {
    const placed = faults.filter((f) => f.placed); const rest = faults.filter((f) => !f.placed); if (this._fk === undefined && placed[0]) this._fk = placed[0].id;
    const one = (f) => { const on = f.id === this._fk; return this._row({ tone: f.tone, title: `${f.name} ${f.title}`, sub: [f.room && f.room.name, ago(f.since, now)].filter(Boolean).join(', '), data: `data-fk="${esc(f.id)}" aria-expanded="${on}"`, cls: on ? 'sel' : '' }) + (on ? `<div class="chain" style="--c:var(--${f.tone})">${f.cause.map((x) => `<p>${esc(x)}</p>`).join('')}<p><b>Tipp:</b> ${esc(f.tip)}</p>${this._hass.states[f.id] ? `<button class="btn q" data-more="${esc(f.id)}">In Home Assistant ansehen</button>` : ''}</div>` : ''); };
    const sys = (this._sys || []).map((x) => this._row({ tone: 'warn', title: String(x.name || '').split('.').slice(0, 3).join('.'), sub: String([].concat(x.message)[0] || '').slice(0, 140), time: x.count > 1 ? `${x.count}×` : '' })).join('');
    this._put('side', this.$.side, `<h2>${placed.length ? plural(placed.length, 'Stelle meldet sich', 'Stellen melden sich') : 'Im Haus ist alles in Ordnung'}</h2><p class="s">${placed.length ? 'Schlimmstes zuerst' : 'Kein Gerät meldet ein Problem'}</p>${placed.map(one).join('')}${rest.length ? `<h2 style="margin-top:18px">Ohne Ort im Haus</h2><p class="s">${plural(rest.length, 'Meldung', 'Meldungen')}</p>${rest.slice(0, 12).map(one).join('')}` : ''}${sys ? `<h2 style="margin-top:18px">Home Assistant selbst</h2><p class="s">Letzte Fehler im Systemprotokoll</p>${sys}` : ''}`);
  }

  _sideCables(k) {
    const hub = this._hub && this._house.cables.hubs.find((x) => x.name === this._hub);
    if (hub) {
      this._put('side', this.$.side, `<h2>${esc(hub.label || hub.name)}</h2><p class="s">${esc(hub.list_title || 'Belegung')}</p><table>${hub.list.map(([n, t]) => `<tr><th>${esc(n)}</th><td>${esc(t)}</td></tr>`).join('')}</table>${hub.note ? `<p class="note">${esc(hub.note)}</p>` : ''}<button class="btn q wide" data-hub="${esc(hub.name)}">Zurück zu den Schichten</button>`);
      return;
    }
    this._put('side', this.$.side, `<h2>Schichten</h2><p class="s">Antippen schaltet ein und aus</p>${Object.entries(k).map(([id, v]) => this._row({ color: this._wire(v.color), title: v.name, sub: v.sub || '', data: `data-l="${esc(id)}" aria-pressed="${this._layers[id]}"`, cls: this._layers[id] ? '' : 'offl' })).join('') || '<p class="note">Das Modell enthält keine Leitungen.</p>'}<p class="note">Leitung im Haus antippen: Der ganze Weg wird hervorgehoben.${this._house.cables.hubs.some((x) => x.list) ? ' Ein Schrank zeigt seine Belegung.' : ''}</p>${this._house.cables.note ? `<p class="note">${esc(this._house.cables.note)}</p>` : ''}`);
  }

  _bar(now) {
    const e = this.$; const on = this._mode === 'aktiv'; e.bar.hidden = !on; if (!on) return;
    const span = this._c.hours * 3600000; const from = now - span; const t = this._at ?? now;
    e.play.textContent = this._playing ? 'Anhalten' : this._at === null ? 'Rückblick' : 'Abspielen'; e.clk.textContent = this._at === null ? 'Live' : clock(t); e.clk.classList.toggle('live', this._at === null);
    e.time.value = String(Math.round((t - from) / span * 1000));
    const key = `${this._rev}|${Math.floor(now / 60000)}`;
    if (this._sig.tk !== key) {
      this._sig.tk = key; const slot = new Map();
      for (const r of this._rows) if (r.placed && !r.calm && !r.minor && !r.settle && r.tone !== 'off') slot.set(Math.round((r.at - from) / span * 240), r.tone);
      e.tk.innerHTML = [...slot].map(([x, tn]) => `<i style="--c:${this._pal[tn]};left:${(x / 2.4).toFixed(1)}%"></i>`).join('');
      e.ax.innerHTML = [0, 1, 2, 3, 4].map((i) => `<span>${i === 4 ? 'jetzt' : clock(from + span * i / 4)}</span>`).join('');
    }
  }

  _info() {
    const e = this.$; let html = '';
    if (this._mode === 'leitungen' && this._cable) {
      const k = this._house.cables.kinds[this._cable.kind]; html = `<div class="top"><div><b>${esc(this._cable.name)}${this._route.target ? ` → ${esc(this._route.target)}` : ''}</b><small>${esc(k ? k.name : '')}${this._route.target ? '' : ', Weg bis zum Schrank nicht im Modell'}</small></div><button class="btn q" data-x>Schließen</button></div>`;
    } else if (this._sel) {
      const { id, strip } = this._sel; const st = this._hass.states[id]; const p = this._placer()(id); const now = Date.now(); let g = '<small>Verlauf wird geladen …</small>';
      if (strip && strip.type === 'none') g = '<small>Für dieses Gerät gibt es keinen Verlauf.</small>';
      if (strip && strip.type === 'bars') g = `<svg class="strip" viewBox="0 0 1000 34" preserveAspectRatio="none">${strip.bars.map((b) => `<rect x="${(b.a * 1000).toFixed(1)}" width="${Math.max(1.5, (b.b - b.a) * 1000).toFixed(1)}" height="34" fill="${b.tone === 'off' ? 'transparent' : this._pal[b.tone]}"><title>${esc(b.text)}</title></rect>`).join('')}</svg>`;
      if (strip && strip.type === 'line') g = `<svg class="strip" viewBox="0 0 1000 34" preserveAspectRatio="none"><polyline fill="none" stroke="${this._pal.good}" stroke-width="2" vector-effect="non-scaling-stroke" points="${strip.points.map(([x, y]) => `${(x * 1000).toFixed(1)},${(31 - y * 28).toFixed(1)}`).join(' ')}"/></svg>`;
      const range = strip && strip.type === 'line' ? `, ${String(strip.lo).replace('.', ',')} bis ${String(strip.hi).replace('.', ',')}` : '';
      html = `<div class="top"><div><b>${esc((p.marker && p.marker.name) || (st && st.attributes.friendly_name) || id)}</b><small>jetzt ${esc(st ? stateText(id, st.state, st, p.marker, this._hass) : 'fehlt in HA')}${esc(range)}</small></div>${st ? `<button class="btn q" data-more="${esc(id)}">Details</button>` : ''}<button class="btn q" data-x>Schließen</button></div>${g}<div class="ax"><span>${clock(now - this._c.hours * 3600000)}</span><span>jetzt</span></div>`;
    }
    e.info.hidden = !html; e.info.classList.toggle('up', this._mode === 'aktiv'); this._put('info', e.info, html);
  }
}

if (!customElements.get('ha-houselive-card')) {
  customElements.define('ha-houselive-card', HaHouseliveCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'ha-houselive-card', name: 'ha-houselive-card', description: 'Das eigene Haus in 3-D: live, mit Aktivität und Rückblick, Fehlersuche und Leitungen.' });
  console.info(`%c ha-houselive-card ${VERSION} `, 'background:#5FD4B1;color:#0F1418;border-radius:3px');
}
