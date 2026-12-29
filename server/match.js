// Una partita in corso. Tutto cio' che conta (danni, loot, estrazione) si decide qui.
import { TICK, BTN, FLAG, WEAPONS, TIERS, VALS, BOX_TYPES, SHOP, EXTRACT, REVIVE_TIME, BLEED_TIME, MAX_PLATES, MAX_ARMOR, MAX_GREN, TEAM_SIZE } from '../shared/defs.js';
import { World, newState, giveWeapon, height, eye, step, rayBody, falloff, dirOf } from '../shared/sim.js';
import { getMap, mapId } from '../shared/map.js';
import { makeNav } from './nav.js';
import { botThink } from './bots.js';

const worlds = {};
function worldFor(o) {
  const k = mapId(o);
  if (!worlds[k]) { const map = getMap(k), world = new World(map); worlds[k] = { map, world, nav: makeNav(world) }; }
  return worlds[k];
}
const R = (v, k = 100) => Math.round(v * k) / k;
const pick = a => a[Math.floor(Math.random() * a.length)];
const NOMI = ['Tonno', 'Sgombro', 'Acciuga', 'Branzino', 'Merluzzo', 'Triglia', 'Orata', 'Cernia', 'Sarago', 'Seppia'];
export const BOT_TEAM = 99;
/** Distanza fra due punti [x, z, y]: un ponte di differenza conta come sei metri. */
const far3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.abs((a[2] ?? 0) - (b[2] ?? 0)) * 2;

export class Match {
  constructor(room, players, opts, onEnd) {
    Object.assign(this, { room, opts, onEnd, mode: opts.mode, dmz: opts.mode === 'dmz' });
    Object.assign(this, worldFor(opts)); this.far = this.map.big ? 48 : 26; // distanza minima dei nemici alla partenza
    this.t0 = performance.now(); this.now = 0; this.nextId = 1; this.pathBudget = 0; this.over = false;
    this.len = opts.mins * 60; this.endsAt = this.len * 1000;
    this.ents = new Map(); this.players = new Map(); this.items = new Map(); this.nades = [];
    this.score = {}; this.later = [];
    this.boxes = this.map.loot.map((l, i) => ({ i, ...l, open: false }));
    this.ex = this.map.extracts.map(() => ({ st: 0, until: 0 }));
    const spots = [...(this.map.spawns.squads || [])].sort(() => Math.random() - .5);
    if (this.dmz) { // le due squadre partono lontane
      let far = [spots[0], spots[1]], d = 0;
      for (const a of spots) for (const b of spots) { const q = far3(a, b) * (.6 + Math.random() * .4); if (q > d) { d = q; far = [a, b]; } }
      this.squadSpawn = far;
    }
    players.forEach((pl, i) => {
      const team = opts.mode === 'ffa' ? i : pl.team;
      const e = this.addEnt({ kind: 'p', name: pl.name, team, pl, load: pl.load });
      this.players.set(pl.id, e);
      this.spawn(e);
    });
    if (this.dmz) this.setupRaid();
    else {
      if (opts.mode === 'tdm') { this.score[0] = 0; this.score[1] = 0; }
      if (opts.bots) {
        const names = [...NOMI].sort(() => Math.random() - .5);
        for (let i = players.length; i < 6; i++) {
          const cnt = t => [...this.ents.values()].filter(e => e.team === t).length;
          const e = this.addEnt({ kind: 'b', name: names.pop() + ' (bot)', team: opts.mode === 'ffa' ? i : cnt(0) <= cnt(1) ? 0 : 1, load: pick([1, 2, 2, 3]) });
          this.initBot(e); this.spawn(e);
        }
      }
    }
  }

  addEnt(o) {
    const e = { id: this.nextId++, s: null, yaw: 0, pitch: 0, alive: false, hist: [], k: 0, d: 0, seq: 0, hitAt: -1e9, assists: new Map(), useT: 0, useId: null, seenShot: 0, st: 'live', got: 0, big: 1, ...o };
    this.ents.set(e.id, e); return e;
  }
  initBot(e) { e.ai = { react: 0, tgt: null, path: null, next: Math.random() * 300, state: 'roam', err: .1, ex: 0, ey: 0, seenAt: 0, side: 1, cmd: [0, 0, 0, 0, -1, 0] }; }

  setupRaid() {
    // sulla nave le zone accanto a chi parte passano i loro bot ad altre: si comincia tranquilli
    const lv = !!this.world.levels, near = q => lv && this.squadSpawn.some(p => far3(p, q) < this.far), safe = this.map.bots.filter(b => !near([b[0], b[1], b[4]]));
    for (const zone of this.map.bots) for (let [x, z, r, n, y] = safe.includes(zone) || !lv ? zone : pick(safe), i = 0; i < Math.max(this.map.big ? 2 : 1, Math.round(n * [.6, .8, 1][this.opts.diff])); i++) this.raidBot(x, z, r, 'guardia', y);
    for (const [x, y, z] of this.map.snipers) { if (near([x, z, y])) continue; const e = this.raidBot(x, z, 1, 'cecchino', y); Object.assign(e.s, { x, y, z }); e.ai.hold = true; }
    { const [x, z, y] = this.map.boss; this.raidBot(x, z, 2, 'capo', y); }
    this.dropAt = Math.min(this.endsAt * .35, 240e3);
  }
  raidBot(x, z, r, type = 'guardia', y = this.world.gy(x, z)) {
    if (type === 'guardia' && Math.random() < [.06, .1, .14][this.opts.diff]) type = 'corazzato';
    const e = this.addEnt({ kind: 'b', team: BOT_TEAM, type, name: { guardia: 'Guardia', corazzato: 'Corazzato', cecchino: 'Cecchino', capo: 'Il Comandante' }[type] });
    this.initBot(e);
    let [px, pz, py] = this.nav.near(x, z, r, y);
    if (this.now < 1000) for (let i = 0; i < 12 && this.squadSpawn.some(q => far3(q, [px, pz, this.world.levels ? py : undefined]) < this.far); i++) [px, pz, py] = this.nav.near(x, z, r + i * 2, y);
    e.s = newState(px, py + .07, pz); e.alive = true; e.yaw = Math.random() * 6.28;
    const w = type === 'cecchino' ? 4 : type === 'capo' || type === 'corazzato' ? 5 : pick([1, 1, 2, 2, 3]);
    giveWeapon(e.s, 0, w, type === 'capo' ? 2 : 0); e.s.slot = 0;
    e.s.ar = { guardia: 0, corazzato: 100, cecchino: 0, capo: 250 }[type]; if (type === 'capo') { e.s.hp = 220; e.big = 1.12; }
    e.ai.home = [x, z, Math.max(r, 6), y];
    return e;
  }

  spawn(e) {
    let x, z, y;
    if (this.dmz) {
      const [a, b, c] = this.squadSpawn[e.team % 2], mates = [...this.players.values()].filter(q => q.team === e.team).indexOf(e);
      [x, z, y] = this.nav.pos(this.nav.snap(a + (mates - 1) * 1.8, b, c));
    } else {
      const list = this.map.spawns[this.mode === 'ffa' ? 'ffa' : e.team];
      let best = -1e9;
      for (const p of list) {
        let d = 40;
        for (const q of this.ents.values()) if (q !== e && q.alive) {
          const h = far3(p, [q.s.x, q.s.z, this.world.levels ? q.s.y : undefined]), py = p[2] ?? this.world.gy(p[0], p[1]);
          if (h < 1.2) d = -100; else if (q.team !== e.team) d = Math.min(d, h - (h < 30 && this.world.sees(p[0], py + 1.6, p[1], q.s.x, q.s.y + 1.5, q.s.z) ? 15 : 0));
        }
        d += Math.random() * 6; if (d > best) { best = d; [x, z, y] = p; }
      }
    }
    const old = e.s, s = e.s = newState(x, (y ?? this.world.gy(x, z)) + .001, z);
    s.sn = old ? old.sn : 0; s.gr = 2; e.alive = true; e.st = 'live'; e.hist.length = 0;
    giveWeapon(s, 0, e.load, 0, undefined, this.dmz ? 2 : 5); s.slot = 0;
    s.ar = 100; s.res[0] = this.dmz ? 45 : 60; s.pl = 2; if (this.dmz) s.gr = 1;
    e.yaw = Math.atan2(x, z); e.pitch = 0; e.protect = this.now + (this.dmz ? 8000 : 1500);
    if (e.pl) this.to(e, ['spawn', R(e.yaw)]);
  }

  // --- invio eventi
  to(e, ev) { if (e.pl) e.pl.queue.push(ev); }
  all(ev, team) { for (const e of this.players.values()) if (team === undefined || e.team === team) this.to(e, ev); }
  say(txt, team) { this.all(['msg', txt], team); }

  startInfo(e) {
    return {
      t: 'start', mode: this.mode, map: this.map.id, me: e.id, team: e.team, now: this.now, ends: this.endsAt, limit: this.opts.limit, yaw: e.yaw,
      items: [...this.items.values()].map(i => this.itemRow(i)), open: this.boxes.filter(b => b.open).map(b => b.i),
      drops: this.boxes.filter(b => b.t === 'drop').map(b => [b.i, b.x, b.y, b.z]), ex: this.ex.map(x => [x.st, x.until]), roster: this.roster(), score: this.score,
    };
  }
  roster() { return [...this.ents.values()].filter(e => e.team !== BOT_TEAM || e.type === 'capo').map(e => [e.id, e.name, e.team, e.k, e.d, e.st, e.got, e.pl ? +!e.pl.gone : 1]); }
  pushRoster() { this.all(['ros', this.roster(), this.score]); }
  itemRow(i) { return [i.id, i.k, R(i.x), R(i.y), R(i.z), i.a ?? 0, i.b ?? 0]; }

  // --- comandi dei giocatori
  commands(e, list) {
    if (!e.alive || this.over) { for (const c of list) e.seq = Math.max(e.seq, c[0]); return; }
    for (const c of list) {
      if (!(c[0] > e.seq)) continue;
      e.seq = c[0];
      if (e.credit < 1 || !e.alive) continue; // piu' comandi del tempo reale: scartati
      e.credit--;
      e.yaw = c[2]; e.pitch = c[3];
      this.run(e, c, TICK, Math.max(this.now - 450, Math.min(this.now, c[5])));
      if (e.alive) this.interact(e, c[1]);
    }
  }
  run(e, c, dt, at) {
    const s = e.s;
    step(s, c, dt, this.world, {
      shot: (dirs, id, tier) => this.fire(e, dirs, id, tier, at),
      grenade: () => {
        const [dx, dy, dz] = dirOf(c[2], c[3]), ey = s.y + eye(s);
        this.nades.push({ id: this.nextId++, own: e, x: s.x + dx * .3, y: ey + dy * .3, z: s.z + dz * .3, vx: dx * 17 + s.vx * .5, vy: dy * 17 + 3, vz: dz * 17 + s.vz * .5, fuse: 2.6 });
      },
    });
    e.lastBtn = c[1];
  }
  enemy(a, b) { return a.team !== b.team; }

  fire(e, dirs, id, tier, at) {
    const s = e.s, def = WEAPONS[id], ox = s.x, oy = s.y + eye(s) * e.big, oz = s.z, hits = new Map();
    e.protect = 0; let end = null;
    const targets = [];
    for (const q of this.ents.values()) {
      if (!q.alive || q === e || !this.enemy(e, q)) continue;
      const p = e.pl ? this.rewind(q, at) : [q.s.x, q.s.y, q.s.z, height(q.s)];
      targets.push([q, p]);
    }
    for (const [dx, dy, dz] of dirs) {
      const w = this.world.ray(ox, oy, oz, dx, dy, dz, 260);
      let t = w.t, who = null, head = false;
      for (const [q, p] of targets) {
        const h = rayBody(ox, oy, oz, dx, dy, dz, t, p[0], p[1], p[2], p[3], q.big);
        if (h) { t = h.t; who = q; head = h.head; }
      }
      if (!end || who) end = [ox + dx * t, oy + dy * t, oz + dz * t, who ? 1 : 0];
      if (who) {
        const h = hits.get(who) || { dmg: 0, head: false };
        h.dmg += def.dmg * TIERS[tier].mul * falloff(def, t) * (head ? def.head : 1); h.head ||= head; hits.set(who, h);
      }
    }
    const ev = ['s', e.id, id, R(end[0]), R(end[1]), R(end[2]), end[3]];
    for (const q of this.players.values()) if (q !== e && (Math.hypot(q.s.x - ox, q.s.z - oz) < 170 || !q.alive)) this.to(q, ev);
    for (const [q, h] of hits) this.hurt(q, h.dmg * (e.ai ? this.botMul(e) : 1), e, id, h.head, end);
    // il rumore attira i bot
    for (const b of this.ents.values()) if (b.ai && b.alive && !b.ai.tgt && this.enemy(e, b) && Math.hypot(b.s.x - ox, b.s.z - oz) + (this.world.levels ? Math.abs(b.s.y - s.y) * 4 : 0) < (id === 4 ? 60 : 32) && !b.ai.hold) { b.ai.heard = [ox, oz, s.y]; }
  }
  botMul(e) { return (this.dmz ? this.map.big ? .22 : .15 : .36) * [.6, 1, 1.4][this.opts.diff] * (e.type === 'cecchino' ? 1.15 : 1); }

  rewind(q, at) {
    const h = q.hist;
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1][4] <= at) {
      const a = h[i - 1], b = h[i], k = Math.max(0, Math.min(1, (at - a[4]) / (b[4] - a[4] || 1)));
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, b[3]];
    }
    return h.length ? h[0] : [q.s.x, q.s.y, q.s.z, height(q.s)];
  }

  hurt(q, dmg, by, wid, head, at) {
    if (!q.alive || this.over || this.now < (q.protect || 0)) return;
    const s = q.s; dmg = Math.max(1, Math.round(dmg)); q.hitAt = this.now;
    const abs = Math.min(s.ar, dmg); s.ar -= abs; s.hp -= dmg - abs;
    if (by && by !== q) q.assists.set(by.id, this.now);
    if (q.ai && by) { q.ai.tgt ??= by; q.ai.alert = this.now + 9000; q.ai.last = [by.s.x, by.s.z, by.s.y]; }
    this.to(q, ['ow', by ? R(by.s.x) : 0, by ? R(by.s.z) : 0, dmg]);
    const dead = s.hp <= 0;
    if (by?.pl && by !== q) this.to(by, ['hit', q.id, dmg, +head, +dead, abs > 0 ? 1 : 0, ...at.slice(0, 3).map(v => R(v))]);
    if (!dead) return;
    const mates = [...this.players.values()].some(m => m !== q && m.team === q.team && m.alive && !m.s.dn);
    if (this.dmz && q.pl && !s.dn && mates) {
      s.dn = 1; s.hp = 100; s.ar = 0; q.bleed = BLEED_TIME; q.downBy = by; s.rl = 0;
      this.all(['down', q.id, by ? by.id : 0]); return;
    }
    this.kill(q, by, wid, head);
  }
  kill(q, by, wid, head) {
    q.alive = false; q.d++; q.s.hp = 0;
    if (by && by !== q) by.k++;
    this.all(['kill', q.id, q.name, q.team, by && by !== q ? by.id : 0, by && by !== q ? by.name : '', by ? by.team : -1, wid ?? -1, +!!head, R(q.s.x), R(q.s.y), R(q.s.z), R(q.yaw)]);
    if (!this.dmz) {
      if (by && by !== q && this.mode === 'tdm') this.score[by.team]++;
      q.respawn = this.now + 3500; this.dropGun(q); if (Math.random() < .5) this.drop('plate', q.s.x, q.s.y, q.s.z);
      const top = this.mode === 'tdm' ? Math.max(...Object.values(this.score)) : Math.max(...[...this.ents.values()].map(e => e.k));
      if (top >= this.opts.limit) this.finish();
    } else if (q.pl) {
      q.st = 'dead'; this.dropAll(q);
      this.say(`${q.name} è fuori gioco`);
      this.wipeCheck(q.team);
    } else {
      const { x, y, z } = q.s, rich = q.type === 'capo';
      const n = rich ? 5 : 1;
      for (let i = 0; i < n; i++) this.drop('cash', x, y, z, 50 * Math.ceil((1 + Math.random() * 6) * (rich ? 6 : q.type === 'corazzato' ? 2 : 1)));
      this.drop('ammo', x, y, z);
      if (Math.random() < .3 || q.type !== 'guardia') this.drop('plate', x, y, z);
      this.dropGun(q);
      if (rich) { this.drop('val', x, y, z, 7); this.drop('val', x, y, z, 6); this.drop('pack', x, y, z); this.say('Il Comandante è stato eliminato'); }
      setTimeout(() => this.ents.delete(q.id), 1500);
    }
    this.pushRoster();
  }
  wipeCheck(team) {
    // senza compagni in piedi non c'e' chi possa rianimare i feriti
    const sq = [...this.players.values()].filter(e => e.team === team);
    if (!sq.some(e => e.alive && !e.s.dn)) for (const e of sq) if (e.alive && e.s.dn) this.kill(e, e.downBy, -1, false);
  }

  // --- oggetti
  drop(k, x, y, z, a, b) {
    for (let i = 0; i < 8; i++) {
      const an = Math.random() * 6.28, r = .5 + Math.random() * 1.1, nx = x + Math.cos(an) * r, nz = z + Math.sin(an) * r;
      if (!this.world.free(nx, y + .1, nz, .5, .15) || !this.world.sees(x, y + .7, z, nx, y + .7, nz)) continue;
      x = nx; z = nz; break;
    }
    const it = { id: this.nextId++, k, x, y: this.world.floor(x, y + .3, z, .1), z, a, b, exp: this.dmz ? 0 : this.now + 45e3 };
    if (!this.dmz && this.items.size >= 30) this.take(this.items.values().next().value);
    this.items.set(it.id, it); this.all(['it+', this.itemRow(it)]);
  }
  /** Chi muore lascia a terra le armi che aveva. */
  dropGun(e) { const { x, y, z, w } = e.s; for (const i of [0, 1]) if (w[i]) this.drop('wpn', x, y, z, w[i][0], w[i][1]); }
  take(it) { this.items.delete(it.id); this.all(['it-', it.id]); }
  dropAll(e) {
    const s = e.s, { x, y, z } = s;
    if (s.cash) this.drop('cash', x, y, z, s.cash);
    for (const v of s.bag) this.drop('val', x, y, z, v);
    this.dropGun(e);
    for (let i = 0; i < Math.min(3, s.pl); i++) this.drop('plate', x, y, z);
    if (s.cap > 8) this.drop('pack', x, y, z);
    s.cash = 0; s.bag = [];
  }
  openBox(b) {
    b.open = true; this.all(['box', b.i]);
    const { x, y, z } = b, c = (lo, hi) => 50 * Math.round((lo + Math.random() * (hi - lo)) / 50);
    const val = (lo, hi) => this.drop('val', x, y, z, lo + Math.floor(Math.random() * (hi - lo + 1)));
    const wpn = () => this.drop('wpn', x, y, z, 1 + Math.floor(Math.random() * 5), Math.random() < .15 ? 2 : Math.random() < .5 ? 1 : 0);
    if (b.t === 'scorte') { this.drop('cash', x, y, z, c(150, 700)); this.drop('ammo', x, y, z); val(0, 3); if (Math.random() < .4) this.drop('plate', x, y, z); if (Math.random() < .3) this.drop('gren', x, y, z); if (Math.random() < .08) this.drop('pack', x, y, z); }
    if (b.t === 'armi') { wpn(); if (Math.random() < .35) wpn(); this.drop('ammo', x, y, z); this.drop('ammo', x, y, z); if (Math.random() < .5) this.drop('gren', x, y, z); }
    if (b.t === 'medico') { this.drop('plate', x, y, z); this.drop('plate', x, y, z); this.drop('val', x, y, z, 2); if (Math.random() < .35) this.drop('val', x, y, z, 5); }
    if (b.t === 'forte') { this.drop('cash', x, y, z, c(1500, 3500)); val(3, 5); val(4, 6); if (Math.random() < .2) this.drop('val', x, y, z, 7); }
    if (b.t === 'drop') { this.drop('cash', x, y, z, c(2000, 4000)); this.drop('wpn', x, y, z, pick([2, 4, 5]), 2); this.drop('wpn', x, y, z, pick([1, 2, 3]), 2); this.drop('pack', x, y, z); this.drop('plate', x, y, z); this.drop('plate', x, y, z); val(5, 7); }
  }
  autoPick(e) {
    const s = e.s; if (s.dn) return;
    for (const it of this.items.values()) {
      if (Math.abs(it.x - s.x) > 1.3 || Math.abs(it.z - s.z) > 1.3 || Math.abs(it.y - s.y) > 1.5) continue;
      let txt = null;
      if (it.k === 'cash') { s.cash += it.a; txt = `+$${it.a}`; }
      else if (it.k === 'plate' && s.pl < MAX_PLATES) { s.pl++; txt = '+1 piastra'; }
      else if (it.k === 'gren' && s.gr < MAX_GREN) { s.gr++; txt = '+1 granata'; }
      else if (it.k === 'ammo' && this.refill(s, 1)) txt = '+ munizioni';
      else if (it.k === 'pack' && s.cap < 12) { s.cap = 12; txt = 'Zaino grande'; }
      else if (it.k === 'wpn' && !this.dmz && s.w.some((w, i) => i < 2 && w && w[0] === it.a && w[1] >= (it.b ?? 0)) && this.refill(s, 1)) txt = '+ munizioni';
      if (txt) { this.take(it); this.to(e, ['got', txt]); }
    }
  }
  refill(s, mags) {
    let any = false;
    for (const w of s.w) if (w) { const d = WEAPONS[w[0]], cap = d.mag * 8; if (s.res[w[0]] < cap) { s.res[w[0]] = Math.min(cap, s.res[w[0]] + d.mag * mags); any = true; } }
    return any;
  }

  /** Cio' con cui il giocatore puo' interagire adesso. */
  findUse(e) {
    const s = e.s, near = (x, y, z, r) => Math.hypot(x - s.x, z - s.z) < r && Math.abs(y - s.y) < 1.7;
    if (s.dn) return null;
    if (this.dmz) for (const m of this.players.values()) if (m !== e && m.team === e.team && m.alive && m.s.dn && near(m.s.x, m.s.y, m.s.z, 2)) return { k: 'rev', id: m.id, time: REVIVE_TIME, m };
    const [dx, , dz] = dirOf(e.yaw, 0); let best = null, bs = 1.1;
    for (const it of this.items.values()) {
      if ((it.k !== 'val' && it.k !== 'wpn') || !near(it.x, it.y, it.z, 2.3)) continue;
      const ax = it.x - s.x, az = it.z - s.z, d = Math.hypot(ax, az) || .01, sc = d / 2.3 - (ax * dx + az * dz) / d * .9;
      if (sc < bs) { bs = sc; best = { k: 'it', id: it.id, time: 0, it }; }
    }
    if (best || !this.dmz) return best;
    for (const b of this.boxes) if (!b.open && near(b.x, b.y, b.z, 2)) return { k: 'box', id: b.i, time: BOX_TYPES[b.t].time, b };
    for (let i = 0; i < this.ex.length; i++) { const x = this.map.extracts[i]; if (this.ex[i].st === 0 && near(x[0], this.world.gy(x[0], x[1]), x[1], 3)) return { k: 'ex', id: i, time: EXTRACT.call }; }
    for (const [x, z, y] of this.map.shops) if (near(x, y ?? this.world.gy(x, z + 1), z, 2.6)) return { k: 'shop', id: 0, time: 0 };
    return null;
  }
  interact(e, btn) {
    const on = btn & BTN.USE;
    if (!on) { e.useT = 0; e.latch = false; return; }
    if (e.latch) return;
    const u = this.findUse(e);
    if (!u) { e.useT = 0; return; }
    const key = u.k + u.id; if (key !== e.useId) { e.useId = key; e.useT = 0; }
    e.useT += TICK; if (e.useT < u.time) return;
    e.useT = 0; e.latch = true; const s = e.s;
    if (u.k === 'box') { if (!u.b.open) this.openBox(u.b); }
    else if (u.k === 'rev') { Object.assign(u.m.s, { dn: 0, hp: 50 }); this.all(['up', u.m.id, e.id]); }
    else if (u.k === 'shop') this.to(e, ['shop']);
    else if (u.k === 'ex') this.callHeli(u.id, e);
    else if (u.it.k === 'val') {
      if (s.bag.length >= s.cap) { // zaino pieno: scambia con l'oggetto peggiore
        const worst = s.bag.reduce((b, v, i) => VALS[v][1] < VALS[s.bag[b]][1] ? i : b, 0);
        if (VALS[s.bag[worst]][1] >= VALS[u.it.a][1]) return this.to(e, ['got', 'Zaino pieno']);
        this.drop('val', s.x, s.y, s.z, s.bag.splice(worst, 1)[0]);
      }
      s.bag.push(u.it.a); this.take(u.it); this.to(e, ['got', `${VALS[u.it.a][0]} · $${VALS[u.it.a][1]}`]);
    } else {
      const slot = !s.w[0] ? 0 : !s.w[1] ? 1 : s.slot === 1 ? 1 : 0, old = s.w[slot], { a, b } = u.it;
      this.take(u.it); if (old) this.drop('wpn', s.x, s.y, s.z, old[0], old[1]);
      giveWeapon(s, slot, a, b, undefined, 1); s.slot = slot; s.sw = .38; s.rl = 0;
      this.to(e, ['got', `${WEAPONS[a].name} · ${TIERS[b].name}`]);
    }
  }
  buy(e, i) {
    const it = SHOP[i], s = e.s;
    if (!this.dmz || !it || !e.alive || s.dn || !this.map.shops.some(([x, z, y]) => Math.hypot(x - s.x, z - s.z) < 4 && Math.abs((y ?? s.y) - s.y) < 2)) return;
    const no = t => this.to(e, ['got', t]);
    if (s.cash < it.cost) return no('Contanti insufficienti');
    if (it.k === 'plate') { if (s.pl >= MAX_PLATES) return no('Piastre al massimo'); s.pl = Math.min(MAX_PLATES, s.pl + 2); }
    if (it.k === 'ammo' && !this.refill(s, 4)) return no('Munizioni al massimo');
    if (it.k === 'gren') { if (s.gr >= MAX_GREN) return no('Granate al massimo'); s.gr = Math.min(MAX_GREN, s.gr + 2); }
    if (it.k === 'pack') { if (s.cap > 8) return no('Hai già lo zaino grande'); s.cap = 12; }
    if (it.k === 'wpn') this.drop('wpn', s.x, s.y, s.z, 2, 1);
    if (it.k === 'back') {
      const m = [...this.players.values()].find(q => q.team === e.team && q.st === 'dead' && !q.pl.gone);
      if (!m) return no('Nessun compagno da richiamare');
      this.spawn(m); const [x, z, y] = this.nav.near(s.x, s.z, 4, s.y); m.s.x = x; m.s.z = z; m.s.y = y + .001; m.s.w[0] = null; m.s.slot = 2;
      this.say(`${m.name} è tornato in gioco`, e.team); this.pushRoster();
    }
    s.cash -= it.cost; no(`Acquistato: ${it.name}`);
  }
  ping(e) {
    if (!e.alive || this.now < (e.pingAt || 0)) return; e.pingAt = this.now + 600;
    const [dx, dy, dz] = dirOf(e.yaw, e.pitch), s = e.s, oy = s.y + eye(s);
    let t = this.world.ray(s.x, oy, s.z, dx, dy, dz, 230).t, foe = 0;
    for (const q of this.ents.values()) if (q.alive && this.enemy(e, q)) { const h = rayBody(s.x, oy, s.z, dx, dy, dz, t, q.s.x, q.s.y, q.s.z, height(q.s) + .2, 1.3); if (h) { t = h.t; foe = 1; } }
    this.all(['ping', e.id, R(s.x + dx * t), R(oy + dy * t), R(s.z + dz * t), foe], e.team);
  }

  // --- estrazione
  callHeli(i, e) {
    const x = this.ex[i], name = this.map.extracts[i][2];
    x.st = 1; x.until = this.now + EXTRACT.inbound * 1e3; this.all(['ex', i, 1, x.until]);
    this.say(`Elicottero in arrivo: ${name}`);
    // rinforzi nemici convergono sulla zona
    if ([...this.ents.values()].filter(b => b.ai && b.alive).length < 45) for (let k = 0; k < 4; k++) {
      const a = Math.random() * 6.28, D = this.map.big ? 38 : 24, [px, pz] = [this.map.extracts[i][0] + Math.cos(a) * D, this.map.extracts[i][1] + Math.sin(a) * D];
      const [qx, qz] = this.map.extracts[i], qy = this.world.gy(qx, qz), b = this.raidBot(px, pz, 4, 'guardia', qy); b.ai.heard = [qx, qz, qy]; b.ai.home = [qx, qz, 12, qy];
    }
  }
  tickHeli() {
    this.ex.forEach((x, i) => {
      if (!x.st || this.now < x.until) return;
      const [ex, ez, name] = this.map.extracts[i];
      if (x.st === 1) { x.st = 2; x.until = this.now + EXTRACT.landed * 1e3; this.say(`Elicottero a terra: ${name}. Resta nel cerchio!`); }
      else if (x.st === 2) {
        x.st = 3; x.until = this.now + EXTRACT.cooldown * 1e3;
        for (const e of this.players.values()) if (e.alive && Math.hypot(e.s.x - ex, e.s.z - ez) < EXTRACT.radius && e.s.y < this.world.gy(ex, ez) + 4 && e.s.y > this.world.gy(ex, ez) - 1.5) {
          e.got = e.s.cash + e.s.bag.reduce((a, v) => a + VALS[v][1], 0); e.st = 'out'; e.alive = false;
          this.say(`${e.name} è estratto con $${e.got}`); this.to(e, ['out', e.got]);
        }
        for (const t of [0, 1]) this.wipeCheck(t);
        this.pushRoster();
      } else x.st = 0;
      this.all(['ex', i, x.st, x.until]);
    });
  }

  // --- ciclo a 20 Hz
  tick(dt) {
    this.now = performance.now() - this.t0;
    if (this.over) return;
    this.pathBudget = 3;
    for (const e of this.ents.values()) {
      if (e.pl) {
        e.credit = Math.min(40, (e.credit ?? 20) + dt * 62);
        if (e.pl.gone && this.now - e.pl.gone > 60e3 && e.st === 'live' && this.dmz) { if (e.alive) this.kill(e, null); else e.st = 'dead'; }
      }
      if (!e.alive) { if (!this.dmz && e.respawn && this.now > e.respawn && !e.pl?.gone) { e.respawn = 0; this.spawn(e); } continue; }
      if (e.ai) botThink(this, e, dt);
      const s = e.s; if (!e.alive) continue;
      if (this.map.ship && s.y < .6) { this.kill(e, null, -3); continue; } // uomo in mare
      if (s.dn) {
        const helped = [...this.players.values()].some(m => m.useId === 'rev' + e.id && m.useT > 0);
        if (!helped) { e.bleed -= dt; s.hp = Math.max(1, Math.round(100 * e.bleed / BLEED_TIME)); if (e.bleed <= 0) { this.kill(e, e.downBy, -1); continue; } }
      } else if (s.hp < 100 && e.pl && this.now - e.hitAt > 4000) s.hp = Math.min(100, s.hp + dt * 28);
      else if (!e.pl && !this.dmz && s.hp < 100 && this.now - e.hitAt > 6000) s.hp = Math.min(100, s.hp + dt * 20);
      e.hist.push([s.x, s.y, s.z, height(s), this.now]); if (e.hist.length > 16) e.hist.shift();
      if (e.pl) this.autoPick(e);
    }
    if (!this.dmz) for (const it of this.items.values()) if (it.exp < this.now) this.take(it);
    this.tickNades(dt);
    if (this.dmz) {
      this.tickHeli();
      if (this.dropAt && this.now > this.dropAt) {
        this.dropAt = 0; const [px, pz] = pick(this.map.drops); let x, z, y;
        for (let i = 0; i < 20; i++) { [x, z, y] = this.nav.near(px, pz, 10); if (!this.world.ray(x, y + 1, z, 0, 1, 0, 30).hit) break; } // allo scoperto
        const b = { i: this.boxes.length, x, y, z, t: 'drop', open: false }; this.boxes.push(b); this.all(['drop', b.i, x, y, z]); this.say('Lancio di rifornimenti segnato sulla mappa');
      }
      for (const m of [180, 60]) if (this['w' + m] === undefined && this.endsAt - this.now < m * 1e3 && this.len > m) { this['w' + m] = 1; this.say(`Ancora ${m / 60} minut${m > 60 ? 'i' : 'o'} per estrarre`); }
      if (![...this.players.values()].some(e => e.alive)) this.finish();
    }
    if (this.now >= this.endsAt) this.finish();
  }
  tickNades(dt) {
    for (const g of this.nades) {
      g.fuse -= dt;
      for (let k = 0; k < 2; k++) {
        const h = dt / 2; g.vy -= 16 * h;
        const v = Math.hypot(g.vx, g.vy, g.vz); if (v < .02) continue;
        const d = [g.vx / v, g.vy / v, g.vz / v], r = this.world.ray(g.x, g.y, g.z, ...d, v * h + .08);
        if (r.hit) {
          const t = Math.max(0, r.t - .08); g.x += d[0] * t; g.y += d[1] * t; g.z += d[2] * t;
          const n = g.vx * r.nx + g.vy * r.ny + g.vz * r.nz;
          g.vx = (g.vx - 1.5 * n * r.nx) * .62; g.vy = (g.vy - 1.5 * n * r.ny) * .62; g.vz = (g.vz - 1.5 * n * r.nz) * .62;
          if (r.ny > 0 && Math.abs(g.vy) < .8) g.vy = 0;
        } else { g.x += g.vx * h; g.y += g.vy * h; g.z += g.vz * h; }
      }
      if (g.fuse > 0) continue;
      this.all(['boom', R(g.x), R(g.y), R(g.z)]);
      for (const q of this.ents.values()) {
        if (!q.alive || (q !== g.own && !this.enemy(q, g.own))) continue;
        const cy = q.s.y + height(q.s) * .5, d = Math.hypot(q.s.x - g.x, cy - g.y, q.s.z - g.z);
        if (d < 7 && this.world.sees(g.x, g.y + .15, g.z, q.s.x, cy, q.s.z)) this.hurt(q, 165 * (1 - d / 7.5), g.own, -2, false, [q.s.x, cy, q.s.z]);
      }
    }
    this.nades = this.nades.filter(g => g.fuse > 0);
  }

  row(e) {
    const s = e.s, b = e.lastBtn || 0;
    const fl = (s.cr ? FLAG.CROUCH : 0) | (s.dn ? FLAG.DOWN : 0) | (s.rl > 0 ? FLAG.RELOAD : 0) | (s.sp ? FLAG.SPRINT : 0) | (b & BTN.ADS ? FLAG.ADS : 0) | (s.gd ? FLAG.GROUND : 0) | (s.pt > 0 ? FLAG.PLATE : 0);
    return [e.id, R(s.x), R(s.y), R(s.z), R(e.yaw), R(e.pitch), fl, s.w[s.slot][0], e.team, e.type === 'capo' ? 2 : e.type === 'corazzato' ? 1 : 0, e.pl || !this.dmz ? Math.ceil(s.hp) : 0];
  }
  snapshots() {
    const g = this.nades.map(n => [n.id, R(n.x), R(n.y), R(n.z)]);
    const rows = new Map(); for (const e of this.ents.values()) if (e.alive) rows.set(e, this.row(e));
    for (const e of this.players.values()) {
      const pl = e.pl; if (pl.gone) { pl.queue.length = 0; continue; }
      let eye = e, sp = 0;
      if (!e.alive && this.dmz) { eye = [...this.players.values()].find(m => m.alive && m.team === e.team) || [...this.players.values()].find(m => m.alive) || e; if (eye !== e) sp = eye.id; }
      const out = [];
      for (const [q, r] of rows) if (q !== e && (q.team === e.team || Math.hypot(q.s.x - eye.s.x, q.s.z - eye.s.z) < 165)) out.push(r);
      const m = { t: 's', n: Math.round(this.now), e: out, g };
      if (e.alive) {
        const s = { ...e.s }; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) s[k] = Math.round(s[k] * 1e5) / 1e5;
        m.q = e.seq; m.s = s; const u = this.findUse(e); if (u) m.u = [u.k, u.id, u.time ? R(Math.min(1, e.useT / u.time)) : 0];
      } else { m.dead = 1; m.sp = sp; if (e.respawn) m.r = Math.max(0, Math.ceil((e.respawn - this.now) / 1e3)); }
      if (pl.queue.length) { m.ev = pl.queue; pl.queue = []; }
      pl.send(m);
    }
  }

  finish() {
    if (this.over) return; this.over = true;
    let win = null; const rows = this.roster();
    if (this.dmz) {
      for (const e of this.players.values()) if (e.st === 'live') e.st = 'mia';
      this.score = { 0: 0, 1: 0 }; for (const e of this.players.values()) this.score[e.team] += e.got;
    }
    if (this.mode === 'ffa') { const top = [...rows].sort((a, b) => b[3] - a[3]); win = top[0] && top[0][3] !== top[1]?.[3] ? top[0][2] : null; }
    else win = this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1;
    this.snapshots();
    this.onEnd({ t: 'end', mode: this.mode, win, score: this.score, rows: this.roster().filter(r => r[2] !== BOT_TEAM) });
  }
}
