// Das Haus in 3-D. Gezeichnet wird nur, wenn sich etwas ändert, damit das Panel kühl bleibt.
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const bytes = (b64) => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
const CAP = 0x4d5b67;

export class HouseScene {
  constructor(box, house, { pixelRatio = 1.5, side = 0, points = [], onCable, onDraw } = {}) {
    this.side = side; // freier Rand rechts für die Bedienknöpfe
    this.points = points; // Pins, die im Bild sein sollen
    this.box = box; this.house = house; this.onCable = onCable; this.onDraw = onDraw;
    this.mode = 'open'; this.ghost = false; this.dim = false; this.dark = true; this.cut = { open: 0.48, section: 0.46 }; this.lift = 0;
    this.c = [house.size[0] / 2, house.center[1]];
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    r.localClippingEnabled = true; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatio));
    this.r = r; box.prepend(r.domElement);
    this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 1, 200);
    this.oc = new OrbitControls(this.cam, r.domElement);
    this.oc.maxPolarAngle = 1.5; this.oc.minDistance = 8; this.oc.maxDistance = 80;
    this._chg = () => this.draw(); this.oc.addEventListener('change', this._chg);
    this.sky = new T.HemisphereLight(0xdfe9f2, 0x3a4048, 1.9); this.s.add(this.sky);
    const sun = new T.DirectionalLight(0xffffff, 1.7); sun.position.set(-14, 24, 9); this.s.add(sun);
    this.geo = {}; for (const k of Object.keys(house.mesh)) this.geo[k] = this._geometry(house.mesh[k]);
    this.sx = new T.Plane(new T.Vector3(1, 0, 0), 99);
    this.floors = house.floors.map((f) => this._floor(f));
    this._roof(); this._slabs();
    this.dyn = new T.Group(); this.s.add(this.dyn);
    this.cg = new T.CylinderGeometry(1, 1, 1, 7); this.pg = new T.PlaneGeometry(1, 1); this.dg = new T.CircleGeometry(0.9, 28);
    this.mats = new Map(); this.pick = [];
    this._tapWire();
    this.apply();
  }

  _geometry(m) {
    const p = new Int16Array(bytes(m.p)); const c = new Uint8Array(bytes(m.c));
    const P = new Float32Array(p.length); const K = new Float32Array(p.length); const t = new T.Color();
    for (let i = 0; i < p.length; i++) P[i] = p[i] / 1000;
    for (let i = 0; i < c.length / 3; i++) { t.setRGB(c[i * 3] / 255, c[i * 3 + 1] / 255, c[i * 3 + 2] / 255, T.SRGBColorSpace); for (let v = 0; v < 3; v++) t.toArray(K, (i * 3 + v) * 3); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(K, 3)); g.computeVertexNormals();
    return g;
  }

  _floor(f) {
    const g = new T.Group(); const lo = new T.Plane(new T.Vector3(0, 1, 0), 0); const hi = new T.Plane(new T.Vector3(0, -1, 0), 0); const cl = [lo, hi, this.sx]; const mats = [];
    const put = (k, mat, Mesh = T.Mesh, geo = this.geo[k === 'cap' || k === 'edge' ? 'wall' : k]) => { mat.kind = k; mats.push(mat); g.add(new Mesh(geo, mat)); };
    for (const k of ['wall', 'solid', 'glass']) if (this.geo[k]) {
      const a = k === 'glass';
      put(k, new T.MeshLambertMaterial({ vertexColors: true, clippingPlanes: cl, transparent: a, opacity: a ? 0.25 : 1, depthWrite: !a, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    }
    put('cap', new T.MeshBasicMaterial({ color: CAP, side: T.BackSide, clippingPlanes: cl }));
    this.edges = this.edges || new T.EdgesGeometry(this.geo.wall, 30);
    put('edge', new T.LineBasicMaterial({ color: 0x7d8d9a, transparent: true, opacity: 0.18, clippingPlanes: cl }), T.LineSegments, this.edges);
    this.s.add(g);
    return { f, g, lo, hi, mats };
  }

  _roof() {
    this.top = new T.Group(); this.s.add(this.top);
    if (!this.geo.roof) return;
    this.top.add(new T.Mesh(this.geo.roof, new T.MeshLambertMaterial({ vertexColors: true, clippingPlanes: [this.sx] })), new T.Mesh(this.geo.roof, new T.MeshBasicMaterial({ color: 0x2c3843, side: T.BackSide, clippingPlanes: [this.sx] })));
  }

  _slabs() {
    for (const [a, b, c, d, z0, z1] of this.house.slabs) for (const front of [true, false]) {
      const mat = front ? new T.MeshLambertMaterial({ color: 0xaab2b8, clippingPlanes: [this.sx] }) : new T.MeshBasicMaterial({ color: CAP, side: T.BackSide, clippingPlanes: [this.sx] });
      const m = new T.Mesh(new T.BoxGeometry(c - a, z1 - z0, d - b), mat);
      m.position.set((a + c) / 2 - this.c[0], (z0 + z1) / 2, (b + d) / 2 - this.c[1]); this.top.add(m);
    }
  }

  level(floor) { return this.mode === 'open' ? floor * this.house.gap : 0; }

  // Plan (x von links, y von hinten, z Höhe) -> 3-D
  at(x, y, z, floor) {
    const f = floor ?? (this.house.floors.length > 1 && z > this.house.floors[1].z - 0.2 ? 1 : 0);
    return new T.Vector3(x - this.c[0], z + this.level(f), y - this.c[1]);
  }

  setMode(mode) { this.mode = mode; this.apply(); this.home(); }
  setCut(v) { this.cut[this.mode] = v; this.apply(); this.draw(); }

  look({ ghost, dim }) { if (ghost === this.ghost && dim === this.dim) return; this.ghost = ghost; this.dim = dim; this.apply(); }

  setDark(dark) { if (dark === this.dark) return; this.dark = dark; this.sky.intensity = dark ? 1.9 : 2.7; this.apply(); this.draw(); }

  apply() {
    const open = this.mode === 'open'; const { ghost, dim } = this; const h = 0.25 + this.cut.open * 2.5; const w = this.house.size[0];
    const x = (this.cut.section * (w + 0.4) - 0.2) - this.c[0];
    this.cutX = open ? -99 : x; this.sx.constant = open ? 99 : -x;
    this.floors.forEach((o, i) => {
      const y = this.level(i); o.g.position.y = y;
      o.lo.constant = -(o.f.clip[0] + y); o.hi.constant = (open ? Math.min(o.f.clip[1], o.f.z + h) : o.f.clip[1]) + y;
      for (const m of o.mats) {
        if (m.kind === 'wall' || m.kind === 'solid') { m.transparent = ghost; m.opacity = ghost ? (m.kind === 'wall' ? (this.dark ? 0.2 : 0.16) : 0.1) : 1; m.depthWrite = !ghost; m.color.set(ghost ? (this.dark ? 0xaebbc6 : 0x8b9bab) : dim ? (this.dark ? 0x8a949c : 0xd9dee2) : 0xffffff); }
        if (m.kind === 'cap') { m.transparent = ghost; m.opacity = ghost ? (this.dark ? 0.35 : 0.28) : 1; m.depthWrite = !ghost; }
        if (m.kind === 'edge') { m.opacity = ghost ? 0.45 : 0.18; m.color.set(this.dark ? 0x7d8d9a : 0x4a5966); }
        m.needsUpdate = true;
      }
    });
    this.top.visible = !open;
    this.top.children.forEach(({ material: m }) => { m.transparent = ghost; m.opacity = ghost ? 0.25 : 1; m.depthWrite = !ghost; m.needsUpdate = true; });
  }

  _mat(color, opacity, flat) {
    const k = `${color}|${opacity}|${flat}`;
    if (!this.mats.has(k)) this.mats.set(k, new T.MeshBasicMaterial({ color, transparent: opacity < 1 || flat, opacity, depthWrite: !flat, clippingPlanes: [this.sx] }));
    return this.mats.get(k);
  }

  clear() { this.dyn.clear(); this.pick = []; }

  room(r, color, opacity) {
    const [a, b, c, d] = r.rect; const m = new T.Mesh(this.pg, this._mat(color, opacity, true));
    m.rotation.x = -Math.PI / 2; m.scale.set(c - a, d - b, 1); m.position.copy(this.at((a + c) / 2, (b + d) / 2, this.house.floors[r.floor].z + 0.05, r.floor)); m.renderOrder = 2; this.dyn.add(m);
  }

  spot(m, color, opacity) {
    const o = new T.Mesh(this.dg, this._mat(color, opacity, true)); o.rotation.x = -Math.PI / 2;
    o.position.copy(this.at(m.pos[0], m.pos[1], this.house.floors[m.floor].z + 0.06, m.floor)); o.renderOrder = 2; this.dyn.add(o);
  }

  _stick(a, b, r, mat, order = 3) {
    const l = a.distanceTo(b); if (l < 0.005) return null;
    const m = new T.Mesh(this.cg, mat); m.scale.set(r, l, r); m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.renderOrder = order; this.dyn.add(m); return m;
  }

  guides() {
    if (this.mode !== 'open' || this.floors.length < 2) return;
    const [w, d] = this.house.size; const h = 0.25 + this.cut.open * 2.5;
    for (const [x, y] of [[0, 0], [w, 0], [0, d], [w, d]]) this._stick(this.at(x, y, h, 0), this.at(x, y, this.floors[1].f.clip[0], 1), 0.012, this._mat('#5b6b78', 0.6, false), 0);
  }

  cable(t, color, r, opacity = 1) {
    for (let i = 1; i < t.path.length; i++) {
      const m = this._stick(this.at(...t.path[i - 1], t.floor), this.at(...t.path[i], t.floor), r, this._mat(color, opacity, false));
      if (m) { m.userData = t; this.pick.push(m); }
    }
  }

  visible(m) { return this.mode === 'open' || m.pos[0] - this.c[0] > this.cutX - 0.1; }

  project(v) { const p = v.clone().project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h]; }

  // Blick aufs ganze Haus, so nah wie möglich. Oben bleibt Platz für die Knöpfe.
  home() {
    if (!this.w) return;
    const open = this.mode === 'open'; const F = this.house.floors; const [w, d] = this.house.size; const pts = [];
    F.forEach((f, i) => { const hi = open ? Math.min(f.clip[1], f.z + 0.25 + this.cut.open * 2.5) + 0.5 : f.clip[1] + (i === F.length - 1 ? 1.4 : 0); for (const x of [0, w]) for (const y of [0, d]) for (const z of [f.clip[0], hi]) pts.push(this.at(x, y, z, i)); });
    if (open) this.points.forEach((m) => F[m.floor] && pts.push(this.at(m.pos[0], m.pos[1], F[m.floor].z + Number(m.z), m.floor)));
    const el = open ? 0.72 : 0.12; const az = open ? 0.2 : 0; const dir = new T.Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const mid = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3()); const tgt = this.oc.target.copy(mid);
    this.cam.clearViewOffset(); const top = 1 - 2 * 74 / this.h; const bot = -1 + 2 * 16 / this.h; const wide = 0.95 - this.side / this.w; const half = Math.tan(this.cam.fov * Math.PI / 360);
    let dist = 40;
    for (let k = 0; k < 8; k++) {
      this.cam.position.copy(tgt).addScaledVector(dir, dist); this.cam.lookAt(tgt); this.cam.updateMatrixWorld();
      const q = pts.map((p) => p.clone().project(this.cam)); const ys = q.map((p) => p.y); const lo = Math.min(...ys); const hi = Math.max(...ys);
      const need = Math.max((hi - lo) / (top - bot), Math.max(...q.map((p) => Math.abs(p.x))) / wide);
      tgt.y += ((lo + hi) / 2 / need - (top + bot) / 2) * half * dist * need / Math.cos(el); dist *= need;
    }
    this.oc.maxDistance = Math.max(80, dist * 1.5); this.cam.position.copy(tgt).addScaledVector(dir, dist);
    this.oc.update(); this.draw();
  }

  size(keep = true) {
    const w = this.box.clientWidth; const h = this.box.clientHeight; if (!w || !h || (w === this.w && h === this.h)) return;
    const first = !this.w; this.w = w; this.h = h; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (first || !keep) this.home(); else this.draw();
  }

  // Platz am unteren Rand (Pixel) für Leiste oder Kasten: Das Haus rückt darüber
  shift(px) { this.lift = px; }

  // Bedienknöpfe: ein Schritt der Größe s (1 = eine Sekunde gedrückt halten). Schieben bewegt das Haus in Pfeilrichtung.
  nav(what, s) {
    const c = this.cam; const t = this.oc.target; const v = c.position.clone().sub(t); const d = v.length();
    if (what === 'in' || what === 'out') v.setLength(Math.min(this.oc.maxDistance, Math.max(this.oc.minDistance, d * Math.exp(what === 'in' ? -s : s))));
    else if (what === 'left' || what === 'right') v.applyAxisAngle(new T.Vector3(0, 1, 0), (what === 'left' ? 1 : -1) * s * 1.1);
    else {
      const [x, y] = { w: [-1, 0], e: [1, 0], n: [0, 1], s: [0, -1] }[what]; const q = d * s * 0.32; const b = this.house.size;
      t.addScaledVector(new T.Vector3().setFromMatrixColumn(c.matrixWorld, 0), -x * q).addScaledVector(new T.Vector3().setFromMatrixColumn(c.matrixWorld, 1), -y * q);
      const m = Math.max(...b) * 0.7; const top = this.level(this.floors.length - 1) + 8;
      t.set(Math.min(m, Math.max(-m, t.x)), Math.min(top, Math.max(-2, t.y)), Math.min(m, Math.max(-m, t.z)));
    }
    c.position.copy(t).add(v); this.oc.update(); c.updateMatrixWorld(); this.draw();
  }

  draw() {
    if (this._q || this._dead) return;
    this._q = requestAnimationFrame(() => {
      this._q = 0; if (this._dead || !this.w) return;
      const k = this.h / Math.max(1, this.h - this.lift);
      if (this.lift || this.side) this.cam.setViewOffset(this.w, this.h, this.w * (1 - k) / 2 + (this.side || 0) / 2, 0, this.w * k, this.h * k); else this.cam.clearViewOffset();
      this.r.render(this.s, this.cam); this.frames = (this.frames || 0) + 1; if (this.onDraw) this.onDraw();
    });
  }

  _tapWire() {
    const cv = this.r.domElement; let dn = null;
    cv.addEventListener('pointerdown', (e) => { dn = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', (e) => {
      if (!dn || !this.pick.length || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 6) return;
      const b = cv.getBoundingClientRect(); const ray = new T.Raycaster(); let hit = null;
      for (let o = 0; o <= 16 && !hit; o += 4) for (let a = 0; a < (o ? 8 : 1) && !hit; a++) {
        ray.setFromCamera(new T.Vector2((e.clientX + o * Math.cos(a * 0.785) - b.left) / b.width * 2 - 1, 1 - (e.clientY + o * Math.sin(a * 0.785) - b.top) / b.height * 2), this.cam);
        hit = ray.intersectObjects(this.pick, false)[0] || null;
      }
      if (this.onCable) this.onCable(hit ? hit.object.userData : null);
    });
  }

  dispose() {
    this._dead = true; cancelAnimationFrame(this._q); this.oc.dispose();
    this.s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove();
  }
}
