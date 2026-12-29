// Interfaccia di gioco. Tutti i testi altrui passano da textContent.
import { WEAPONS, TIERS, VALS, SHOP, MAX_PLATES, MAX_ARMOR } from '/shared/defs.js';
import { teamCol } from './ents.js';

const $ = s => document.querySelector(s);
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const memo = new Map();
const set = (e, v) => { if (memo.get(e) !== v) { memo.set(e, v); e.textContent = v; } };
const sty = (e, k, v) => { const m = (e._s ??= {}); if (m[k] !== v) { m[k] = v; e.style[k] = v; } };
const temp = (box, e, ms, max = 5) => { box.append(e); while (box.children.length > max) box.firstChild.remove(); setTimeout(() => e.remove(), ms); };
export const money = v => '$' + String(v).replace(/\B(?=(\d{3})+$)/g, '.');

const E = {}; for (const id of ['cross', 'hitm', 'scope', 'vig', 'dirs', 'sa', 'sb', 'clock', 'squad', 'feed', 'msgs', 'prompt', 'gots', 'hpn', 'kit', 'bag', 'wn', 'slots', 'state', 'shop', 'board', 'labels', 'net', 'plh']) E[id] = $('#' + id);
const arm = [...document.querySelectorAll('#arm b')], hpb = $('#hp b'), an = $('#an strong'), res = $('#an span'), pi = $('#prompt i'), pb = $('#prompt i b'), pt = $('#prompt span'), ci = document.querySelectorAll('#cross i');

export function reset() { for (const k of ['feed', 'msgs', 'gots', 'labels', 'squad', 'dirs', 'slots', 'bag']) E[k].replaceChildren(); labels.clear(); slotKey = bagKey = sqKey = ''; E.shop.hidden = E.board.hidden = true; $('#bigmap').hidden = true; $('#gchat ol').replaceChildren(); }
export const msg = t => temp(E.msgs, el('div', '', t), 4000, 3);
export const got = t => temp(E.gots, el('div', '', t), 1800, 4);
export function feed(vn, vt, bn, bt, w, head, mine) {
  const li = el('li'); const n = (x, t) => el('span', t === mine ? 'a' : 'f', x);
  if (bn) li.append(n(bn, bt), el('small', '', (w >= 0 ? WEAPONS[w].name : w === -2 ? 'granata' : 'colpo di grazia') + (head ? ' · testa' : ''))); li.append(n(vn, vt)); if (!bn) li.append(el('small', '', w === -3 ? 'uomo in mare' : 'eliminato')); temp(E.feed, li, 6000, 6);
}
let hitA = 0;
export function hit(head, dead) { hitA = dead ? 1.6 : 1; E.hitm.style.color = dead ? '#ff5a35' : head ? '#f2b632' : '#fff'; }
const dirs = [];
export function hurtFrom(x, z) { const i = el('i'); E.dirs.append(i); dirs.push({ i, x, z, t: 1.2 }); if (dirs.length > 6) dirs.shift().i.remove(); vigA = Math.min(1, vigA + .45); }
let vigA = 0;

let slotKey = '', bagKey = '', sqKey = '';
const plb = $('#plh i b'), pls = $('#plh span');
/** Invito a montare le piastre, sempre visibile finche' ne serve una. */
function plates(s) {
  const on = !s.dn && s.hp > 0 && s.pl > 0 && s.ar < MAX_ARMOR; sty(E.plh, 'visibility', on || s.pt > 0 ? 'visible' : 'hidden'); if (!on && !s.pt) return;
  set(pls, s.pt > 0 ? 'Monti la piastra…' : `Metti piastra (${s.pl})`); sty(plb, 'width', Math.min(100, s.pt / 1.1 * 100 | 0) + '%'); E.plh.classList.toggle('low', s.ar <= 50);
}
export function vitals(s, dmz) {
  plates(s);
  arm.forEach((b, i) => sty(b, 'width', Math.max(0, Math.min(1, (s.ar - i * 50) / 50)) * 100 + '%'));
  sty(hpb, 'width', Math.max(0, s.hp) + '%'); hpb.parentNode.classList.toggle('low', s.hp < 35); set(E.hpn, String(Math.max(0, Math.ceil(s.hp))));
  set(E.kit, `${s.pl}/${MAX_PLATES} piastre · ${s.gr} granate`);
  const w = s.w[s.slot]; set(an, String(w[2])); set(res, String(s.res[w[0]])); an.style.color = w[2] <= WEAPONS[w[0]].mag * .25 ? '#ff7a52' : '';
  set(E.wn, WEAPONS[w[0]].name + (dmz ? ' · ' + TIERS[w[1]].name : '')); E.wn.style.color = dmz ? TIERS[w[1]].col : '';
  const k = s.slot + JSON.stringify(s.w.map(q => q && q[0]));
  if (k !== slotKey) { slotKey = k; E.slots.replaceChildren(...s.w.map((q, i) => el('li', i === s.slot ? 'on' : '', `${i + 1} ${q ? WEAPONS[q[0]].name : 'vuoto'}`))); }
  const b = dmz ? s.cash + '|' + s.bag + '|' + s.cap : '';
  if (b !== bagKey) {
    bagKey = b; E.bag.replaceChildren();
    if (dmz) { E.bag.append(el('strong', '', money(s.cash + s.bag.reduce((a, v) => a + VALS[v][1], 0))), el('div', 'dim', `di cui ${money(s.cash)} in contanti`)); for (let i = 0; i < s.cap; i++) E.bag.append(el('span', i < s.bag.length ? 'on' : '')); }
  }
}
export function cross(sp, hide, ads, fovk) { E.cross.classList.toggle('ads', ads); sty(E.cross, 'display', hide ? 'none' : ''); const g = 4 + sp * fovk; ci[0].style.transform = `translateY(${-g - 8}px)`; ci[1].style.transform = `translateY(${g}px)`; ci[2].style.transform = `translateX(${-g - 8}px)`; ci[3].style.transform = `translateX(${g}px)`; }
export const scope = on => sty(E.scope, 'display', on ? 'block' : 'none');
export function frame(dt, me, hp) {
  hitA = Math.max(0, hitA - dt * 4); E.hitm.style.opacity = Math.min(1, hitA); vigA = Math.max(hp < 40 ? (40 - hp) / 60 : 0, vigA - dt * .8); E.vig.style.opacity = vigA;
  for (let i = dirs.length - 1; i >= 0; i--) { const d = dirs[i]; d.t -= dt; if (d.t <= 0) { d.i.remove(); dirs.splice(i, 1); continue; } const a = Math.atan2(-(d.x - me.x), -(d.z - me.z)); d.i.style.transform = `rotate(${me.yaw - a}rad)`; d.i.style.opacity = d.t; }
}
export function clock(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); set(E.clock, `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`); E.clock.style.color = s < 60 ? '#ff7a52' : ''; }
export function scores(a, b) { set(E.sa, a); set(E.sb, b); }
export function prompt(txt, pr) { sty(E.prompt, 'display', txt ? 'block' : 'none'); if (!txt) return; set(pt, txt); sty(pi, 'display', pr === null ? 'none' : 'block'); pb.style.width = (pr || 0) * 100 + '%'; }
export function state(big, small) { const k = (big || '') + '|' + (small || ''); if (memo.get(E.state) === k) return; memo.set(E.state, k); E.state.replaceChildren(); if (big) E.state.append(el('strong', '', big)); if (small) E.state.append(small); }
export function squad(list) {
  const k = JSON.stringify(list); if (k === sqKey) return; sqKey = k;
  E.squad.replaceChildren(...list.map(m => { const li = el('li', m.st !== 'live' ? 'out' : m.dn ? 'down' : '', m.name + (m.st === 'out' ? ' (estratto)' : m.st === 'dead' ? ' (eliminato)' : m.dn ? ' (a terra)' : '')); const i = el('i'), b = el('b'); b.style.width = m.hp + '%'; i.append(b); li.append(i); return li; }));
}
export function shop(cash, sel = -1) {
  if (cash === null) { E.shop.hidden = true; return; }
  E.shop.hidden = false; E.shop.replaceChildren(el('h3', '', 'Distributore · ' + money(cash)), ...SHOP.map((s, i) => { const p = el('p', (cash < s.cost ? 'no' : '') + (i === sel ? ' sel' : '')), l = el('span'); l.append(el('kbd', '', String(i + 1)), s.name); p.append(l, el('span', '', money(s.cost))); return p; }), el('div', 'dim', sel < 0 ? 'Premi il numero per comprare, F per chiudere' : 'Croce per scegliere, A per comprare, B per chiudere'));
}
export function table(t, rows, mode, me, end) {
  const dmz = mode === 'dmz', h = el('tr'); for (const [x, c] of [['Giocatore'], ['Uccisioni', 'n'], ['Morti', 'n'], ...(dmz ? [['Esito'], ['Estratto', 'n']] : [])]) h.append(el('th', c, x)); t.replaceChildren(h);
  const L = { live: end ? 'Disperso' : 'In gioco', dead: 'Eliminato', out: 'Estratto', mia: 'Disperso' };
  for (const r of [...rows].filter(r => r[2] !== 99).sort((a, b) => (mode === 'ffa' ? 0 : a[2] - b[2]) || b[6] - a[6] || b[3] - a[3])) {
    const tr = el('tr', r[0] === me ? 'me' : ''), n = el('td', '', r[1] + (r[7] ? '' : ' (disconnesso)')); n.style.borderLeft = '5px solid ' + teamCol(mode, r[2]);
    tr.append(n, el('td', 'n', r[3]), el('td', 'n', r[4])); if (dmz) tr.append(el('td', '', L[r[5]]), el('td', 'n', money(r[6]))); t.append(tr);
  }
}
const labels = new Map();
export function label(id, cls, txt, x, y, vis) {
  let l = labels.get(id); if (!l) { labels.set(id, l = el('div')); E.labels.append(l); }
  l._t = performance.now(); if (l.className !== cls) l.className = cls; set(l, txt); sty(l, 'display', vis ? '' : 'none'); if (vis) l.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`;
}
export function sweep() { const n = performance.now(); for (const [k, l] of labels) if (n - l._t > 200) { l.remove(); memo.delete(l); labels.delete(k); } }
export const net = t => set(E.net, t);

// --- mappa
let bases, K, HX, HZ, LV; const mini = $('#mini').getContext('2d'), big = $('#bigmap canvas').getContext('2d'), cmp = $('#compass canvas').getContext('2d');
export function setMap(m) {
  HX = m.ship ? 59 : m.hx; HZ = m.ship ? 22 : m.hz; K = Math.min(8, 960 / (HX * 2)); LV = m.levels; bases = (LV ?? [null]).map(y => draw(m, y));
}
/** Indice del ponte su cui si trova la quota y. */
const deck = y => { let r = 0; if (LV && y !== undefined) for (let i = 0; i < LV.length; i++) if (y > LV[i] - .8) r = i; return r; };
const off = (me, d) => LV && d.y !== undefined && deck(d.y) !== deck(me.y) ? Math.sign(d.y - me.y) : 0;
function draw(m, L) {
  const base = document.createElement('canvas'); base.width = HX * 2 * K; base.height = HZ * 2 * K; const g = base.getContext('2d');
  const R = (x0, z0, w, d) => g.fillRect((x0 + HX) * K, (z0 + HZ) * K, Math.max(1, w * K), Math.max(1, d * K));
  g.fillStyle = '#7f7a59'; g.fillRect(0, 0, 9999, 9999);
  for (const f of m.flats) { g.fillStyle = f.mat === 'asphalt' ? '#4f4b45' : f.mat === 'dirt' ? '#988a69' : '#857f74'; R(f.x - f.w / 2, f.z - f.d / 2, f.w, f.d); }
  if (L !== null) { deckPlan(m, L, g, R); return base; }
  if (m.floors) { g.fillStyle = '#2b2925'; g.fillRect(0, 0, 9999, 9999); for (const b of m.floors) { const k = 96 + b.y1 * 14 | 0; g.fillStyle = `rgb(${k},${k * .95 | 0},${k * .85 | 0})`; R(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); } }
  for (const b of [...m.boxes].sort((a, c) => a.y1 - c.y1)) { if (b.y1 < .4 || b.k === 'f' || b.k === 'v' || b.roof) continue; if (m.floors) { const y = m.gy((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); if (b.y0 > y + 2 || b.y1 < y + .5) continue; } if (!b.mat) { g.fillStyle = b.y1 > 4 ? 'rgba(160,150,125,.9)' : 'rgba(70,72,50,.8)'; } else g.fillStyle = b.mat === 'metal' || b.mat === 'cont' ? b.col : b.y1 > 3 ? '#cbbd9f' : '#5d564a'; R(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); }
  return base;
}
/** Pianta di un ponte: pavimenti di quella quota, paratie e oggetti ad altezza d'uomo. */
function deckPlan(m, L, g, R) {
  g.fillStyle = '#1d333a'; g.fillRect(0, 0, 9999, 9999); g.fillStyle = '#2b2925'; for (const b of m.boxes) if (b.hull) R(b.x0, Math.min(0, b.z0), 1, Math.abs(b.z0 + b.z1) / 2);
  for (const b of m.floors) if (b.y1 > L - .5 && b.y1 < L + 1.5) { g.fillStyle = b.y1 > L + .5 ? '#a89a7c' : '#8f8774'; R(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); }
  for (const b of m.boxes) { if (b.vis || b.hull) continue; if (b.step) { if (b.y1 > L && b.y1 < L + 3.1) { g.fillStyle = `rgba(242,182,50,${.35 + (b.y1 - L) * .15})`; R(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); } continue; } if (b.y0 > L + 1.6 || b.y1 < L + .75) continue; g.fillStyle = b.thin ? '#6b6456' : !b.mat ? 'rgba(70,72,62,.85)' : b.mat === 'cont' ? b.col : b.y1 > L + 1.5 ? '#efe4c8' : '#5d564a'; R(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); }
}
export function minimap(me, dots) {
  const g = mini, S = 200, sea = LV && '#1d333a', z = LV ? 3.2 : HX > 60 ? 1.7 : HX > 40 ? 2.3 : 3; g.save(); g.clearRect(0, 0, S, S); if (sea) { g.fillStyle = sea; g.fillRect(0, 0, S, S); } g.translate(S / 2, S / 2); g.rotate(me.yaw); g.scale(z / K, z / K); g.translate(-(me.x + HX) * K, -(me.z + HZ) * K); g.drawImage(bases[deck(me.y)], 0, 0); g.restore();
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw);
  for (const d of dots) { let x = (d.x - me.x) * z, y = (d.z - me.z) * z; [x, y] = [x * c - y * s, x * s + y * c]; const r = Math.hypot(x, y); if (r > 90) { if (!d.pin) continue; x *= 90 / r; y *= 90 / r; } dot(g, S / 2 + x, S / 2 + y, d, 1, off(me, d)); }
  tri(g, S / 2, S / 2, 0, '#f3ead8', 6);
}
const tri = (g, x, y, a, c, r) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, -r * 1.2); g.lineTo(r * .8, r); g.lineTo(0, r * .5); g.lineTo(-r * .8, r); g.fill(); g.restore(); };
const dot = (g, x, y, d, k, up = 0) => { if (up) { g.globalAlpha = .85; tri(g, x, y, up > 0 ? 0 : Math.PI, d.c, 6 * k); g.globalAlpha = 1; return; } g.fillStyle = d.c; g.strokeStyle = '#1f1a16'; g.lineWidth = 1.5; g.beginPath(); d.pin ? g.rect(x - 5 * k, y - 5 * k, 10 * k, 10 * k) : g.arc(x, y, 4 * k, 0, 7); g.fill(); g.stroke(); };
export function bigmap(me, dots, pois) {
  const g = big, W = 960, k = W / (HX * 2), oy = (W - HZ * 2 * k) / 2; g.clearRect(0, 0, W, W); g.drawImage(bases[deck(me.y)], 0, oy, W, HZ * 2 * k); if (LV) { g.font = '700 26px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f3ead8'; g.fillText(['Stiva e macchine', 'Ponte inferiore', 'Coperta', 'Alloggi e castello', 'Plancia'][deck(me.y)], W / 2, oy - 14); } g.font = '700 22px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#1f1a16';
  const X = x => (x + HX) * k, Y = z => (z + HZ) * k + oy; const T = (t, x, y, c) => { g.lineWidth = 4; g.strokeStyle = '#1f1a16'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  for (const [n, x, z, y] of pois) if (y === undefined || deck(y) === deck(me.y)) T(n, X(x), Y(z), '#f3ead8'); for (const d of dots) { dot(g, X(d.x), Y(d.z), d, 1.5, off(me, d)); if (d.n && (d.pin || !off(me, d))) T(d.n, X(d.x), Y(d.z) - (LV && d.pin ? -34 : 13), d.c); } tri(g, X(me.x), Y(me.z), -me.yaw, '#fff', 11);
}
export function compass(yaw, marks) {
  const g = cmp, W = 520, deg = ((-yaw * 180 / Math.PI) % 360 + 360) % 360, k = 3.6; g.clearRect(0, 0, W, 34); g.textAlign = 'center'; g.font = '700 19px "Saira Condensed",sans-serif';
  const X = a => { let d = ((a - deg + 540) % 360) - 180; return Math.abs(d) < 70 ? W / 2 + d * k : null; }; const al = x => 1 - Math.pow(Math.abs(x - W / 2) / (W / 2), 3);
  for (let a = 0; a < 360; a += 15) { const x = X(a); if (x === null) continue; g.globalAlpha = Math.max(0, al(x)); const n = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[a]; g.fillStyle = '#f3ead8'; g.shadowColor = '#000'; g.shadowBlur = 3; if (n) g.fillText(n, x, 19); else if (a % 45 === 0) { g.fillText(String(a), x, 19); } else g.fillRect(x - 1, 6, 2, 9); }
  for (const [a, c] of marks) { const x = X(a); if (x === null) continue; g.globalAlpha = 1; g.fillStyle = c; g.fillRect(x - 4, 24, 8, 8); } g.globalAlpha = 1; g.fillStyle = '#c4512f'; g.fillRect(W / 2 - 1, 22, 2, 12);
}
