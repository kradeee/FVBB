// Personaggi, oggetti a terra, casse, elicottero ed effetti.
import * as THREE from 'three';
import { Soup, vmat, GUNS } from './geo.js';
import { AS, weather } from './assets.js';
import { FLAG, TIERS } from '/shared/defs.js';

export const FFA_COL = ['#2f8f8a', '#c4512f', '#d0a02e', '#6d5a94', '#5f7d3a', '#a8a08e'];
export const teamCol = (mode, team) => team === 99 ? '#5d5a48' : mode === 'ffa' ? FFA_COL[team % 6] : ['#2f8f8a', '#c4512f'][team];

// ---------------------------------------------------------------- personaggi
const ZONES = ['uni', 'boot', 'skin', 'glove', 'vest', 'gear', 'helmet', 'pack', 'glass', 'band'], bodies = {}, rigs = {};
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
/** Mimetico in scala di grigi, tinto poi per squadra dal colore dei vertici. */
let camo; const camoTex = () => camo ??= (() => {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), d = g.createImageData(s, s), h = (x, y, k) => { const v = Math.sin(((x % k + k) % k) * 127.1 + ((y % k + k) % k) * 311.7 + k * 7) * 43758.5; return v - Math.floor(v); };
  const n = (x, y, k) => { x = x / s * k; y = y / s * k; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j, k) * (1 - a) + h(i + 1, j, k) * a) * (1 - b) + (h(i, j + 1, k) * (1 - a) + h(i + 1, j + 1, k) * a) * b; };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = n(x, y, 7) * .6 + n(x, y, 19) * .4, b = n(x + 90, y + 40, 9) * .6 + n(x, y, 23) * .4, w = ((x >> 1) + (y >> 1)) % 2 * 10; let v = a > .56 ? 132 : b > .55 ? 215 : b < .4 ? 158 : 184; v += w - 5 + (h(x, y, 256) - .5) * 16; const k = (y * s + x) * 4; d.data[k] = v * 1.02; d.data[k + 1] = v; d.data[k + 2] = v * .92; d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
})();
let bmats; const bodyMats = () => bmats ??= [weather(new THREE.MeshStandardMaterial({ map: camoTex(), vertexColors: true, roughness: .92 }), 'prop'), weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), 'prop')];
function palette(col, type) {
  const t = type === undefined || type < 0 ? null : type, uni = t === null ? mix('#8d8668', col, .28) : t === 1 ? new THREE.Color('#5d5f58') : t === 2 ? new THREE.Color('#4a4640') : new THREE.Color('#a39671'), vest = t === null ? mix('#5a5846', col, .4) : t === 1 ? '#33362f' : t === 2 ? '#1f1f1f' : '#6a5f43';
  return { uni, boot: '#2b231b', skin: '#a87857', glove: '#26241f', vest, gear: t === null ? '#36362d' : '#2a2925', helmet: t === null ? mix('#4e5142', col, .45) : t === 1 ? '#2f332c' : t === 2 ? '#6d1c15' : '#6f6747', pack: t === null ? mix('#5a5846', col, .3) : '#4b4434', glass: '#0c0e10', band: t === null ? col : t === 2 ? '#8a1f16' : uni };
}
function bodyGeo(col, type) {
  return bodies[col + type] ??= (() => {
    const S = AS.soldier, g = new THREE.BufferGeometry(), pal = palette(col, type), zc = ZONES.map(z => new THREE.Color(pal[z])), c = new Float32Array(S.n * 3);
    for (let i = 0; i < S.n; i++) { const q = zc[S.z[i]], cloth = [0, 4, 6, 7, 9].includes(S.z[i]) ? 1.75 : 1, a = Math.pow(S.ao[i], 1.4) * cloth; c[i * 3] = q.r * a; c[i * 3 + 1] = q.g * a; c[i * 3 + 2] = q.b * a; }
    const at = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k)); at('position', S.p, 3); at('normal', S.nor, 3); at('uv', S.uv, 2); at('color', c, 3); at('skinIndex', S.j, 4); at('skinWeight', S.w, 4);
    g.setIndex(new THREE.BufferAttribute(S.idx, 1)); g.addGroup(0, S.split, 0); g.addGroup(S.split, S.i - S.split, 1); return g;
  })();
}
/** Punto medio del guanto di una mano: serve a mettere l'arma nel palmo. */
function palm(side) { return rigs[side] ??= (() => { const S = AS.soldier, b = S.bones.indexOf('hand' + side), v = new THREE.Vector3(); let n = 0; for (let i = 0; i < S.n; i++) if (S.z[i] === 3 && S.j[i * 4] === b) { v.x += S.p[i * 3]; v.y += S.p[i * 3 + 1]; v.z += S.p[i * 3 + 2]; n++; } return v.divideScalar(n); })(); }

/** Modello dell'arma: canna verso -z, impugnatura nell'origine. */
export function gunModel(id, shadow) {
  const d = GUNS[id], o = new THREE.Group(), i = new THREE.Group(); i.position.set(...d.pos); if (d.rot) i.rotation.y = d.rot; o.add(i);
  for (const p of AS.guns[d.mesh]) { const m = new THREE.Mesh(p.geo, p.mat); m.applyMatrix4(p.mx); m.castShadow = !!shadow; i.add(m); } return o;
}
/** Avambracci e mani in prima persona, ricavati dallo stesso soldato. */
const armG = {};
export function armsModel(col) {
  const S = AS.soldier, o = new THREE.Group(), body = bodyGeo(col, -1), src = body.attributes.color.array;
  for (const side of ['R', 'L']) {
    const g = armG[side + col] ??= (() => {
      const keep = ['fore', 'hand'].map(k => S.bones.indexOf(k + side)), ok = i => keep.includes(S.j[i * 4]), c = palm(side), mp = new Map(), P = [], N = [], U = [], C = [], I = [], cnt = [0, 0];
      for (const [grp, a, b] of [[0, 0, S.split], [1, S.split, S.i]]) for (let t = a; t < b; t += 3) { const tri = [S.idx[t], S.idx[t + 1], S.idx[t + 2]]; if (!tri.every(ok)) continue; cnt[grp] += 3; for (const v of tri) { if (!mp.has(v)) { mp.set(v, P.length / 3); P.push(S.p[v * 3] - c.x, S.p[v * 3 + 1] - c.y, S.p[v * 3 + 2] - c.z); N.push(...S.nor.subarray(v * 3, v * 3 + 3)); U.push(...S.uv.subarray(v * 2, v * 2 + 2)); C.push(...src.subarray(v * 3, v * 3 + 3)); } I.push(mp.get(v)); } }
      const q = new THREE.BufferGeometry(); for (const [k, a, d] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) q.setAttribute(k, new THREE.Float32BufferAttribute(a, d)); q.setIndex(I); q.addGroup(0, cnt[0], 0); q.addGroup(cnt[0], cnt[1], 1); return q;
    })();
    const m = new THREE.Mesh(g, bodyMats().map(q => { const k = q.clone(); k.side = THREE.DoubleSide; return k; })); o[side] = m; o.add(m);
  }
  return o;
}

let inverses = null;
export class Char {
  constructor(col, type) {
    const S = AS.soldier; this.b = {}; const bones = S.bones.map((n, i) => { const b = this.b[n] = new THREE.Bone(), p = S.pos[i], q = S.par[i] < 0 ? [0, 0, 0] : S.pos[S.par[i]]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; });
    this.root = new THREE.Group(); S.par.forEach((p, i) => (p < 0 ? this.root : bones[p]).add(bones[i])); this.hy = S.pos[0][1]; this.root.updateMatrixWorld(true); inverses ??= bones.map(b => b.matrixWorld.clone().invert());
    const m = this.mesh = new THREE.SkinnedMesh(bodyGeo(col, type), bodyMats()); m.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.7); this.root.add(m);
    if (type === 2) this.root.scale.setScalar(1.08); const pr = palm('R'), hb = S.pos[S.bones.indexOf('handR')]; this.hold = new THREE.Group(); this.hold.position.set(pr.x - hb[0], pr.y - hb[1] + .03, pr.z - hb[2] - .01); this.b.handR.add(this.hold);
    this.gun = null; this.gid = -1; this.phase = Math.random() * 6; this.v = 0; this.cr = 0; this.dn = 0; this.kick = 0; this.last = null; this.air = 0; this.run = 0; this.busy = 0; this.side = 0; this.fwd = 1; this.dir = Math.random() < .5 ? 1 : -1;
  }
  setGun(id) { if (id === this.gid) return; this.gid = id; if (this.gun) this.hold.remove(this.gun); this.hold.add(this.gun = gunModel(id, true)); }
  update(x, y, z, yaw, pitch, fl, dt) {
    if (this.last) { const vx = (x - this.last[0]) / dt, vz = (z - this.last[1]) / dt, s = Math.min(9, Math.hypot(vx, vz)), k = Math.min(1, dt * 10); this.v += (s - this.v) * k; const f = -Math.sin(yaw) * vx - Math.cos(yaw) * vz, r = Math.cos(yaw) * vx - Math.sin(yaw) * vz; this.fwd = f < -.5 ? -1 : 1; this.side += ((s > .6 ? Math.max(-1, Math.min(1, r / s)) * this.fwd : 0) - this.side) * k; }
    this.last = [x, z]; const k = Math.min(1, dt * 11), B = this.b, ez = (n, v) => { this[n] += (v - this[n]) * k; };
    ez('cr', fl & FLAG.CROUCH ? 1 : 0); ez('dn', fl & FLAG.DOWN ? 1 : 0); ez('air', fl & FLAG.GROUND ? 0 : 1); ez('run', fl & FLAG.SPRINT ? 1 : 0); ez('busy', fl & (FLAG.RELOAD | FLAG.PLATE) ? 1 : 0); this.kick *= Math.exp(-14 * dt);
    const { cr, dn, air, run, busy } = this; this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.phase += this.v * dt * (1.55 - run * .25) * this.fwd;
    const a = Math.min(1, this.v / 4.2) * (1 - air * .7) * (1 - dn * .6), amp = (.52 + run * .28) * a * (1 - cr * .35), pel = B.pelvis;
    for (const [n, off, s] of [['R', 0, 1], ['L', Math.PI, -1]]) {
      const p = this.phase + off, sw = Math.sin(p), lift = Math.max(0, Math.cos(p)); // la gamba che avanza si piega
      const cf = s < 0 ? 1.45 : .32, ck = s < 0 ? 1.62 : 1.72;
      B['thigh' + n].rotation.set(sw * amp + .07 * a + lift * a * .22 + cr * cf + air * (s < 0 ? .7 : .15) + run * .08, 0, s * (.045 + cr * .1));
      B['shin' + n].rotation.x = -(lift * (.75 + run * .7) * a + .06 + cr * ck + air * (s < 0 ? 1.1 : .6));
      B['foot' + n].rotation.x = cr * (s < 0 ? .12 : .9) + (sw < 0 ? -sw * a * -.35 : -sw * a * .15) + air * -.4;
    }
    pel.position.y = this.hy - .015 - cr * .47 - dn * .86 + Math.abs(Math.sin(this.phase)) * a * .045 - a * .025; pel.rotation.set(-dn * 1.38 - run * .16, -this.side * .55 * a, Math.sin(this.phase) * a * .025);
    const up = pitch * .5 + run * .06; B.spine.rotation.set(up - cr * .04 + dn * .5, this.side * .3 * a, 0); B.chest.rotation.set(up - run * .32 - busy * .1 + dn * .55 + Math.sin(this.phase * 2) * a * .012, this.side * .25 * a + run * .5, 0);
    B.head.rotation.set(run * .3 + busy * -.25 + dn * .3, -run * .5, 0); B.armR.rotation.x = this.kick * .05 - busy * .18; B.foreR.rotation.x = this.kick * .05 - busy * .15; B.armL.rotation.set(busy * -.35, busy * -.25, 0); B.handR.rotation.x = this.kick * .06;
  }
  fall(t) { // cade, poi si affloscia
    const k = Math.min(1, t / .55), e = k * k * (3 - 2 * k), B = this.b, s = this.dir; B.pelvis.rotation.set(s * e * 1.5, 0, e * .18); B.pelvis.position.y = this.hy - e * (this.hy - .17) + Math.sin(k * Math.PI) * .03;
    B.spine.rotation.set(-s * e * .12, e * .25, 0); B.chest.rotation.set(s * e * .1, e * .2, 0); B.head.rotation.set(s * e * .35, e * .5, 0); B.thighR.rotation.set(s > 0 ? e * .5 : e * .12, 0, e * .22); B.thighL.rotation.set(e * .08, 0, -e * .3); B.shinR.rotation.x = -e * .9; B.shinL.rotation.x = -e * .25; B.armR.rotation.set(-e * .5, 0, e * .5); B.armL.rotation.set(-e * .7, 0, -e * .8);
  }
  muzzle(v) { const d = GUNS[this.gid]; v.set(0, d?.my ?? .05, d?.muzzle ?? -.5); return this.hold.localToWorld(v); }
}

const itemG = {};
const mk = f => { const s = new Soup(); f(s); return s.geo(); };
export function itemMesh(k, a, b) {
  const key = k === 'wpn' ? 'wpn' : k === 'val' ? 'val' + a : k;
  const M = { val0: ['loot', 'v_sig', 2.2], val3: ['loot', 'v_watch', 2.4], val4: ['loot', 'v_board', .7], ammo: ['props', 'boxScorte', 1.25] }[key];
  const g = k === 'wpn' || M ? null : itemG[key] ??= mk({
    cash: s => s.B(0, .04, 0, .26, .07, .13, '#7f9a63').B(.05, .09, .06, .26, .06, .13, '#8ca86e', 0, .4).B(0, .045, 0, .05, .075, .135, '#e4dcc3'),
    ammo: s => s.B(0, .11, 0, .34, .22, .2, '#5f6340').B(0, .23, 0, .36, .04, .22, '#4a4d31').B(0, .12, .102, .2, .08, .01, '#d9b04a'),
    plate: s => s.B(0, .05, 0, .3, .05, .38, '#4d8c8b').B(0, .08, 0, .22, .02, .3, '#6fb3b0'),
    gren: s => s.C(0, .08, 0, .06, .13, '#4f5a37').B(0, .17, 0, .03, .05, .03, '#aaa').B(.04, .15, 0, .02, .1, .03, '#aaa', 0, 0, .4),
    pack: s => s.B(0, .24, 0, .36, .46, .2, '#7b6a45').B(0, .17, .13, .26, .2, .08, '#6a5a39').B(0, .46, 0, .32, .08, .22, '#5d4f33'),
    val0: s => s.B(0, .05, 0, .24, .08, .12, '#cdbf9d').B(0, .05, .061, .1, .05, .01, '#b5432a'), val1: s => { for (let i = 0; i < 4; i++) s.C(i * .06 - .09, .04 + (i % 2) * .05, 0, .03, .34, '#b8692f', Math.PI / 2); },
    val2: s => s.B(0, .08, 0, .28, .15, .18, '#ede7da').B(0, .157, 0, .12, .01, .035, '#c0321f').B(0, .157, 0, .035, .01, .12, '#c0321f'), val3: s => s.C(0, .03, 0, .06, .04, '#e0b64a').B(0, .02, 0, .05, .02, .26, '#5a3a22'),
    val4: s => s.B(0, .03, 0, .16, .04, .22, '#7e858a').B(0, .055, .02, .12, .01, .12, '#c9cdd0'), val5: s => s.C(0, .11, 0, .045, .18, '#7fd0c8').C(0, .21, 0, .05, .03, '#ddd').C(0, .015, 0, .05, .03, '#ddd'),
    val6: s => s.B(0, .04, 0, .3, .08, .13, '#f0b72f').B(.05, .12, .02, .3, .08, .13, '#ffd057', 0, .25), val7: s => s.B(0, .04, 0, .26, .05, .34, '#8c2f22').B(0, .068, 0, .16, .01, .06, '#f1e6cf').B(.02, .045, .02, .25, .035, .33, '#f1e6cf'),
  }[key]);
  const o = new THREE.Group(), m = k === 'wpn' ? gunModel(a, true) : M ? part(M[0], M[1], M[2]) : new THREE.Mesh(g, vmat); m.castShadow = true;
  if (k === 'wpn') { m.rotation.z = Math.PI / 2; m.position.y = .06; } else if (M) m.position.y = .02; else if (k === 'val') m.scale.setScalar(1.25);
  const col = k === 'wpn' ? TIERS[b].col : k === 'val' ? (a > 5 ? '#f2b632' : a > 3 ? '#4fb3bf' : '#e9e0cc') : null;
  if (col) { const r = new THREE.Mesh(ringG, ringM[col] ??= new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 })); r.rotation.x = -Math.PI / 2; r.position.y = .05; o.add(r); }
  o.add(m); o.rotation.y = Math.random() * 6; return o;
}
const ringG = new THREE.RingGeometry(.3, .34, 24), ringM = {};

/** Oggetto del pacchetto modelli come gruppo a se'. */
function part(lib, n, sc = 1, tint) {
  const o = new THREE.Group(); for (const p of AS[lib][n]) { let mat = p.mat; if (tint) mat = tinted[n + tint] ??= weather(Object.assign(p.mat.clone(), { color: new THREE.Color(tint) }), 'prop'); const m = new THREE.Mesh(p.geo, mat); m.applyMatrix4(p.mx); m.castShadow = m.receiveShadow = true; o.add(m); }
  Array.isArray(sc) ? o.scale.set(...sc) : o.scale.setScalar(sc); return o;
}
const tinted = {};
export function boxMesh(b) {
  const o = new THREE.Group(), w = b.w ?? 1.5, h = b.h ?? .8, d = .64, lid = o.lid = new THREE.Group();
  if (b.t === 'scorte') { const q = part('props', 'crateB', [d / .53, h * .86 / .45, w / 1.17]); q.rotation.y = Math.PI / 2; o.add(q); const l = part('props', 'crateBlid', [d / .48, 1.3, w / 1.04]); l.rotation.y = Math.PI / 2; l.position.z = d / 2; lid.add(l); lid.position.set(0, h * .84, -d / 2); }
  else if (b.t === 'armi' || b.t === 'drop') { const t = b.t === 'drop' ? '#ff9a62' : null; o.add(part('props', 'boxArmi', [w / 1.24, h * .9 / .44, d / .52], t)); const l = part('props', 'boxArmiLid', [w / 1.2, 1.3, d / .47], t); l.position.z = d / 2; lid.add(l); lid.position.set(0, h * .88, -d / 2); }
  else {
    const s = new Soup(), L = new Soup(), c = b.t === 'medico' ? '#d5d2c6' : '#434b4f', e = b.t === 'medico' ? '#8f8c82' : '#23282a';
    s.B(0, h * .42, 0, w, h * .84, d, c).B(0, .03, 0, w + .02, .06, d + .02, e); for (const x of [-1, 1]) for (const z of [-1, 1]) s.B(x * (w / 2 - .02), h * .42, z * (d / 2 - .02), .06, h * .84, .06, e); s.B(-w / 2 - .02, h * .55, 0, .03, .03, .2, e).B(w / 2 + .02, h * .55, 0, .03, .03, .2, e);
    if (b.t === 'medico') s.B(0, h * .45, d / 2 + .005, .26, .08, .01, '#a3231c').B(0, h * .45, d / 2 + .005, .08, .26, .01, '#a3231c');
    else { s.B(0, h * .42, d / 2 + .008, w * .82, h * .7, .02, '#4d565a').C(.06, h * .5, d / 2 + .04, .085, .05, '#b9b6ac', Math.PI / 2, 0, 0, 20).C(.06, h * .5, d / 2 + .07, .03, .03, '#77756e', Math.PI / 2).B(-.14, h * .5, d / 2 + .05, .03, .2, .03, '#b9b6ac'); for (const y of [.2, .7]) s.B(w * .4, h * y, d / 2 + .02, .05, .12, .04, '#23282a'); }
    L.B(0, h * .07, d / 2, w + .02, h * .14, d + .02, c).B(0, h * .07, d + .015, .14, .07, .02, '#8d8a80'); o.add(new THREE.Mesh(s.geo(), vmat)); lid.add(new THREE.Mesh(L.geo(), vmat)); lid.position.set(0, h * .84, -d / 2);
  }
  o.add(lid); if (b.t === 'drop') { const p = new THREE.Mesh(new THREE.CylinderGeometry(.25, .7, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ff8a4d', transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide, fog: false })); p.position.y = 30; o.add(p); }
  o.traverse(m => { m.castShadow = m.isMesh && !m.material.transparent; m.receiveShadow = m.isMesh; });
  o.position.set(b.x, b.y, b.z); return o;
}

export function heliMesh() {
  const o = new THREE.Group(), c = '#4c5341', e = '#23261f', s = new Soup(), ball = new THREE.SphereGeometry(1, 28, 18), tail = new THREE.CylinderGeometry(.22, .62, 5.4, 16);
  s.add(ball, 0, 1.55, -.3, 1.12, 1.02, 2.9, c).add(ball, 0, 1.42, -1.95, .98, .82, 1.5, c).add(ball, 0, 1.68, -2.1, .93, .72, 1.36, '#10171a').add(ball, 0, 2.42, .5, .66, .5, 1.9, '#424838').add(tail, 0, 1.92, 4.5, 1, 1, 1, c, Math.PI / 2);
  s.B(0, 2.65, 6.95, .12, 1.7, .8, c, -.35).B(0, 2.0, 6.5, 2.2, .07, .55, c).C(0, 2.95, .3, .08, .6, '#222').C(0, 3.12, .3, .22, .16, '#2b2b2b');
  for (const x of [-1, 1]) { s.B(x * 1.05, 1.5, .1, .16, 1.25, 1.75, '#14171a').B(x * 1.1, 1.5, -.8, .08, 1.3, .06, e).B(x * 1.1, 1.5, 1, .08, 1.3, .06, e).B(x * 1.1, 2.14, .1, .06, .06, 1.9, e).C(x * 1.05, .1, 0, .055, 4.2, '#2b2b2b', Math.PI / 2).C(x * .95, .48, -1.1, .045, .85, '#2b2b2b', 0, 0, x * .3).C(x * .95, .48, 1.1, .045, .85, '#2b2b2b', 0, 0, x * .3).C(x * .5, 2.35, 2.1, .16, .7, '#1d1d1b', Math.PI / 2 - .3); for (let i = 0; i < 5; i++) s.B(x * .92, 2.02, -1.2 + i * .1, .1, .03, .03, e); }
  s.B(0, 1.75, -3.35, .05, 1.1, .1, e, .5).B(0, .72, -2.6, .16, .16, .3, '#1b1b1b');
  const m = new THREE.Mesh(s.geo(), vmat); m.castShadow = m.receiveShadow = true; o.add(m);
  const blade = '#1f1f1f'; o.rotor = new THREE.Mesh(new Soup().B(2.9, 0, 0, 5.2, .035, .32, blade, .06).B(-2.9, 0, 0, 5.2, .035, .32, blade, -.06).B(0, 0, 2.9, .32, .035, 5.2, blade, 0, 0, .06).B(0, 0, -2.9, .32, .035, 5.2, blade, 0, 0, -.06).geo(), vmat); o.rotor.position.set(0, 3.24, .3); o.rotor.castShadow = true; o.add(o.rotor);
  o.tail = new THREE.Mesh(new Soup().B(0, 0, 0, .04, 1.7, .13, blade).B(0, 0, 0, .04, .13, 1.7, blade).geo(), vmat); o.tail.position.set(.14, 3.1, 7.15); o.add(o.tail); return o;
}

function holeTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); for (const [r, a, b] of [[31, 'rgba(120,112,100,.55)', 'rgba(120,112,100,0)'], [13, 'rgba(8,7,6,1)', 'rgba(20,18,16,0)']]) { const d = g.createRadialGradient(32, 32, r * .35, 32, 32, r); d.addColorStop(0, a); d.addColorStop(1, b); g.fillStyle = d; g.fillRect(0, 0, 64, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** Traccianti, scintille, fumo, fori e vampate: tutto in pool a dimensione fissa. */
export class Fx {
  constructor(scene) {
    this.scene = scene; this.n = 500; this.i = 0; this.pt = Array.from({ length: this.n }, () => ({ l: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(this.n * 3).fill(-999); this.col = new Float32Array(this.n * 4); this.sz = new Float32Array(this.n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.sz, 1));
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=sz*h/max(.2,-p.z);}',
      fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float k=1.-d*d;gl_FragColor=vec4(c.rgb,c.a*k*k*1.3);\n#include <colorspace_fragment>\n}' });
    const p = new THREE.Points(g, this.pm); p.frustumCulled = false; scene.add(p);
    const tg = new THREE.BoxGeometry(.018, .018, 1), tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.6, 1.6), transparent: true, opacity: .8, depthWrite: false });
    this.tr = Array.from({ length: 40 }, () => { const o = new THREE.Mesh(tg, tm); o.visible = false; o.frustumCulled = false; scene.add(o); return o; }); this.ti = 0;
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(.055, .055), new THREE.MeshBasicMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 }), 160); this.holes.frustumCulled = false; this.hi = 0;
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 160; i++) this.holes.setMatrixAt(i, z); scene.add(this.holes);
    this.light = new THREE.PointLight('#ffb060', 0, 14, 1.6); scene.add(this.light); this.dummy = new THREE.Object3D();
  }
  p(x, y, z, vx, vy, vz, life, size, col, a = 1, grav = 0, grow = 0) { const q = this.pt[this.i]; Object.assign(q, { x, y, z, vx, vy, vz, l: life, m: life, s: size, a, grav, grow }); q.c = CC[col] ??= new THREE.Color(col).multiplyScalar(HOT[col] ?? 1); this.i = (this.i + 1) % this.n; }
  tracer(a, b) { const o = this.tr[this.ti++ % 40], d = b.clone().sub(a), L = d.length(); if (L < 2) return; d.divideScalar(L); o.a = a.clone(); o.d = d; o.L = L; o.t = Math.min(2, L * .1); o.len = Math.min(5, L * .4); o.lookAt(0, 0, 0); o.quaternion.setFromUnitVectors(FWD, d); o.visible = true; }
  impact(b, n, blood) {
    const r = () => Math.random() - .5;
    if (blood) { for (let i = 0; i < 7; i++) this.p(b.x, b.y, b.z, r() * 3, r() * 3 + .8, r() * 3, .35, .07, '#7d1c12', .9, 7); return; }
    for (let i = 0; i < 4; i++) this.p(b.x, b.y, b.z, n.x * 3 + r() * 4, n.y * 3 + r() * 4 + 1, n.z * 3 + r() * 4, .25, .035, '#ffd48a', 1, 9);
    for (let i = 0; i < 2; i++) this.p(b.x, b.y, b.z, n.x * 1.1 + r() * .5, n.y * 1.1 + .3, n.z * 1.1 + r() * .5, .8, .16, '#a89c88', .4, 0, 1.2);
    for (let i = 0; i < 3; i++) this.p(b.x, b.y, b.z, n.x * 2 + r() * 2, n.y * 2 + r() * 2 + .8, n.z * 2 + r() * 2, .55, .03, '#6b6257', 1, 10);
    const d = this.dummy; d.position.copy(b).addScaledVector(n, .004); d.lookAt(b.x + n.x, b.y + n.y, b.z + n.z); d.updateMatrix(); this.holes.setMatrixAt(this.hi++ % 160, d.matrix); this.holes.instanceMatrix.needsUpdate = true;
  }
  flash(v, k = 1) { this.light.position.copy(v); this.light.intensity = 30 * k; for (let i = 0; i < 2; i++) this.p(v.x, v.y, v.z, 0, 0, 0, .05, .34 * k, '#ffc878', 1); }
  boom(x, y, z) {
    const r = () => Math.random() - .5; this.light.position.set(x, y + 1, z); this.light.intensity = 400;
    for (let i = 0; i < 26; i++) this.p(x, y + .3, z, r() * 9, Math.random() * 7, r() * 9, .3 + Math.random() * .3, 1.1, i % 2 ? '#ff9a3c' : '#ffd98a', 1, 2, 1);
    for (let i = 0; i < 26; i++) this.p(x + r(), y + .4, z + r(), r() * 4, 1 + Math.random() * 3, r() * 4, 1.4 + Math.random(), 1.3, i % 2 ? '#5b5048' : '#7d7063', .7, -.3, 1.6);
    for (let i = 0; i < 24; i++) this.p(x, y + .2, z, r() * 22, Math.random() * 12, r() * 22, .7, .07, '#ffcf8a', 1, 14);
  }
  update(dt, h) {
    this.pm.uniforms.h.value = h; this.light.intensity *= Math.exp(-22 * dt);
    for (let i = 0; i < this.n; i++) {
      const q = this.pt[i]; if (q.l <= 0) { this.sz[i] = 0; continue; }
      q.l -= dt; q.vy -= q.grav * dt; q.x += q.vx * dt; q.y = Math.max(.02, q.y + q.vy * dt); q.z += q.vz * dt; const k = Math.max(0, q.l / q.m);
      this.pos.set([q.x, q.y, q.z], i * 3); this.col.set([q.c.r, q.c.g, q.c.b, q.a * k], i * 4); this.sz[i] = q.s * (1 + q.grow * (1 - k) * 2);
    }
    for (const k of ['position', 'col', 'sz']) this.g.attributes[k].needsUpdate = true;
    for (const o of this.tr) if (o.visible) { o.t += 320 * dt; if (o.t > o.L) { o.visible = false; continue; } const e = Math.min(o.L, o.t + o.len); o.position.copy(o.a).addScaledVector(o.d, (o.t + e) / 2); o.scale.z = Math.max(.01, e - o.t); }
  }
}
const HOT = { '#ffc878': 9, '#ffd48a': 7, '#ff9a3c': 5, '#ffd98a': 6, '#ffcf8a': 7 }, CC = {}, FWD = new THREE.Vector3(0, 0, 1);
