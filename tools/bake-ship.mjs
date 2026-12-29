// Precalcola la luce della nave su una griglia di 1 m: node tools/bake-ship.mjs
// Uscita: public/assets/ship.light.bin, due volumi RGBA8 di fila: colore delle lampade (radice) + cielo, direzione prevalente + peso.
import { writeFileSync } from 'node:fs';
import { getMap } from '../shared/map.js';
import { World } from '../shared/sim.js';
import { rand } from '../shared/defs.js';
import { VOL } from '../shared/ship.js';

const map = getMap('nave'), w = new World({ ...map, hx: 400, hz: 400, // i muri invisibili a bordo mappa non fanno ombra
  boxes: map.boxes.filter(b => !b.vis && !b.thin && (b.mat || b.hull)) });
const [X, Y, Z] = VOL.n, [ox, oy, oz] = VOL.o, N = X * Y * Z, idx = (i, j, k) => i + X * (j + Y * k), SUN = [-.62, .44, .6].map(v => v / Math.hypot(.62, .44, .6));
const col = new Float32Array(N * 3), dir = new Float32Array(N * 3), sky = new Float32Array(N), solid = new Uint8Array(N), r = rand(5);
const RAY = 96, dirs = Array.from({ length: RAY }, (_, i) => { const y = 1 - 2 * (i + .5) / RAY, a = i * 2.39996, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
const hits = new Int32Array(N * RAY).fill(-1), lum = (a, i) => a[i * 3] * .3 + a[i * 3 + 1] * .6 + a[i * 3 + 2] * .1;
for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
  const n = idx(i, j, k), x = ox + i + .5, y = oy + j + .5, z = oz + k + .5; if (!w.free(x, y - .05, z, .1, .05)) { solid[n] = 1; continue; }
  for (const [lx, ly, lz, cr, cg, cb] of map.lamps) {
    const dx = lx - x, dy = ly - y, dz = lz - z, d = Math.hypot(dx, dy, dz) || .1; if (d > 16 || !w.sees(x, y, z, lx, ly, lz)) continue;
    const e = Math.max(0, 1 - (d / 16) ** 2) ** 2 / (d * d + .6) * (.45 + .55 * Math.max(0, dy / d)); [cr, cg, cb].forEach((c, q) => { col[n * 3 + q] += c * e; }); const l = (cr * .3 + cg * .6 + cb * .1) * e; dir[n * 3] += dx / d * l; dir[n * 3 + 1] += dy / d * l; dir[n * 3 + 2] += dz / d * l;
  }
  let open = 0; const sun = !w.ray(x, y, z, ...SUN, 200).hit;
  for (let q = 0; q < RAY; q++) { const [dx, dy, dz] = dirs[q], h = w.ray(x, y, z, dx, dy, dz, 70), sea = h.hit && y + dy * h.t < .1; if (!h.hit || h.t >= 69 || sea) { open += sea ? .35 : dy > 0 ? 1 : .35; continue; } const t = Math.max(0, h.t - .3), a = Math.floor(x + dx * t - ox), b = Math.floor(y + dy * t - oy), c = Math.floor(z + dz * t - oz); if (a >= 0 && b >= 0 && c >= 0 && a < X && b < Y && c < Z) hits[n * RAY + q] = idx(a, b, c); }
  sky[n] = open / RAY / .675; if (sun) { sky[n] += .15; solid[n] |= 2; }
}
// rimbalzi: ogni cella raccoglie dalle superfici che vede
let ec = col.slice(), es = sky.slice(); for (let n = 0; n < N; n++) if (solid[n] & 2) { ec[n * 3] += .9; ec[n * 3 + 1] += .72; ec[n * 3 + 2] += .5; }
for (let b = 0; b < 3; b++) {
  const nc = new Float32Array(N * 3), ns = new Float32Array(N);
  for (let n = 0; n < N; n++) { if (solid[n] & 1) continue; for (let q = 0; q < RAY; q++) { const h = hits[n * RAY + q]; if (h < 0) continue; const m = solid[h] & 1 ? n : h; for (let c = 0; c < 3; c++) nc[n * 3 + c] += ec[m * 3 + c] * .5 / RAY; ns[n] += es[m] * .5 / RAY; const l = lum(ec, m) * .5 / RAY; for (let c = 0; c < 3; c++) dir[n * 3 + c] += dirs[q][c] * l; } }
  for (let n = 0; n < N; n++) { sky[n] += ns[n]; for (let c = 0; c < 3; c++) col[n * 3 + c] += nc[n * 3 + c]; } ec = nc; es = ns;
}
// celle murate: prendono dai vicini, cosi' l'interpolazione non scurisce i bordi
for (let p = 0; p < 2; p++) { const S = solid.slice(); for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const n = idx(i, j, k); if (!(S[n] & 1)) continue; let c = 0; const a = [0, 0, 0, 0, 0, 0, 0]; for (const [d, e, f] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) { const u = i + d, v = j + e, t = k + f; if (u < 0 || v < 0 || t < 0 || u >= X || v >= Y || t >= Z) continue; const m = idx(u, v, t); if (S[m] & 1) continue; c++; for (let q = 0; q < 3; q++) { a[q] += col[m * 3 + q]; a[q + 3] += dir[m * 3 + q]; } a[6] += sky[m]; } if (c) { for (let q = 0; q < 3; q++) { col[n * 3 + q] = a[q] / c; dir[n * 3 + q] = a[q + 3] / c; } sky[n] = a[6] / c; solid[n] = 0; } } }
const out = new Uint8Array(N * 8), stat = {};
for (let n = 0; n < N; n++) {
  for (let c = 0; c < 3; c++) out[n * 4 + c] = Math.min(255, Math.sqrt(col[n * 3 + c] / VOL.max) * 255 + r()); out[n * 4 + 3] = Math.min(1, sky[n]) * 255;
  const L = Math.hypot(dir[n * 3], dir[n * 3 + 1], dir[n * 3 + 2]), l = lum(col, n) || 1e-6; for (let c = 0; c < 3; c++) out[(N + n) * 4 + c] = (L ? dir[n * 3 + c] / L : c === 1 ? 1 : 0) * 127 + 128; out[(N + n) * 4 + 3] = Math.min(1, L / l) * 255;
}
writeFileSync(new URL('../public/assets/ship.light.bin', import.meta.url), out);
for (const [t, x, y, z] of [['sala macchine', -35, 3.5, 0], ['stiva 1', -12, 3.5, 0], ['stiva 2', 5, 3.5, 0], ['corridoio', -5, 6.5, 8.5], ['mensa', -31, 9.5, 5], ['corsia coperta', -35, 9.5, 0], ['cabina', -29, 12.5, -5], ['plancia', -30, 15.5, 0], ['officina', 35, 3.5, 0], ['cala', 42, 9.5, 0], ['coperta', 30, 9.5, 0]]) { const n = idx(Math.floor(x - ox), Math.floor(y - oy), Math.floor(z - oz)); console.log(t.padEnd(16), 'luce', lum(col, n).toFixed(2), 'cielo', sky[n].toFixed(2)); }
