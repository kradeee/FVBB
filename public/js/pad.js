// Controller (mappatura standard, Xbox): lettura, comandi di gioco, navigazione nei menu, aiuto alla mira.
import { BTN } from '/shared/defs.js';

export const PAD_KEYS = [['Stick sin.', 'muovi'], ['Stick destro', 'guarda'], ['RT', 'spara'], ['LT', 'mira'], ['A', 'salta'], ['B', 'accovacciati, in corsa scivola'], ['X', 'ricarica; vicino a un\'arma o cassa, raccogli'], ['Y', 'cambia arma'], ['LB', 'metti piastra'], ['RB', 'granata'], ['L3', 'corri'], ['R3', 'segnala'], ['Croce su', 'pistola'], ['Croce giù', 'mappa'], ['View', 'punteggi'], ['Menu', 'pausa']];
export const P = { on: false, connected: false, lx: 0, ly: 0, rx: 0, ry: 0, crouch: false, sprint: false, btn: 0 };
const now = [], old = []; let gp = null, useLock = false;
export const down = i => !!now[i], hit = i => !!now[i] && !old[i], up = i => !now[i] && !!old[i];
/** Zona morta circolare, poi corsa riportata a 0..1. */
const stick = (x, y, dz) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (.96 - dz)) / l; return [x * k, y * k]; };

/** Da chiamare a ogni fotogramma: il browser aggiorna i controller solo a richiesta. */
export function poll() {
  gp = null; for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && (g.mapping === 'standard' || g.buttons.length >= 16)) { gp = g; break; }
  P.connected = !!gp; for (let i = 0; i < 17; i++) { old[i] = now[i]; const b = gp?.buttons[i]; now[i] = b ? (i === 6 || i === 7 ? b.value > (old[i] ? .15 : .3) || b.pressed && !b.value : b.pressed) : false; }
  if (!gp) { P.lx = P.ly = P.rx = P.ry = 0; P.on = false; return; }
  [P.lx, P.ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0, .2); [P.rx, P.ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0, .12);
  if (Math.hypot(P.lx, P.ly) > .4 || Math.hypot(P.rx, P.ry) > .4 || now.some(Boolean)) P.on = true; // uno stick che deriva appena non basta
}
export function reset() { P.crouch = P.sprint = false; useLock = false; }
/** Pulsanti nel formato della simulazione. use: c'e' qualcosa con cui interagire. */
export function buttons(use) {
  let b = 0; const l = Math.hypot(P.lx, P.ly);
  if (l > .25) { const x = P.lx / l, y = P.ly / l; if (y < -.38) b |= BTN.F; if (y > .38) b |= BTN.B; if (x < -.38) b |= BTN.L; if (x > .38) b |= BTN.R; }
  if (P.sprint && !(b & BTN.F)) P.sprint = false; if (down(6) || down(7)) P.sprint = false;
  if (P.sprint) b |= BTN.SPRINT; if (down(0)) { b |= BTN.JUMP; P.crouch = false; } if (P.crouch) b |= BTN.CROUCH;
  if (down(7)) b |= BTN.FIRE; if (down(6)) b |= BTN.ADS; if (down(5)) b |= BTN.GREN; if (down(4)) b |= BTN.PLATE;
  if (!down(2)) useLock = false; else { if (hit(2)) useLock = !!use; b |= useLock ? BTN.USE : BTN.RELOAD; } // chi inizia a interagire non ricarica per sbaglio
  return b;
}
export function rumble(strong, weak, ms) { if (P.on) gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); }

let turnT = 0;
/** Velocita' di rotazione [yaw, pitch] in rad/s: precisa al centro, accelera a fondo corsa. */
export function look(dt, sens, zoom) {
  const l = Math.hypot(P.rx, P.ry); if (!l) { turnT = 0; return [0, 0]; } const k = (.3 * l + .7 * l * l * l) / l; turnT = l > .95 ? Math.min(1, turnT + dt * 2.5) : 0;
  return [-P.rx * k * (3.3 + turnT * 1.7) * sens * zoom, -P.ry * k * 2.3 * sens * zoom];
}

/**
 * Aiuto alla mira: rallenta la visuale sopra un nemico e ne accompagna il movimento.
 * targets: [{ id, yaw, pitch, d }]. Ritorna { slow, yaw, pitch }, con le correzioni in radianti.
 */
const last = new Map();
export function assist(targets, yaw, pitch, active, dt) {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let best = null, bs = 1e9;
  for (const t of targets) { const ey = wrap(t.yaw - yaw), ep = t.pitch - pitch, w = .45 / t.d + .012, s = Math.hypot(ey / w, ep / (w * 1.7)); if (s < bs) { bs = s; best = { ...t, ey, ep, w }; } }
  const o = { slow: 1, yaw: 0, pitch: 0 }, zone = active ? 4.5 : 2.2;
  if (best && bs < zone && best.d < 60) {
    const f = Math.min(1, (zone - bs) / zone * 1.6); o.slow = 1 - .5 * f; const moving = P.lx || P.ly || P.rx || P.ry, q = last.get(best.id);
    if (q && moving) { o.yaw += wrap(best.yaw - q[0]) * .5 * f; o.pitch += (best.pitch - q[1]) * .4 * f; }
    if (active && moving && bs > .35) { const m = 1 - Math.exp(-2.6 * f * dt); o.yaw += best.ey * m; o.pitch += best.ep * m; }
  }
  last.clear(); for (const t of targets) last.set(t.id, [t.yaw, t.pitch]); return o;
}

// ---------------------------------------------------------------- menu
let rep = 0, dirOld = '';
const vis = e => e.offsetParent !== null && !e.disabled;
/** Sposta il fuoco fra i comandi visibili con croce o stick; A conferma, B torna indietro. */
export function menu(t, back) {
  if (!P.connected) return; const x = down(15) || P.lx > .5 ? 1 : down(14) || P.lx < -.5 ? -1 : 0, y = down(13) || P.ly > .5 ? 1 : down(12) || P.ly < -.5 ? -1 : 0, d = x + ',' + y;
  if (P.ry) { const s = document.querySelector('#pause:not([hidden])') ?? document.querySelector('#menu'); s.scrollTop += P.ry * 14; scrollBy(0, P.ry * 14); }
  const list = [...document.querySelectorAll('#pause:not([hidden]) :is(button,input,select,a), #menu :is(button,input,select,a)')].filter(vis), paused = !document.querySelector('#pause').hidden, L = paused ? list.filter(e => e.closest('#pause')) : list;
  let f = document.activeElement; if (!L.includes(f)) f = null;
  if (hit(1)) back?.(); if (!L.length) return;
  if (hit(0)) { if (!f) L[0].focus(); else if (f.tagName === 'SELECT') { f.selectedIndex = (f.selectedIndex + 1) % f.options.length; f.dispatchEvent(new Event('input', { bubbles: true })); } else f.click(); return; }
  if (!x && !y) { dirOld = ''; return; } if (d === dirOld && t < rep) return; rep = t + (d === dirOld ? 110 : 380); dirOld = d;
  document.body.classList.add('pad'); if (!f) { (L.find(e => e.classList.contains('big')) ?? L[0]).focus(); return; }
  if (x && !y && f.type === 'range') { x > 0 ? f.stepUp(2) : f.stepDown(2); f.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [fx, fy] = c(f); let best = null, bd = 1e9;
  for (const e of L) { if (e === f) continue; const [ex, ey] = c(e), a = (ex - fx) * x + (ey - fy) * y, s = Math.abs((ex - fx) * y) + Math.abs((ey - fy) * x); if (a < 4) continue; const q = a + s * 2.2; if (q < bd) { bd = q; best = e; } }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); }
}
