import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap } from '../shared/map.js';
import { World, newState, giveWeapon, step } from '../shared/sim.js';
import { BTN, TICK, VALS, EXTRACT } from '../shared/defs.js';
import { Nav } from '../server/nav.js';
import { Match } from '../server/match.js';

const pl = (id, team) => ({ id, name: id, team, load: 2, queue: [], gone: 0, out: [], send(m) { this.out.push(m); } });
const mk = (mode, n = 2, o = {}) => { let end = null; const ps = Array.from({ length: n }, (_, i) => pl('g' + i, i % 2)); const m = new Match({}, ps, { mode, limit: 15, mins: 12, diff: 1, bots: true, map: mode === 'dmz' ? 'porto' : 'molo', ...o }, e => { end = e; }); return { m, ps, ents: [...m.players.values()], end: () => end }; };
const stroll = (m, sec) => { for (let i = 0; i < sec * 20; i++) { m.t0 -= 50; m.tick(.05); m.snapshots(); } };

for (const mode of ['tdm', 'dmz']) test(`mappa ${mode}: rientri, casse ed estrazioni raggiungibili`, () => {
  const map = getMap(mode === 'dmz' ? 'porto' : 'molo'), w = new World(map), n = new Nav(w);
  const pts = mode === 'dmz' ? [...map.extracts, ...map.spawns.squads] : [...map.spawns[0], ...map.spawns[1], ...map.spawns.ffa];
  for (const [x, z] of pts) { assert.ok(w.free(x, .07, z, 1.8), `punto occupato ${x},${z}`); assert.ok(n.walkable(x, z)); }
  if (mode === 'dmz') for (const [x, z] of map.shops) { const [a, b] = n.pos(n.snap(x, z)); assert.ok(Math.hypot(a - x, b - z) < 2.5); }
});

test('città fantasma: tutto raggiungibile a piedi, quote diverse, corpi mai nel vuoto', () => {
  const map = getMap('citta'), w = new World(map), n = new Nav(w), from = map.spawns.squads[0];
  const all = [...map.extracts, ...map.spawns.squads, ...map.spawns[0], ...map.spawns[1], ...map.spawns.ffa, ...map.drops, map.boss];
  for (const [x, z] of all) { const y = w.gy(x, z); assert.ok(y > 0 && w.free(x, y + .07, z, 1.8), `punto occupato ${x},${z}`); assert.ok(n.walkable(x, z), `non percorribile ${x},${z}`); assert.ok(n.path(...from, x, z), `irraggiungibile ${x},${z}`); }
  for (const { x, z, t } of map.loot) { const [a, b] = n.pos(n.snap(x, z)); assert.ok(Math.hypot(a - x, b - z) < 1.8, `cassa ${t} ${x},${z}`); }
  for (const [x, z] of map.shops) { const [a, b] = n.pos(n.snap(x, z)); assert.ok(Math.hypot(a - x, b - z) < 2.5); }
  for (const [x, y, z] of map.snipers) { assert.ok(w.free(x, y + .02, z, 1.8)); assert.ok(y - w.floor(x, y + .1, z) < .1); }
  // un pedone vero segue i percorsi: strada, scala, palestra, cancello, cortile, rampa
  const s = newState(8, w.gy(8, -14) + .01, -14); let q = 0;
  for (const [tx, tz] of [[8, 25], [-24, 20], [-18, -14], [-46, -36], [46, -34]]) {
    const p = n.path(s.x, s.z, tx, tz); assert.ok(p, `percorso ${tx},${tz}`); let k = 0;
    while (p.length && k++ < 3000) { const [a, b] = p[0]; if (Math.hypot(a - s.x, b - s.z) < .5) { p.shift(); continue; } step(s, [q++, BTN.F, Math.atan2(s.x - a, s.z - b), 0, -1, 0], TICK, w); }
    assert.ok(!p.length, `bloccato a ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)} verso ${tx},${tz}`); assert.ok(Math.abs(s.y - w.gy(s.x, s.z)) < .5);
  }
});

test('città fantasma: raid ed estrazione su terreno rialzato, deathmatch con bot', () => {
  const { m, ents: [a] } = mk('dmz', 2, { map: 'citta' }); const bots = [...m.ents.values()].filter(e => e.ai); assert.ok(bots.length > 10 && bots.length < 30, `bot ${bots.length}`);
  for (const e of bots) { assert.ok(e.s.y > .02, 'bot sotto terra'); m.ents.delete(e.id); }
  const [x, z] = m.map.extracts[0]; Object.assign(a.s, { x, z, y: m.world.gy(x, z), cash: 300 }); let q = 0; for (let i = 0; i < 100; i++) { a.credit = 10; m.commands(a, [[++q, BTN.USE, 0, 0, -1, 0]]); } assert.equal(m.ex[0].st, 1);
  for (const e of [...m.ents.values()]) if (e.ai) m.ents.delete(e.id); stroll(m, EXTRACT.inbound + EXTRACT.landed + 1); assert.equal(a.st, 'out');
  const d = mk('ffa', 1, { map: 'citta' }); stroll(d.m, 120); const k = [...d.m.ents.values()].reduce((s, e) => s + e.k, 0); assert.ok(k > 2, `uccisioni ${k}`);
});

test('la scala porta al tetto e i muri fermano', () => {
  const map = { hx: 20, hz: 20, boxes: [] };
  for (let i = 0; i < 10; i++) map.boxes.push({ x0: -1, x1: 1, z0: -2 - .42 * (i + 1), z1: -2 - .42 * i, y0: 0, y1: .32 * (i + 1) });
  map.boxes.push({ x0: -3, x1: 3, z0: -12, z1: -6.2, y0: 3, y1: 3.2 }, { x0: -3, x1: 3, z0: -12.2, z1: -12, y0: 3.2, y1: 6 });
  const w = new World(map), s = newState(0, 0, 0); for (let i = 0; i < 240; i++) step(s, [i, BTN.F, 0, 0, -1, 0], TICK, w);
  assert.ok(Math.abs(s.y - 3.2) < .01, `y=${s.y}`); assert.ok(s.z >= -11.66 && s.z < -11, `z=${s.z}`);
});

test('client e server simulano allo stesso modo', () => {
  const w = new World(getMap('dmz')), a = newState(-100, 0, 100); giveWeapon(a, 0, 2, 0); a.slot = 0; const b = structuredClone(a);
  for (let i = 0; i < 1500; i++) { const c = [i, (i * 2654435761 >>> 7) & 511, Math.sin(i / 90) * 3, 0, -1, 0]; step(a, c, TICK, w); step(b, JSON.parse(JSON.stringify(c)), TICK, w, { shot() {} }); }
  assert.deepEqual(a, b);
});

test('deathmatch: un colpo a bersaglio toglie vita, il limite chiude la partita', () => {
  const { m, ents: [a, b], end } = mk('tdm', 2, { bots: false }); a.protect = b.protect = 0;
  Object.assign(a.s, { x: -5, y: 0, z: -24 }); Object.assign(b.s, { x: 0, y: 0, z: -24 }); m.now = 5000;
  m.fire(a, [[1, 0, 0]], 2, 0, 5000); assert.ok(b.s.hp + b.s.ar < 150);
  for (let i = 0; i < 15; i++) { b.alive = true; b.s.hp = 1; b.s.ar = 0; b.protect = 0; m.hurt(b, 50, a, 2, false, [0, 0, 0]); }
  assert.equal(end().win, 0);
});

test('comandi in eccesso (speedhack) vengono scartati', () => {
  const { m, ents: [a] } = mk('tdm', 1, { bots: false }); a.credit = 5; const z = [a.s.x, a.s.z];
  m.commands(a, Array.from({ length: 40 }, (_, i) => [i + 1, BTN.F | BTN.SPRINT, a.yaw, 0, -1, 0])); assert.ok(Math.hypot(a.s.x - z[0], a.s.z - z[1]) < .7);
});

test('estrazione: a terra, rianimazione, elicottero, bottino contato', () => {
  const { m, ents, end } = mk('dmz', 6); const [a, , c] = ents; for (const e of [...m.ents.values()]) if (e.ai) m.ents.delete(e.id);
  assert.equal(ents.filter(e => e.team === 0).length, 3);
  c.protect = 0; m.hurt(c, 999, ents[1], 2, false, [0, 0, 0]); assert.equal(c.s.dn, 1); assert.ok(c.alive);
  const [ex, ez] = m.map.extracts[0]; Object.assign(a.s, { x: ex, z: ez, y: 0 }); Object.assign(c.s, { x: ex + 1.2, z: ez, y: 0 });
  a.credit = 1e9; let q = 0; const hold = n => { for (let i = 0; i < n; i++) { a.credit = 10; m.commands(a, [[++q, BTN.USE, 0, 0, -1, 0]]); } a.credit = 10; m.commands(a, [[++q, 0, 0, 0, -1, 0]]); };
  hold(190); assert.equal(c.s.dn, 0, 'rianimato'); hold(100); assert.equal(m.ex[0].st, 1);
  for (const e of [...m.ents.values()]) if (e.ai) m.ents.delete(e.id);
  a.s.cash = 700; a.s.bag = [6]; stroll(m, EXTRACT.inbound + EXTRACT.landed + 1); assert.equal(a.st, 'out'); assert.equal(a.got, 700 + VALS[6][1]);
  for (const e of ents) if (e.alive) m.kill(e, null); stroll(m, .2); assert.equal(end().win, 0);
});

test('simulazione completa con soli bot in corsa: nessun errore, bot che combattono', () => {
  const { m, ps } = mk('ffa', 1); stroll(m, 150); const k = [...m.ents.values()].reduce((s, e) => s + e.k, 0); assert.ok(k > 3, `uccisioni ${k}`); assert.ok(ps[0].out.length > 100);
  const d = mk('dmz', 1); const e = d.ents[0]; Object.assign(e.s, { x: -72, z: -56, y: 0, hp: 1e6 }); const t = performance.now(); stroll(d.m, 60); console.log('dmz ms/tick', ((performance.now() - t) / 1200).toFixed(3), 'byte/snapshot', JSON.stringify(d.ps[0].out.at(-1)).length); assert.ok(e.s.hp < 1e6, 'i bot non sparano mai');
});

test('bottino: cassa, oggetto nello zaino, zaino pieno, distributore', () => {
  const { m, ents: [a] } = mk('dmz', 1); for (const e of [...m.ents.values()]) if (e.ai) m.ents.delete(e.id);
  let q = 0; const press = n => { for (let i = 0; i <= n; i++) { a.credit = 10; m.commands(a, [[++q, i < n ? BTN.USE : 0, a.yaw, 0, -1, 0]]); } };
  const b = m.boxes.find(x => x.t === 'forte'), [x, z] = m.nav.pos(m.nav.snap(b.x, b.z)); Object.assign(a.s, { x, z, y: .06 });
  press(300); assert.ok(b.open); assert.ok(m.items.size >= 3);
  m.items.clear(); a.s.bag = [0, 1, 2, 3, 4, 5, 6, 0]; m.drop('val', a.s.x, a.s.y, a.s.z, 7); for (const it of m.items.values()) Object.assign(it, { x: a.s.x, z: a.s.z }); press(2); // drop sparge a caso: qui serve a portata di mano
  assert.equal(a.s.bag.length, 8); assert.ok(a.s.bag.includes(7)); assert.equal(m.items.size, 1, 'il pezzo peggiore torna a terra');
  const [sx, sz] = m.map.shops[0]; Object.assign(a.s, { x: sx + 1.5, z: sz, cash: 5000, pl: 0 }); m.buy(a, 0); assert.equal(a.s.pl, 2); assert.equal(a.s.cash, 3500);
  Object.assign(a.s, { x: 0, z: 0 }); m.buy(a, 0); assert.equal(a.s.cash, 3500, 'lontano dal distributore non si compra');
});
