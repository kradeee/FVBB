// Generazione deterministica delle mappe: stessa geometria su server e client.
import { rand } from './defs.js';
import { PROPS, HULLS } from './props.js';
import { GHOST } from './ghost.js';
import { nave } from './ship.js';

const RUST = '#b86244', TEAL = '#4a8a8c', OCHRE = '#c08a2d', GREY = '#8b8f8c', NAVY = '#56718e', CREAM = '#cfc3a5', OLIVE = '#66683f';
const CONT = [RUST, TEAL, OCHRE, GREY, NAVY, RUST, CREAM];
const SHUT = ['#4f6350', '#5d4634', '#44586a', '#6b2f26', '#7a7768'];
const HOME = ['bed', 'sofa', 'table', 'armchair', 'cupboard', 'cabinet', 'shelves', 'chair', 'desk', 'cupboard', 'cardboard', 'tub'];
const WORK = ['shelves', 'desk', 'utility', 'barrelA', 'cabinet', 'crateM', 'generator', 'barrelC', 'shelves', 'plastic', 'cement', 'jerry', 'chair'];
const YARD = ['barrelA', 'barrelB', 'barrelC', 'bin', 'trash', 'trash', 'tyre', 'planter', 'bench', 'cardboard', 'crateA', 'propane', 'utility', 'monobloc', 'jerry', 'plastic', 'cement', 'tub'];
const HEAPS = [['barrelA', 'barrelC', 'barrelB', 'jerry', 'barrelA'], ['crateM', 'crateA', 'cement', 'cement', 'cardboard'], ['tyre', 'tyre', 'tyre', 'barrelB'], ['bin', 'trash', 'trash', 'cardboard', 'trash'], ['generator', 'jerry', 'propane', 'plastic'], ['crateB', 'plastic', 'tub', 'crateA'], ['boxArmi', 'boxArmi', 'jerry', 'boxScorte']];
const PLASTER = ['#d9c6a0', '#c98f6b', '#cbb9a3', '#b9b8a6', '#d3a878', '#a9b0a4'];

class Builder {
  constructor(name, hx, hz, seed) {
    Object.assign(this, { name, hx, hz, r: rand(seed), rf: rand(seed + 91), boxes: [], flats: [], decor: [], loot: [], keep: [], late: [], spawns: {}, bots: [], snipers: [], extracts: [], shops: [], pois: [] });
  }
  /** Parallelepipedo con base centrata in (x,z). mat null = solo collisione. */
  box(x, z, w, d, y, h, mat, col = '#ffffff') {
    this.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, mat, col });
  }
  flat(x, z, w, d, mat, col, lv = 1) { this.flats.push({ x, z, w, d, mat, col, lv }); }
  pick(a) { return a[Math.floor(this.r() * a.length)]; }

  /** Parete lungo x (ax=0) o z (ax=1), con aperture [centro, larghezza, y0, y1]. */
  wall(ax, fix, a0, a1, y, h, th, ops, mat, col) {
    const seg = (s, e, yy, hh) => {
      if (e - s < .01 || hh < .01) return;
      if (ax) this.box(fix, (s + e) / 2, th, e - s, yy, hh, mat, col); else this.box((s + e) / 2, fix, e - s, th, yy, hh, mat, col);
    };
    let cur = a0;
    for (const [c, w, lo, hi] of [...ops].sort((p, q) => p[0] - q[0])) {
      seg(cur, c - w / 2, y, h); seg(c - w / 2, c + w / 2, y, lo); seg(c - w / 2, c + w / 2, y + hi, h - hi);
      cur = c + w / 2;
    }
    seg(cur, a1, y, h);
  }

  /** Quota del suolo: 0 nelle mappe piane. */
  gy() { return 0; }

  /** Oggetto di scena; solid aggiunge l'ingombro per movimento e proiettili. */
  prop(n, x, z, { y = this.gy(x, z), a = 0, s = 1, solid, col } = {}) {
    const d = PROPS[n]; if (!d) return null;
    const c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), w = (d[0] * c + d[1] * q) * s, e = (d[0] * q + d[1] * c) * s, h = d[2] * s;
    this.decor.push({ t: 'p', n, x, y, z, a, s, col });
    if (solid ?? (h > .42 && w * e > .12)) this.box(x, z, w * .92, e * .92, y, h, null);
    return [w, e, h];
  }
  hits(x0, x1, z0, z1, y0, y1) { return this.boxes.some(b => b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0 && b.y0 < y1 && b.y1 > y0) || this.keep.some(k => k[0] < x1 && k[1] > x0 && k[2] < z1 && k[3] > z0 && k[4] < y1 && k[5] > y0); }
  /** Prova ad appoggiare un oggetto a una parete rivolto secondo (nx,nz); ritorna false se non ci sta. */
  against(n, x, z, nx, nz, y, gap = .04) {
    const d = PROPS[n]; if (!d) return false; const flip = d[1] > d[0] * 1.4 && n !== 'bed', a0 = nx ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : nz > 0 ? 0 : Math.PI, a = a0 + (flip ? Math.PI / 2 : 0);
    const dep = flip ? d[0] : d[1], wid = flip ? d[1] : d[0], cx = x + nx * (dep / 2 + gap), cz = z + nz * (dep / 2 + gap), w = nx ? dep : wid, e = nx ? wid : dep;
    if (this.hits(cx - w / 2 + .01, cx + w / 2 - .01, cz - e / 2 + .01, cz + e / 2 - .01, y + .08, y + Math.max(.5, d[2]))) return false;
    this.prop(n, cx, cz, { y, a }); if (n === 'cupboard' && this.rf() < .5) this.prop('tv', cx, cz, { y: y + d[2], a, solid: false });
    if (n === 'cardboard' && this.rf() < .6) this.prop('cardboard', cx, cz, { y: y + d[2], a: a + .3, solid: false }); return true;
  }

  /** Edificio con porte, finestre, scale interne e tetto calpestabile. */
  building(x, z, w, d, o = {}) {
    const { floors = 1, doors = 'ns', mat = 'plaster', col = this.pick(PLASTER), roof = true, split = w >= 11, loot = ['scorte'], fh = 3.2 } = o;
    const home = mat === 'plaster' || mat === 'brick', shut = SHUT[Math.floor(this.rf() * SHUT.length)];
    const th = .25, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    this.box(x, z, w - .3, d - .3, 0, .06, 'floor', '#a39684');
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      const side = (ax, fix, a0, a1, id) => {
        const ops = [], L = a1 - a0, mid = (a0 + a1) / 2;
        const door = f === 0 && doors.includes(id);
        if (door) ops.push([mid, 1.9, 0, 2.35]);
        const n = Math.max(1, Math.floor(L / 3.6));
        for (let i = 0; i < n; i++) {
          const c = a0 + L * (i + .5) / n;
          if (door && Math.abs(c - mid) < 2) continue;
          ops.push([c, 1.3, 1.05, 2.25]);
        }
        this.wall(ax, fix, a0, a1, y, fh, th, ops, mat, col);
        const out = id === 'n' || id === 'w' ? -1 : 1, nx = ax ? out : 0, nz = ax ? 0 : out;
        for (const [c, ow, lo, hi] of ops) this.decor.push({ t: lo ? 'win' : 'door', x: ax ? fix : c, z: ax ? c : fix, y: y + lo, w: ow, h: hi - lo, nx, nz, th, col: shut, sh: home && lo > 0 && this.rf() < .8 });
        if (door) { this.keep.push(ax ? [fix - 1.7, fix + 1.7, mid - 1.15, mid + 1.15, 0, 2.4] : [mid - 1.15, mid + 1.15, fix - 1.7, fix + 1.7, 0, 2.4]); this.prop('walllamp', (ax ? fix : mid) + nx * (th / 2 + .07), (ax ? mid : fix) + nz * (th / 2 + .07), { y: 2.55, a: Math.atan2(nx, nz), solid: false }); }
      };
      side(0, z0 + th / 2, x0, x1, 'n'); side(0, z1 - th / 2, x0, x1, 's');
      side(1, x0 + th / 2, z0 + th, z1 - th, 'w'); side(1, x1 - th / 2, z0 + th, z1 - th, 'e');
      if (split) this.wall(1, x, z0 + th, z1 - th, y, fh - .2, .18, [[z + d * .22, 1.7, 0, 2.3]], mat, '#b8ab94');
      // scale: lato ovest ai piani pari, est ai dispari; il foro nel solaio le segue
      const top = y + fh, last = f === floors - 1, stairs = !last || roof;
      const sx0 = f % 2 ? x1 - th - 1.35 : x0 + th, sx1 = sx0 + 1.35, zs = z0 + th + 1.3, ze = zs + 4.2;
      const rc = '#8d8375'; if (stairs) this.keep.push([sx0 - .3, sx1 + .5, z0, ze + 1.5, y, y + fh + 2.4]); if (split) this.keep.push([x - 1.3, x + 1.3, z + d * .22 - 1, z + d * .22 + 1, y, y + 2.4]);
      if (stairs) {
        for (let i = 0; i < 10; i++) this.box((sx0 + sx1) / 2, zs + .42 * (i + .5), 1.35, .42, y, (i + 1) * fh / 10, 'concrete', '#b5aea0');
        this.box(x, (z0 + .15 + zs) / 2, w - .3, zs - z0 - .15, top - .2, .2, 'concrete', rc);
        this.box(x, (ze + z1 - .15) / 2, w - .3, z1 - ze - .15, top - .2, .2, 'concrete', rc);
        if (sx0 - x0 > .3) this.box((x0 + .15 + sx0) / 2, (zs + ze) / 2, sx0 - x0 - .15, ze - zs, top - .2, .2, 'concrete', rc);
        if (x1 - sx1 > .3) this.box((x1 - .15 + sx1) / 2, (zs + ze) / 2, x1 - sx1 - .15, ze - zs, top - .2, .2, 'concrete', rc);
      } else this.box(x, z, w - .3, d - .3, top - .2, .2, 'concrete', rc);
      if (last) {
        for (const [a, b, c, e] of [[x, z0 + .12, w, .24], [x, z1 - .12, w, .24], [x0 + .12, z, .24, d - .5], [x1 - .12, z, .24, d - .5]]) this.box(a, b, c, e, top, .85, mat, col);
      }
      const t = loot[f % loot.length];
      if (t) f ? this.crate(x + 1.6, z1 - .75, t, y) : this.crate(x1 - 1, z1 - .85, t, .06);
    }
    if (loot.length > floors) this.crate(x1 - 1, z0 + .8, loot[floors], .06);
    this.late.push(() => this.dress(x0, x1, z0, z1, floors, fh, home, d * w));
  }
  /** Arredi interni, impianti sul tetto e roba accatastata fuori. */
  dress(x0, x1, z0, z1, floors, fh, home, area) {
    const r = this.rf, set = home ? HOME : WORK, i = .27;
    const side = (k, t, e) => k === 0 ? [x0 + e + (x1 - x0 - 2 * e) * t, z0, 0, 1] : k === 1 ? [x0 + e + (x1 - x0 - 2 * e) * t, z1, 0, -1] : k === 2 ? [x0, z0 + e + (z1 - z0 - 2 * e) * t, 1, 0] : [x1, z0 + e + (z1 - z0 - 2 * e) * t, -1, 0];
    for (let f = 0; f < floors; f++) {
      const y = f ? f * fh : .06; let n = 0;
      for (let t = 0; t < 70 && n < Math.min(15, area / 10); t++) { const [x, z, nx, nz] = side(r() * 4 | 0, r(), .9); if (this.against(set[r() * set.length | 0], x + nx * i, z + nz * i, nx, nz, y)) n++; }
      this.prop('hang', x0 + (x1 - x0) * .75, (z0 + z1) / 2, { y: f * fh + fh - 1.56, solid: false });
    }
    let n = 0; const m = 3 + r() * 5;
    for (let t = 0; t < 40 && n < m; t++) { const [x, z, nx, nz] = side(r() * 4 | 0, r(), .5); if (this.against(YARD[r() * YARD.length | 0], x, z, -nx, -nz, 0, .06)) n++; }
    for (let k = 0; k < 4; k++) { // condizionatori e tubi sulle facciate
      const [x, z, nx, nz] = side(k, .5 + (r() < .5 ? -1 : 1) * .5 / Math.max(2, Math.floor((k < 2 ? x1 - x0 : z1 - z0) / 3.6)) * 0 + (r() - .5) * .02, .4), a = Math.atan2(-nx, -nz);
      if (floors > 1 && r() < .7) this.prop('aircon', x - nx * .22, z - nz * .22, { y: fh + .15, a, solid: false });
      const c = k < 2 ? [x0 + .35, z] : [x, z1 - .35]; for (let y = 0; y + 1.95 < floors * fh; y += 1.95) this.prop('pipe2', c[0] - nx * .1, c[1] - nz * .1, { y, solid: false });
    }
    const top = floors * fh; for (let t = 0, q = 0; t < 12 && q < 3; t++) { const [x, z, nx, nz] = side(r() * 4 | 0, r(), .8); if (this.against(['aircon', 'barrelA', 'utility', 'planter', 'crateA', 'monobloc'][r() * 6 | 0], x + nx * i, z + nz * i, nx, nz, top)) q++; }
    this.decor.push({ t: 'aerial', x: x0 + .5, z: z1 - .5, y: top });
  }
  /** Gruppo di oggetti a terra. */
  heap(x, z) {
    const r = this.rf, set = HEAPS[r() * HEAPS.length | 0]; let n = 0;
    for (const p of set) for (let t = 0; t < 5; t++) {
      const a = (r() * 4 | 0) * Math.PI / 2 + (PROPS[p][2] < .42 ? r() : 0), px = x + (r() - .5) * 2.6, pz = z + (r() - .5) * 2.6, d = PROPS[p], w = Math.max(d[0], d[1]) / 2;
      const g = this.gy(px, pz); if (this.hits(px - w, px + w, pz - w, pz + w, g + .05, g + 1)) continue; this.prop(p, px, pz, { a }); n++; break;
    }
    return n;
  }
  finish() { for (const f of this.late) f(); this.late = []; return this; }
  crate(x, z, t, y = this.gy(x, z)) {
    const h = t === 'forte' ? 1 : t === 'medico' ? .7 : .6, w = t === 'armi' ? 1.3 : t === 'scorte' ? .95 : .7;
    this.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - .32, z1: z + .32, mat: null });
    this.loot.push({ x, y, z, t, h, w });
  }
  /** Container; open: 0 chiuso, 1 percorribile. ax=1 lungo z. */
  cont(x, z, len, ax, y = this.gy(x, z), col = this.pick(CONT), open = 0) {
    const W = 2.5, H = 2.6, w = ax ? W : len, d = ax ? len : W;
    if (!open) { this.decor.push({ t: 'cont', x, y, z, len, ax, col }); this.box(x, z, w, d, y, H, 'cont', col); this.boxes.at(-1).model = 1; return; }
    const t = .1;
    this.box(x, z, w, d, y, .08, 'wood', '#7d6a50'); this.box(x, z, w, d, y + H - t, t, 'cont', col);
    for (const s of [-1, 1]) ax ? this.box(x + s * (W - t) / 2, z, t, d, y + .08, H - t - .08, 'cont', col) : this.box(x, z + s * (W - t) / 2, w, t, y + .08, H - t - .08, 'cont', col);
  }
  car(x, z, ax, col = this.pick(['#7b2f22', '#3d5a66', '#8f8b80', '#4a4c3a', '#b98a35'])) {
    const n = ['car', 'burnA', 'car', 'burnB'][this.nc = (this.nc ?? -1) + 1 & 3]; this.vehicle(n, x, z, ax, this.rf() < .5, col);
  }
  /** Mezzo con ingombro a gradini; ax=1 lungo z, back gira il muso. */
  vehicle(n, x, z, ax, back = false, col) {
    const s = back ? -1 : 1, w = PROPS[n][0] * .95, g = this.gy(x, z); let y = g;
    for (const [a, b, h0] of HULLS[n]) { const h = g + h0, c = (a + b) / 2 * s, l = b - a; this.box(ax ? x : x + c, ax ? z + c : z, ax ? w : l, ax ? l : w, y, h - y, null); y = h; }
    this.prop(n, x, z, { a: (ax ? 0 : Math.PI / 2) + (back ? Math.PI : 0), solid: false, col: n === 'car' ? col : undefined });
  }
  /** Muretto con pannelli o filo spinato, n moduli da 3 metri. */
  panels(x, z, n, ax) { const g = this.gy(x, z), L = n * 3; if (this.hits(x - (ax ? .5 : L / 2), x + (ax ? .5 : L / 2), z - (ax ? L / 2 : .5), z + (ax ? L / 2 : .5), g + .2, g + 2)) return; this.box(x, z, ax ? .5 : L, ax ? L : .5, g, 2.3, null); for (let i = 0; i < n; i++) { const c = (i - (n - 1) / 2) * 3; this.prop(['fenceA', 'fenceB', 'fenceA', 'fenceC'][i & 3], ax ? x : x + c, ax ? z + c : z, { y: g, a: ax ? Math.PI / 2 : 0, solid: false }); } }
  tower(x, z) { const g = this.gy(x, z); for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) this.box(x + a, z + b, .4, .4, g, 7, null); this.box(x, z, 3.6, 3.6, g + 7, .4, null); this.prop('tower', x, z, { solid: false, a: Math.floor(this.rf() * 4) * Math.PI / 2 }); }
  barrier(x, z, ax) { this.box(x, z, ax ? .5 : 2.4, ax ? 2.4 : .5, this.gy(x, z), 1, null); this.decor.push({ t: 'jersey', x, y: this.gy(x, z), z, ax }); }
  sandbag(x, z, ax, L = 3) { this.box(x, z, ax ? .7 : L, ax ? L : .7, this.gy(x, z), 1.05, null); this.decor.push({ t: 'bags', x, y: this.gy(x, z), z, ax, L }); }
  crates(x, z, n = 3) {
    const c = '#a07a4a', g = this.gy(x, z);
    this.box(x, z, 1.2, 1.2, g, 1.2, 'crate', c);
    if (n > 1) this.box(x + 1.25, z + .1, 1.2, 1.2, g, 1.2, 'crate', c);
    if (n > 2) this.box(x + .5, z + .05, 1.1, 1.1, g + 1.2, 1.1, 'crate', c);
  }
  tank(x, z, r, h, col = '#c9c3b4') {
    for (const k of [[1, .38], [.92, .7], [.7, .92], [.38, 1]]) this.box(x, z, r * 2 * k[0] * .98, r * 2 * k[1] * .98, 0, h, null);
    this.decor.push({ t: 'tank', x, z, r, h, col });
  }
  tree(x, z, s) { this.box(x, z, .5, .5, 0, 5 * s, null); this.decor.push({ t: 'tree', x, z, s }); }
  rock(x, z, s) { this.box(x, z, 1.7 * s, 1.5 * s, 0, 1.15 * s, null); this.decor.push({ t: 'rock', x, z, s, a: this.r() * 6 }); }
  lamp(x, z) { this.box(x, z, .25, .25, this.gy(x, z), 6, null); this.prop('lamp', x, z, { s: 1.55, a: Math.PI / 2, solid: false }); }
  fence(x, z, n, ax) { this.box(x, z, ax ? .08 : n * 1.92, ax ? n * 1.92 : .08, 0, 2.4, null); for (let i = 0; i <= n; i++) { const o = (i - n / 2) * 1.92; this.prop('fpost', ax ? x : x + o, ax ? z + o : z, { solid: false }); if (i < n) this.prop('fence', ax ? x : x + o + .96, ax ? z + o + .96 : z, { a: ax ? Math.PI / 2 : 0, y: .06, solid: false }); } }
  walk(x, z) { return this.gy(x, z) > 0 && ![.6, -.6].some(d => !this.gy(x + d, z) || !this.gy(x, z + d)); }
  clear(x, z, r, y = 3) { const g = this.gy(x, z); return !this.boxes.some(b => b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r && b.y0 < g + y && b.y1 > g + (g ? .2 : .1)); }
}

/** Arena da deathmatch: simmetrica per rotazione di 180 gradi. */
function molo7() {
  const m = new Builder('Molo 7', 36, 26, 77);
  m.flat(0, 0, 72, 52, 'concrete', '#8f8a7f', 1);
  m.flat(0, 0, 7, 52, 'asphalt', '#6a675f', 2);
  const both = (fn, ...a) => { fn.call(m, ...a); };
  // muro perimetrale di container
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
    m.cont(i * 12.1, s * 27.2, 12, 0, 0, CONT[(i + 9) % 7]); m.cont(i * 12.1 + 3, s * 27.2, 12, 0, 2.6, CONT[(i + 11 + s) % 7]);
  }
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
    m.cont(s * 37.2, i * 12.1, 12, 1, 0, CONT[(i + 10) % 7]); m.cont(s * 37.2, i * 12.1 + 2, 12, 1, 2.6, CONT[(i + 13 + s) % 7]);
  }
  m.building(0, 0, 12, 10, { floors: 1, doors: 'nse', mat: 'brick', col: '#b5603f', loot: [], split: false });
  m.crates(-1.6, 1.4, 1); m.box(2.6, -1.2, 1.1, 2.6, 0, 1.1, 'crate', '#a07a4a');
  for (const s of [1, -1]) {
    both(m.cont, s * 14, s * 9, 12, 0, 0, RUST, 1);
    both(m.cont, s * 14, s * 9 + s * 2.55, 6, 0, 0, NAVY);
    both(m.cont, s * 15, s * -8, 6, 1, 0, TEAL);
    both(m.cont, s * 15, s * -8, 6, 1, 2.6, OCHRE);
    both(m.cont, s * 11.6, s * -14.5, 12, 0, 0, OCHRE, 1);
    both(m.cont, s * 23, s * -4, 12, 1, 0, CREAM, 1);
    both(m.cont, s * 24, s * 17, 6, 1, 0, TEAL);
    both(m.cont, s * 3, s * 18, 6, 0, 0, GREY);
    both(m.cont, s * 27.5, s * -17, 6, 0, 0, RUST);
    // salita a gradoni sul container centrale
    for (let i = 0; i < 6; i++) m.box(s * (20.9 - i * .001), s * (12.9 + i * .55), 1.5, .57, 0, (6 - i) * .4 + .2, 'crate', '#a07a4a');
    m.box(s * 20.3, s * 11.4, 2.6, 2.5, 0, 2.6, 'metal', GREY);
    both(m.barrier, s * 9.5, s * 3, 1); both(m.barrier, s * 9.5, s * -3.5, 1);
    both(m.sandbag, s * 28.5, s * 6, 1, 4); both(m.crates, s * 29, s * -9, 3); both(m.crates, s * 7.5, s * 13.6, 2);
    both(m.car, s * 18.5, s * 1.5, 0); both(m.barrier, s * 3.5, s * 11, 0); both(m.barrier, s * 30, s * 13, 0);
    both(m.lamp, s * 20, s * 22); both(m.lamp, s * 32, s * -22);
    both(m.tank, s * 32.5, s * 21.5, 1.6, 3.2);
  }
  m.spawns = {
    0: [[-33, -8], [-33, -3], [-33, 2], [-32, 8], [-33, -18], [-30, 3]],
    1: [[33, 8], [33, 3], [33, -2], [32, -8], [33, 18], [30, -3]],
    ffa: [[-33, 0], [33, 0], [-29, 23], [29, -23], [0, 23], [0, -23], [-18, -19], [18, 19], [-26, 12], [26, -12], [-12, 0], [12, 0]],
  };
  m.finish(); const spots = Object.values(m.spawns).flat(), rf = m.rf;
  for (let i = 0, n = 0; i < 900 && n < 34; i++) { // ingombri simmetrici, solo a ridosso di qualcosa
    const x = (rf() * 2 - 1) * 34, z = rf() * 24, p = YARD[rf() * YARD.length | 0], a = (rf() * 4 | 0) * Math.PI / 2;
    if (Math.abs(x) < 7.5 && Math.abs(z) < 6.5 || !m.clear(x, z, .5) || m.clear(x, z, .85) || spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 2.2 || Math.hypot(s[0] + x, s[1] + z) < 2.2)) continue;
    m.prop(p, x, z, { a }); m.prop(p, -x, -z, { a: a + Math.PI }); n++;
  }
  m.view = [30, 15, 25];
  return m;
}

/** Mappa di estrazione, 240x240 metri. */
function portoCenere() {
  const m = new Builder('Porto Cenere', 120, 120, 4242), r = m.r;
  // strade
  const road = (x, z, w, d) => m.flat(x, z, w, d, 'asphalt', '#6e6b64', 2);
  road(0, 28, 236, 8); road(-22, -44, 8, 144); road(38, -44, 8, 136); road(8, -58, 60, 8); road(-68, -58, 92, 7); road(66, -34, 50, 7); road(8, 60, 8, 60);
  // muri di confine e banchina
  for (const s of [-1, 1]) for (let i = 0; i < 20; i++) m.box(s * 119.6, -114 + i * 12, .8, 12, 0, 4.2 + (i % 3) * .3, 'concrete', '#a29d92');
  for (let i = 0; i < 20; i++) m.box(-114 + i * 12, -119.6, 12, .8, 0, 4.2 + (i % 3) * .3, 'concrete', '#a29d92');

  // --- PORTO (sud)
  m.pois.push(['Porto', 0, 74]);
  m.flat(0, 78, 236, 84, 'concrete', '#98938a', 1);
  m.box(0, 119, 240, 2, 0, .5, 'concrete', '#b0ab9f');
  for (let i = 0; i < 20; i++) m.box(-114 + i * 12, 118.6, .7, .7, .5, .6, 'metal', '#4b4a45');
  for (let gx = 0; gx < 5; gx++) for (let gz = 0; gz < 4; gz++) {
    const x = -88 + gx * 16, z = 46 + gz * 16, n = Math.floor(r() * 3);
    if (r() < .1) continue;
    const open = r() < .35;
    m.cont(x, z, 12, 0, 0, undefined, open ? 1 : 0);
    if (!open && n) m.cont(x + (r() - .5) * 2, z, 12, 0, 2.6);
    if (n > 1) m.cont(x + 1, z + 2.6, 6, 0, 0);
    if (r() < .5) m.crates(x + 6.5 + r(), z + 4, 1 + Math.floor(r() * 3));
  }
  m.crate(-88, 43.6, 'scorte'); m.crate(-56, 96.6, 'armi'); m.crate(-72, 75.5, 'scorte'); m.crate(-40, 59.5, 'medico'); m.crate(-24, 91.5, 'scorte');
  m.building(34, 58, 26, 18, { floors: 1, fh: 5.6, doors: 'nse', mat: 'metal', col: '#6f8583', loot: ['armi', 'scorte'], split: false, roof: false });
  m.crates(28, 55); m.crates(38, 61, 2); m.box(33, 52.5, 3, 1.2, 0, 1.3, 'crate', '#a07a4a');
  m.building(76, 60, 24, 20, { floors: 1, fh: 5.6, doors: 'nsw', mat: 'metal', col: '#a5684a', loot: ['forte', 'scorte'], split: false, roof: false });
  m.crates(72, 57); m.crates(80, 64, 2); m.crates(70, 65, 1);
  m.building(56, 92, 12, 10, { floors: 2, loot: ['medico', 'armi'], mat: 'brick', col: '#b36a4c' });
  m.decor.push({ t: 'crane', x: -60, z: 113, col: OCHRE }, { t: 'crane', x: 22, z: 113, col: RUST }, { t: 'ship', x: -20, z: 132.5 });
  for (const cx of [-60, 22]) for (const [a, b] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) m.box(cx + a, 113 + b, 1, 1, 0, 14, null);
  for (const [x, z] of [[92, 92], [98, 100], [84, 100]]) m.cont(x, z, 12, 1);
  m.bots.push([-60, 70, 22, 5], [34, 72, 14, 3], [76, 74, 14, 3]);

  // binario merci fra strada e piazzale
  m.decor.push({ t: 'rails', x: -37, z: 38.6, L: 122 });
  m.vehicle('rail', -76, 38.6, 0); m.vehicle('rail', -63.2, 38.6, 0, true); m.vehicle('rail', -30, 38.6, 0);
  m.vehicle('ural', 60, 42, 0); m.vehicle('ural', 14, 74, 1, true); m.vehicle('suv', 92, 78, 0);
  m.prop('indu', 132, 62, { a: Math.PI, solid: false }); m.prop('indu', 132, 92, { a: Math.PI, solid: false }); m.tower(-113, 90); m.tower(113, 78);

  // --- PAESE (nord-ovest)
  m.pois.push(['Paese', -72, -72]);
  m.flat(-70, -70, 84, 84, 'dirt', '#a8977a', 1);
  const H = [[-100, -98, 10, 9, 2, ['scorte', 'medico']], [-82, -98, 9, 9, 1, ['scorte']], [-60, -100, 12, 10, 2, ['forte', 'scorte']], [-40, -96, 10, 10, 2, ['armi', 'scorte']],
    [-102, -74, 11, 10, 1, ['armi']], [-80, -76, 10, 10, 2, ['scorte', 'armi']], [-56, -74, 9, 9, 1, ['medico']], [-38, -74, 9, 10, 2, ['scorte', 'medico']],
    [-100, -42, 12, 10, 2, ['scorte', 'forte']], [-78, -42, 10, 9, 1, ['scorte']], [-54, -40, 12, 11, 2, ['armi', 'medico']], [-36, -40, 8.5, 9, 1, ['scorte']]];
  for (const [x, z, w, d, f, loot] of H) m.building(x, z, w, d, { floors: f, loot, mat: r() < .3 ? 'brick' : 'plaster' });
  // campanile
  m.building(-68, -84, 9, 9, { floors: 4, mat: 'brick', col: '#b98a63', loot: ['', '', 'scorte', 'armi'], doors: 'ns' });
  m.car(-70, -58, 0); m.car(-90, -56.5, 0); m.car(-22, -84, 1); m.sandbag(-46, -56, 1); m.crates(-90, -86, 2);
  m.bots.push([-72, -60, 24, 5], [-90, -88, 16, 3]); m.snipers.push([-68, 12.8, -84]);

  m.vehicle('ambu', -68, -56.5, 0, true); m.vehicle('ural', -112, -58, 1);
  // casermoni: uno in citta', gli altri oltre i muri
  m.box(8, -72, 24.2, 9.6, 0, 15.6, null); m.prop('sov', 8, -72, { a: Math.PI / 2, solid: false });
  for (const [x, z, a] of [[-133, -98, 0], [-134, -66, 0], [-133, -34, 0], [-136, 2, 0], [-92, -134, 1], [-60, -135, 1], [-28, -134, 1], [30, -135, 1], [62, -134, 1], [134, -30, 0]]) m.prop('sov', x, z, { a: a * Math.PI / 2, solid: false });

  // --- PALAZZO DOGANE e distributore (centro)
  m.pois.push(['Dogane', 8, -8]);
  m.flat(8, -14, 48, 72, 'concrete', '#99948a', 1);
  m.building(8, -12, 20, 14, { floors: 3, mat: 'plaster', col: '#cdb893', loot: ['scorte', 'forte', 'armi', 'medico'] });
  m.sandbag(2, 0, 0); m.sandbag(14, 0, 0); m.sandbag(8, -24, 0, 4); m.barrier(-10, -2, 1); m.barrier(26, -18, 1); m.car(28, 2, 1); m.car(-10, -26, 1);
  for (const [x, z] of [[-2, -44], [10, -44], [-2, -38], [10, -38]]) m.box(x, z, .5, .5, 0, 4.4, 'metal', '#d8d3c5');
  m.box(4, -41, 15, 9, 4.4, .6, 'metal', '#b23f27');
  m.box(1, -41, .9, 1.8, 0, 1.7, 'metal', '#d8d3c5'); m.box(7, -41, .9, 1.8, 0, 1.7, 'metal', '#d8d3c5');
  m.building(24, -42, 9, 9, { floors: 1, doors: 'nsw', loot: ['scorte', 'medico'], col: '#d8d3c5' });
  m.bots.push([8, -28, 16, 4]);

  // --- BASE RADIO (nord-est, comandante)
  m.pois.push(['Base radio', 80, -82]);
  m.flat(80, -82, 70, 66, 'concrete', '#8d8b80', 1);
  m.wall(0, -50, 46, 114, 0, 3.4, .5, [[66, 6, 0, 3.4], [100, 3, 0, 2.6]], 'concrete', '#97968a');
  m.wall(1, 46, -114, -50, 0, 3.4, .5, [[-84, 6, 0, 3.4], [-106, 2.4, 0, 2.6]], 'concrete', '#97968a');
  m.building(92, -96, 22, 14, { floors: 2, mat: 'concrete', col: OLIVE, loot: ['armi', 'forte', 'medico'] });
  m.building(64, -100, 12, 10, { floors: 1, mat: 'concrete', col: OLIVE, loot: ['armi', 'scorte'] });
  m.building(102, -66, 14, 11, { floors: 1, mat: 'concrete', col: OLIVE, loot: ['forte', 'armi'] });
  m.building(56, -62, 8.5, 9, { floors: 3, mat: 'concrete', col: '#7f8060', loot: ['scorte', '', 'armi'], doors: 'ns' });
  m.decor.push({ t: 'mast', x: 76, z: -84 }); m.box(76, -84, 2, 2, 0, 3, 'concrete', '#a5a193');
  m.sandbag(66, -55, 0, 4); m.sandbag(51, -84, 1, 4); m.sandbag(80, -74, 0); m.sandbag(88, -80, 1); m.crates(72, -70); m.crates(84, -64, 2); m.vehicle('suv', 62, -80, 1); m.vehicle('suv', 90, -73, 0, true); m.vehicle('ural', 108, -84, 1); m.vehicle('ambu', 76, -106, 0); m.tower(51, -109); m.tower(111, -55);
  m.bots.push([80, -78, 20, 6], [66, -70, 12, 2]); m.boss = [86, -84]; m.snipers.push([56, 9.6, -62]);

  // --- RAFFINERIA (est)
  m.pois.push(['Raffineria', 84, -6]);
  m.flat(84, -8, 60, 48, 'dirt', '#8d7d68', 1);
  m.tank(72, -16, 6, 8); m.tank(90, -18, 6, 8, '#b9765a'); m.tank(106, -14, 5, 7); m.tank(74, 8, 5, 6.5); m.tank(104, 6, 6, 8, '#9fa79d');
  m.building(89, 4, 10, 9, { floors: 2, mat: 'metal', col: '#8f9a8e', loot: ['armi', 'forte'] });
  m.box(81, -16, 6, .8, 3, .8, 'metal', RUST); m.box(98, -16, 5, .8, 3, .8, 'metal', RUST); m.box(89, -7, .8, 12, 3.4, .8, 'metal', RUST);
  for (const [x, z, a] of [[60, -14, 0], [97, 16.5, 1]]) { m.box(x, z, a ? 7 : 3, a ? 3 : 7, 0, 5, null); m.prop('chem', x, z, { a: a * Math.PI / 2, solid: false }); }
  m.crates(64, -4); m.crates(98, -4, 2); m.barrier(80, -4, 0); m.crate(112, -4, 'scorte'); m.crate(64, 14, 'medico');
  m.bots.push([84, -5, 18, 5]);

  // --- MERCATO (ovest)
  m.pois.push(['Mercato', -76, 0]);
  m.flat(-74, -2, 56, 36, 'dirt', '#a39071', 1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const x = -94 + i * 12, z = -8 + j * 13;
    m.box(x, z, 4, 1.2, 0, 1, 'wood', '#8a6a46');
    for (const [a, b] of [[-2.3, -1.6], [2.3, -1.6], [-2.3, 1.6], [2.3, 1.6]]) m.box(x + a, z + b, .15, .15, 0, 2.6, 'wood', '#6f573c');
    m.box(x, z, 5.2, 3.8, 2.6, .12, 'cloth', [RUST, CREAM, TEAL, OCHRE][(i + j) % 4]);
  }
  m.crate(-88, 0, 'scorte'); m.crate(-64, -13, 'scorte'); m.crate(-52, 5, 'medico');
  m.building(-42, 8, 11, 9, { floors: 2, loot: ['armi', 'scorte'] });
  m.bots.push([-76, -1, 18, 4]);

  m.extracts = [[-104, 8, 'Mercato ovest'], [10, -100, 'Pineta nord'], [104, 40, 'Banchina est'], [-10, 104, 'Molo sud']];
  m.drops = [[-22, -20], [38, 20], [-48, 24], [38, -70], [-10, 60]];
  m.shops = [[-61, -58.5], [50, 34], [18, -30]];
  for (const [x, z] of m.shops) { m.box(x, z, 1.3, .9, 0, 1.9, null); m.decor.push({ t: 'shop', x, z }); }
  m.spawns = { squads: [[-108, 108], [108, 108], [112, 24], [-108, -20], [-4, -112], [-108, 34]] };

  // vegetazione, rocce e rottami sparsi dove c'e' spazio
  const keep = [...m.extracts.map(e => [e[0], e[1], 10]), ...m.shops.map(e => [e[0], e[1], 4]), ...m.spawns.squads.map(e => [e[0], e[1], 7])];
  const onRoad = (x, z) => m.flats.some(f => f.mat === 'asphalt' && Math.abs(x - f.x) < f.w / 2 + 1 && Math.abs(z - f.z) < f.d / 2 + 1);
  for (let i = 0; i < 1300; i++) {
    const x = (r() * 2 - 1) * 115, z = (r() * 2 - 1) * 112, k = r(), s = .7 + r() * .7;
    if (onRoad(x, z) || keep.some(q => Math.hypot(x - q[0], z - q[1]) < q[2]) || !m.clear(x, z, 2.6)) continue;
    const soil = m.flats.some(f => f.mat === 'dirt' && Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2);
    if (soil) { if (k < .07) m.tree(x, z, s * .8); else if (k < .1) m.rock(x, z, s); continue; }
    if (i > 900 && k > .3) continue;
    const paved = m.flats.some(f => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2);
    if (!paved) k < .72 ? m.tree(x, z, s) : m.rock(x, z, s * 1.2);
    else if (k < .05) m.barrier(x, z, i & 1); else if (k < .09) m.crates(x, z, 1 + i % 3);
  }
  m.keep.push(...keep.map(([x, z, q]) => [x - q, x + q, z - q, z + q, 0, 4])); m.finish();
  // recinzioni, linee elettriche e cataste
  for (const [x, z, n, ax] of [[60, -26, 5, 0], [100, -31, 6, 0], [-84, 17, 5, 0], [-60, 17, 4, 0], [48, 78, 5, 1], [96, 78, 5, 0], [-112, 62, 6, 1], [26, 45, 4, 0]]) if (m.clear(x - (ax ? 0 : n * .8), z - (ax ? n * .8 : 0), .5) && m.clear(x, z, 1) && m.clear(x + (ax ? 0 : n * .8), z + (ax ? n * .8 : 0), .5)) m.fence(x, z, n, ax);
  for (const [x, z, n, ax] of [[-32, -20, 4, 0], [-108, -26, 5, 0], [-28, -100, 5, 1], [54, -30, 4, 0], [-30, 20, 5, 0], [70, 20, 6, 0], [30, 14, 4, 1], [-104, 18, 4, 0], [100, 52, 5, 0], [-26, -62, 3, 1], [44, 62, 5, 1]]) m.panels(x, z, n, ax);
  for (const line of [Array.from({ length: 8 }, (_, i) => [-108 + i * 31, 33.4]), Array.from({ length: 6 }, (_, i) => [-16.8, -112 + i * 27]), Array.from({ length: 5 }, (_, i) => [43.2, -52 + i * 19])]) {
    const pts = line.filter(([x, z]) => m.clear(x, z, .5) && !onRoad(x, z)); for (const [x, z] of pts) m.box(x, z, .3, .3, 0, 8, null); m.decor.push({ t: 'line', pts });
  }
  const rf = m.rf;
  for (let i = 0, n = 0; i < 700 && n < 130; i++) { const x = (rf() * 2 - 1) * 114, z = (rf() * 2 - 1) * 112; if (onRoad(x, z) || keep.some(q => Math.hypot(x - q[0], z - q[1]) < q[2] + 1) || !m.clear(x, z, 2)) continue; m.heap(x, z); n++; }
  for (const [x, z, a] of [[-60, 28, 0], [60, 27, 0], [-22, 6, 1], [38, -20, 1], [8, 40, 1], [20, -58, 0]]) m.car(x, z, a);
  for (let i = 0; i < 9; i++) { const x = -104 + i * 26; if (m.clear(x, 23, 1)) m.lamp(x, 23); }
  m.view = [-30, 26, 104];
  return m;
}

/** "Ghost city" di Rzyas: strada, vicolo, campo coperto e cortile su due quote. */
function cittaFantasma() {
  const m = new Builder('Città fantasma', 52, 58, 41), B = t => { const a = GHOST[t]; for (let i = 0; i < a.length; i += 6) m.boxes.push({ x0: a[i], x1: a[i + 1], y0: a[i + 2], y1: a[i + 3], z0: a[i + 4], z1: a[i + 5], mat: null, k: t }); };
  B('f'); const fl = m.boxes.slice(); m.floors = fl; for (const t of 'wocv') B(t);
  m.gy = (x, z) => { let y = 0; for (const b of fl) if (x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1 && b.y1 > y) y = b.y1; return y; };
  m.model = 'ghost'; m.boxes.push({ x0: -7.5, x1: 23.5, y0: 9.4, y1: 9.7, z0: 17, z1: 48, mat: null, roof: 1 }); // tettoia del campo
  // le strade finiscono contro barricate di container
  for (const [x, z, c] of [[-49.4, -43.2, RUST], [-43.4, -39.9, TEAL], [-49.4, 4.6, NAVY], [-43.4, 0, OCHRE], [43.4, -39.9, GREY], [49.4, -43.2, RUST], [43.4, -.2, TEAL], [49.4, 4.4, OLIVE]]) { m.cont(x, z, 6, 0, undefined, c); m.cont(x + (x < 0 ? .5 : -.5), z, 6, 0, m.gy(x, z) + 2.6, CONT[(z + 50 | 0) % 7]); }
  m.cont(-17.6, -33, 6, 1, m.gy(-20, -33), GREY); m.cont(-17.6, -27.2, 6, 1, m.gy(-20, -30), RUST);
  // passaggi: gradino in fondo al vicolo e rampa di fianco al cancello
  for (const [x, z, w, d, h] of [[8, 16.2, 3, .9, .27], [-7.9, 21, .56, 2.9, .79], [-6.78, 21, .56, 2.9, .75]]) { m.box(x, z, w, d, 0, h, 'concrete', '#8f897c'); fl.push(m.boxes.at(-1)); }
  // strada
  m.cont(-31, -20.5, 6, 0, undefined, RUST); m.vehicle('ambu', -13, -15, 0, false); m.vehicle('ural', 27.5, -14.5, 0, true); m.vehicle('suv', -45.5, -17, 1, false);
  for (const [x, z, a] of [[-37, -13, 1], [-22, -21.5, 1], [-6, -13, 0], [6.5, -21.5, 1], [6, -13.2, 1], [22, -21.6, 1], [35, -19.5, 1], [36.5, -12.5, 1], [-45, -28, 0], [-44, -6, 0], [45, -28, 0], [44, -8, 0]]) m.barrier(x, z, a);
  for (const [x, z, a, L] of [[-25, -13, 1, 3], [-2, -23.4, 0, 3], [13, -13, 1, 3], [31, -23, 0, 3], [-48, -10, 0, 3], [48.2, -22, 0, 3]]) m.sandbag(x, z, a, L);
  for (const [x, z, n] of [[-38.5, -23.5, 2], [20.5, -12, 2], [38, -23.6, 3], [-49, -30, 3], [49, -33, 2]]) m.crates(x, z, n);
  // cortile: container da percorrere e da aggirare
  m.cont(-30, -2, 12, 1, undefined, TEAL, 1); m.cont(-34.5, 12, 6, 0, undefined, OCHRE); m.cont(-24.5, 14, 6, 1, undefined, NAVY); m.cont(-15, 30, 6, 1, undefined, RUST); m.cont(-15, 30, 6, 1, m.gy(-15, 30) + 2.6, GREY);
  m.cont(-32, 27, 12, 0, undefined, CREAM, 1); m.cont(-21, 42, 6, 0, undefined, TEAL); m.cont(-34, 45, 6, 1, undefined, RUST); m.vehicle('burnA', -20.5, 24, 1); m.vehicle('ural', -35.5, 1, 1); m.tower(-12.5, 52.5);
  for (const [x, z, a] of [[-26, 5, 0], [-37, 20, 1], [-27, 34, 0], [-12, 38, 1], [-24, 50, 0], [-37, 36, 0]]) m.barrier(x, z, a);
  for (const [x, z, a, L] of [[-31.5, 19, 0, 4], [-20, 35, 1, 3], [-28, 49, 1, 3]]) m.sandbag(x, z, a, L); for (const [x, z, n] of [[-37.6, 8, 3], [-24, -8, 2], [-11, 44, 2], [-38, 52, 3]]) m.crates(x, z, n);
  // campo coperto
  m.cont(2, 27, 6, 0, undefined, NAVY); m.cont(16, 38, 6, 1, undefined, OCHRE); for (const [x, z, a] of [[-3, 33, 1], [9, 33.5, 0], [6, 42, 1], [18, 29, 1], [12, 22.5, 0]]) m.barrier(x, z, a);
  m.sandbag(-1, 39.5, 0, 3); m.sandbag(18, 24, 0, 3); for (const [x, z, n] of [[-4.5, 45, 3], [20.5, 45, 2], [21, 20, 2], [10.5, 38, 1]]) m.crates(x, z, n);
  m.barrier(6.9, 6, 0); m.crates(8.8, 11, 1); m.barrier(-17.4, 6, 0);
  for (const [x, z, t] of [[-22, -36.8, 'armi'], [-20, -36.8, 'medico'], [-36, -23.9, 'scorte'], [-5, -11.4, 'scorte'], [16.5, -23.6, 'medico'], [38.3, -14, 'scorte'], [-50, -36, 'armi'], [-50.2, -2, 'scorte'], [50, -36, 'scorte'], [42.5, -4.5, 'armi'], [-30, -5, 'armi'], [-34, 27, 'medico'], [-38, 32, 'scorte'], [-11, 25, 'scorte'], [-36.5, 54, 'forte'], [-19, 54.5, 'scorte'], [-5.5, 28, 'scorte'], [21.5, 41, 'armi'], [4, 46, 'forte'], [13, 46, 'medico'], [-5.7, 24.5, 'medico'], [9, 14.2, 'scorte']]) m.crate(x, z, t);
  m.shops = [[2, -23.8], [-38.4, 15.5]]; for (const [x, z] of m.shops) { m.box(x, z, 1.3, .9, m.gy(x, z), 1.9, null); m.decor.push({ t: 'shop', x, y: m.gy(x, z), z }); }
  m.extracts = [[-45.5, -22.5, 'Via Ovest'], [45.5, -14, 'Via Est'], [-29, 39, 'Cortile']];
  m.drops = [[-28, 19], [8, 30], [-31, -17], [31, -18]];
  m.pois.push(['Corso', 0, -17], ['Vicolo', 8, 6], ['Palestra', 8, 33], ['Cortile', -24, 20]);
  m.bots.push([-28, -17, 6, 2], [4, -17, 8, 3], [30, -18, 6, 2], [8, 28, 8, 3], [-28, 8, 8, 2], [-26, 32, 8, 2], [45, -26, 5, 1], [-45, -30, 5, 1], [-18, 8, 4, 1]); m.boss = [2, 36];
  m.snipers.push([-12.5, m.gy(-12.5, 52.5) + 7.42, 52.5], [-15, m.gy(-15, 30) + 5.22, 30]);
  m.spawns = {
    squads: [[-46, -36], [46, -36], [48.6, -1], [-48.4, -1.5], [-32, 52], [18, 44.5]],
    0: [[-46, -34], [-47, -26], [-42.5, -31], [-47, -4], [-42, -2.5], [-38.5, -18.5]],
    1: [[46, -34], [42.5, -26], [47, -28], [47, -6], [43, -12], [38.5, -21]],
    ffa: [[-46, -34], [46, -34], [48.6, -1], [-48.4, -1.5], [-21.5, -30], [-32, 52], [18, 44], [-38, 24], [-12, 48], [-2, -13], [8, 9], [15, 20], [-25, -5]],
  };
  // oggetti lungo i muri, fuori dai passaggi
  const keep = [[-7.3, 21.3, 3.6], [8, 16.5, 3], [-18, -4, 4], [-21, -31, 3], ...m.extracts.map(e => [e[0], e[1], 8]), ...m.shops.map(e => [e[0], e[1], 3]), ...Object.values(m.spawns).flat().map(e => [e[0], e[1], 2.4])], rf = m.rf, far = (x, z, r = 0) => keep.every(q => Math.hypot(x - q[0], z - q[1]) > q[2] + r);
  for (const [x, z] of [[-26, -23.8], [26.8, -24], [-39, -12], [10.5, -12.3]]) m.lamp(x, z);
  for (let i = 0, n = 0; i < 1500 && n < 70; i++) { const x = (rf() * 2 - 1) * 50, z = (rf() * 2 - 1) * 56; if (!m.gy(x, z) || !m.walk(x, z) || !far(x, z) || !m.clear(x, z, .5) || m.clear(x, z, .95)) continue; m.prop(YARD[rf() * YARD.length | 0], x, z, { a: (rf() * 4 | 0) * Math.PI / 2 }); n++; }
  for (let i = 0, n = 0; i < 400 && n < 9; i++) { const x = -38 + rf() * 60, z = -8 + rf() * 62; if (!m.walk(x, z) || !far(x, z, 1) || !m.clear(x, z, 2)) continue; m.heap(x, z); n++; }
  m.view = [-6, 9, -17, 34, 3, -17.5]; return m;
}

/** Mappe scelte dall'host; `sea` e `big` guidano fondale e distanze. */
const MAPS = { nave: () => nave(Builder), citta: cittaFantasma, porto: portoCenere, molo: molo7 }, cache = {};
export const mapId = o => typeof o === 'string' ? (MAPS[o] ? o : o === 'dmz' ? 'porto' : 'molo') : o.map === 'porto' && o.mode !== 'dmz' || o.map === 'molo' && o.mode === 'dmz' ? 'nave' : o.map ?? 'nave';
export function getMap(o) { const k = mapId(o); return cache[k] ??= Object.assign(MAPS[k](), { id: k, big: k === 'porto' }); }
