import * as THREE from 'three';
import { TICK, BTN, FLAG, INTERP_MS, WEAPONS, TIERS, VALS, BOX_TYPES, SHOP, LOADOUTS, EXTRACT, TEAM_SIZE } from '/shared/defs.js';
import { World, newState, step, eye, rayBody, dirOf } from '/shared/sim.js';
import { getMap, mapId } from '/shared/map.js';
import { buildWorld, environment } from './world.js';
import { loadAll, SKY } from './assets.js';
import { Post } from './post.js';
import { GUNS, Soup, vmat } from './geo.js';
import { pose, applyParts, CLICKS } from './reload.js';
import { Char, Fx, teamCol, itemMesh, boxMesh, heliMesh, gunModel, armsModel } from './ents.js';
import * as A from './audio.js';
import * as H from './hud.js';
import * as Pad from './pad.js';

const $ = s => document.querySelector(s), el = H.el, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (...a) => new THREE.Vector3(...a);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('pc-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('pc-' + k, JSON.stringify(v)); } catch {} } };
const cfg = { sens: 1, asens: 1, psens: 1, aid: 1, fov: 78, vol: .7, q: 1, ...store.get('cfg', {}) }; if (!cfg.v) { cfg.v = 2; cfg.q = Math.min(1, cfg.q); } // chi giocava prima riparte da Media
const PAD = Pad.P, QL = [{ k: .5, g: .25, px: .75, ms: 0, sh: 1024, ev: 4 }, { k: .7, g: .5, px: 1, ms: 2, sh: 2048, ev: 3 }, { k: 1, g: 1, px: 1.25, ms: 4, sh: 4096, ev: 2 }]; // distanza, erba, risoluzione, antialias, ombre e ogni quanti fotogrammi si aggiornano

// ---------------------------------------------------------------- rendering
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: cfg.q === 0, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .72; renderer.shadowMap.enabled = cfg.q > 0; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
try { await loadAll(k => { $('#load b').style.width = Math.round(k * 100) + '%'; }); } catch (e) { console.error(e); $('#load span').textContent = 'Non riesco a scaricare la grafica. Ricarica la pagina.'; throw e; }
const post = new Post(renderer), cam = new THREE.PerspectiveCamera(cfg.fov, 1, .08, 900); cam.rotation.order = 'YXZ';
const vcam = new THREE.PerspectiveCamera(52, 1, .01, 10), vs = new THREE.Scene(); vs.environment = environment(renderer); vs.environmentIntensity = .9; const vsun = new THREE.DirectionalLight('#ffd6a4', 3.2); vs.add(vsun, vsun.target);
vs.onBeforeRender = () => SKY.vm.value.copy(cam.matrixWorld); vs.onAfterRender = () => SKY.vm.value.identity(); // l'arma in mano prende la luce del punto in cui sei
let dyn = 1; // risoluzione dinamica: scende se i fotogrammi calano
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, QL[cfg.q].px) * dyn); renderer.setSize(w, h, false); const c = renderer.domElement; post.size(c.width, c.height); cam.aspect = vcam.aspect = w / h; cam.updateProjectionMatrix(); vcam.updateProjectionMatrix();
}
addEventListener('resize', resize);
/** Disegna mondo e arma in mano; in qualita' bassa salta la catena di effetti. */
let shN = 0;
function draw(vm) {
  if (shN++ % QL[cfg.q].ev === 0) renderer.shadowMap.needsUpdate = true;
  if (cfg.q) return post.render(cur.scene, cam, vm ? vs : null, vcam, cfg.q > 1);
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(cur.scene, cam); if (vm) { renderer.clearDepth(); renderer.render(vs, vcam); }
}
const views = {};
function view(o) {
  const k = mapId(o); if (views[k]) return views[k];
  const map = getMap(k), w = buildWorld(map, renderer); return views[k] = { map, ...w, world: new World(map), fx: new Fx(w.scene) };
}
let cur = view('nave');
function applyCfg() {
  store.set('cfg', cfg); A.setVolume(cfg.vol); const Q = QL[cfg.q]; renderer.shadowMap.enabled = cfg.q > 0; SKY.lite.value = cfg.q ? 0 : 1; shN = 0; post.samples(Q.ms); $('#s-aid').checked = !!cfg.aid;
  for (const v of Object.values(views)) { v.sun.castShadow = cfg.q > 0; if (v.sun.shadow.mapSize.x !== Q.sh) { v.sun.shadow.mapSize.set(Q.sh, Q.sh); v.sun.shadow.map?.dispose(); v.sun.shadow.map = null; } } resize();
  for (const [id, k, f] of [['sens', 'sens', v => v.toFixed(2)], ['asens', 'asens', v => v.toFixed(2)], ['psens', 'psens', v => v.toFixed(2)], ['fov', 'fov', v => v + '°'], ['vol', 'vol', v => Math.round(v * 100) + '%'], ['q', 'q', null]]) { const i = $('#s-' + id); i.value = cfg[k]; if (f) i.previousElementSibling.textContent = f(cfg[k]); }
}
$('#s-aid').addEventListener('change', e => { cfg.aid = +e.target.checked; applyCfg(); });
for (const k of ['sens', 'asens', 'psens', 'fov', 'vol', 'q']) $('#s-' + k).addEventListener('input', e => { cfg[k] = +e.target.value; applyCfg(); });

// ---------------------------------------------------------------- rete
let ws, room = null, retry = 0, ping = 0, leaving = false, end = null;
let tok; try { tok = sessionStorage.getItem('pc-tok'); if (!tok) sessionStorage.setItem('pc-tok', tok = crypto.randomUUID?.() ?? String(Math.random()).slice(2) + Date.now()); } catch { tok = String(Math.random()).slice(2); }
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function connect(first) {
  if (ws && ws.readyState < 2) { ws.readyState === 1 ? send(first) : ws.addEventListener('open', () => send(first)); return; }
  const s = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  s.onopen = () => { retry = 0; send(first); };
  s.onmessage = e => { const m = JSON.parse(e.data); on[m.t]?.(m); };
  s.onclose = e => {
    if (ws !== s) return;
    if (e.code === 4001) { quit('Hai aperto il gioco in un\'altra scheda.'); return; }
    if (room && !leaving && retry++ < 25) { if (G) H.state('Connessione persa', 'Riprovo…'); setTimeout(() => room && connect(hello('join', room.code)), Math.min(4000, 600 * retry)); }
    else quit('Il server non risponde.');
  };
}
const hello = (t, code) => ({ t, code, name: $('#name').value, tok });
setInterval(() => send({ t: 'q', n: performance.now() }), 2000);
const err = t => { $('#err').textContent = t; };
function quit(t) { room = null; end = null; stopGame(); show('home'); err(t || ''); history.replaceState(null, '', location.pathname); }

const on = {
  q(m) { ping = performance.now() - m.n; },
  err(m) { if (room && retry) { room = null; } if (!room) quit(m.m); else { err(m.m); chatLine({ n: 'Server', m: m.m }); } },
  left() { quit(); },
  abort() { stopGame(); show('lobby'); },
  room(m) { room = m; err(''); history.replaceState(null, '', '?stanza=' + m.code); drawLobby(); if (!G && !end) show('lobby'); },
  chat(m) { chatLine(m); },
  start(m) { startGame(m); },
  s(m) { if (G) snapshot(m); },
  end(m) { finishGame(m); },
};

// ---------------------------------------------------------------- menu
function show(id) { for (const s of ['home', 'lobby', 'results']) $('#' + s).hidden = s !== id; document.body.className = id ? 'menu' : 'play'; }
$('#name').value = store.get('name', ''); $('#code').value = (new URLSearchParams(location.search).get('stanza') || '').toUpperCase().slice(0, 5);
const okName = () => { const n = $('#name').value.trim(); if (!n) { err('Scrivi prima il tuo nome.'); $('#name').focus(); return false; } store.set('name', n); err('Connessione… se il server dormiva può volerci un minuto.'); leaving = false; retry = 0; A.unlock(); return true; };
$('#create').onclick = () => okName() && connect(hello('create'));
$('#joinf').onsubmit = e => { e.preventDefault(); const c = $('#code').value.trim().toUpperCase(); if (c.length !== 5) return err('Il codice ha 5 caratteri.'); okName() && connect(hello('join', c)); };
$('#leave').onclick = () => { leaving = true; send({ t: 'leave' }); };
$('#start').onclick = () => { A.unlock(); send({ t: 'start' }); };
$('#copy').onclick = async () => { const b = $('#copy'), u = location.origin + '/?stanza=' + room.code; try { await navigator.clipboard.writeText(u); b.textContent = 'Link copiato'; } catch { b.textContent = u; } setTimeout(() => { b.textContent = 'Copia link invito'; }, 2500); };
$('#rback').onclick = () => { end = null; show(room ? 'lobby' : 'home'); };
for (const seg of document.querySelectorAll('.seg')) seg.onclick = e => { const v = e.target.dataset.v; if (v === undefined) return; const k = seg.dataset.k; send({ t: 'opts', [k]: k === 'mode' || k === 'map' ? v : k === 'bots' ? v === 'true' : +v }); };
const MODES = {
  dmz: 'Due squadre da 3 sulla stessa mappa, piena di bot. Raccogli bottino e chiama l\'elicottero: conta solo ciò che porti fuori. Se muori, perdi tutto.',
  tdm: 'Squadra contro squadra, con rientro automatico. Chi muore lascia a terra la sua arma. Vince chi arriva prima al limite di uccisioni.',
  ffa: 'Ognuno per sé, con rientro automatico. Chi muore lascia a terra la sua arma. Vince chi arriva prima al limite di uccisioni.',
};
function drawLobby() {
  const me = room.players.find(p => p.id === room.you), host = room.host === room.you; $('#lcode').textContent = room.code;
  $('#teams').replaceChildren(...[0, 1].map(t => {
    const d = el('div', 'team'), h = el('h3', '', ['Squadra Verderame', 'Squadra Ruggine'][t]), ul = el('ul'), list = room.players.filter(p => p.team === t); d.style.setProperty('--c', teamCol('tdm', t));
    if (me && me.team !== t && list.length < TEAM_SIZE && !room.live) { const b = el('button', '', 'Passa qui'); b.onclick = () => send({ t: 'team', v: t }); h.append(b); }
    for (let i = 0; i < TEAM_SIZE; i++) { const p = list[i], li = el('li', p ? (p.id === room.you ? 'me' : '') + (p.on ? '' : ' off') : 'off'); if (p) li.append(el('b', '', p.name + (p.id === room.host ? ' (host)' : '')), el('span', 'dim', WEAPONS[p.load].name)); else li.textContent = 'Posto libero'; ul.append(li); }
    d.append(h, ul); return d;
  }));
  for (const seg of document.querySelectorAll('.seg')) for (const b of seg.children) { b.classList.toggle('on', String(room.opts[seg.dataset.k]) === b.dataset.v); b.disabled = !host || seg.dataset.k === 'map' && mapId({ mode: room.opts.mode, map: b.dataset.v }) !== b.dataset.v; }
  for (const r of document.querySelectorAll('.dmonly')) r.hidden = room.opts.mode === 'dmz';
  $('#modetxt').textContent = MODES[room.opts.mode]; $('#hostnote').textContent = host ? '' : 'decide l\'host'; $('#start').disabled = !host || room.live; $('#start').textContent = host ? 'Inizia partita' : 'Aspetta l\'host';
  $('#loads').replaceChildren(...LOADOUTS.map(w => { const d = WEAPONS[w], b = el('button', me?.load === w ? 'on' : ''); b.append(el('span', '', d.name), el('span', '', d.pellets > 1 ? `${d.pellets}×${d.dmg} danni` : `${d.dmg} danni`), el('small', '', d.cls), el('small', '', `${d.rpm} colpi/min, ${d.mag} nel caricatore`)); b.onclick = () => send({ t: 'load', w }); return b; }));
  if (!G) cur = view(room.opts);
}
function chatLine(m) { for (const [o, ms] of [[$('#lchat'), 0], [$('#gchat ol'), 9000]]) { const li = el('li'); li.append(el('b', '', m.n + ': '), m.m); o.append(li); while (o.children.length > 40) o.firstChild.remove(); o.scrollTop = 1e6; if (ms) setTimeout(() => li.remove(), ms); } }
$('#lchatf').onsubmit = e => { e.preventDefault(); const i = $('#lchati'); if (i.value.trim()) send({ t: 'chat', m: i.value }); i.value = ''; };
const KEYS = [['WASD', 'muovi'], ['Shift', 'corri'], ['C', 'accovacciati, in corsa scivola'], ['Spazio', 'salta'], ['Click', 'spara'], ['Destro', 'mira'], ['R', 'ricarica'], ['1 2 3', 'armi'], ['Q', 'ultima arma'], ['G', 'granata'], ['X o 4', 'metti piastra'], ['F', 'raccogli armi, interagisci (tieni)'], ['Z', 'segnala'], ['M', 'mappa'], ['Tab', 'punteggi'], ['Invio', 'chat']];
const drawKeys = () => $('#keys').replaceChildren(...(PAD.on ? Pad.PAD_KEYS : KEYS).map(([k, t]) => { const d = el('div'); d.append(el('b', '', k), ' ' + t); return d; })); drawKeys();

// ---------------------------------------------------------------- input
let G = null; const keys = new Set(), mouse = { l: 0, r: 0 }; let want = -1, lastSlot = 0, locked = false, typing = false, paused = false;
const playing = () => (locked || PAD.on && !paused) && !typing, pause = v => { paused = v; if (v) { drawKeys(); keys.clear(); Pad.reset(); } $('#pause').hidden = !v; };
const cv = $('#gl');
const lock = () => { try { const p = cv.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => { try { cv.requestPointerLock()?.catch?.(() => {}); } catch {} }); } catch { cv.requestPointerLock(); } };
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked) { keys.clear(); mouse.l = mouse.r = 0; } if (G && !typing) { if (locked) pause(false); else if (!PAD.on) pause(true); } });
$('#resume').onclick = () => { A.unlock(); if (PAD.on) pause(false); else lock(); }; $('#quit').onclick = () => { leaving = true; send({ t: 'leave' }); };
cv.addEventListener('mousedown', () => { if (G && !locked) { PAD.on = false; A.unlock(); lock(); } });
addEventListener('mousemove', e => { if (!locked || !G) return; const z = Math.tan(cam.fov * Math.PI / 360) / Math.tan(cfg.fov * Math.PI / 360), k = .0021 * cfg.sens * z * (1 + (cfg.asens - 1) * G.ads); G.yaw = wrap(G.yaw - e.movementX * k); G.pitch = Math.max(-1.53, Math.min(1.53, G.pitch - e.movementY * k)); if (e.movementY > 0) G.rec = Math.max(0, G.rec - e.movementY * k); G.swx += e.movementX; G.swy += e.movementY; });
addEventListener('mousedown', e => { if (!locked) return; if (e.button === 0) mouse.l = 1; if (e.button === 2) mouse.r = 1; if (e.button === 1) { e.preventDefault(); send({ t: 'ping' }); } });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = 0; if (e.button === 2) mouse.r = 0; });
addEventListener('contextmenu', e => { if (G) e.preventDefault(); });
const slotTo = i => { if (G?.p.w[i] && i !== G.p.slot) { lastSlot = G.p.slot; want = i; } };
addEventListener('wheel', e => { if (!locked || !G) return; for (let i = 1, s = G.p.slot; i < 3; i++) { s = (s + Math.sign(e.deltaY) + 3) % 3; if (G.p.w[s]) { slotTo(s); break; } } }, { passive: true });
const gform = $('#gchat form'), gin = $('#gchat input');
gform.onsubmit = e => { e.preventDefault(); if (gin.value.trim()) send({ t: 'chat', m: gin.value }); closeChat(); };
function closeChat() { gin.value = ''; gform.hidden = true; typing = false; gin.blur(); }
addEventListener('keydown', e => {
  if (!G) return; if (typing) { if (e.code === 'Escape') closeChat(); return; } if (!locked) { if (e.code === 'Escape' && PAD.on) pause(!paused); return; }
  if (['Tab', 'Space', 'KeyF', 'KeyC', 'KeyR', 'KeyS', 'Slash', 'Quote'].includes(e.code) || e.altKey) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  const d = /^Digit([1-9])$/.exec(e.code);
  if (d) { if (G.shop) { if (d[1] <= SHOP.length) send({ t: 'buy', i: d[1] - 1 }); } else if (d[1] < 4) slotTo(d[1] - 1); }
  if (e.code === 'KeyQ') slotTo(lastSlot); if (e.code === 'KeyF' && G.shop) { G.shop = false; keys.delete('KeyF'); } if (e.code === 'KeyZ') send({ t: 'ping' });
  if (e.code === 'KeyM') { G.map = !G.map; $('#bigmap').hidden = !G.map; }
  if (e.code === 'Tab') { H.table($('#board table'), G.roster, G.mode, G.me); $('#board').hidden = false; }
  if (e.code === 'Enter') { e.preventDefault(); typing = true; keys.clear(); gform.hidden = false; gin.focus(); }
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') $('#board').hidden = true; });
addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = 0; });
addEventListener('beforeunload', e => { if (G) e.preventDefault(); });
function buttons() {
  const k = c => keys.has(c); if (!playing()) return 0; if (PAD.on && !locked) return Pad.buttons(G.u);
  return (k('KeyW') || k('ArrowUp') ? BTN.F : 0) | (k('KeyS') || k('ArrowDown') ? BTN.B : 0) | (k('KeyA') || k('ArrowLeft') ? BTN.L : 0) | (k('KeyD') || k('ArrowRight') ? BTN.R : 0) | (k('Space') ? BTN.JUMP : 0) | (k('KeyC') ? BTN.CROUCH : 0) | (k('ShiftLeft') || k('ShiftRight') ? BTN.SPRINT : 0)
    | (mouse.l ? BTN.FIRE : 0) | (mouse.r ? BTN.ADS : 0) | (k('KeyR') ? BTN.RELOAD : 0) | (k('KeyG') ? BTN.GREN : 0) | (k('KeyF') ? BTN.USE : 0) | (k('KeyX') || k('Digit4') && !G.shop ? BTN.PLATE : 0);
}

// ---------------------------------------------------------------- partita
const vm = new THREE.Group(), tq = new THREE.Quaternion(), vfl = new THREE.PointLight('#ffb060', 0, 3); vs.add(vm); vm.add(vfl); let vgid = -1, vgun = null;
let arms = null, vfore = [0, 0, 0];
const vguns = [];
function setVm(id) {
  if (!arms) vm.add(arms = armsModel());
  if (id === vgid) return; vgid = id; if (vgun) vm.remove(vgun); vgun = vguns[id] ??= gunModel(id); vm.add(vgun);
  const f = GUNS[id].fore; const pi = id === 0; arms.R.position.set(pi ? .035 : 0, pi ? -.045 : 0, pi ? .03 : 0); arms.R.rotation.x = pi ? .25 : 0;
  vfore = [f[0] + (pi ? .01 : 0), f[1] - (pi ? .05 : 0), f[2]]; arms.L.position.fromArray(vfore); arms.L.rotation.x = pi ? .2 : 0; // il palmo sinistro va sull'astina, con la pistola sotto il calcio
}

function startGame(m) {
  stopGame(); end = null; cur = view(m.map); const S = cur.scene; applyCfg(); H.reset(); H.setMap(cur.map); H.state('');
  G = { mode: m.mode, dmz: m.mode === 'dmz', me: m.me, team: m.team, ends: m.ends, limit: m.limit, roster: m.roster, score: m.score, yaw: m.yaw, pitch: 0, p: newState(0, 0, 0), prev: null, pend: [], out: [], seq: Math.floor(performance.now()), acc: 0, off: null, alive: false, ents: new Map(), items: new Map(), boxes: [], nades: new Map(), corpses: [], trig: 0, pings: [], shots: [], ex: m.ex.map(e => ({ st: e[0], until: e[1] })), helis: [], kick: 0, kx: 0, ky: 0, swx: 0, swy: 0, ey: 1.62, bob: 0, ads: 0, rec: 0, recT: 0, land: 0, err: V(), map: false, shop: false, group: new THREE.Group(), stepD: 0, u: null, tilt: 0, camp: V(), dead: null, sp: 0 };
  S.add(G.group);
  if (G.dmz) {
    cur.map.loot.forEach((b, i) => addBox({ i, ...b })); for (const [i, x, y, z] of m.drops) addBox({ i, x, y, z, t: 'drop' }); for (const i of m.open) openBox(i, true);
    cur.map.extracts.forEach(([x, z]) => { const r = new THREE.Mesh(new THREE.RingGeometry(EXTRACT.radius - .25, EXTRACT.radius, 48), new THREE.MeshBasicMaterial({ color: '#cfe88f', transparent: true, opacity: .55, depthWrite: false })); r.rotation.x = -Math.PI / 2; const gy = cur.map.gy(x, z); r.position.set(x, gy + .06, z); const f = new THREE.Mesh(new Soup().C(0, .2, 0, .05, .4, '#c0321f').B(0, .02, 0, .3, .04, .3, '#333').geo(), vmat); f.position.set(x, gy, z); const h = heliMesh(); h.visible = false; G.helis.push(h); G.group.add(r, f, h); });
  }
  for (const i of m.items) addItem(i);
  show(''); pause(false); if (!PAD.on) lock(); setTimeout(() => { if (G && !locked && !PAD.on) pause(true); }, 400);
  H.msg(G.dmz ? 'Raccogli bottino, poi chiama l\'elicottero (segni verdi sulla mappa, tasto M)' : `Primo a ${m.limit} uccisioni`);
}
function stopGame() { if (!G) return; cur.scene.remove(G.group); for (const e of G.ents.values()) cur.scene.remove(e.ch.root); for (const c of G.corpses) dropBody(c); G = null; pause(false); closeChat(); A.heli(999); if (document.pointerLockElement) document.exitPointerLock(); }
function finishGame(m) {
  const g = G; if (!g) return; const mine = m.rows.find(r => r[0] === g.me), t = $('#rtitle'), won = m.win !== null && m.win === g.team; stopGame(); end = m;
  t.textContent = m.win === null ? 'Pareggio' : won ? 'Vittoria' : 'Sconfitta'; t.style.color = won ? '#f2b632' : '';
  const s = m.score; $('#rsub').textContent = m.mode === 'dmz' ? (mine?.[5] === 'out' ? `Hai portato fuori ${H.money(mine[6])}.` : 'Non sei uscito: bottino perso.') + ` Squadre: ${H.money(s[g.team])} contro ${H.money(s[1 - g.team])}.` : m.mode === 'tdm' ? `${s[g.team]} a ${s[1 - g.team]}` : `Hai fatto ${mine?.[3] ?? 0} uccisioni.`;
  H.table($('#rtab'), m.rows, m.mode, g.me, true); const c = store.get('career', { n: 0, k: 0, got: 0 }); c.n++; c.k += mine?.[3] || 0; c.got += mine?.[6] || 0; store.set('career', c); $('#career').textContent = `In carriera su questo browser: ${c.n} partite, ${c.k} uccisioni, ${H.money(c.got)} estratti.`; show('results');
}
const addItem = ([id, k, x, y, z, a, b]) => { const o = itemMesh(k, a, b); o.position.set(x, y, z); G.items.set(id, { o, k, a, b, x, y, z }); G.group.add(o); };
const addBox = b => { const o = boxMesh(b); G.boxes[b.i] = { ...b, o }; G.group.add(o); };
const openBox = (i, now) => { const b = G.boxes[i]; if (!b) return; b.open = true; b.to = -1.9; if (now) b.o.lid.rotation.x = -1.9; };
const nameOf = id => G.roster.find(r => r[0] === id)?.[1] ?? '';

const ev = {
  spawn(yaw) { G.yaw = yaw; G.pitch = 0; G.prev = null; G.dead = null; G.shop = false; H.state(''); },
  msg(t) { H.msg(t); A.play('msg'); }, got(t) { H.got(t); A.play('got'); },
  s(id, w, x, y, z, body) {
    const e = G.ents.get(id), b = V(x, y, z); if (!e || !e.ch.root.visible) return; const a = e.ch.muzzle(V()); e.ch.kick = 1; cur.fx.tracer(a, b); cur.fx.flash(a, 1); A.play('shot', { pos: a.toArray(), range: w === 4 ? 130 : 85, arg: w });
    const d = b.clone().sub(a).normalize(); if (body) { cur.fx.impact(b, d.clone().negate(), true); for (const [i, q] of G.ents) if (q !== e && q.pos && Math.hypot(q.pos.x - x, q.pos.z - z) < .8) { groan(i, q); break; } } else hitWall(b, d); if (e.team !== G.team) G.shots.push({ x: a.x, z: a.z, y: a.y - 1.4, t: performance.now() });
  },
  hit(id, dmg, head, dead, ar, x, y, z) { H.hit(head, dead); A.play(dead ? 'kill' : head ? 'head' : 'hit'); cur.fx.impact(V(x, y, z), V(0, 1, 0), !ar); if (!dead) groan(id, G.ents.get(id)); },
  ow(x, z) { H.hurtFrom(x, z); A.play('ow'); G.kick += .012; const t = performance.now(); if (t > (G.ouch || 0) && G.p.hp > 0) { G.ouch = t + 1500; A.voice('hurt', G.me, { gain: .45 }); } },
  boom(x, y, z) { cur.fx.boom(x, y, z); A.play('boom', { pos: [x, y, z], range: 140 }); const d = Math.hypot(x - G.p.x, z - G.p.z); G.shake = Math.max(G.shake || 0, .06 / (1 + d * .25)); },
  kill(id, vn, vt, by, bn, bt, w, head, x, y, z, yaw) {
    H.feed(vn, vt, bn, bt, w, head, G.team); const e = G.ents.get(id);
    const at = [x, y + 1.4, z], range = 75; if (id === G.me) A.voice('die', id, { gain: .8 }); else if (!head || Math.random() < .35) A.voice('die', id, { pos: at, range, gain: 1.5 }); else A.voice('hurt', id, { pos: at, range: 40, gain: .8 });
    if (e) {
      G.ents.delete(id); const c = e.ch, k = by === G.me ? G.p : G.ents.get(by)?.pos, dx = k ? x - k.x : -Math.sin(yaw), dz = k ? z - k.z : -Math.cos(yaw), d = Math.hypot(dx, dz) || 1, front = -Math.sin(yaw) * dx - Math.cos(yaw) * dz < 0, kind = head ? 0 : w === 3 || w === 4 || w === -2 ? 1 : Math.random() * 3 | 0;
      c.root.position.set(x, y, z); let L = [.35, .9, .45][kind]; while (L > 0 && !cur.world.free(x + dx / d * (L + .5), y + .45, z + dz / d * (L + .5), 1, .25)) L -= .15; L = Math.max(0, L);
      c.hideGun = c.gid !== 0; c.die(front, kind, V(dx / d * L, 0, dz / d * L)); c.root.visible = true; G.corpses.push({ ch: c, t: 0, id }); if (G.corpses.length > [12, 20, 30][cfg.q]) dropBody(G.corpses.shift());
    }
    if (id === G.me) { G.dead = { bn, by, w, x }; G.shop = false; }
  },
  down(id, by) { H.msg(id === G.me ? 'Sei a terra! Aspetta che un compagno ti rianimi' : `${nameOf(id)} è a terra`); }, up(id) { H.msg(id === G.me ? 'Sei di nuovo in piedi' : `${nameOf(id)} è di nuovo in piedi`); },
  'it+'(r) { addItem(r); }, 'it-'(id) { const i = G.items.get(id); if (i) { G.group.remove(i.o); G.items.delete(id); } },
  box(i) { openBox(i); const b = G.boxes[i]; if (b) A.play('box', { pos: [b.x, b.y, b.z], range: 25 }); }, drop(i, x, y, z) { addBox({ i, x, y, z, t: 'drop' }); },
  ex(i, st, until) { G.ex[i] = { st, until, from: until - (st === 1 ? EXTRACT.inbound : EXTRACT.landed) * 1e3 }; },
  ros(r, s) { G.roster = r; G.score = s; if (!$('#board').hidden) H.table($('#board table'), r, G.mode, G.me); },
  ping(id, x, y, z, foe) { G.pings = G.pings.filter(p => p.id !== id); G.pings.push({ id, x, y, z, foe, t: performance.now() }); A.play('ping'); },
  shop() { G.shop = true; keys.delete('KeyF'); }, out(v) { H.msg(`Estratto con ${H.money(v)}`); G.dead = null; },
};
/** Toglie un corpo e la sua macchia: succede solo quando sono troppi, partendo dal piu' vecchio. */
function dropBody(c) { cur.scene.remove(c.ch.root); if (c.pool) cur.scene.remove(c.pool); }
/** Lamento di chi viene colpito, non piu' di uno al secondo a testa. */
function groan(id, e) { const t = performance.now(); if (!e?.pos || t < (e.ouch || 0)) return; e.ouch = t + 1700 + Math.random() * 1500; A.voice('hurt', id, { pos: [e.pos.x, e.pos.y + 1.5, e.pos.z], range: 48, gain: 1.1 }); }
function hitWall(b, d) { const r = cur.world.ray(b.x - d.x * .4, b.y - d.y * .4, b.z - d.z * .4, d.x, d.y, d.z, .8); if (r.hit) cur.fx.impact(b, V(r.nx, r.ny, r.nz)); }

function snapshot(m) {
  const now = performance.now(), o = now - m.n; if (G.off === null || o < G.off || o - G.off > 1500) G.off = o; else G.off += (o - G.off) * .01;
  for (const r of m.e) {
    let e = G.ents.get(r[0]);
    if (!e) { e = { ch: new Char(teamCol(G.mode, r[8]), r[9]), buf: [], team: r[8], type: r[9], stepD: 0 }; cur.scene.add(e.ch.root); G.ents.set(r[0], e); }
    if (e.buf.length && Math.hypot(e.buf.at(-1)[1] - r[1], e.buf.at(-1)[3] - r[3]) > 4) e.buf.length = 0; // rientro: niente scivolata
    e.buf.push([m.n, ...r.slice(1)]); if (e.buf.length > 14) e.buf.shift(); e.seen = m.n;
  }
  if (m.s) {
    const was = G.p, first = !G.alive || !G.prev; G.alive = true; if (G.dead) { G.dead = null; H.state(''); }
    G.pend = G.pend.filter(c => c[0] > m.q); if (m.q > G.seq) G.seq = m.q;
    const p = m.s; for (const c of G.pend) step(p, c, TICK, cur.world);
    if (first) { G.prev = { x: p.x, y: p.y, z: p.z }; G.err.set(0, 0, 0); G.ey = eye(p); }
    else { const dx = was.x - p.x, dy = was.y - p.y, dz = was.z - p.z; if (Math.hypot(dx, dy, dz) < 3) { G.err.x += dx; G.err.y += dy; G.err.z += dz; } G.prev.x -= dx; G.prev.y -= dy; G.prev.z -= dz; }
    G.p = p;
  } else { G.alive = false; G.sp = m.sp; G.resp = m.r; G.pend.length = 0; }
  G.u = m.u || null;
  const seen = new Set(); for (const [id, x, y, z] of m.g) { seen.add(id); let n = G.nades.get(id); if (!n) { n = new THREE.Mesh(new Soup().C(0, 0, 0, .06, .13, '#4f5a37').B(0, .08, 0, .03, .05, .03, '#aaa').geo(), vmat); n.position.set(x, y, z); n.to = V(); G.nades.set(id, n); G.group.add(n); } n.to.set(x, y, z); }
  for (const [id, n] of G.nades) if (!seen.has(id)) { G.group.remove(n); G.nades.delete(id); }
  for (const [k, ...a] of m.ev || []) { ev[k]?.(...a); if (!G) return; }
  for (const [id, e] of G.ents) if (e.seen !== m.n) { cur.scene.remove(e.ch.root); G.ents.delete(id); } // dopo gli eventi: chi e' morto resta a terra
}

const hooks = {
  shot(dirs, id) {
    const p = G.p, d = WEAPONS[id], o = V(p.x, p.y + eye(p), p.z), ads = G.ads > .5, m = V(ads ? 0 : .13, ads ? -.05 : -.1, -.75).applyEuler(cam.rotation).add(cam.position);
    for (const [x, y, z] of dirs) {
      let t = cur.world.ray(o.x, o.y, o.z, x, y, z, 260), L = t.t, body = false;
      for (const e of G.ents.values()) if (e.pos && e.team !== G.team) { const h = rayBody(o.x, o.y, o.z, x, y, z, L, e.pos.x, e.pos.y, e.pos.z, 1.8); if (h) { L = h.t; body = true; } }
      const b = V(o.x + x * L, o.y + y * L, o.z + z * L); if (d.pellets < 2 || Math.random() < .5) cur.fx.tracer(m, b); if (!body && t.hit) cur.fx.impact(b, V(t.nx, t.ny, t.nz));
    }
    cur.fx.flash(m, ads ? .35 : .7); A.play('shot', { arg: id, gain: .75 }); G.kick = Math.min(.16, G.kick + .03 + d.kick * 1.6);
    Pad.rumble(Math.min(1, d.kick * 14), .25, 60); G.recT = performance.now(); G.trig = 1; const k = d.kick * (ads ? .8 : 1) * (p.cr ? .8 : 1); G.kx += k; G.ky += (Math.random() - .5) * k * .5;
  },
  grenade() { A.play('whoosh'); G.toss = 1; },
};
function simulate() {
  const p = G.p, was = { x: p.x, y: p.y, z: p.z, gd: p.gd, vy: p.vy, rl: p.rl, pt: p.pt, sl: p.sl }; G.prev = was;
  const c = [++G.seq, buttons(), Math.round(G.yaw * 1e4) / 1e4, Math.round(G.pitch * 1e4) / 1e4, want, Math.round(renderT())]; want = -1;
  step(p, c, TICK, cur.world, hooks); G.pend.push(c); if (G.pend.length > 120) G.pend.shift(); G.out.push(c); if (G.out.length >= 2) { send({ t: 'c', c: G.out }); G.out = []; }
  if (!was.gd && p.gd && was.vy < -3) { G.land = Math.min(.16, -was.vy * .013); A.play('land', { gain: .8 }); } if (was.gd && !p.gd && p.vy > 3) A.play('jump');
  if (p.rl > was.rl) A.play('reload', { arg: [WEAPONS[p.w[p.slot][0]].reload, CLICKS[p.w[p.slot][0]]], gain: .7 }); if (p.pt > 0 && (was.pt === 0 || p.pt < was.pt)) A.play('plate'); if (p.sl > 0 && !was.sl) A.play('whoosh');
  if (p.gd && !p.sl) { const d = Math.hypot(p.x - was.x, p.z - was.z); G.stepD += d; G.bob += d; if (G.stepD > (p.sp ? 2.5 : 1.95)) { G.stepD = 0; A.play('step', { gain: p.cr ? .15 : p.sp ? .7 : .4 }); } }
  if (c[1] & BTN.FIRE && !(G.lb & BTN.FIRE) && !p.w[p.slot][2] && !p.res[p.w[p.slot][0]]) A.play('click'); G.lb = c[1];
}
const renderT = () => performance.now() - G.off - INTERP_MS;
function interp(e, t) {
  const b = e.buf; let i = b.length - 1; while (i > 0 && b[i - 1][0] > t) i--; const q = b[i], a = b[Math.max(0, i - 1)], k = q === a ? 1 : Math.max(0, Math.min(1.25, (t - a[0]) / (q[0] - a[0])));
  return { x: a[1] + (q[1] - a[1]) * k, y: a[2] + (q[2] - a[2]) * k, z: a[3] + (q[3] - a[3]) * k, yaw: a[4] + wrap(q[4] - a[4]) * k, pitch: a[5] + (q[5] - a[5]) * k, fl: q[6], w: q[7], hp: q[10] };
}

const UPV = V(0, 1, 0); const tmp = V(); const HINT = { rev: u => 'Rianima ' + nameOf(u[1]), box: u => 'Apri: ' + (BOX_TYPES[G.boxes[u[1]]?.t]?.name ?? 'cassa'), ex: u => 'Chiama l\'elicottero', shop: () => 'Usa il distributore', it: u => { const i = G.items.get(u[1]); return !i ? '' : i.k === 'wpn' ? `Prendi ${WEAPONS[i.a].name} (${TIERS[i.b].name})` : `Prendi ${VALS[i.a][0]} · ${H.money(VALS[i.a][1])}`; } };
function project(x, y, z) { tmp.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (tmp.z > -.2) return null; tmp.applyMatrix4(cam.projectionMatrix); return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight]; }

/** Controller in partita: visuale, aiuto alla mira e tasti che non passano dalla simulazione. */
function padFrame(dt) {
  if (Pad.hit(9) && !locked) pause(!paused); if (locked || !playing() || !PAD.on) return; const p = G.p; mouse.l = mouse.r = 0;
  if (Pad.hit(1)) { if (G.shop) G.shop = false; else PAD.crouch = !PAD.crouch; } if (Pad.hit(10)) { PAD.sprint = !PAD.sprint; if (PAD.sprint) PAD.crouch = false; }
  if (G.shop) { const d = +Pad.hit(13) - +Pad.hit(12); if (d) { G.si = ((G.si || 0) + d + SHOP.length) % SHOP.length; A.play('click'); } if (Pad.hit(0)) send({ t: 'buy', i: G.si || 0 }); }
  else { if (Pad.hit(12)) slotTo(2); if (Pad.hit(13)) { G.map = !G.map; $('#bigmap').hidden = !G.map; } }
  if (Pad.hit(3)) { const i = [0, 1].find(k => p.w[k] && k !== p.slot); slotTo(i ?? (p.slot === 2 ? 0 : 2)); } if (Pad.hit(11)) send({ t: 'ping' });
  if (Pad.hit(8)) { H.table($('#board table'), G.roster, G.mode, G.me); $('#board').hidden = false; } if (Pad.up(8)) $('#board').hidden = true;
  const z = Math.tan(cam.fov * Math.PI / 360) / Math.tan(cfg.fov * Math.PI / 360) * (1 - .25 * G.ads); let [vy, vp] = Pad.look(dt, cfg.psens, z);
  if (cfg.aid && G.alive && !p.dn) {
    const c = cam.position, T = []; for (const [id, e] of G.ents) { const s = e.pos; if (!s || e.team === G.team || s.fl & FLAG.DOWN) continue; const dx = s.x - c.x, dz = s.z - c.z, d = Math.hypot(dx, dz), y = s.y + (s.fl & FLAG.CROUCH ? .95 : 1.3); if (d < 1 || d > 60 || Math.abs(wrap(Math.atan2(-dx, -dz) - G.yaw)) > .5 || !cur.world.sees(c.x, c.y, c.z, s.x, y, s.z)) continue; T.push({ id, d, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - c.y, d) }); }
    const a = Pad.assist(T, G.yaw, G.pitch, G.ads > .3 || Pad.down(7), dt); vy *= a.slow; vp *= a.slow; G.yaw += a.yaw; G.pitch += a.pitch;
  }
  if (vp < 0) G.rec = Math.max(0, G.rec + vp * dt); G.yaw = wrap(G.yaw + vy * dt); G.pitch = Math.max(-1.53, Math.min(1.53, G.pitch + vp * dt)); G.swx -= vy * dt * 300; G.swy -= vp * dt * 300;
}
let miniAt = 0, frameN = 0;
function frame(dt, now) {
  padFrame(dt);
  const fx = cur.fx, p = G.p, rt = renderT(), k12 = Math.min(1, dt * 12);
  if (G.alive) { G.acc = Math.min(.25, G.acc + dt); while (G.acc >= TICK) { G.acc -= TICK; simulate(); } }
  // rinculo: sale di colpo e rientra in parte
  const q = Math.min(1, dt * 22); G.pitch = Math.min(1.53, G.pitch + G.kx * q * .75); G.rec += G.kx * q * .75; if (now - G.recT > 130 && G.rec > 1e-5) { const r = G.rec * Math.min(1, dt * 7); G.pitch -= r; G.rec -= r; } // smesso di sparare la mira torna dov'era
  G.yaw = wrap(G.yaw + G.ky * q); G.kx *= 1 - q; G.ky *= 1 - q;
  // altri giocatori e bot
  for (const [id, e] of G.ents) {
    if (!e.buf.length) continue; const s = e.pos = interp(e, rt), c = e.ch; c.root.visible = !(id === G.sp && !G.alive); c.setGun(s.w); const ox = c.last?.[0] ?? s.x, oz = c.last?.[1] ?? s.z; const far = Math.hypot(s.x - cam.position.x, s.z - cam.position.z) > 45; c.lag = (c.lag || 0) + dt;
    if (far && (id + frameN) % 3) { c.root.position.set(s.x, s.y, s.z); continue; } c.update(s.x, s.y, s.z, s.yaw, s.pitch, s.fl, c.lag); c.lag = 0; // lontano le ossa si aggiornano un fotogramma su tre
    if (s.fl & FLAG.GROUND && !(s.fl & FLAG.CROUCH)) { e.stepD += Math.hypot(s.x - ox, s.z - oz); if (e.stepD > 2.1) { e.stepD = 0; A.play('step', { pos: [s.x, s.y, s.z], range: 22, gain: e.team === G.team ? .5 : 1.1 }); } }
  }
  for (const c of G.corpses) { // i corpi restano: finita la caduta non costano piu' calcoli
    if (c.t > 7) continue; const was = c.t; c.t += dt; c.ch.fall(c.t); const r = c.ch.root.position;
    if (was < .55 && c.t >= .55) A.play('fall', { pos: [r.x, r.y, r.z], range: 30 });
    if (c.t > .8) { if (!c.pool) { c.pool = fx.blood(); const f = V(0, 0, c.ch.dir * .75).applyAxisAngle(UPV, c.ch.root.rotation.y); c.pool.position.set(r.x + f.x, r.y + .012, r.z + f.z); cur.scene.add(c.pool); } c.pool.scale.setScalar(.25 + .75 * Math.sqrt(Math.min(1, (c.t - .8) / 6))); }
  }
  for (const b of G.boxes) if (b?.to) b.o.lid.rotation.x += (b.to - b.o.lid.rotation.x) * Math.min(1, dt * 7);
  for (const n of G.nades.values()) { n.position.lerp(n.to, Math.min(1, dt * 16)); n.rotation.x += dt * 9; }
  // telecamera
  let hp = p.hp, me; const ads = G.alive && (mouse.r || PAD.on && !locked && playing() && Pad.down(6)) && !p.pt && p.rl <= 0 && !p.sw && !p.dn; G.ads += (+!!ads - G.ads) * Math.min(1, dt * 15); const wd = WEAPONS[p.w[p.slot][0]];
  if (G.alive) {
    const a = G.acc / TICK, r = G.prev; G.err.multiplyScalar(Math.exp(-14 * dt)); const e = eye(p); G.ey += (e - G.ey) * k12; G.land *= Math.exp(-9 * dt);
    const x = r.x + (p.x - r.x) * a + G.err.x, z = r.z + (p.z - r.z) * a + G.err.z, y = r.y + (p.y - r.y) * a + G.err.y; G.sy = G.sy === undefined || Math.abs(G.sy - y) > 1 || !p.gd ? y : G.sy + (y - G.sy) * Math.min(1, dt * 18);
    cam.position.set(x, G.sy + G.ey - G.land, z); G.tilt += ((p.sl > 0 ? .07 : p.dn ? .22 : 0) - G.tilt) * k12; G.shake = (G.shake || 0) * Math.exp(-5 * dt); const s = G.shake;
    cam.rotation.set(G.pitch + (Math.random() - .5) * s, G.yaw + (Math.random() - .5) * s, G.tilt); me = { x, z, y: p.y, yaw: G.yaw };
  } else {
    const t = G.sp && G.ents.get(G.sp); if (t?.pos) { const s = t.pos; tmp.set(s.x, s.y + 1.7, s.z); const [dx, dy, dz] = dirOf(G.yaw, G.pitch), d = Math.min(3.4, cur.world.ray(tmp.x, tmp.y, tmp.z, -dx, -dy, -dz, 3.6).t - .2); cam.position.set(tmp.x - dx * d, Math.max(s.y + .3, tmp.y - dy * d), tmp.z - dz * d); } else cam.position.y += (p.y + 2.6 - cam.position.y) * dt * 2;
    cam.rotation.set(G.pitch, G.yaw, 0); me = { x: cam.position.x, z: cam.position.z, y: cam.position.y - 1.6, yaw: G.yaw }; hp = 100;
  }
  const fov = G.alive ? cfg.fov + (cfg.fov * wd.fov - cfg.fov) * G.ads + (p.sp ? 4 : 0) : cfg.fov; if (Math.abs(cam.fov - fov) > .01) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 18); cam.updateProjectionMatrix(); }
  { // l'occhio si adatta a chi entra al chiuso
    const c = cam.position, up = cur.world.ray(c.x, c.y, c.z, 0, 1, 0, 14).hit ? 1.2 : .74; G.ex0 = (G.ex0 ?? up) + (up - (G.ex0 ?? up)) * Math.min(1, dt * 2.2); renderer.toneMappingExposure = G.ex0; if (cur.map.ship) { vs.environmentIntensity = .9; vsun.visible = !cur.world.ray(c.x, c.y, c.z, -.62, .44, .6, 90).hit; } else { vs.environmentIntensity = up > 1 ? .5 : .9; vsun.visible = up < 1; }
  }
  cam.updateMatrixWorld(); A.listener(cam.position.x, cam.position.y, cam.position.z, G.yaw); cur.follow(cam.position, QL[cfg.q]);
  // elicotteri
  let hd = 999; G.helis.forEach((h, i) => {
    const e = G.ex[i], [x, z] = cur.map.extracts[i], left = (e.until - (now - G.off)) / 1e3; let y = null; if (e.st === 1 && left < 14) y = Math.pow(Math.max(0, left) / 14, 1.5) * 70; if (e.st === 2) y = 0; if (e.st === 3) { const t = EXTRACT.cooldown - left; if (t < 14) y = Math.pow(t / 14, 1.7) * 80; }
    h.visible = y !== null; if (y === null) return; const s = i % 2 ? 1 : -1; const gy = cur.map.gy(x, z); h.position.set(x + y * 1.2 * s, gy + y + .05, z - y * .7); h.rotation.set(e.st === 2 ? 0 : -.12, s * .9, 0); h.rotor.rotation.y += dt * 26; h.tail.rotation.x += dt * 34; hd = Math.min(hd, cam.position.distanceTo(h.position)); if (y < 8 && Math.random() < .5) { const a = Math.random() * 6.3; fx.p(x + Math.cos(a) * 4, gy + .2, z + Math.sin(a) * 4, Math.cos(a) * 7, .8, Math.sin(a) * 7, .9, .9, '#a8977a', .3, 0, 1); }
  }); if (G.dmz) A.heli(hd);
  G.ex.forEach((e, i) => { if ((e.st === 1 || e.st === 2) && Math.random() < .5) { const [x, z] = cur.map.extracts[i]; fx.p(x + 5, cur.map.gy(x, z) + .3, z + 5, .5 + Math.random(), 2 + Math.random() * 1.5, Math.random() - .5, 4, .8, '#9ccf5a', .6, 0, 2); } });
  fx.update(dt, renderer.domElement.height / 2 / Math.tan(cam.fov * Math.PI / 360));

  // --- disegno
  const sniper = p.w[p.slot][0] === 4 && G.ads > .85, showVm = G.alive && !p.dn && !sniper; H.scope(G.alive && sniper);
  if (showVm) {
    const id = p.w[p.slot][0], g = GUNS[id], A1 = G.ads, i = 1 - A1; setVm(id); G.kick *= Math.exp(-13 * dt); G.toss = (G.toss || 0) * Math.exp(-6 * dt); G.swx *= Math.exp(-12 * dt); G.swy *= Math.exp(-12 * dt);
    G.vsp = (G.vsp || 0) + ((p.sp ? 1 : 0) - (G.vsp || 0)) * Math.min(1, dt * 10); const lowT = p.sw / .38 + (p.pt ? 1 : 0) + G.toss, ru = p.rl > 0 ? Math.min(1, (wd.reload - p.rl) / wd.reload) : -1, rp = ru >= 0 ? pose(id, ru, vfore) : null; G.vlow = (G.vlow || 0) + (Math.min(1.2, lowT) - (G.vlow || 0)) * Math.min(1, dt * 16); G.vrl = (G.vrl || 0) + ((rp ? rp.up : 0) - (G.vrl || 0)) * Math.min(1, dt * 14);
    // dita, mano sinistra e pezzi dell'arma
    G.trig = Math.max(playing() && mouse.l && !rp || playing() && PAD.on && Pad.down(7) && !rp ? 1 : 0, G.trig - dt * 9); arms.R.morph[0] += (Math.min(1, G.trig) - arms.R.morph[0]) * Math.min(1, dt * 45);
    if (rp) { arms.L.position.fromArray(rp.hand); arms.L.morph[0] += (rp.open - arms.L.morph[0]) * Math.min(1, dt * 18); for (const [t] of CLICKS[id]) if (ru >= t && (G.ru ?? -1) < t) G.jolt = 1; } else { arms.L.position.lerp(tmp.fromArray(vfore), Math.min(1, dt * 18)); arms.L.morph[0] *= Math.exp(-12 * dt); }
    arms.shell.visible = !!rp?.shell; if (rp || G.ru >= 0) applyParts(vgun, rp); G.ru = ru; G.jolt = (G.jolt || 0) * Math.exp(-16 * dt);
    if (!rp && vgun.part.bolt && id < 3) vgun.part.bolt.position.z = p.w[p.slot][2] === 0 && id === 0 ? .026 : G.kick > .03 && G.trig > .5 ? .03 : 0; // il carrello rincula a ogni colpo
    const vr = G.vrl;
    const b = G.bob * 1.6, br = Math.sin(now / 900) * .003, mv = Math.min(1, Math.hypot(p.vx, p.vz) / 5) * i, sp = G.vsp;
    const hp0 = g.hip; vm.position.set(((.15 + hp0[0]) * i) + Math.sin(b) * .012 * mv * (1 + sp) - G.swx * .00016 - vr * .035, (hp0[1] - .15) * i - (g.sight + .007) * A1 + Math.abs(Math.cos(b)) * .013 * mv + br * i - G.vlow * .3 + vr * [.03, .075, .06, .05, .06, .085][id] - G.jolt * .008 + G.swy * .00012, (hp0[2] - .45) * i - .4 * A1 - vr * .05 + G.kick * (.55 - .3 * A1));
    vm.rotation.set(G.kick * .5 * (i * .9 + .1) - sp * .35 - G.vlow * .7 + vr * .3 + G.jolt * .03, sp * .75 - G.swx * .0006 + vr * .12, vr * [-.35, -.55, -.55, -.75, -.5, -.3][id] - G.jolt * .02 + sp * .15 + Math.sin(b) * .01 * mv); 
    vsun.position.set(-.62, .44, .6).applyQuaternion(tq.copy(cam.quaternion).invert()).multiplyScalar(5); vs.environmentRotation.set(0, -G.yaw, 0); vfl.intensity = G.kick > .02 ? G.kick * 22 : 0; vfl.position.set(0, .05, g.muzzle - .1);
  }
  draw(showVm);

  // --- HUD
  H.vitals(p, G.dmz); H.frame(dt, me, hp); let sd = (ads ? wd.ads : wd.hip) * (Math.hypot(p.vx, p.vz) > 1 && !ads ? 1.35 : 1) * (p.cr ? .75 : 1) + p.bl; if (!p.gd) sd = sd * 1.8 + .02; H.cross(sd, !G.alive || p.dn || sniper, G.ads > .5, innerHeight / 2 / Math.tan(cam.fov * Math.PI / 360));
  H.clock(G.ends - (now - G.off)); const kills = id => G.roster.find(r => r[0] === id)?.[3] ?? 0;
  if (G.mode === 'tdm') H.scores(String(G.score[G.team] ?? 0), String(G.score[1 - G.team] ?? 0)); else if (G.mode === 'ffa') H.scores(String(kills(G.me)), String(Math.max(0, ...G.roster.filter(r => r[0] !== G.me).map(r => r[3])))); else H.scores('', '');
  const u = G.alive && !G.shop && G.u; H.prompt(u ? HINT[u[0]](u) : '', u && ['it', 'shop'].includes(u[0]) ? null : u?.[2]);
  if (G.shop && (!G.alive || !cur.map.shops.some(([x, z, y]) => Math.hypot(x - p.x, z - p.z) < 4 && Math.abs((y ?? p.y) - p.y) < 2))) G.shop = false; const sk = G.shop ? p.cash + '|' + (PAD.on ? G.si || 0 : -1) : null; if (sk !== G.sk) { G.sk = sk; H.shop(G.shop ? p.cash : null, PAD.on ? G.si || 0 : -1); }
  if (!G.alive) H.state(G.dead ? (G.dead.bn && G.dead.by !== G.me ? `Eliminato da ${G.dead.bn}` : G.dead.w === -3 ? 'Uomo in mare' : 'Sei fuori') : G.dmz ? 'Estratto' : '', G.dmz ? (G.sp ? `Stai guardando ${nameOf(G.sp)}` : '') : G.resp !== undefined ? `Rientro tra ${G.resp}` : ''); else if (p.dn) H.state('A terra', 'Striscia verso un compagno'); else if (ws?.readyState === 1) H.state('');
  const dots = [], mates = [];
  for (const r of G.roster) if (r[2] === G.team && r[0] !== G.me && G.mode !== 'ffa') {
    const e = G.ents.get(r[0]), s = e?.pos, dn = s && s.fl & FLAG.DOWN; mates.push({ name: r[1], st: r[5], dn: !!dn, hp: s ? s.hp : 0 }); if (!s) continue; dots.push({ x: s.x, z: s.z, y: s.y, c: dn ? '#ff7a52' : '#7fd0c8', pin: 1, n: r[1] });
    const a = project(s.x, s.y + (dn ? 1 : 2.15), s.z); H.label('m' + r[0], dn ? 'down' : 'ally', r[1] + (dn ? ' · a terra' : ''), a?.[0], a?.[1], !!a && r[0] !== G.sp);
  }
  H.squad(mates); const marks = [];
  const bear = (x, z) => ((Math.atan2(x - me.x, -(z - me.z)) * 180 / Math.PI) + 360) % 360;
  G.pings = G.pings.filter(q => now - q.t < 7000); for (const q of G.pings) { const a = project(q.x, q.y + .3, q.z), d = Math.hypot(q.x - me.x, q.z - me.z); H.label('p' + q.id, q.foe ? 'foe' : 'ping', `${q.foe ? 'Nemico' : 'Qui'} ${Math.round(d)} m`, a?.[0], a?.[1], !!a); dots.push({ x: q.x, z: q.z, y: q.y, c: q.foe ? '#ff7a52' : '#f2b632', pin: 1 }); marks.push([bear(q.x, q.z), q.foe ? '#ff7a52' : '#f2b632']); }
  if (G.dmz) {
    cur.map.extracts.forEach(([x, z, n], i) => { const e = G.ex[i], d = Math.hypot(x - me.x, z - me.z), left = Math.max(0, Math.ceil((e.until - (now - G.off)) / 1e3)), t = e.st === 1 ? `arriva tra ${left}` : e.st === 2 ? `parte tra ${left}` : e.st === 3 ? 'non disponibile' : ''; dots.push({ x, z, y: cur.map.gy(x, z), c: e.st === 3 ? '#8b8f8c' : '#cfe88f', pin: 1, n: n + (t ? ` · ${t}` : '') }); marks.push([bear(x, z), '#cfe88f']); if (d < 60 || e.st === 1 || e.st === 2) { const a = project(x, cur.map.gy(x, z) + 3.2, z); H.label('x' + i, 'ext', `${n} ${Math.round(d)} m${t ? ' · ' + t : ''}`, a?.[0], a?.[1], !!a); } });
    for (const [x, z, y] of cur.map.shops) dots.push({ x, z, y, c: '#c4512f', n: G.map ? 'Distributore' : '' }); for (const b of G.boxes) if (b?.t === 'drop' && !b.open) dots.push({ x: b.x, z: b.z, y: b.y, c: '#ff8a4d', pin: 1, n: 'Rifornimenti' });
  }
  G.shots = G.shots.filter(s => now - s.t < 1500); if (now - miniAt > 66) { miniAt = now; const all = [...dots, ...G.shots.filter(s => Math.hypot(s.x - me.x, s.z - me.z) < 70).map(s => ({ ...s, c: '#ff4a2a' }))]; H.minimap(me, all); H.compass(G.yaw, marks); if (G.map) H.bigmap(me, dots, cur.map.pois); H.sweep(); }
  H.net(`${Math.round(ping)} ms · ${Math.round(fps)} fps`);
}

// ---------------------------------------------------------------- ciclo
let last = performance.now(), fps = 60;
let adAt = 0;
function adapt(now) { // prima scende la risoluzione, poi la qualita'
  if (document.hidden) { adAt = now + 3000; return; } if (now < adAt) return; adAt = now + 1200;
  if (G && fps < 40 && dyn <= .65 && cfg.q > 0) { cfg.q--; dyn = .8; applyCfg(); H.msg(`Qualità portata a ${['Bassa', 'Media'][cfg.q]} per tenere fluido il gioco`); adAt = now + 5000; return; }
  const d = fps < 50 ? Math.max(cfg.q ? .6 : .75, dyn - .1) : fps > 57 && dyn < 1 ? Math.min(1, dyn + .05) : dyn; if (d !== dyn) { dyn = d; resize(); } }
function loop(now) {
  requestAnimationFrame(loop); now = performance.now(); const dt = Math.min(.25, (now - last) / 1000) || .001; last = now; fps += (1 / dt - fps) * .05; frameN++; adapt(now);
  const was = PAD.on; Pad.poll(); if (PAD.on !== was) { document.body.classList.toggle('pad', PAD.on); $('#prompt kbd').textContent = PAD.on ? 'X' : 'F'; $('#plh kbd').textContent = PAD.on ? 'LB' : 'X'; drawKeys(); if (G && !PAD.on && !locked) pause(true); }
  if (G && PAD.on && locked) document.exitPointerLock(); // si passa dal mouse al controller
  if (!G || paused) Pad.menu(now, () => { if (G && paused) pause(false); });
  if (G) return frame(dt, now);
  renderer.toneMappingExposure = .74; const v = cur.map.view, t = now / 26000; cam.fov = 60; cam.updateProjectionMatrix(); const R = Math.hypot(v[0], v[2]) * .8, a = Math.atan2(v[2], v[0]) + Math.sin(t) * .5;
  cam.position.set(Math.cos(a) * R, v[1], Math.sin(a) * R); cam.lookAt(cur.map.hx > 60 ? -30 : 0, 3, 0); if (v[5] !== undefined) { cam.position.set(v[0] + Math.sin(t) * 6, v[1], v[2]); cam.lookAt(v[3], v[4], v[5] + Math.sin(t * .7) * 4); } cur.follow(cam.position, QL[cfg.q]); cur.fx.update(dt, 800); draw(false);
}
/** Compila i materiali e carica le texture prima di giocare: altrimenti scatta a ogni cosa vista per la prima volta. */
function warm() {
  applyCfg(); const g = new THREE.Group(), hid = [], t = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, samples: QL[cfg.q].ms });
  for (const [c, k] of [['#2f8f8a'], ['#c4512f'], ['#5d5a48', 0], ['#5d5a48', 1], ['#5d5a48', 2], ['#5d5a48', 3]]) g.add(new Char(c, k).root); g.add(heliMesh(), cur.fx.blood()); cur.scene.add(g);
  cur.scene.traverse(o => { if (o.isMesh || o.isSprite || o.isPoints) { hid.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); for (let i = 0; i < 6; i++) { vguns[i] ??= gunModel(i); vm.add(vguns[i]); } arms ??= armsModel(); vm.add(arms);
  cam.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(cfg.q ? t : null); renderer.clear(); renderer.render(cur.scene, cam); renderer.render(vs, vcam); renderer.setRenderTarget(null);
  for (const [o, v, f] of hid) { o.visible = v; o.frustumCulled = f; } cur.scene.remove(g); for (const o of vguns) vm.remove(o); t.dispose(); shN = 0;
}
addEventListener('gamepadconnected', () => { if (G) H.msg('Controller collegato'); else $('#padok').hidden = false; }); addEventListener('gamepaddisconnected', () => { $('#padok').hidden = true; if (G) H.msg('Controller scollegato'); });
warm(); $('#load').remove(); applyCfg(); show('home'); requestAnimationFrame(loop);
if (new URLSearchParams(location.search).has('debug')) window.__pc = { get G() { return G; }, cam, renderer, draw, view(m) { return cur = view(m); }, keys, mouse, Pad, cfg, vs, vcam, get fps() { return fps; }, get dyn() { return dyn; }, force(v) { locked = v; }, get cur() { return cur; }, send };
