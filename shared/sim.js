// Simulazione deterministica: il client la usa per predire, il server per decidere.
import { BTN, WEAPONS, MAX_ARMOR, rand } from './defs.js';

const EPS = 1e-3, STEP_UP = .42, CELL = 4;
export const RADIUS = .35;

/** Mondo statico fatto di parallelepipedi allineati agli assi, indicizzati in griglia. */
export class World {
  constructor(map) {
    this.hx = map.hx; this.hz = map.hz; this.gy = map.floors ? map.gy : () => 0; this.raised = !!map.floors; this.levels = map.levels;
    this.ox = -map.hx - 8; this.oz = -map.hz - 8;
    this.nx = Math.ceil((map.hx * 2 + 16) / CELL); this.nz = Math.ceil((map.hz * 2 + 16) / CELL);
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.boxes = [];
    const { hx, hz } = map;
    for (const b of map.boxes) if (!b.vis) this.add(b); // vis: solo da vedere
    this.add({ x0: -hx - 4, x1: -hx, y0: 0, y1: 80, z0: -hz - 4, z1: hz + 4 });
    this.add({ x0: hx, x1: hx + 4, y0: 0, y1: 80, z0: -hz - 4, z1: hz + 4 });
    this.add({ x0: -hx, x1: hx, y0: 0, y1: 80, z0: -hz - 4, z1: -hz });
    this.add({ x0: -hx, x1: hx, y0: 0, y1: 80, z0: hz, z1: hz + 4 });
  }
  cx(x) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.ox) / CELL))); }
  cz(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z - this.oz) / CELL))); }
  add(b) {
    this.boxes.push(b);
    for (let i = this.cx(b.x0); i <= this.cx(b.x1); i++)
      for (let j = this.cz(b.z0); j <= this.cz(b.z1); j++) this.cells[j * this.nx + i].push(b);
  }
  /** Chiama fn per ogni box che tocca il volume; un box puo' comparire piu' volte. */
  each(x0, y0, z0, x1, y1, z1, fn) {
    const i1 = this.cx(x1), j0 = this.cz(z0), j1 = this.cz(z1);
    for (let i = this.cx(x0); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this.cells[j * this.nx + i];
      for (let k = 0; k < c.length; k++) {
        const b = c[k];
        if (b.x0 < x1 - EPS && b.x1 > x0 + EPS && b.y0 < y1 - EPS && b.y1 > y0 + EPS && b.z0 < z1 - EPS && b.z1 > z0 + EPS) fn(b);
      }
    }
  }
  free(x, y, z, h, r = RADIUS) {
    if (y < -EPS) return false;
    let ok = true;
    this.each(x - r, y, z - r, x + r, y + h, z + r, () => { ok = false; });
    return ok;
  }
  /** Quota del pavimento piu' alto sotto il punto, non oltre `y`. */
  floor(x, y, z, r = RADIUS, depth = 1e3) {
    let top = 0;
    this.each(x - r, y - depth, z - r, x + r, y + .02, z + r, b => { if (b.y1 <= y + .02 && b.y1 > top) top = b.y1; });
    return top;
  }
  /** Raggio contro il mondo. Ritorna { t, nx, ny, nz } con t = max se non colpisce. */
  ray(ox, oy, oz, dx, dy, dz, max) {
    const hit = { t: max, nx: 0, ny: 1, nz: 0, hit: false };
    if (dy < 0) { const t = -oy / dy; if (t < hit.t) { hit.t = Math.max(0, t); hit.hit = true; } }
    let i = this.cx(ox), j = this.cz(oz);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
    let tx = (this.ox + (i + (dx > 0 ? 1 : 0)) * CELL - ox) * ix, tz = (this.oz + (j + (dz > 0 ? 1 : 0)) * CELL - oz) * iz;
    const ddx = Math.abs(CELL * ix), ddz = Math.abs(CELL * iz);
    for (;;) {
      const c = this.cells[j * this.nx + i];
      for (let k = 0; k < c.length; k++) {
        const b = c[k]; if (b.thin) continue; // le ringhiere fermano le persone, non i colpi
        const ax = (b.x0 - ox) * ix, bx = (b.x1 - ox) * ix, ay = (b.y0 - oy) * iy, by = (b.y1 - oy) * iy, az = (b.z0 - oz) * iz, bz = (b.z1 - oz) * iz;
        const nx = Math.min(ax, bx), ny = Math.min(ay, by), nz = Math.min(az, bz);
        const n = Math.max(nx, ny, nz), f = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
        if (n <= f && n >= 0 && n < hit.t) {
          hit.t = n; hit.hit = true; hit.nx = hit.ny = hit.nz = 0;
          if (n === nx) hit.nx = -si; else if (n === ny) hit.ny = dy > 0 ? -1 : 1; else hit.nz = -sj;
        }
      }
      const te = Math.min(tx, tz);
      if (hit.t <= te || te > max) break;
      if (tx < tz) { i += si; tx += ddx; } else { j += sj; tz += ddz; }
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) break;
    }
    return hit;
  }
  sees(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1e-6;
    return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d).t >= d - .05;
  }
}

export function newState(x, y, z) {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, gd: 1, cr: 0, dn: 0, sl: 0, sp: 0,
    hp: 100, ar: 0, pl: 0, pt: 0, pq: 0, gr: 0, gcd: 0,
    slot: 2, w: [null, null, [0, 0, 15]], res: [60, 0, 0, 0, 0, 0],
    cd: 0, rl: 0, sw: 0, sn: 0, bl: 0, pb: 0,
    cash: 0, bag: [], cap: 8,
  };
}
export const giveWeapon = (s, slot, id, tier, mag = WEAPONS[id].mag, mags = 3) => {
  s.w[slot] = [id, tier, mag];
  s.res[id] = Math.max(s.res[id], WEAPONS[id].mag * mags);
};
export const height = s => s.dn ? .8 : s.cr ? 1.4 : 1.8;
export const eye = s => s.dn ? .5 : s.cr ? 1.16 : 1.62;
export const dirOf = (yaw, pitch) => {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
};

function moveAxis(p, w, ax, d, h) {
  if (!d) return;
  const r = RADIUS, nx = ax ? p.x : p.x + d, nz = ax ? p.z + d : p.z;
  let top = -1, lim = d > 0 ? Infinity : -Infinity;
  w.each(nx - r, p.y, nz - r, nx + r, p.y + h, nz + r, b => {
    if (b.y1 > top) top = b.y1;
    lim = d > 0 ? Math.min(lim, (ax ? b.z0 : b.x0) - r) : Math.max(lim, (ax ? b.z1 : b.x1) + r);
  });
  if (top < 0) { p.x = nx; p.z = nz; return; }
  if (p.gd && top - p.y <= STEP_UP && w.free(nx, top, nz, h)) { p.x = nx; p.z = nz; p.y = top; return; }
  const cur = ax ? p.z : p.x;
  // mai spostarsi all'indietro oltre il punto di partenza
  const to = d > 0 ? Math.max(cur, lim) : Math.min(cur, lim);
  if (ax) { p.z = to; p.vz = 0; } else { p.x = to; p.vx = 0; }
}

/**
 * Avanza un'entita' di dt. c = [seq, pulsanti, yaw, pitch, slot voluto, tempo di rendering].
 * h (facoltativo): { shot(dirs, arma, tier), grenade() } per gli effetti; assente nei replay.
 */
export function step(p, c, dt, w, h) {
  let b = c[1];
  const yaw = c[2], pitch = c[3];
  const edge = b & ~p.pb; p.pb = b;
  if (p.dn) b &= 15;
  const wpn = p.w[p.slot], def = WEAPONS[wpn[0]];

  // --- movimento
  let f = (b & BTN.F ? 1 : 0) - (b & BTN.B ? 1 : 0), s = (b & BTN.R ? 1 : 0) - (b & BTN.L ? 1 : 0);
  const len = Math.hypot(f, s) || 1; f /= len; s /= len;
  const ads = !!(b & BTN.ADS) && !p.pt;
  const firing = !!(b & BTN.FIRE);
  const sprint = (b & BTN.SPRINT) && f > 0 && !firing && !ads && !(b & BTN.CROUCH) && !p.pt;
  if ((edge & BTN.CROUCH) && p.sp && p.gd && !p.sl) {
    p.sl = .65; const k = 10.5 / (Math.hypot(p.vx, p.vz) || 1); p.vx *= k; p.vz *= k;
  }
  p.sp = sprint ? 1 : 0;
  if (b & BTN.CROUCH) p.cr = 1;
  else if (p.cr && w.free(p.x, p.y, p.z, 1.8)) p.cr = 0;
  if (!p.cr) p.sl = 0;
  const ht = height(p);
  if (p.sl > 0) {
    p.sl = Math.max(0, p.sl - dt);
    const k = Math.exp(-1.3 * dt); p.vx *= k; p.vz *= k;
  } else {
    let sp = p.dn ? 1.1 : p.cr ? 2.6 : sprint ? 7.4 : 4.9;
    if (ads && !p.cr) sp *= .68;
    if (p.pt) sp *= .6;
    sp *= def.move;
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    const wx = (-sn * f + cs * s) * sp, wz = (-cs * f - sn * s) * sp;
    const k = 1 - Math.exp(-(p.gd ? 13 : 2.2) * dt);
    p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k;
  }
  const wasG = p.gd;
  let jumped = false;
  if ((edge & BTN.JUMP) && p.gd && !p.dn && w.free(p.x, p.y, p.z, 1.8)) { p.vy = 5.9; p.gd = 0; p.sl = 0; jumped = true; }
  moveAxis(p, w, 0, p.vx * dt, ht);
  moveAxis(p, w, 1, p.vz * dt, ht);
  p.vy -= 16.5 * dt;
  let ny = p.y + p.vy * dt; p.gd = 0;
  if (p.vy <= 0) {
    const fl = w.floor(p.x, p.y, p.z, RADIUS, Math.max(1, p.y - ny + .1));
    if (ny <= fl || (wasG && !jumped && p.y - fl <= STEP_UP)) { ny = fl; p.vy = 0; p.gd = 1; }
  } else {
    let ceil = Infinity;
    w.each(p.x - RADIUS, p.y, p.z - RADIUS, p.x + RADIUS, ny + ht, p.z + RADIUS, x => { ceil = Math.min(ceil, x.y0); });
    if (ceil < Infinity) { ny = Math.max(p.y, ceil - ht); p.vy = 0; }
  }
  p.y = ny;

  // --- armi ed equipaggiamento
  p.cd = Math.max(p.cd - dt, -dt); p.sw = Math.max(0, p.sw - dt); p.gcd = Math.max(0, p.gcd - dt);
  p.bl *= Math.exp(-7 * dt);
  if (p.dn) { p.rl = 0; p.pt = 0; p.pq = 0; return; }
  if (c[4] >= 0 && c[4] !== p.slot && p.w[c[4]]) { p.slot = c[4]; p.sw = .38; p.rl = 0; p.bl = 0; p.pt = 0; p.pq = 0; return; }
  // piastre: un tocco ne monta una, tenendo premuto si continua; sparare annulla
  if (firing || !p.pl || p.ar >= MAX_ARMOR) p.pq = 0; else if (edge & BTN.PLATE) p.pq = 1;
  if (p.pq || (b & BTN.PLATE) && p.pl > 0 && p.ar < MAX_ARMOR && !firing) {
    p.rl = 0; p.pt += dt;
    if (p.pt >= 1.1) { p.pq = 0; p.pt = b & BTN.PLATE ? 1e-6 : 0; p.pl--; p.ar = Math.min(MAX_ARMOR, p.ar + 50); }
    return;
  }
  p.pt = 0;
  if ((edge & BTN.GREN) && p.gr > 0 && !p.gcd) { p.gr--; p.gcd = .9; p.sw = .55; p.rl = 0; h?.grenade?.(); }
  const id = wpn[0];
  if (p.rl > 0) {
    p.rl -= dt;
    if (p.rl <= 0) { p.rl = 0; const n = Math.min(def.mag - wpn[2], p.res[id]); wpn[2] += n; p.res[id] -= n; }
    return;
  }
  if (p.sw > 0) return;
  if (((b & BTN.RELOAD) || (wpn[2] === 0 && firing)) && wpn[2] < def.mag && p.res[id] > 0) { p.rl = def.reload; return; }
  if (firing && (def.auto || (edge & BTN.FIRE)) && p.cd <= 0 && wpn[2] > 0) {
    wpn[2]--; p.cd += 60 / def.rpm; p.sn = (p.sn + 1) & 0xffff;
    if (h?.shot) {
      let sd = ads ? def.ads : def.hip;
      if (Math.hypot(p.vx, p.vz) > 1 && !ads) sd *= 1.2;
      if (p.cr) sd *= .75;
      if (!p.gd) sd = sd * 1.8 + .02;
      sd += p.bl;
      const r = rand(p.sn * 7919), dirs = [];
      for (let i = 0; i < def.pellets; i++) {
        const a = r() * Math.PI * 2, q = Math.sqrt(r()) * sd;
        dirs.push(dirOf(yaw + Math.cos(a) * q / Math.max(.2, Math.cos(pitch)), pitch + Math.sin(a) * q));
      }
      h.shot(dirs, id, wpn[1]);
    }
    p.bl = Math.min(.035, p.bl + def.bloom);
  }
}

/** Raggio contro il corpo di un'entita'. Ritorna null o { t, head }. */
export function rayBody(ox, oy, oz, dx, dy, dz, max, x, y, z, ht, big = 1) {
  const slab = (x0, y0, z0, x1, y1, z1) => {
    const ax = (x0 - ox) / (dx || 1e-12), bx = (x1 - ox) / (dx || 1e-12), ay = (y0 - oy) / (dy || 1e-12), by = (y1 - oy) / (dy || 1e-12), az = (z0 - oz) / (dz || 1e-12), bz = (z1 - oz) / (dz || 1e-12);
    const n = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz), 0), f = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
    return n <= f && n < max ? n : null;
  };
  const r = .36 * big, q = .19 * big, top = y + ht * big;
  const hd = slab(x - q, top - .34 * big, z - q, x + q, top, z + q);
  const bd = slab(x - r, y, z - r, x + r, top - .32 * big, z + r);
  if (hd === null && bd === null) return null;
  return bd === null || (hd !== null && hd <= bd) ? { t: hd, head: true } : { t: bd, head: false };
}
export const falloff = (d, t) => t <= d.f0 ? 1 : t >= d.f1 ? d.fmin : 1 - (1 - d.fmin) * (t - d.f0) / (d.f1 - d.f0);
