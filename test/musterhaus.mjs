// Ausgedachtes Musterhaus für Tests, Vorschaubilder und als Vorlage für eigene Modelle.
import { packHouse } from '../src/logic.js';
const parts = { wall: [[], []], solid: [[], []], glass: [[], []], roof: [[], []] };
const W = 8; const D = 10; const cx = W / 2; const cy = D / 2;
const tri = (g, pts, c) => { parts[g][0].push(...pts.flat()); parts[g][1].push(...c); };
const quad = (g, a, b, c, d, col) => { tri(g, [a, b, c], col); tri(g, [a, c, d], col); };
function box(g, x0, y0, x1, y1, z0, z1, col) {
  const p = (x, y, z) => [x - cx, z, y - cy];
  quad(g, p(x0, y0, z1), p(x0, y1, z1), p(x1, y1, z1), p(x1, y0, z1), col); quad(g, p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), col);
  quad(g, p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), col); quad(g, p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1), p(x1, y1, z0), col);
  quad(g, p(x0, y0, z0), p(x0, y0, z1), p(x1, y0, z1), p(x1, y0, z0), col); quad(g, p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), col);
}
const wall = [222, 224, 226]; const wood = [176, 130, 88]; const T = 0.3;
for (const z of [0, 3]) {
  box('solid', T, T, W - T, D - T, z - 0.02, z, wood);
  // Außenwände mit Fenstern: Brüstung, Sturz und Pfeiler
  const run = (fix, holes, len, hor) => { let a = 0; for (const [h0, h1, sill] of [...holes, [len, len, 0]]) { const w = (p, q, za, zb) => (q > p && zb > za) && (hor ? box('wall', p, fix, q, fix + T, za, zb, wall) : box('wall', fix, p, fix + T, q, za, zb, wall)); w(a, h0, z - 0.3, z + 2.6); if (h1 > h0) { w(h0, h1, z - 0.3, z + sill); w(h0, h1, z + 2.1, z + 2.6); hor ? box('glass', h0, fix + 0.13, h1, fix + 0.17, z + sill, z + 2.1, [160, 190, 205]) : box('glass', fix + 0.13, h0, fix + 0.17, h1, z + sill, z + 2.1, [160, 190, 205]); } a = h1; } };
  run(0, z ? [[1, 2.4, 0.9], [5, 6.4, 0.9]] : [[1, 4, 0.02]], W, true); run(D - T, z ? [[1.2, 2.4, 0.9]] : [[1, 2.2, 0.9], [4.4, 5.4, 0.02]], W, true);
  run(0, [[6.4, 7.6, 1]], D, false); run(W - T, [[2, 3.2, 0.9]], D, false);
  const inner = z ? [[4, T, 4.12, 5], [T, 5, 3, 5.12], [4, 5, W - T, 5.12], [T, 6.4, 5, 6.52], [5, 6.4, 5.12, D - T]] : [[T, 5, 2.6, 5.12], [5.4, 5, W - T, 5.12], [3.6, 6.2, 3.72, D - T], [5.4, 5, 5.52, D - T], [5.4, 7.6, W - T, 7.72]];
  for (const [a, b, c, d] of inner) box('wall', a, b, c, d, z, z + 2.6, wall);
}
box('solid', 0.3, 5.4, 0.9, 8, 0, 0.9, [120, 126, 132]); box('solid', 5.6, 1, 7.2, 1.8, 0, 0.45, [96, 108, 120]);
{ const p = (x, y, z) => [x - cx, z, y - cy]; const r = [92, 74, 70]; const a = p(-0.5, -0.5, 5.6), b = p(W + 0.5, -0.5, 5.6), c = p(W + 0.5, D + 0.5, 5.6), d = p(-0.5, D + 0.5, 5.6), e = p(W / 2, 3, 7.6), f = p(W / 2, D - 3, 7.6); tri('roof', [a, e, b], r); tri('roof', [d, c, f], r); quad('roof', a, d, f, e, r); quad('roof', b, e, f, c, r); }
const b64 = (a) => Buffer.from(a.buffer).toString('base64');
const mesh = Object.fromEntries(Object.entries(parts).map(([k, [p, c]]) => [k, { p: b64(Int16Array.from(p.map((v) => Math.round(v * 1000)))), c: b64(Uint8Array.from(c)) }]));
const room = (name, floor, rect, ...aliases) => ({ name, floor, rect, aliases });
export const house = { version: 1, size: [W, D], center: [cx, cy], gap: 7, floors: [{ name: 'Erdgeschoss', z: 0, clip: [-0.3, 2.65] }, { name: 'Obergeschoss', z: 3, clip: [2.65, 5.6] }],
  rooms: [room('Wohnen', 0, [0.3, 0.3, 7.7, 5], 'Wohnzimmer'), room('Küche', 0, [0.3, 5.12, 3.6, 9.7]), room('Flur', 0, [3.72, 5.12, 5.4, 9.7]), room('Bad', 0, [5.52, 5.12, 7.7, 7.6]), room('Technik', 0, [5.52, 7.72, 7.7, 9.7]), room('Kind A', 1, [0.3, 0.3, 4, 5]), room('Kind B', 1, [4.12, 0.3, 7.7, 5]), room('Schlafen', 1, [0.3, 6.52, 5, 9.7]), room('Bad oben', 1, [5.12, 5.12, 7.7, 9.7])],
  slabs: [[0.3, 0.3, 7.7, 9.7, 2.65, 2.97]], mesh,
  cables: { note: 'Beispielwege.', kinds: { strom: { name: 'Strom', color: '#FFD43B', sub: 'Leitungen und Schalter', r: 0.028 }, netz: { name: 'Netzwerk', color: '#5AD7E0', sub: 'Dosen und WLAN', r: 0.035 } },
    tubes: [{ kind: 'netz', floor: 0, path: [[7, 9.2, 1.2], [7, 9.2, -0.1], [4.5, 7, -0.1]], name: 'Hauptstrang Netzwerk' }, { kind: 'netz', floor: 0, path: [[4.5, 7, -0.1], [2, 0.6, -0.1], [2, 0.4, 0.3]], name: 'Dose 1 Wohnen' }, { path: [[7, 9.2, 1.9], [5.2, 6, 2.95]], kind: 'netz', name: 'Steigstrang' }, { kind: 'netz', floor: 1, path: [[5.2, 6, 2.95], [3.4, 5.8, 2.95], [3.4, 5.8, 5.4]], name: 'Dose 2 WLAN oben' }, { kind: 'strom', floor: 0, path: [[6, 9.6, 1.2], [6, 9.6, -0.1], [2, 5.3, -0.1], [0.5, 5.3, -0.1], [0.5, 5.3, 1]], name: 'Küche Steckdosen' }, { kind: 'strom', floor: 0, path: [[6, 9.6, -0.1], [6.5, 0.6, -0.1], [6.5, 0.4, 0.3]], name: 'Wohnen Steckdose' }, { kind: 'strom', floor: 1, path: [[5.3, 6.6, 3.2], [2, 4.6, 2.95], [2, 0.5, 2.95], [2, 0.4, 3.3]], name: 'Kind A Steckdose' }],
    hubs: [{ name: 'Netzwerkschrank', label: 'Netzwerkschrank', kinds: ['netz'], box: [6.7, 9, 1.1, 7.3, 9.6, 2], pin: [7, 9.2, 1.9], icon: 'wifi', list_title: 'Dosen', list: [['1', 'Wohnen'], ['2', 'WLAN oben']] }, { name: 'Zählerschrank', label: 'Zählerschrank', kinds: ['strom'], box: [5.7, 9.4, 1, 6.3, 9.8, 2], pin: [6, 9.5, 1.9], icon: 'plug', list_title: 'Sicherungen', list: [['1', 'Küche'], ['2', 'Wohnen']] }] } };
if (process.argv[1] && process.argv[1].endsWith('musterhaus.mjs')) { const fs = await import('node:fs'); fs.writeFileSync('examples/musterhaus.svg', packHouse(house)); console.log('examples/musterhaus.svg'); }
