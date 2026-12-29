// Server HTTP (file statici) + WebSocket (stanze private).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match } from './match.js';
import { mapId } from '../shared/map.js';
import { MAX_PLAYERS, TEAM_SIZE, NET_HZ, OPTS, LOADOUTS } from '../shared/defs.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  try {
    const p = path.posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (p === '/healthz') return res.end('ok');
    const file = p === '/' ? 'public/index.html'
      : /^\/vendor\/three\.(module|core)\.js$/.test(p) ? 'node_modules/three/build/' + p.slice(8)
      : /^\/vendor\/addons\/(?:[\w-]+\/)*[\w-]+(?:\.module)?\.js$/.test(p) ? 'node_modules/three/examples/jsm/' + p.slice(15)
      : /^\/shared\/[\w.-]+$/.test(p) ? p.slice(1) : 'public' + p;
    const full = path.join(ROOT, file);
    if (!full.startsWith(ROOT + path.sep) || !MIME[path.extname(full)]) throw 0;
    const body = await readFile(full);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)], 'Cache-Control': /^\/(vendor|assets)\//.test(p) ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Non trovato'); }
});

const rooms = new Map();
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (rooms.has(c)); return c; };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n);

class Room {
  constructor() {
    this.code = newCode(); this.players = []; this.match = null; this.hostId = null; this.emptyAt = 0;
    this.opts = { mode: 'dmz', map: 'citta', limit: 30, mins: 12, diff: 0, bots: true };
    rooms.set(this.code, this);
  }
  cast(m) { for (const p of this.players) p.send(m); }
  sync() {
    for (const p of this.players) p.send({
      t: 'room', code: this.code, you: p.id, host: this.hostId, opts: this.opts, live: !!this.match,
      players: this.players.map(q => ({ id: q.id, name: q.name, team: q.team, load: q.load, on: !q.gone })),
    });
  }
  add(p) {
    const n = t => this.players.filter(q => q.team === t).length;
    p.team = n(0) <= n(1) ? 0 : 1; p.room = this; this.players.push(p); this.hostId ??= p.id;
    this.sync();
  }
  remove(p) {
    if (this.match) { const e = this.match.players.get(p.id); if (e) { if (e.alive) this.match.kill(e, null); e.st = 'dead'; e.pl = { ...p, gone: 1, queue: [], send() {} }; this.match.players.delete(p.id); if (!this.match.dmz) this.match.ents.delete(e.id); this.match.pushRoster(); } }
    this.players = this.players.filter(q => q !== p); p.room = null; this.newHost(); this.sync();
  }
  newHost() { const h = this.players.find(q => q.id === this.hostId && !q.gone); if (!h) this.hostId = (this.players.find(q => !q.gone) || this.players[0])?.id ?? null; }
  start() {
    if (this.match) return;
    const on = this.players.filter(p => !p.gone); if (!on.length) return;
    for (const p of on) p.queue = [];
    this.match = new Match(this, on, { ...this.opts }, end => { this.cast(end); this.match = null; this.players = this.players.filter(p => !p.gone); this.newHost(); this.sync(); });
    for (const [id, e] of this.match.players) { e.pl.queue = []; e.pl.send(this.match.startInfo(e)); }
    this.sync();
  }
}

class Player {
  constructor(ws) { this.id = randomUUID().slice(0, 8); this.ws = ws; this.queue = []; this.gone = 0; this.load = 2; this.name = 'Giocatore'; }
  send(m) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 1e6) this.ws.send(JSON.stringify(m)); }
}

const wss = new WebSocketServer({ server, maxPayload: 8192 });
wss.on('connection', ws => {
  let p = new Player(ws), tokens = 200, last = Date.now(); ws.alive = true;
  const err = m => ws.send(JSON.stringify({ t: 'err', m }));
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    const now = Date.now(); tokens = Math.min(200, tokens + (now - last) * .1); last = now;
    if (tokens < 1) return; tokens--;
    let d; try { d = JSON.parse(raw); } catch { return; }
    if (!d || typeof d !== 'object') return;
    const room = p.room, match = room?.match, ent = match?.players.get(p.id), host = room && room.hostId === p.id;
    switch (d.t) {
      case 'q': return p.send({ t: 'q', n: d.n });
      case 'create': case 'join': {
        if (room) return;
        p.name = clean(d.name, 16) || 'Giocatore'; p.tok = clean(d.tok, 64);
        if (d.t === 'create') { if (rooms.size >= 200) return err('Server pieno, riprova più tardi.'); return new Room().add(p); }
        const r = rooms.get(clean(d.code, 5).toUpperCase());
        if (!r) return err('Nessuna stanza con questo codice.');
        const old = p.tok && r.players.find(q => q.tok === p.tok);
        if (old) { // riconnessione: riprende il posto
          const prev = old.ws; old.ws = ws; old.gone = 0; old.queue = []; p = old; if (prev !== ws) prev?.close(4001, 'altra scheda');
          r.sync(); const e = r.match?.players.get(p.id); if (e) p.send(r.match.startInfo(e)); return;
        }
        if (r.match) return err('Partita in corso: aspetta che finisca.');
        if (r.players.length >= MAX_PLAYERS) return err('La stanza è piena (6 su 6).');
        return r.add(p);
      }
      case 'leave': if (room) { room.remove(p); p.send({ t: 'left' }); } return;
      case 'team': if (room && !match && (d.v === 0 || d.v === 1) && room.players.filter(q => q.team === d.v && q !== p).length < TEAM_SIZE) { p.team = d.v; room.sync(); } return;
      case 'load': if (room && LOADOUTS.includes(d.w)) { p.load = d.w; if (ent) ent.load = d.w; room.sync(); } return;
      case 'opts': if (host && !match) {
        for (const k of ['mode', 'map', 'limit', 'mins', 'diff']) if (OPTS[k].includes(d[k])) room.opts[k] = d[k];
        room.opts.map = mapId(room.opts);
        if (typeof d.bots === 'boolean') room.opts.bots = d.bots; room.sync();
      } return;
      case 'start': if (host) room.start(); return;
      case 'chat': { const m = clean(d.m, 120); if (room && m && now > (p.chatAt || 0)) { p.chatAt = now + 400; room.cast({ t: 'chat', n: p.name, m, team: p.team }); } return; }
      case 'c': if (ent && Array.isArray(d.c)) {
        const ok = d.c.slice(0, 40).filter(c => Array.isArray(c) && c.length === 6 && c.every(Number.isFinite) && Number.isInteger(c[1]) && c[1] >= 0 && c[4] >= -1 && c[4] <= 2 && Number.isInteger(c[4]));
        for (const c of ok) c[3] = Math.max(-1.55, Math.min(1.55, c[3]));
        match.commands(ent, ok);
      } return;
      case 'buy': if (ent) match.buy(ent, d.i); return;
      case 'ping': if (ent) match.ping(ent); return;
    }
  });
  ws.on('close', () => {
    if (!p.room || p.ws !== ws) return;
    p.gone = p.room.match ? Math.max(1, p.room.match.now) : 1; p.goneAt = Date.now(); p.room.newHost(); p.room.sync();
  });
});

const DT = 1 / NET_HZ;
setInterval(() => {
  for (const r of rooms.values()) if (r.match) {
    try { r.match.tick(DT); r.match?.snapshots(); }
    catch (e) { console.error('Errore nella partita', r.code, e); r.match = null; r.cast({ t: 'err', m: 'Errore del server: partita interrotta.' }); r.cast({ t: 'abort' }); r.sync(); }
  }
}, 1000 / NET_HZ);
setInterval(() => {
  const now = Date.now();
  for (const r of rooms.values()) {
    if (!r.match) for (const p of [...r.players]) if (p.gone && now - p.goneAt > 30e3) r.remove(p);
    if (r.players.every(p => p.gone)) { r.emptyAt ||= now; if (now - r.emptyAt > 90e3) { r.match = null; rooms.delete(r.code); } } else r.emptyAt = 0;
  }
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 15e3);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Porto Cenere in ascolto su http://localhost:${PORT}`));
