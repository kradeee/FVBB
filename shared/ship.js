// Mercantile «Aurelia»: 112 m, sei livelli percorribili. x lungo la nave (prua a +x), y=0 pelo dell'acqua.
// Pareti sulle linee intere della griglia e porte centrate sulle celle: cosi' navigazione e luce precalcolata tornano.
export const LEVELS = [2, 5, 8, 11, 14], [L0, L1, L2, L3, L4] = LEVELS, L5 = 17;
/** Semilarghezza del ponte a una data x. */
export const beam = x => x >= 56 ? 0 : x > 34 ? 11 * (1 - Math.pow((x - 34) / 22, 2.2)) : x < -50 ? 11 * (1 - .3 * Math.pow((-50 - x) / 6, 3)) : 11;
/** Semilarghezza dello scafo alla quota y: verso il basso la prua si stringe. */
export const hull = (x, y) => x > 34 ? beam(34 + (x - 34) * (1 + .14 * Math.max(0, 1 - y / 8))) : beam(x);
const WHITE = '#d9d6c8', CREAM = '#cfcab6', DADO = '#5f7a72', GREY = '#8e9490', DECK = '#5d6f62', RED = '#8a4433', STEEL = '#6f757a', YEL = '#c79a2e', FLOOR = '#77736a';
const RUST = '#b86244', TEAL = '#4a8a8c', OCHRE = '#c08a2d', NAVY = '#56718e', OLIVE = '#66683f', SAND = '#cfc3a5', P = Math.PI / 2;

export function nave(Builder) {
  const m = new Builder('Mercantile Aurelia', 64, 32, 57), fl = m.floors = [], lamps = m.lamps = [];
  m.levels = LEVELS; m.ship = true; m.model = null;
  const push = (x0, x1, y0, y1, z0, z1, mat, col, o) => { const b = { x0, x1, y0, y1, z0, z1, mat, col, ...o }; m.boxes.push(b); return b; };
  const vis = (x0, x1, y0, y1, z0, z1, col, mat = 'plate') => push(x0, x1, y0, y1, z0, z1, mat, col, { vis: 1 });
  m.gy = (x, z, y = 12) => { let t = 0; for (const b of fl) if (x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1 && b.y1 > t && b.y1 <= y + .05) t = b.y1; return t; };
  m.walk = () => false;

  /** Solaio con fori: scomposto in strisce lungo x. */
  const slab = (y, x0, x1, z0, z1, holes = [], mat = 'grid', col = FLOOR) => {
    const hs = holes.filter(h => h[0] < x1 && h[1] > x0 && h[2] < z1 && h[3] > z0), X = [...new Set([x0, x1, ...hs.flatMap(h => [h[0], h[1]])])].filter(v => v >= x0 && v <= x1).sort((a, b) => a - b);
    for (let i = 0; i + 1 < X.length; i++) {
      const a = X[i], b = X[i + 1], cut = hs.filter(h => h[0] < b && h[1] > a).sort((p, q) => p[2] - q[2]); let z = z0;
      for (const h of [...cut, [0, 0, z1, z1]]) { if (h[2] > z) fl.push(push(a, b, y - .2, y, z, Math.min(z1, h[2]), mat, col)); z = Math.max(z, h[3]); }
    }
  };
  /** Paratia sul livello y; ops = porte e finestre. */
  const wall = (ax, fix, a0, a1, y, ops = [], { h = 2.8, th = .2, col = CREAM, dado = DADO } = {}) => {
    const n = m.boxes.length; m.wall(ax, fix, a0, a1, y, h, th, ops.map(o => o.slice(0, 4)), 'plate', col); for (let i = n; i < m.boxes.length; i++) m.boxes[i].dado = dado && [y + 1.05, dado];
    for (const [c, w, lo, hi, leaf] of ops) m.decor.push({ t: 'frame', ax, fix, c, w, y: y + lo, h: hi - lo, th, leaf: leaf ?? 0, x: ax ? fix : c, z: ax ? c : fix });
  };
  const D = (c, leaf = 1) => [c, 1.3, 0, 2.2, leaf], G = c => [c, 2, 0, 2.3, 0], F = (c, w = 1.2) => [c, w, 1.1, 1.95];
  /** Ringhiera: ferma le persone, non i proiettili. */
  const rail = (x0, z0, x1, z1, y) => { const t = .04; push(Math.min(x0, x1) - t, Math.max(x0, x1) + t, y, y + 1.02, Math.min(z0, z1) - t, Math.max(z0, z1) + t, null, null, { thin: 1 }); m.decor.push({ t: 'rail', x0, z0, x1, z1, y, x: (x0 + x1) / 2, z: (z0 + z1) / 2 }); };
  /** Scala di 10 gradini lunga 4 m; `up` e' il verso in cui sale. ax 0 lungo x, 1 lungo z. */
  const stair = (ax, a0, b0, y, up, w = 2) => {
    for (let i = 0; i < 10; i++) { const k = up > 0 ? i : 9 - i, a = a0 + i * .4, t = y + (k + 1) * .3, r = ax ? [b0, b0 + w, a, a + .4] : [a, a + .4, b0, b0 + w]; if (k < 9) push(r[0], r[1], t - .06, t, r[2], r[3], 'grid', '#8a857a', { step: 1 }); else push(r[0], r[1], t - .2, t, r[2], r[3], 'grid', '#8a857a', { step: 1 }); }
    m.decor.push({ t: 'stringer', ax, a0, b0, y, up, w, x: ax ? b0 : a0, z: ax ? a0 : b0 });
  };
  /** Ringhiere attorno al foro di una scala, aperte in cima. */
  const guard = (ax, a0, b0, y, up, w = 2, sides = 3) => { const a1 = a0 + 4, e = up > 0 ? a0 : a1; if (ax) { if (sides & 1) rail(b0, a0, b0, a1, y); if (sides & 2) rail(b0 + w, a0, b0 + w, a1, y); rail(b0, e, b0 + w, e, y); } else { if (sides & 1) rail(a0, b0, a1, b0, y); if (sides & 2) rail(a0, b0 + w, a1, b0 + w, y); rail(e, b0, e, b0 + w, y); } };
  const lamp = (x, z, y, k = 1, c = [1, .82, .58]) => { lamps.push([x, y - .25, z, ...c.map(v => v * k)]); m.decor.push({ t: 'lampada', x, y, z, c }); };
  const put = (n, x, z, y, a = 0, o = {}) => m.prop(n, x, z, { y, a, ...o });
  const crate = (x, z, t, y) => m.crate(x, z, t, y), pal = (x, z, y, n = 3) => { const g = m.gy; m.gy = () => y; m.crates(x, z, n); m.gy = g; };
  const cont = (x, z, len, ax, y, col, open = 0) => { const n = m.boxes.length; m.cont(x, z, len, ax, y, col, open); for (let i = n; i < m.boxes.length; i++) if (m.boxes[i].y1 - y < .1) fl.push(m.boxes[i]); };
  const tube = (x0, y0, z0, x1, y1, z1, r, col = '#8d9190') => m.decor.push({ t: 'tubo', a: [x0, y0, z0], b: [x1, y1, z1], r, col, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });

  // ---------------------------------------------------------------- scafo: ponti
  const upA = [-43, -39, 1, 3], upB = [-43, -39, 3, 5]; // le due rampe del vano scale
  slab(L0, -46, 30, -10, 10); slab(L0, 30, 40, -9, 9);
  // livello 1: ballatoi della sala macchine, corridoi laterali, alloggi di prua
  const eP = [-38, -34, -10, -8], eS = [-30, -26, 8, 10], h1 = [-20, -16, 8, 10], h2 = [22, 26, -10, -8], f0 = [32, 36, 5, 7];
  slab(L1, -46, -24, -10, 10, [eP, eS, [-43, -36, -7, -1], [-36, -28, -7, 7], [-26, -24, -7, 7], [-43, -36, 7, 7]]);
  for (const s of [-1, 1]) slab(L1, -24, 30, s < 0 ? -10 : 7, s < 0 ? -7 : 10, [h1, h2]);
  slab(L1, 30, 40, -9, 9, [f0]);
  // coperta: i fori sono boccaporti, tambucci e scale
  const cS = [2, 6, 8, 10], cP = [2, 6, -10, -8], f1 = [35, 39, -7, -5], holes = [upA, [-18, 0, -6, 6], [8, 26, -6, 6], cS, cP, f1];
  slab(L2, -50, 34, -11, 11, holes, 'plate', DECK);
  for (let x = -56; x < 55; x++) if (x < -50 || x >= 34) { const w = Math.min(beam(x), beam(x + 1)); if (w > .6) slab(L2, x, x + 1, -w, w, holes, 'plate', DECK); }
  // murata: dentro il bordo curvo, a gradini di un metro
  for (let x = -56, p = 0; x < 55; x++) {
    const w = Math.min(beam(x), beam(x + 1)), y = x >= 34 ? L3 : L2, q = Math.min(p || w, w), t = Math.max(p || w, w);
    for (const s of [-1, 1]) { push(x, x + 1, y - .2, y + 1.12, Math.min(s * (w - .12), s * (w + .3)), Math.max(s * (w - .12), s * (w + .3)), null); if (t - q > .02) push(x - .06, x + .06, y, y + 1.12, Math.min(s * q, s * t), Math.max(s * q, s * t), null); } p = w;
  }
  push(-56.2, -56, L2 - .2, L2 + 1.12, -8, 8, null); push(54.8, 55.4, L3, L3 + 1.12, -2, 2, null);
  for (let x = -56; x < 56; x++) for (const s of [-1, 1]) { const w = Math.max(.3, hull(x + .5, 4)); push(x, x + 1, 0, L2 - .2, Math.min(s * w, s * (w - .15)), Math.max(s * w, s * (w - .15)), null, null, { hull: 1 }); }

  // ---------------------------------------------------------------- paratie sotto coperta
  const HC = '#9a9c92', o = { h: 5.8, col: HC, dado: '#7a4a3a' };
  for (const s of [-1, 1]) { wall(0, s * 10, -46, 30, L0, [], o); wall(0, s * 9, 30, 40, L0, [], o); wall(1, 30, s < 0 ? -10 : 9, s < 0 ? -9 : 10, L0, [], o); }
  wall(1, -46, -10, 10, L0, [], o); wall(1, 40, -9, 9, L0, [], o);
  const cross = (x, lo, hi) => { wall(1, x, -10, 10, L0, lo, { h: 2.8, col: HC, dado: '#7a4a3a' }); wall(1, x, -10, 10, L1 - .2, hi.map(([c, w, a, b, l]) => [c, w, a ? a : .2, b + .2, l]), { h: 3, col: HC, dado: null }); };
  cross(-24, [G(-5), D(4.5)], [D(-8.5, 0), D(8.5, 0)]); cross(1, [G(4), D(-7.5)], [G(-8.5 + .5), G(8)]); cross(30, [G(-4), D(4.5)], [D(-7.5, 0), D(7.5, 0)]);
  // corridoi laterali: tratti chiusi e affacci sulle stive
  for (const s of [-1, 1]) {
    const z = s * 7; for (const [a, b, open] of [[-24, -20, 0], [-20, -14, 1], [-14, -10, 0], [-10, -4, 1], [-4, 7, 0], [7, 13, 1], [13, 17, 0], [17, 23, 1], [23, 30, 0]]) open ? rail(a, z, b, z, L1) : wall(0, z, a, b, L1);
    for (let x = -20; x < 30; x += 6) if (x < -1 || x > 3) push(x - .12, x + .12, L0, L1 - .2, z - .12, z + .12, 'plate', YEL);
    rail(-46 + 3, z, -36 + (s > 0 ? 0 : 0), z, L1); rail(-36, z, -28, z, L1); rail(-26, z, -24, z, L1);
    tube(-24, 7.5, s * 9.7, 30, 7.5, s * 9.7, .09); tube(-24, 7.28, s * 9.72, 30, 7.28, s * 9.72, .05, '#a3502f'); tube(-46, 7.5, s * 9.7, -24, 7.5, s * 9.7, .13);
  }
  rail(-43, -7, -43, -1, L1); rail(-43, -1, -36, -1, L1); rail(-36, -1, -36, 7, L1); rail(-28, -7, -28, 7, L1); rail(-26, -7, -26, 7, L1);
  for (let x = -44; x < 40; x += 2) { // ossature e bagli
    if (Math.abs(x + 24) > .5 && x !== 30) for (const s of [-1, 1]) { const w = x > 30 ? 9 : 10; vis(x - .05, x + .05, L0, L1 - .2, Math.min(s * (w - .1), s * (w - .28)), Math.max(s * (w - .1), s * (w - .28)), HC); vis(x - .05, x + .05, L1, L2 - .2, Math.min(s * (w - .1), s * (w - .28)), Math.max(s * (w - .1), s * (w - .28)), HC); }
    if (x > -18 && x < 0 || x > 8 && x < 26) { for (const s of [-1, 1]) vis(x - .06, x + .06, L2 - .42, L2 - .2, s < 0 ? -9.9 : 6, s < 0 ? -6 : 9.9, HC); } else if (x < 34 && !(x > -44 && x < -38)) vis(x - .06, x + .06, L2 - .45, L2 - .2, -9, x > 34 ? 5 : 7.9, HC);
  }
  stair(0, -38, -10, L0, -1); guard(0, -38, -10, L1, -1, 2, 2); stair(0, -30, 8, L0, 1); guard(0, -30, 8, L1, 1, 2, 1);
  stair(0, -20, 8, L0, -1); guard(0, -20, 8, L1, -1, 2, 1); stair(0, 22, -10, L0, 1); guard(0, 22, -10, L1, 1, 2, 2);
  stair(0, 32, 5, L0, 1); guard(0, 32, 5, L1, 1); stair(0, 35, -7, L1, 1); guard(0, 35, -7, L2, 1);
  stair(0, 2, 8, L1, -1); guard(0, 2, 8, L2, -1); stair(0, 2, -10, L1, 1); guard(0, 2, -10, L2, 1);
  stair(0, -43, 1, L1, -1);

  // ---------------------------------------------------------------- boccaporti
  for (const [a, b, c, d] of [[-18, 0, -18, -9], [8, 26, 14, 26]]) {
    for (const s of [-1, 1]) push(a, b, L2, L2 + 1, s * 6 - .12, s * 6 + .12, 'plate', RED); for (const x of [a, b]) push(x - .12, x + .12, L2, L2 + 1, -6, 6, 'plate', RED);
    fl.push(push(c, d, L2 + 1, L2 + 1.2, -6, 6, 'plate', RED)); for (let x = c + 1.5; x < d; x += 3) vis(x - .08, x + .08, L2 + 1.2, L2 + 1.24, -6, 6, '#6d382b');
    push(c === a ? d - .1 : c, c === a ? d : c + .1, L2 + .7, L2 + 1, -6, 6, 'plate', YEL);
  }
  const steps = (x, z, s) => { for (let i = 0; i < 3; i++) push(Math.min(x, x + s * (1.5 - i * .5)), Math.max(x, x + s * (1.5 - i * .5)), L2, L2 + (i + 1) * .3, z - 1, z + 1, 'plate', YEL, { step: 1 }); };
  steps(-18, 0, -1); steps(26, 0, 1); for (const [x, s] of [[-14, 1], [20, -1]]) for (let i = 0; i < 3; i++) { const d = 1.5 - i * .5; push(x - 1, x + 1, L2, L2 + (i + 1) * .3, s > 0 ? 6 : -6 - d, s > 0 ? 6 + d : -6, 'plate', YEL, { step: 1 }); }

  // ---------------------------------------------------------------- casa di poppa
  const ex = { col: WHITE, dado: null }, W4 = (a, b) => { const r = []; for (let c = a; c <= b; c += 3) r.push(F(c)); return r; };
  // coperta: mensa, cucina, infermeria, bagni
  wall(0, 8, -44, -26, L2, [D(-40.5), D(-33.5), F(-36), F(-30.5), F(-28)], ex); wall(0, -8, -44, -26, L2, [D(-42.5), F(-40), D(-29.5), F(-27.3, .8), F(-35)], ex);
  wall(1, -26, -8, 8, L2, [D(.5), F(4), F(6.2), F(-4)], ex); wall(1, -44, -8, 8, L2, [D(-.5), F(-5)], ex);
  wall(0, 1, -44, -26, L2, [D(-37.5, 0), D(-31.5)]); wall(0, -1, -44, -26, L2, [D(-39.5), D(-34.5), D(-28.5)]);
  wall(1, -37, 1, 8, L2, []); wall(0, 5, -44, -37, L2, [D(-37.5, 0)]); wall(1, -38, -8, -1, L2, []); wall(1, -32, -8, -1, L2, []);
  stair(0, -43, 3, L2, 1); guard(0, -43, 1, L2, -1, 2, 2);
  // primo piano: cabine
  slab(L3, -44, -26, -8, 8, [upB], 'floor', '#8d8674'); slab(L3, -47, -44, -8, 11, [], 'plate', DECK); slab(L3, -44, -41, 8, 11, [], 'plate', DECK);
  wall(0, 8, -44, -26, L3, [D(-42.5), F(-39), F(-34.5), F(-29)], ex); wall(0, -8, -44, -26, L3, W4(-41, -29), ex);
  wall(1, -26, -8, 8, L3, [F(-4.5), F(.5), F(4.5)], ex); wall(1, -44, -8, 8, L3, [D(-.5), F(-5)], ex);
  wall(0, 1, -44, -26, L3, [D(-37.5, 0), D(-34.5), D(-29.5)]); wall(0, -1, -44, -26, L3, [D(-41.5), D(-34.5), D(-29.5)]); wall(1, -37, 1, 8, L3, []); wall(0, 5, -44, -37, L3, [D(-37.5, 0)]);
  wall(1, -32, 1, 8, L3, [D(5.5, 0)]); wall(1, -38, -8, -1, L3, [D(-6.5, 0)]); wall(1, -32, -8, -1, L3, [D(-5.5, 0)]);
  guard(0, -43, 3, L3, 1, 2, 3); stair(0, -43, 1, L3, -1);
  // plancia
  slab(L4, -44, -26, -8, 8, [upA], 'plate', DECK); slab(L4, -47, -44, 0, 2, [], 'plate', DECK); for (const s of [-1, 1]) slab(L4, -31, -27, s < 0 ? -11 : 8, s < 0 ? -8 : 11, [], 'plate', DECK);
  guard(0, -43, 1, L4, -1, 2, 3); slab(L5, -38.4, -25.4, -8.4, 8.4, [], 'plate', '#a8a79c');
  wall(1, -38, -8, 8, L4, [D(.5), F(-5), F(5)], ex); wall(1, -26, -8, 8, L4, [-6.4, -3.8, -1.2, 1.4, 4, 6.5].map(c => [c, 2.2, 1, 2.15]), ex);
  for (const s of [-1, 1]) wall(0, s * 8, -38, -26, L4, [F(-36), D(-29.5, 0), [-27.3, 1.8, 1, 2.15], [-32, 2.2, 1, 2.15]], ex);
  wall(1, -34, -8, 8, L4, [D(.5, 0), D(-5.5), D(5.5)]); wall(0, -1, -38, -34, L4, [D(-35.5)]); wall(0, 2, -38, -34, L4, [D(-35.5)]);
  // ringhiere esterne e scala di poppavia
  rail(-47, -8, -47, 11, L3); rail(-47, -8, -44, -8, L3); rail(-47, 11, -41, 11, L3); rail(-41, 8, -41, 9, L3); stair(0, -41, 9, L2, -1);
  stair(1, 2, -47, L3, -1); rail(-47, 0, -47, 2, L4); rail(-47, 0, -44, 0, L4); rail(-45, 2, -44, 2, L4);
  rail(-44, -8, -44, 0, L4); rail(-44, 2, -44, 8, L4); rail(-44, -8, -38, -8, L4); rail(-44, 8, -38, 8, L4);
  for (const s of [-1, 1]) { rail(-31, s * 8, -31, s * 11, L4); rail(-27, s * 8, -27, s * 11, L4); rail(-31, s * 11, -27, s * 11, L4); for (const x of [-30.8, -27.2]) push(x - .08, x + .08, L2, L4 - .2, s * 10.8 - .08, s * 10.8 + .08, 'plate', WHITE); }
  for (const [x, z] of [[-46.8, -7.8], [-46.8, 10.8], [-41.2, 10.8]]) push(x - .08, x + .08, L2, L3 - .2, z - .08, z + .08, 'plate', WHITE);

  // ---------------------------------------------------------------- castello di prua
  const fh = [];
  for (let x = 34; x < 55; x++) { const w = Math.min(beam(x), beam(x + 1)); if (w > .6) slab(L3, x, x + 1, -w, w, fh, 'plate', DECK); }
  wall(1, 34, -8, 8, L2, [D(-3.5), D(3.5), F(0)], ex); wall(1, 34, -11, -8, L2, [], ex); wall(1, 34, 8, 11, L2, [], ex); for (const s of [-1, 1]) { wall(0, s * 8, 34, 44, L2, []); wall(1, 44, s < 0 ? -8 : 5, s < 0 ? -5 : 8, L2, []); wall(0, s * 5, 44, 50, L2, []); } wall(1, 50, -5, 5, L2, []);
  rail(34, -8, 34, 8, L3); for (const s of [-1, 1]) { stair(0, 30, s < 0 ? -10 : 8, L2, 1); rail(34, s * 10, 34, s * 11, L3); }

  // ---------------------------------------------------------------- carico in coperta
  cont(-14, -4.6, 6, 0, L2 + 1.2, RUST); cont(-14, 4.6, 6, 0, L2 + 1.2, TEAL); cont(-14.2, -4.6, 6, 0, L2 + 3.8, OCHRE);
  cont(17.2, -4.6, 6, 0, L2 + 1.2, NAVY); cont(23, -4.6, 6, 0, L2 + 1.2, GREY); cont(18, 4.6, 6, 0, L2 + 1.2, OLIVE, 1); cont(23, -4.6, 6, 0, L2 + 3.8, RUST); cont(18, 4.6, 6, 0, L2 + 3.8, SAND); cont(19.5, 0, 6, 0, L2 + 1.2, TEAL);
  for (const s of [-1, 1]) { push(-6.4, -5.6, L2, L2 + 11, s * 7.2 - .4, s * 7.2 + .4, 'plate', YEL); m.decor.push({ t: 'bigo', x: -6, y: L2, z: s * 7.2 }); }
  vis(-6.25, -5.75, L2 + 10.2, L2 + 10.7, -7.2, 7.2, YEL);
  cont(-21.4, -4, 6, 1, L2, OCHRE); cont(28.6, 5.4, 6, 1, L2, NAVY); cont(-50.4, 6, 6, 0, L2, GREY); pal(-22, 5, L2); pal(6.5, -2.6, L2, 2); pal(-1.5 + 2.6, 3.4, L2, 1); pal(28.4, -4.5, L2); pal(-10, 8.6, L2, 1); pal(12, -9, L2, 2); pal(-34, -9.7, L2, 1);
  put('boat', -53, -4.8, L2 + .25, P); push(-55.2, -50.8, L2, L2 + .25, -5.4, -4.2, 'wood', '#8b7350');
  for (const s of [-1, 1]) for (const x of [-48, -20, 12, 31]) { m.decor.push({ t: 'bitta', x, y: L2, z: s * 10 }); m.box(x, s * 10, .9, .35, L2, .5, null); }
  // argani e catene
  for (const s of [-1, 1]) { m.decor.push({ t: 'argano', x: 48.4, y: L3, z: s * 1.9 }); m.box(48.4, s * 1.9, 1.7, 1.5, L3, 1.25, null); } pal(37, 5.5, L3, 2); pal(38.5, -6, L3, 1); m.sandbag2 = 0;
  m.decor.push({ t: 'fumaiolo', x: -40.6, y: L4, z: -4.6 }); push(-42.6, -38.6, L4, L4 + 7.5, -6, -3.2, null); m.decor.push({ t: 'antenna', x: -34, y: L5, z: 0 }, { t: 'scafo' });

  // ---------------------------------------------------------------- sala macchine
  for (const s of [-1, 1]) { m.prop('eng', -32.2, s * 3.5, { y: L0, a: P, solid: false }); m.box(-32.3, s * 3.5, 5.2, 2.5, L0, 3.1, null); }
  put('dyn', -40.5, -5, L0, P); put('dyn', -40.5, 4.4, L0, P); for (const z of [-3, 0]) put('panel', -45.1, z, L0, Math.PI, { s: .65 }); put('panel', -45.1, 3, L0, Math.PI, { s: .65 });
  put('bench', -25, 1, L0, -P); put('utility', -45.4, 7.4, L0, P); put('barrelA', -26, -9.2, L0); put('barrelC', -26.8, -9.3, L0); put('jerry', -27.5, -9.4, L0); put('barrelB', -37, 9.2, L0); put('generator', -34.5, 9, L0); m.box(-41, 8.9, 2.4, 1.6, L0, 2, 'plate', '#5e6d66'); tube(-40, 3.9, 8.9, -40, 7.6, 8.9, .16); tube(-42, 3.9, 8.9, -42, 7.6, 8.9, .1, '#a3502f');
  for (const s of [-1, 1]) { tube(-31, 5.8, s * 3.5, -31, 7.9, s * 3.5, .3, '#a19d92'); tube(-45, 4.4, s * 6.4, -28, 4.4, s * 6.4, .1, '#4f7358'); tube(-45, 4.15, s * 6.4, -28, 4.15, s * 6.4, .06, '#a3502f'); put('pipep', -41, s * 9.55, 6.1, P, { solid: false }); }
  // ---------------------------------------------------------------- stive
  cont(-20, -4.6, 6, 1, L0, TEAL); cont(-14, -8.4, 6, 0, L0, RUST); cont(-13.6, 2.6, 6, 0, L0, NAVY, 1); cont(-13.6, 2.6, 6, 0, L0 + 2.6, OCHRE); cont(-6, -5, 6, 1, L0, OLIVE); cont(-5.5, 6, 6, 0, L0, GREY); cont(-6, -5, 6, 1, L0 + 2.6, SAND);
  pal(-17, -1.6, L0); pal(-10.6, -2.4, L0, 2); pal(-2.5, 1, L0, 3); pal(-22.4, 4, L0, 1); pal(-8, 8.8, L0, 2); pal(-2, -8.8, L0, 1);
  { const g = m.gy; m.gy = () => L0; m.vehicle('ural', 16, -2.2, 0, true); m.vehicle('suv', 23.5, 4, 1, false); m.gy = g; }
  cont(8.5, 4.5, 6, 1, L0, RUST); cont(15, 7.8, 6, 0, L0, NAVY); cont(8, -5.4, 6, 1, L0, OCHRE, 1); cont(18, -8.6, 6, 0, L0, GREY); cont(8.5, 4.5, 6, 1, L0 + 2.6, TEAL); pal(12.6, 2.3, L0, 3); pal(27, -2, L0, 2); pal(3.4, -.5, L0, 2); pal(20, 8.6, L0, 1); pal(26.4, 8.4, L0, 3);
  for (const [n, x, z] of [['barrelA', -23, -8.8], ['barrelB', -23.2, -8], ['barrelC', 2, 8.9], ['barrelA', 2.1, 8], ['tyre', 20.4, 1], ['tyre', 20.6, .4], ['cement', -1, 8.9], ['cement', -1.6, 8.9], ['plastic', 28.6, 1.4], ['propane', 28.9, 8.8]]) put(n, x, z, L0);
  // prua, sotto: officina e alloggi
  put('bench', 34.5, -8.4, L0, 0); put('bench', 39.5, 2, L0, -P); put('shelves', 37.5, -8.4, L0, 0); put('utility', 30.6, 1, L0, P); put('generator', 38.6, 7.8, L0, 0); put('barrelC', 31, 8.3, L0); put('fuse', 39.86, -3, L0 + 1.2, -P, { solid: false });
  for (const x of [32, 34.4]) { put('bunk', x, 7.7, L1, 0); } for (const z of [-1.2, 1, 3.2]) put('bunk', 38.8, z, L1, P); put('lock', 32.4, -8.6, L1, 0); put('table', 34, 1.2, L1, 0); put('chair', 34, 2.2, L1, Math.PI); put('chair', 34, .3, L1, 0); put('lock', 39.6, 6.6, L1, -P);
  // corridoi laterali: qualcosa contro cui ripararsi
  for (const [n, x, z, a] of [['utility', -12, 9.6, Math.PI], ['cabinet', -2, -9.6, 0], ['barrelA', 9, 9.5, 0], ['barrelC', 15, -9.5, 0], ['crateB', 19.5, 9.3, P], ['jerry', -7, -9.7, 0], ['lock', -13, -9.65, 0], ['fuse', 12, 9.8, Math.PI]]) put(n, x, z, n === 'fuse' ? L1 + 1.2 : L1, a, n === 'fuse' ? { solid: false } : {});
  // casa di poppa: arredi
  for (const [x, z] of [[-34.5, 4.8], [-31.5, 4.8], [-28.2, 4.8]]) { put('table', x, z, L2, P); put('chair', x - 1, z, L2, P); put('chair', x + 1, z, L2, -P); } put('cupboard', -29, 1.5, L2, 0); put('cabinet', -36.4, 2.6, L2, P); put('tv', -29, 1.5, L2 + 1.18, 0, { solid: false });
  put('stove', -31.5, -4.4, L2, P); put('stove', -31.5, -3.7, L2, P); m.box(-31.45, -6.2, .7, 2.6, L2, .92, 'plate', '#b9bdbb'); m.box(-28.6, -4.6, 1.6, .8, L2, .92, 'plate', '#b9bdbb'); put('cupboard', -26.6, -6.6, L2, -P); put('utility', -26.6, -2, L2, -P);
  put('wc', -37.4, -6.9, L2, Math.PI); put('wc', -37.4, -5.4, L2, Math.PI); m.box(-36.9, -6.15, 1.8, .06, L2, 2, 'plate', '#9fb0ac'); m.box(-36.9, -4.65, 1.8, .06, L2, 2, 'plate', '#9fb0ac'); put('lock', -33.6, -7.6, L2, 0);
  put('bunk', -43.2, -2.4, L2, 0); put('bunk', -40.4, -7.1, L2, P); put('cabinet', -38.5, -3, L2, -P); put('desk', -43.2, -5.6, L2, P); put('shelves', -41.6, 5.6, L2, 0); put('barrelA', -43.4, 7.4, L2);
  for (const [x, z, a] of [[-31, 2.2, P], [-27, 6.6, 0], [-36.4, 6.6, 0], [-43.2, -2.4, 0], [-39, -6.9, 0], [-33, -6.9, 0], [-31.2, -6.8, 0], [-27, -2.3, P]]) put('bunk', x, z, L3, a);
  put('desk', -34, 7.3, L3, Math.PI); put('lock', -27.4, 1.5, L3, 0); put('desk', -26.8, -5.8, L3, -P); put('cabinet', -37.6, -2.5, L3, P); put('lock', -36, -7.6, L3, 0); put('armchair', -42.6, -7, L3, .4); put('shelves', -40.4, 7.5, L3, Math.PI);
  for (const z of [-5.2, -3.9, -2.6, 2.6, 3.9, 5.2]) put('cons', -26.9, z, L4, P); put('panel', -27.4, 0, L4, 0, { s: .5 }); put('armchair', -29.2, 0, L4, -P); put('desk', -31, -4.6, L4, P); put('cabinet', -33.6, -3, L4, P); put('fuse', -33.8, 3.4, L4 + 1.2, P, { solid: false });
  put('bunk', -36.8, 7, L4, P); put('desk', -37.3, 4, L4, P); put('desk', -36.6, -7.3, L4, 0); put('tv', -36.6, -7.3, L4 + .79, 0, { solid: false }); put('utility', -37.6, -3, L4, P);
  put('shelves', 42.6, 7.4, L2, Math.PI); put('shelves', 39.6, 7.4, L2, Math.PI); put('tyre', 46, 4.2, L2); put('barrelB', 49.4, 4.3, L2); put('barrelA', 49.3, 3.4, L2); pal(47.2, -3.4, L2, 2); pal(41.6, -1, L2, 1); put('lock', 42, -7.6, L2, 0); put('cement', 46.8, 1.8, L2);
  for (const [x, z, y, a] of [[-36.86, 1.4, L2, P], [-26.14, -1.4, L2, -P], [-43.8, .8, L3, P], [1.2, 9.6, L1, P], [-23.8, -9.6, L1, P], [30.2, -8.6, L1, P], [-33.8, 1.6, L4, P], [34.2, 2.4, L2, P], [-45.8, -6, L0, P]]) put('ext', x, z, y + .8, a, { solid: false });
  for (const [x, y, z] of [[-20, L1, 10], [-10, L1, 10], [16, L1, 10], [24, L1, 10], [-22, L1, -10], [-8, L1, -10], [10, L1, -10], [18, L1, -10]]) m.decor.push({ t: 'oblo', x, y: y + 1.35, z: z * .985 });

  // ---------------------------------------------------------------- luci
  for (const [x, z] of [[-44, -5], [-44, 5], [-34, 0], [-30, 0], [-34, -6.2], [-34, 6.2]]) lamp(x, z, 7.55, 5); for (const x of [-40, -33, -27]) for (const s of [-1, 1]) lamp(x, s * 8.6, L1 - .22, 1.7); lamp(-40, 0, L1 - .22, 3); for (const z of [-4, 4]) lamp(-44.2, z, L1 - .22, 2.6);
  for (const x of [-21.5, 27.8]) for (const z of [-4, 4]) lamp(x, z, 7.55, 4); for (const x of [-12, 4.5, 18]) lamp(x, 0, x > 0 && x < 8 ? 7.55 : 7.5, x === 4.5 ? 5 : 0); for (const x of [-14, -5, 11, 17, 23]) for (const s of [-1, 1]) lamp(x, s * 6.5, 7.55, 3.6); lamp(-13.5, 0, 8.95, 7); lamp(20, 0, 8.95, 7); lamps.splice(0, lamps.length, ...lamps.filter(l => l[3] > 0)); m.decor = m.decor.filter(d => !(d.t === 'lampada' && (d.x === -12 || d.x === 18)));
  for (const x of [-20, -13, -5, 9, 16, 24]) for (const s of [-1, 1]) lamp(x, s * 8.5, L1 - .22, 1.5);
  for (const x of [-22, -16, -10, -4, 9.5, 15, 21, 28]) for (const s of [-1, 1]) lamp(x, s * 8.5, L2 - .22, 1.5);
  for (const [x, z] of [[33, -4], [37, 0], [33, 4], [37.5, 7]]) { lamp(x, z, L1 - .22, 2); lamp(x, Math.min(z, 6), L2 - .22, 1.7); }
  for (const y of [L2, L3]) { for (const x of [-41, -35, -29]) lamp(x, 0, y + 2.78, 1.2, [1, .9, .72]); for (const [x, z] of [[-38, 3], [-40.5, 6.5], [-34.5, 4.5], [-29, 4.5], [-41, -4.5], [-35, -4.5], [-29, -4.5]]) lamp(x, z, y + 2.78, 2.1, [1, .9, .72]); }
  for (const [x, z, k] of [[-30, -4, 2], [-30, 4, 2], [-36, -4.5, 1.8], [-36, 5, 1.8], [-36, .5, 1.3]]) lamp(x, z, L4 + 2.78, k); for (const [x, z] of [[37, -2], [37, 4], [42, 0], [47, 0]]) lamp(x, z, L3 - .22, 1.9);

  // ---------------------------------------------------------------- gioco
  for (const [x, z, t, y] of [[-45.2, 9.2, 'armi', L0], [-28.6, -9.3, 'scorte', L0], [-24.8, 8.9, 'scorte', L1], [-22.6, 9.2, 'medico', L0], [-13.6, 2.6, 'armi', L0 + .08], [-10, -9.3, 'scorte', L0], [8, -5.4, 'armi', L0 + .08], [28.8, -9.2, 'scorte', L0], [5, 9, 'scorte', L0], [36, -5, 'forte', L0], [31, -3, 'armi', L1], [39.2, 8.4, 'scorte', L1], [-42.4, 5.7, 'scorte', L2], [-39, -7.5, 'medico', L2], [-36.4, 7.5, 'scorte', L2], [-27, -7.5, 'scorte', L2], [-39.6, -1.5, 'scorte', L3], [-32.8, 7.4, 'armi', L3], [-28.6, -7.5, 'scorte', L3], [-36.2, 2.4, 'forte', L4], [-34.7, -7.4, 'armi', L4], [-33, 7.4, 'medico', L4], [45, -4.4, 'armi', L2], [36, 7.4, 'medico', L2], [18, 4.6, 'scorte', L2 + 1.28], [-54.6, 2, 'scorte', L2], [52, 0, 'scorte', L3], [-1, -9.6, 'medico', L2]]) crate(x, z, t, y);
  m.shops = [[-33, 1.65, L2], [29.2, -7.8, L0]]; for (const [x, z, y] of m.shops) { m.box(x, z, 1.3, .9, y, 1.9, null); m.decor.push({ t: 'shop', x, y, z }); }
  m.extracts = [[-52, 0, 'Poppa'], [4, 0, 'Centro nave'], [42, 0, 'Prua']]; m.drops = [[-49, -2], [4, 2], [30.5, 0], [-24, 0]];
  m.pois.push(['Sala macchine', -35, 0, L0], ['Stiva 1', -12, 0, L0], ['Stiva 2', 16, 0, L0], ['Officina', 35, 0, L0], ['Ballatoio', -35, 0, L1], ['Corridoio di sinistra', 3, -8.5, L1], ['Corridoio di dritta', 3, 8.5, L1], ['Alloggi', 35, 0, L1], ['Mensa', -31, 5, L2], ['Cucina', -29, -5, L2], ['Boccaporto 1', -9, 0, L2], ['Boccaporto 2', 17, 0, L2], ['Cala di prua', 42, 0, L2], ['Cabine', -35, 0, L3], ['Castello', 42, 0, L3], ['Plancia', -30, 0, L4]);
  m.bots.push([-34, 0, 7, 2, L0], [-12, 0, 7, 2, L0], [16, 0, 8, 2, L0], [35, 0, 5, 1, L0], [-8, -8.5, 6, 1, L1], [18, 8.5, 6, 1, L1], [35, 2, 5, 1, L1], [-30, 5, 5, 1, L2], [-23, 0, 6, 2, L2], [4, 0, 6, 2, L2], [30, 0, 5, 1, L2], [-49, 0, 6, 1, L2], [42, 0, 6, 1, L2], [-34, 0, 7, 1, L3], [43, 0, 6, 1, L3]); m.boss = [-31.5, 1, L4];
  m.snipers.push([-28.5, L4, 9.5], [43, L3, -5.5]);
  m.spawns = {
    squads: [[-51, 3, L2], [47, 0, L3], [-44, 0, L0], [37, 0, L0], [46, 0, L2]],
    0: [[-51, 3, L2], [-48.5, -4, L2], [-44, 0, L0], [-40.5, -.5, L2], [-34.5, -4.5, L3], [-28.5, 6.5, L2]],
    1: [[47, 0, L3], [40, 3, L3], [37, 0, L0], [33.5, -4, L1], [38, 1, L2], [46, 0, L2]],
    ffa: [[-51, 3, L2], [47, 0, L3], [-44, 0, L0], [37, 0, L0], [38, 1, L2], [-34.5, -4.5, L3], [-31, 3.5, L4], [-22, 0, L0], [27.5, 0, L0], [12, -8.5, L1], [-13, 8.5, L1], [4, -4, L2], [-5, 8.5, L2], [30.5, 0, L2]],
  };
  m.view = [58, 21, 27, -8, 6, -2]; return m;
}
/** Volume di luce precalcolato (tools/bake-ship.mjs): celle di 1 m, origine, valore massimo. */
export const VOL = { n: [116, 18, 24], o: [-58, 0, -12], max: 4 };
