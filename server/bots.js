// Intelligenza dei bot: pattuglia, sente gli spari, insegue, spara a raffiche.
import { BTN, WEAPONS } from '../shared/defs.js';
import { eye, height } from '../shared/sim.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Le chiome nascondono chi sta lontano, come succede a chi gioca. */
function leafy(m, ax, az, bx, bz, d) {
  if (d < 14) return false; const t = m.trees ??= m.map.decor.filter(q => q.t === 'tree'), dx = (bx - ax) / d, dz = (bz - az) / d;
  return t.some(q => { const x = q.x - ax, z = q.z - az, k = x * dx + z * dz; return k > 2 && k < d - 1 && Math.abs(x * dz - z * dx) < 2.2 * q.s; });
}
function look(m, e) {
  const a = e.ai, s = e.s, ey = s.y + eye(s) * e.big; let best = null, bd = 1e9;
  const range = e.type === 'cecchino' ? [45, 55, 68][m.opts.diff] : m.dmz ? (m.map.big ? [26, 34, 44] : [17, 24, 34])[m.opts.diff] : 70, alert = m.now < (a.alert || 0);
  for (const q of m.ents.values()) {
    if (!q.alive || q.team === e.team || q.s.dn || (m.dmz && m.now < (q.protect || 0))) continue;
    const dx = q.s.x - s.x, dz = q.s.z - s.z, d = Math.hypot(dx, dz);
    if (d > range * (q.s.cr ? .75 : 1) * (alert ? 1.3 : 1) || d > bd) continue;
    const front = -Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz;
    if (!alert && d > 6 && front < d * .25) continue;
    if (!m.world.sees(s.x, ey, s.z, q.s.x, q.s.y + height(q.s) * .8, q.s.z) || (m.dmz && s.y < 3 && leafy(m, s.x, s.z, q.s.x, q.s.z, d))) continue;
    bd = d; best = q;
  }
  return best;
}
function go(m, e, x, z, y) {
  if (m.pathBudget <= 0) return false;
  m.pathBudget--; e.ai.path = m.nav.path(e.s.x, e.s.z, x, z, e.s.y, y); return true;
}

/** Pochi bot alla volta sparano allo stesso bersaglio: gli altri si muovono e tengono la mira. */
function turnToFire(m, e, q) {
  const l = q.firedBy ??= new Map(); for (const [k, t] of l) if (t < m.now) l.delete(k);
  if (!l.has(e.id) && l.size >= [1, 2, 4][m.opts.diff]) return false; l.set(e.id, m.now + 900); return true;
}

export function botThink(m, e, dt) {
  const a = e.ai, s = e.s, now = m.now, def = WEAPONS[s.w[s.slot][0]];
  // lontano da tutti: dorme
  if (m.dmz && now > (a.lodAt || 0)) {
    a.lodAt = now + 500; a.sleep = true;
    for (const p of m.players.values()) if (p.alive && Math.hypot(p.s.x - s.x, p.s.z - s.z) < 110) { a.sleep = false; break; }
  }
  if (a.sleep && !a.heard && !a.path) return;

  if (now > a.next) {
    a.next = now + 200 + Math.random() * 100;
    const t = look(m, e);
    if (t) {
      if (t !== a.seen) { a.seen = t; a.seenAt = now + ([1150, 800, 450][m.opts.diff] + Math.random() * 300) * (now < (a.alert || 0) ? .6 : 1); a.err = [.18, .14, .11][m.opts.diff]; }
      a.tgt = t; a.last = [t.s.x, t.s.z, t.s.y]; a.lostAt = now; a.heard = null; a.vis = true;
      if (!a.called && m.dmz) { // avvisa i vicini
        a.called = true;
        for (const b of m.ents.values()) if (b.ai && b !== e && b.team === e.team && b.alive && !b.ai.tgt && !b.ai.hold && Math.hypot(b.s.x - s.x, b.s.z - s.z) + (m.world.levels ? Math.abs(b.s.y - s.y) * 2 : 0) < (m.map.big ? [9, 13, 18] : [4, 8, 14])[m.opts.diff]) b.ai.heard = [t.s.x, t.s.z, t.s.y];
      }
    } else a.vis = false;
    if (a.tgt && (!a.tgt.alive || a.tgt.s.dn || (!a.vis && now - (a.lostAt || 0) > 7000))) { a.tgt = a.seen = null; a.path = null; a.called = false; }
  }

  let btn = 0, yaw = e.yaw, pitch = 0, mvx = 0, mvz = 0, turn = 5, run = false;
  const follow = () => {
    while (a.path?.length && Math.hypot(a.path[0][0] - s.x, a.path[0][1] - s.z) < .55) a.path.shift();
    if (!a.path?.length || (m.world.levels && Math.abs(a.path[0][2] - s.y) > 1.6)) { a.path = null; return false; }
    // salta avanti se il nodo successivo e' raggiungibile in linea retta
    mvx = a.path[0][0] - s.x; mvz = a.path[0][1] - s.z; return true;
  };
  const faceMove = () => { if (mvx || mvz) yaw = Math.atan2(-mvx, -mvz); };

  if (a.tgt && a.vis) {
    const q = a.tgt, dx = q.s.x - s.x, dz = q.s.z - s.z, d = Math.hypot(dx, dz);
    a.err = Math.max([.055, .034, .017][m.opts.diff], a.err - dt * [.03, .038, .045][m.opts.diff]);
    if (now > (a.errAt || 0)) { a.errAt = now + 260; const k = a.err * (Math.hypot(q.s.vx, q.s.vz) > 5.5 ? 1.5 : 1); a.tx = (Math.random() * 2 - 1) * k; a.ty = (Math.random() * 2 - 1) * k * .7; }
    a.ex += ((a.tx || 0) - a.ex) * .3; a.ey += ((a.ty || 0) - a.ey) * .3;
    yaw = Math.atan2(-dx, -dz) + a.ex;
    pitch = Math.atan2(q.s.y + height(q.s) * .72 - (s.y + eye(s) * e.big), d) + a.ey; turn = 9;
    if (now > a.seenAt && Math.abs(wrap(yaw - e.yaw)) < .12) {
      if (now > (a.burst || 0)) { a.burst = now + (def.auto ? 350 + Math.random() * 450 : 60) + (a.rest = 350 + Math.random() * 600 + (def.auto ? 0 : 60000 / def.rpm)); a.stop = a.burst - a.rest; }
      if (now < a.stop && turnToFire(m, e, q) && d < (s.w[s.slot][0] === 3 ? 22 : 100)) { btn |= BTN.FIRE; if (!def.auto && a.trig) btn &= ~BTN.FIRE; }
    }
    if (d > 10) btn |= BTN.ADS;
    if (!a.hold) {
      if (now > (a.sideAt || 0)) { a.sideAt = now + 500 + Math.random() * 1100; a.side = Math.random() < .5 ? -1 : 1; a.push = s.w[s.slot][0] === 3 || d > 32 ? 1 : d < 7 ? -.7 : (Math.random() - .5) * .8; a.duck = d > 12 && Math.random() < .25; a.still = Math.random() < .25; }
      if (!a.still) { mvx = -dz / d * a.side + dx / d * a.push; mvz = dx / d * a.side + dz / d * a.push; }
      if (a.duck) btn |= BTN.CROUCH;
      if (!m.nav.walkable(s.x + mvx, s.z + mvz, m.world.levels ? s.y : undefined)) { a.side *= -1; mvx = mvz = 0; }
      a.path = null;
    }
  } else if (a.tgt || a.heard) {
    const p = a.tgt ? a.last : a.heard;
    if (a.hold) { yaw = Math.atan2(-(p[0] - s.x), -(p[1] - s.z)); if (a.heard && now > (a.forget ??= now + 5000)) { a.heard = null; a.forget = undefined; } }
    else {
      if (!a.path && now > (a.repath || 0)) { a.repath = now + 1200; if (Math.hypot(p[0] - s.x, p[1] - s.z) < 2.5 && (!m.world.levels || Math.abs(p[2] - s.y) < 2)) { a.heard = null; if (a.tgt) a.lostAt -= 2000; yaw = e.yaw + 1.6; } else if (go(m, e, ...m.nav.near(p[0], p[1], 3, p[2])) && !a.path) a.heard = null; }
      follow(); faceMove(); run = !a.tgt;
    }
  } else if (!a.hold) {
    if (!a.path && now > (a.repath || 0)) {
      a.repath = now + (m.dmz ? 2500 + Math.random() * 6000 : 300);
      if (m.dmz) { // nel primo minuto e mezzo le pattuglie stanno lontane dai punti di partenza
        const early = m.endsAt - now > (m.opts.mins * 60 - 90) * 1e3; let q;
        for (let i = 0; i < 5; i++) { q = m.nav.near(a.home[0], a.home[1], a.home[2], a.home[3]); if (!early || !m.squadSpawn.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) + (m.world.levels ? Math.abs(p[2] - q[2]) * 2 : 0) < m.far - 2)) break; q = null; }
        if (q) go(m, e, ...q);
      }
      else { // deathmatch: va verso un nemico a caso
        const foes = [...m.ents.values()].filter(q => q.alive && q.team !== e.team);
        const f = foes[Math.floor(Math.random() * foes.length)];
        if (f) go(m, e, ...m.nav.near(f.s.x, f.s.z, 9, f.s.y)); run = true;
      }
    }
    if (follow()) { faceMove(); run = !m.dmz; } else if (m.dmz) yaw = e.yaw + Math.sin(now / 1400 + e.id) * .25;
  } else yaw = e.yaw + Math.sin(now / 2600 + e.id) * .12;

  // bloccato contro qualcosa: ricalcola
  if (a.path) { if (Math.hypot(s.x - (a.px ?? 0), s.z - (a.pz ?? 0)) < .02) { if ((a.stuck = (a.stuck || 0) + dt) > .8) { a.path = null; a.stuck = 0; a.repath = 0; } } else a.stuck = 0; a.px = s.x; a.pz = s.z; }

  const dy = wrap(yaw - e.yaw), mx = turn * dt; e.yaw = wrap(e.yaw + Math.max(-mx, Math.min(mx, dy)));
  e.pitch += Math.max(-mx, Math.min(mx, pitch - e.pitch));
  if (mvx || mvz) { // converte la direzione nel mondo in tasti
    const w = Math.atan2(-mvx, -mvz), r = wrap(w - e.yaw), f = Math.cos(r), l = Math.sin(r);
    if (f > .38) btn |= BTN.F; if (f < -.38) btn |= BTN.B; if (l > .38) btn |= BTN.L; if (l < -.38) btn |= BTN.R;
    if (run && f > .8) btn |= BTN.SPRINT;
  }
  const w = s.w[s.slot]; s.res[w[0]] = def.mag * 3;
  if (w[2] === 0 || (!a.tgt && w[2] < def.mag * .5)) btn |= BTN.RELOAD;
  a.trig = !!(btn & BTN.FIRE);
  const c = a.cmd; c[1] = btn; c[2] = e.yaw; c[3] = e.pitch; c[4] = -1;
  if (m.dmz && !run && !a.tgt) { const k = Math.exp(-4 * dt); s.vx *= k; s.vz *= k; }
  m.run(e, c, dt, now);
}
