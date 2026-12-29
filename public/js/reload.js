// Ricarica: pezzi mobili delle armi (caricatore, otturatore, coperchio) e gesti della mano sinistra nel tempo.
import * as THREE from 'three';

// Zone [x0, x1, y0, y1, z0, z1, triangoli minimi] che racchiudono per intero i pezzi da staccare dal modello.
const PARTS = [
  { mag: [[-.013, .013, -.07, .055, -.055, .021, 400]], bolt: [[-.015, .015, .038, .0775, -.1615, .0295, 900], [-.009, .009, .0725, .082, -.156, .012, 50]] },
  { mag: [[-.015, .016, -.095, .131, -.23, -.122, 2000], [-.0135, .014, -.1, .126, -.231, -.12, 1]], bolt: [[-.032, .032, .17, .185, -.143, .017, 150]] },
  { mag: [[-.017, .017, -.117, .093, -.234, -.107, 500], [-.0175, .0175, -.12, .08, -.24, -.1075, 1]], bolt: [[-.01, .064, .07, .128, -.276, -.093, 340]] },
  { bolt: [[-.022, .022, .041, .087, -.53, -.347, 200]] },
  { mag: [[-.015, .015, -.018, .084, -.216, -.118, 250]] },
  { mag: [[-.069, .058, -.068, .056, -.196, -.104, 300], [-.062, -.026, .037, .131, -.182, -.118, 50]], lid: [[-.037, .028, .124, .149, -.196, .062, 380], [-.013, .013, .144, .173, -.047, .014, 150]] },
];
const LID = [0, .13, -.19]; // cerniera del coperchio

/** Divide una mesh in corpo e pezzi mobili, seguendo le parti staccate della geometria. */
export function splitGun(id, list) {
  const out = [], v = new THREE.Vector3();
  for (const p of list) {
    const P = p.geo.attributes.position, I = p.geo.index.array, n = P.count, W = new Float32Array(n * 3), par = Int32Array.from({ length: n }, (_, i) => i), seen = new Map();
    const f = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(p.mx).toArray(W, i * 3); const k = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`, q = seen.get(k); q === undefined ? seen.set(k, i) : par[f(i)] = f(q); }
    for (let i = 0; i < I.length; i += 3) { const a = f(I[i]); par[f(I[i + 1])] = a; par[f(I[i + 2])] = f(a); }
    const comp = new Map();
    for (let i = 0; i < I.length; i += 3) { const c = f(I[i]); let q = comp.get(c); if (!q) comp.set(c, q = { t: [], b: [9, -9, 9, -9, 9, -9] }); for (let j = 0; j < 3; j++) { const o = I[i + j]; q.t.push(o); for (let k = 0; k < 3; k++) { q.b[k * 2] = Math.min(q.b[k * 2], W[o * 3 + k]); q.b[k * 2 + 1] = Math.max(q.b[k * 2 + 1], W[o * 3 + k]); } } }
    const g = {}; for (const { t, b } of comp.values()) {
      const name = Object.keys(PARTS[id]).find(k => PARTS[id][k].some(r => b[0] >= r[0] && b[1] <= r[1] && b[2] >= r[2] && b[3] <= r[3] && b[4] >= r[4] && b[5] <= r[5] && t.length / 3 >= r[6])) ?? 'body'; const a = g[name] ??= []; for (const x of t) a.push(x);
    }
    for (const k in g) { const q = new THREE.BufferGeometry(); for (const a in p.geo.attributes) q.setAttribute(a, p.geo.attributes[a]); q.setIndex(g[k]); out.push({ name: k, geo: q, mat: p.mat, mx: p.mx }); }
  }
  return out;
}

/** Fotogrammi chiave [t, valore...] con passaggio morbido. */
function key(u, K) {
  let i = 0; while (i < K.length - 1 && K[i + 1][0] <= u) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)]; let k = b === a ? 0 : Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0]))); k = k * k * (3 - 2 * k);
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
}
//            presa sul caricatore    leva            corsa  scatti (inizio, posizioni dei rumori)
const HOLD = [[0, -.07, -.01], [0, -.085, -.2], [0, -.105, -.2], null, [0, -.015, -.17], [0, -.06, -.15]];
const GRAB = [null, [-.06, .075, -.1], [-.03, .07, -.13], null, null, [-.085, .06, -.12]];
const PULL = [.026, .05, .075, .085, 0, 0];
export const SHELLS = 4;
/** Istanti (frazione della durata) dei rumori: 0 stacca, 1 aggancia, 2 scorrimento. */
export const CLICKS = [[[.08, 0], [.6, 1], [.8, 2]], [[.17, 0], [.63, 1], [.86, 2]], [[.17, 0], [.63, 1], [.79, 2], [.87, 2]], [[.17, 1], [.34, 1], [.51, 1], [.68, 1], [.84, 2], [.91, 2]], [[.17, 0], [.64, 1], [.8, 2]], [[.1, 2], [.22, 0], [.62, 1], [.79, 2]]];

/** Posa a frazione u della ricarica. fore = posto della mano sull'arma. */
export function pose(id, u, fore) {
  const F = fore, H = HOLD[id], r = { hand: F, open: 0, mag: [0, 0, 0], magOn: true, bolt: 0, lid: 0, shell: false, up: Math.min(1, u / .12, (1 - u) / .12) };
  if (id === 3) { // una cartuccia alla volta, poi la pompa
    const L = [0, .035, -.1], D = [-.06, -.3, .02], c = (u - .08) / .17, n = Math.floor(c), k = c - n;
    if (u < .08) r.hand = key(u, [[0, ...F], [.08, ...D]]);
    else if (n < SHELLS) { r.hand = key(k, [[0, ...D], [.42, L[0], L[1] - .035, L[2] + .03], [.62, ...L], [1, ...D]]); r.shell = k < .6; r.open = k > .6 ? .6 : 0; }
    else { r.hand = key(u, [[.76, ...D], [.83, ...F]]); r.bolt = key(u, [[.83, 0], [.875, 1], [.89, 1], [.93, 0]])[0] * PULL[3]; if (u > .83) r.hand = [F[0], F[1], F[2] + r.bolt]; }
    return r;
  }
  if (id === 0) { // il caricatore cade da solo, il carrello resta aperto fino in fondo
    const D = [-.05, -.34, .06], fall = Math.max(0, u - .08) / .16;
    r.magOn = u < .24 || u > .34; r.mag = u < .3 ? [0, -.42 * fall * fall, .02 * fall] : key(u, [[.36, D[0], D[1], D[2]], [.54, 0, -.06, .012], [.6, 0, 0, 0]]);
    r.hand = u < .3 ? key(u, [[0, ...F], [.05, ...F], [.24, ...D]]) : u < .64 ? H.map((v, i) => v + r.mag[i]) : key(u, [[.64, ...H], [.86, ...F]]); r.open = u < .3 ? .7 : 0;
    r.bolt = key(u, [[0, 0], [.04, 1], [.78, 1], [.81, 0]])[0] * PULL[0]; return r;
  }
  const lmg = id === 5, D = [-.09, -.4, .12], G = GRAB[id];
  r.magOn = u < .34 || u > .4;
  r.mag = u < .37 ? key(u, [[.17, 0, 0, 0], [.21, 0, -.04, .01], [.33, ...D]]) : key(u, [[.41, ...D], [.56, -.004, -.05, .012], [.63, 0, 0, 0]]);
  const hold = H.map((v, i) => v + r.mag[i]), T = lmg ? [.16, .14] : [.13, .13];
  if (u < T[0]) { r.hand = lmg ? key(u, [[0, ...F], [.07, ...G], [.11, G[0], G[1] + .06, G[2]], [.16, ...H]]) : key(u, [[0, ...F], [.13, ...H]]); r.open = Math.sin(Math.PI * u / T[0]); }
  else if (u < .66) r.hand = hold;
  else if (G) { r.hand = key(u, [[.66, ...H], [.75, ...G], [.79, ...G], [.85, G[0], G[1], G[2] + PULL[id]], [.89, G[0], G[1], G[2] + PULL[id] * .6], [1, ...F]]); r.open = u > .87 ? .5 : .15; }
  else { r.hand = key(u, [[.66, ...H], [.72, ...H], [.95, ...F]]); r.open = .4; }
  if (!lmg) r.bolt = key(u, [[.79, 0], [.85, 1], [.865, 1], [.885, 0]])[0] * PULL[id];
  else r.lid = key(u, [[.06, 0], [.13, 1], [.7, 1], [.79, 0]])[0] * .95;
  return r;
}
/** Applica la posa ai pezzi del modello (vedi gunModel); null rimette tutto a posto. */
export function applyParts(o, r) {
  const { mag, bolt, lid } = o.part;
  if (mag) { mag.visible = !r || r.magOn; r ? mag.position.fromArray(r.mag) : mag.position.set(0, 0, 0); }
  if (bolt) bolt.position.z = r ? r.bolt : 0;
  if (lid) { lid.position.fromArray(LID); lid.rotation.x = r ? r.lid : 0; }
}
export const lidOffset = LID.map(v => -v);
