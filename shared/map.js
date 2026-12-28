// Generazione deterministica delle mappe: stessa geometria su server e client.
import { rand } from './defs.js';

const RUST = '#b86244', TEAL = '#4a8a8c', OCHRE = '#c08a2d', GREY = '#8b8f8c', NAVY = '#56718e', CREAM = '#cfc3a5', OLIVE = '#66683f';
const CONT = [RUST, TEAL, OCHRE, GREY, NAVY, RUST, CREAM];
const PLASTER = ['#d9c6a0', '#c98f6b', '#cbb9a3', '#b9b8a6', '#d3a878', '#a9b0a4'];

class Builder {
  constructor(name, hx, hz, seed) {
    Object.assign(this, { name, hx, hz, r: rand(seed), boxes: [], flats: [], decor: [], loot: [], spawns: {}, bots: [], snipers: [], extracts: [], shops: [], pois: [] });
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

  /** Edificio con porte, finestre, scale interne e tetto calpestabile. */
  building(x, z, w, d, o = {}) {
    const { floors = 1, doors = 'ns', mat = 'plaster', col = this.pick(PLASTER), roof = true, split = w >= 11, loot = ['scorte'], fh = 3.2 } = o;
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
      };
      side(0, z0 + th / 2, x0, x1, 'n'); side(0, z1 - th / 2, x0, x1, 's');
      side(1, x0 + th / 2, z0 + th, z1 - th, 'w'); side(1, x1 - th / 2, z0 + th, z1 - th, 'e');
      if (split) this.wall(1, x, z0 + th, z1 - th, y, fh - .2, .18, [[z + d * .22, 1.7, 0, 2.3]], mat, '#b8ab94');
      // scale: lato ovest ai piani pari, est ai dispari; il foro nel solaio le segue
      const top = y + fh, last = f === floors - 1, stairs = !last || roof;
      const sx0 = f % 2 ? x1 - th - 1.35 : x0 + th, sx1 = sx0 + 1.35, zs = z0 + th + 1.3, ze = zs + 4.2;
      const rc = '#8d8375';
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
  }
  crate(x, z, t, y = 0) {
    const h = t === 'forte' ? 1 : t === 'medico' ? .7 : .6, w = t === 'armi' ? 1.3 : t === 'scorte' ? .95 : .7;
    this.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - .32, z1: z + .32, mat: null });
    this.loot.push({ x, y, z, t, h, w });
  }
  /** Container; open: 0 chiuso, 1 percorribile. ax=1 lungo z. */
  cont(x, z, len, ax, y = 0, col = this.pick(CONT), open = 0) {
    const W = 2.5, H = 2.6, w = ax ? W : len, d = ax ? len : W;
    if (!open) return this.box(x, z, w, d, y, H, 'metal', col);
    const t = .1;
    this.box(x, z, w, d, y, .08, 'wood', '#7d6a50'); this.box(x, z, w, d, y + H - t, t, 'metal', col);
    for (const s of [-1, 1]) ax ? this.box(x + s * (W - t) / 2, z, t, d, y + .08, H - t - .08, 'metal', col) : this.box(x, z + s * (W - t) / 2, w, t, y + .08, H - t - .08, 'metal', col);
  }
  car(x, z, ax, col = this.pick(['#7b2f22', '#3d5a66', '#8f8b80', '#4a4c3a', '#b98a35'])) {
    const b = (w, d, y, h) => this.box(x, z, ax ? w : d, ax ? d : w, y, h, null);
    b(1.8, 4.2, 0, .85); b(1.6, 2, .85, .6);
    this.decor.push({ t: 'car', x, z, ax, col });
  }
  barrier(x, z, ax) { this.box(x, z, ax ? .5 : 2.4, ax ? 2.4 : .5, 0, 1, 'concrete', '#b9b4a8'); }
  sandbag(x, z, ax, L = 3) { this.box(x, z, ax ? .7 : L, ax ? L : .7, 0, 1.05, 'sand', '#a8946a'); }
  crates(x, z, n = 3) {
    const c = '#a07a4a';
    this.box(x, z, 1.2, 1.2, 0, 1.2, 'crate', c);
    if (n > 1) this.box(x + 1.25, z + .1, 1.2, 1.2, 0, 1.2, 'crate', c);
    if (n > 2) this.box(x + .5, z + .05, 1.1, 1.1, 1.2, 1.1, 'crate', c);
  }
  tank(x, z, r, h, col = '#c9c3b4') {
    for (const k of [[1, .38], [.92, .7], [.7, .92], [.38, 1]]) this.box(x, z, r * 2 * k[0] * .98, r * 2 * k[1] * .98, 0, h, null);
    this.decor.push({ t: 'tank', x, z, r, h, col });
  }
  tree(x, z, s) { this.box(x, z, .5, .5, 0, 5 * s, null); this.decor.push({ t: 'tree', x, z, s }); }
  rock(x, z, s) { this.box(x, z, 1.7 * s, 1.5 * s, 0, 1.15 * s, null); this.decor.push({ t: 'rock', x, z, s, a: this.r() * 6 }); }
  lamp(x, z) { this.box(x, z, .25, .25, 0, 6, null); this.decor.push({ t: 'lamp', x, z }); }
  clear(x, z, r, y = 3) { return !this.boxes.some(b => b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r && b.y0 < y && b.y1 > .1); }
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
  m.decor.push({ t: 'crane', x: -60, z: 113, col: OCHRE }, { t: 'crane', x: 22, z: 113, col: RUST }, { t: 'ship', x: -20, z: 146 });
  for (const cx of [-60, 22]) for (const [a, b] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) m.box(cx + a, 113 + b, 1, 1, 0, 14, null);
  for (const [x, z] of [[92, 92], [98, 100], [84, 100]]) m.cont(x, z, 12, 1);
  m.bots.push([-60, 70, 22, 5], [34, 72, 14, 3], [76, 74, 14, 3]);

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
  m.sandbag(66, -55, 0, 4); m.sandbag(51, -84, 1, 4); m.sandbag(80, -74, 0); m.sandbag(88, -80, 1); m.crates(72, -70); m.crates(84, -64, 2); m.car(62, -80, 1, OLIVE); m.car(90, -74, 0, OLIVE);
  m.bots.push([80, -78, 20, 6], [66, -70, 12, 2]); m.boss = [86, -84]; m.snipers.push([56, 9.6, -62]);

  // --- RAFFINERIA (est)
  m.pois.push(['Raffineria', 84, -6]);
  m.flat(84, -8, 60, 48, 'dirt', '#8d7d68', 1);
  m.tank(72, -16, 6, 8); m.tank(90, -18, 6, 8, '#b9765a'); m.tank(106, -14, 5, 7); m.tank(74, 8, 5, 6.5); m.tank(104, 6, 6, 8, '#9fa79d');
  m.building(89, 4, 10, 9, { floors: 2, mat: 'metal', col: '#8f9a8e', loot: ['armi', 'forte'] });
  m.box(81, -16, 6, .8, 3, .8, 'metal', RUST); m.box(98, -16, 5, .8, 3, .8, 'metal', RUST); m.box(89, -7, .8, 12, 3.4, .8, 'metal', RUST);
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
  m.shops = [[-61, -58.5], [50, 34], [18, -30]];
  for (const [x, z] of m.shops) { m.box(x, z, 1.3, .9, 0, 1.9, null); m.decor.push({ t: 'shop', x, z }); }
  m.spawns = { squads: [[-108, 108], [108, 108], [112, 24], [-108, -20], [-4, -112], [-108, 34]] };

  // vegetazione, rocce e rottami sparsi dove c'e' spazio
  const keep = [...m.extracts.map(e => [e[0], e[1], 10]), ...m.shops.map(e => [e[0], e[1], 4]), ...m.spawns.squads.map(e => [e[0], e[1], 7])];
  const onRoad = (x, z) => m.flats.some(f => f.mat === 'asphalt' && Math.abs(x - f.x) < f.w / 2 + 1 && Math.abs(z - f.z) < f.d / 2 + 1);
  for (let i = 0; i < 520; i++) {
    const x = (r() * 2 - 1) * 115, z = (r() * 2 - 1) * 112, k = r(), s = .7 + r() * .7;
    if (onRoad(x, z) || keep.some(q => Math.hypot(x - q[0], z - q[1]) < q[2]) || !m.clear(x, z, 2.6)) continue;
    const paved = m.flats.some(f => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2);
    if (!paved) k < .72 ? m.tree(x, z, s) : m.rock(x, z, s * 1.2);
    else if (k < .12) m.barrier(x, z, i & 1); else if (k < .2) m.crates(x, z, 1 + i % 3);
  }
  for (const [x, z, a] of [[-60, 28, 0], [60, 27, 0], [-22, 6, 1], [38, -20, 1], [8, 40, 1], [20, -58, 0]]) m.car(x, z, a);
  for (let i = 0; i < 9; i++) { const x = -104 + i * 26; if (m.clear(x, 23, 1)) m.lamp(x, 23); }
  m.view = [-30, 26, 104];
  return m;
}

const cache = {};
export function getMap(mode) {
  const k = mode === 'dmz' ? 'dmz' : 'dm';
  return cache[k] ??= k === 'dmz' ? portoCenere() : molo7();
}
