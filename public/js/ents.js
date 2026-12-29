// Personaggi, oggetti a terra, casse, elicottero ed effetti.
import * as THREE from 'three';
import { Soup, vmat, GUNS } from './geo.js';
import { AS, weather } from './assets.js';
import { splitGun, applyParts, lidOffset, pose } from './reload.js';
import { FLAG, TIERS, WEAPONS } from '/shared/defs.js';

export const FFA_COL = ['#2f8f8a', '#c4512f', '#d0a02e', '#6d5a94', '#5f7d3a', '#a8a08e'];
export const teamCol = (mode, team) => team === 99 ? '#5d5a48' : mode === 'ffa' ? FFA_COL[team % 6] : ['#2f8f8a', '#c4512f'][team];

// ---------------------------------------------------------------- personaggi
// Ogni ruolo ha il suo modello; le due squadre si distinguono dalla divisa e dalla fascia al braccio.
const BOT_MODEL = ['army', 'cro', 'cult', 'army'], tints = {}, LOD_AT = [0, 7, 24];
const modelOf = (col, type) => type >= 0 ? BOT_MODEL[type] : FFA_COL.indexOf(col) % 2 ? 'fsb' : 'swat';
function charMat(n, col, type) {
  const i = FFA_COL.indexOf(col), t = type === 3 ? '#b9c49a' : !(type >= 0) && i > 1 ? '#' + new THREE.Color('#fff').lerp(new THREE.Color(col), .55).getHexString() : null, m = AS.chars[n].mat;
  if (!t) return m; return tints[n + t] ??= weather(Object.assign(m.clone(), { color: new THREE.Color(t) }), 'prop');
}

const split = [], v0 = new THREE.Vector3();
/** Modello dell'arma: canna verso -z, impugnatura nell'origine. */
export function gunModel(id, shadow) {
  const o = new THREE.Group(); o.part = {};
  for (const p of split[id] ??= splitGun(id, AS.guns[GUNS[id].mesh])) {
    let g = o.part[p.name]; if (!g) { g = o.part[p.name] = new THREE.Group(); o.add(g); }
    const m = new THREE.Mesh(p.geo, p.mat); m.applyMatrix4(p.mx); if (p.name === 'lid') m.position.add(v0.fromArray(lidOffset)); m.castShadow = !!shadow; g.add(m);
  }
  applyParts(o, null); return o;
}
/** Braccia in prima persona, con le dita che si muovono: destra sull'impugnatura (origine), sinistra sotto l'astina. */
export function armsModel() {
  const o = new THREE.Group(); let at = 0;
  for (const side of ['R', 'L']) {
    const g = o[side] = new THREE.Group(), p = AS.guns['arm' + side][0], A = p.geo.attributes.position, n = A.count, P = new Float32Array(n * 3), D = new Float32Array(n * 3), d = new Int16Array(AS.armMorph, at, n * 3), geo = new THREE.BufferGeometry(), N = new Float32Array(n * 3), nm = new THREE.Matrix3().getNormalMatrix(p.mx); at += n * 6;
    for (let i = 0; i < n; i++) { v0.fromBufferAttribute(A, i).applyMatrix4(p.mx).toArray(P, i * 3); v0.fromBufferAttribute(p.geo.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3); } for (let i = 0; i < n * 3; i++) D[i] = d[i] / 1e5;
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', p.geo.attributes.uv); geo.setIndex(p.geo.index);
    geo.morphAttributes.position = [new THREE.BufferAttribute(D, 3)]; geo.morphTargetsRelative = true; const m = new THREE.Mesh(geo, p.mat); g.add(m); g.morph = m.morphTargetInfluences; o.add(g); // destra: dito sul grilletto; sinistra: mano aperta
  }
  const s = o.shell = new THREE.Mesh(new Soup().C(0, 0, 0, .0105, .05, '#a3261c', Math.PI / 2).C(0, 0, .022, .011, .014, '#c9a04a', Math.PI / 2).geo(), vmat); s.position.set(0, .012, -.03); s.visible = false; o.L.add(s); return o;
}
/** Centro della mano sinistra rispetto al polso, nella posa base. */
function palmL(S) {
  if (S.pl) return S.pl; const h = S.bones.indexOf('handL'), A = S.arms.attributes, c = new THREE.Vector3(); let n = 0;
  for (const i of new Set(S.arms.index.array)) for (let k = 0; k < 4; k++) if (A.skinIndex.getComponent(i, k) === h && A.skinWeight.getComponent(i, k) > .6) { c.x += A.position.getX(i); c.y += A.position.getY(i); c.z += A.position.getZ(i); n++; }
  return S.pl = c.divideScalar(n).sub(new THREE.Vector3(...S.pos[h]));
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qi = new THREE.Quaternion();

const bandG = new THREE.CylinderGeometry(.078, .07, .06, 14, 1, true), bandM = {};
export class Char {
  constructor(col, type) {
    const n = modelOf(col, type), S = AS.chars[n], mat = charMat(n, col, type); this.b = {}; const bones = S.bones.map((k, i) => { const b = this.b[k] = new THREE.Bone(), p = S.pos[i], q = S.par[i] < 0 ? [0, 0, 0] : S.pos[S.par[i]]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; });
    this.root = new THREE.Group(); S.par.forEach((p, i) => (p < 0 ? this.root : bones[p]).add(bones[i])); this.hy = S.pos[0][1]; this.root.updateMatrixWorld(true); S.inv ??= bones.map(b => b.matrixWorld.clone().invert());
    const sk = new THREE.Skeleton(bones, S.inv), lod = new THREE.LOD(); this.root.add(lod);
    S.lods.forEach((g, i) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.7); lod.addLevel(m, LOD_AT[i], .08); });
    if (!(type >= 0)) { // fascia di squadra sull'avambraccio sinistro
      const a = S.pos[S.bones.indexOf('armL')], e = S.pos[S.bones.indexOf('foreL')], d = new THREE.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2]), b = new THREE.Mesh(bandG, bandM[col] ??= new THREE.MeshStandardMaterial({ color: col, roughness: .8, side: THREE.DoubleSide, emissive: col, emissiveIntensity: .25 }));
      b.position.copy(d).multiplyScalar(.5); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); this.b.armL.add(b);
    }
    this.pz = S.pos[0][2]; this.palm = palmL(S); this.lod = lod;
    if (type === 2) this.root.scale.setScalar(1.08); const hb = S.pos[S.bones.indexOf('handR')]; this.hold = new THREE.Group(); this.hold.position.set(S.grip[0] - hb[0], S.grip[1] - hb[1], S.grip[2] - hb[2]); this.b.handR.add(this.hold);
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
    pel.position.y = this.hy - .015 - cr * .4 - dn * .86 + Math.abs(Math.sin(this.phase)) * a * .045 - a * .025; pel.position.z = this.pz + run * .15 + cr * .03; pel.rotation.set(-dn * 1.38 - run * .16, -this.side * .55 * a, Math.sin(this.phase) * a * .025);
    const up = pitch * .5 + run * .06; B.spine.rotation.set(up - cr * .1 + dn * .5, this.side * .3 * a, 0); B.chest.rotation.set(up - run * .32 - busy * .1 + dn * .55 + Math.sin(this.phase * 2) * a * .012, this.side * .25 * a + run * .5, 0);
    B.head.rotation.set(run * .3 + busy * -.25 + dn * .3, -run * .5, 0); B.armR.rotation.x = this.kick * .05 - busy * .18; B.foreR.rotation.x = this.kick * .05 - busy * .15; B.armL.rotation.set(busy * -.35, busy * -.25, 0); B.handR.rotation.x = this.kick * .06;
    const rel = fl & FLAG.RELOAD && this.gid >= 0; this.rt = rel ? (this.rt || 0) + dt : 0;
    if (this.gun && this.lod.getCurrentLevel() < 2) { const r = rel ? pose(this.gid, Math.min(1, this.rt / WEAPONS[this.gid].reload), GUNS[this.gid].fore) : null; if (r || this.wasRel) applyParts(this.gun, r); this.wasRel = !!r; this.reach((rel ? 1 : 1 - busy) * (1 - dn), r?.hand); }
  }
  /** Porta la mano sinistra sull'astina dell'arma impugnata (due ossa, gomito in basso). */
  reach(w, f = GUNS[this.gid].fore) {
    if (w < .02) return; const B = this.b, S0 = B.armL.position, a = B.foreL.position.length(), u = v4.copy(B.handL.position).add(this.palm), b = u.length(), T = v1; let D = 0;
    for (const k of [1, .85, .7, .55, .4]) { // se l'arma e' lunga la mano arretra lungo la canna
      T.set(f[0], f[1] - .03, f[2] * k).add(this.hold.position); for (const n of ['handR', 'foreR', 'armR']) T.applyQuaternion(B[n].quaternion).add(B[n].position); D = T.distanceTo(S0); if (D < (a + b) * .98) break;
    }
    const e = v2.copy(T).sub(S0).normalize(); D = Math.min(D, (a + b) * .98); const x = (a * a - b * b + D * D) / (2 * D), p = v3.set(-.35, -1, .1); p.addScaledVector(e, -p.dot(e)).normalize();
    const E = p.multiplyScalar(Math.sqrt(Math.max(0, a * a - x * x))).addScaledVector(e, x), W = e.multiplyScalar(D).sub(E).normalize(); // gomito e direzione dell'avambraccio
    q1.setFromUnitVectors(T.copy(B.foreL.position).normalize(), E.normalize()); q2.setFromUnitVectors(u.normalize(), W); q2.premultiply(qi.copy(q1).invert()); B.armL.quaternion.slerp(q1, w); B.foreL.quaternion.slerp(q2, w);
  }
  /** Prepara la caduta. back: colpito da davanti; kind 0 si affloscia, 1 sbalzato, 2 si gira su un fianco. */
  die(back, kind, push) { this.dir = back ? 1 : -1; this.kind = kind; this.push = push; this.from = this.root.position.clone(); this.yaw0 = this.root.rotation.y; this.settled = false; this.arm = .6 + Math.random() * .7; this.head = (Math.random() - .5) * 1.2; this.bend = .4 + Math.random() * .6; if (this.gun) applyParts(this.gun, null); }
  fall(t) {
    if (this.settled) return; const B = this.b, s = this.dir, K = this.kind, ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, slow = K === 0 ? 1 : 0;
    const e1 = ss(t / (.2 + slow * .16)), e2 = ss((t - .06 - slow * .22) / (K === 1 ? .42 : .52)), g = e2 * e2, bn = Math.sin(Math.min(1, Math.max(0, (t - .5 - slow * .24) / .3)) * Math.PI) * .035, buck = e1 * (1 - g) * (slow ? 1 : .45), side = K === 2 ? 1 : 0;
    this.root.position.lerpVectors(this.from, v1.copy(this.from).add(this.push), ss(t / .7)); this.root.rotation.y = this.yaw0 + side * e2 * 1.1;
    B.pelvis.position.y = (this.hy - buck * .42) * (1 - g) + (.15 + side * .03) * g + bn; B.pelvis.rotation.set(s * (g * 1.5 + e1 * .12), 0, g * (.12 + side * .75));
    B.spine.rotation.set(-s * e1 * (1 - g) * .35 - s * g * .1, g * .25, 0); B.chest.rotation.set(-s * e1 * (1 - g) * .3 + s * g * .08, g * .2, 0); B.head.rotation.set(-s * e1 * (1 - g) * .5 + s * (g * .3 + bn * 4), g * this.head, 0);
    B.thighR.rotation.set(buck * 1.25 + g * (s > 0 ? .75 * this.bend : .15), 0, g * .24); B.thighL.rotation.set(buck * 1.05 + g * .1, 0, -g * .3); B.shinR.rotation.x = -buck * 1.9 - g * (s > 0 ? .5 + this.bend * .8 : .1); B.shinL.rotation.x = -buck * 1.75 - g * (s > 0 ? .28 : .08); B.footR.rotation.x = -g * .5; B.footL.rotation.x = -g * .6;
    const fl = Math.sin(Math.min(1, t / .55) * Math.PI) * (K === 1 ? 1.3 : .6); B.armR.rotation.set(fl - g * .4, 0, g * this.arm); B.armL.rotation.set(fl * .8 - g * .6, 0, -g * (this.arm + .2)); B.foreR.rotation.set(-g * .2, 0, 0); B.foreL.rotation.set(-g * .1, 0, 0); B.handR.rotation.set(0, 0, 0);
    if (this.gun && t > .1 && this.hideGun) this.gun.visible = false; // a terra c'e' gia' quella da raccogliere
    else if (this.gun && t > .1) { // l'arma scivola via
      if (!this.g0) { this.root.attach(this.gun); this.g0 = this.gun.position.clone(); this.gq = this.gun.quaternion.clone(); this.g1 = this.g0.clone().add(v2.set(.3 + Math.random() * .35, 0, -s * .2 + (Math.random() - .5) * .5)); this.g1.y = .035; this.gr = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6.3, Math.PI / 2, 'YXZ')); }
      const k = Math.min(1, (t - .1) / .42); this.gun.position.lerpVectors(this.g0, this.g1, k); this.gun.position.y = this.g0.y + (this.g1.y - this.g0.y) * k * k; this.gun.quaternion.slerpQuaternions(this.gq, this.gr, Math.min(1, k * 1.1));
    }
    if (t > 1.5) this.settled = true;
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

export function heliMesh() { // il modello guarda verso +z, in gioco il muso va verso -z
  const o = new THREE.Group(), b = part('props', 'heli'); b.rotation.y = Math.PI; o.add(b);
  o.rotor = part('props', 'heliR'); o.rotor.position.set(-.03, 4.12, .11); o.tail = part('props', 'heliT'); o.tail.position.set(.3, 3.09, 10.28); o.add(o.rotor, o.tail); return o;
}

function holeTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); for (const [r, a, b] of [[31, 'rgba(120,112,100,.55)', 'rgba(120,112,100,0)'], [13, 'rgba(8,7,6,1)', 'rgba(20,18,16,0)']]) { const d = g.createRadialGradient(32, 32, r * .35, 32, 32, r); d.addColorStop(0, a); d.addColorStop(1, b); g.fillStyle = d; g.fillRect(0, 0, 64, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** Traccianti, scintille, fumo, fori e vampate: tutto in pool a dimensione fissa. */
const poolG = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2); let poolM;
function poolTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(2px)'; g.fillStyle = 'rgba(52,8,6,.86)'; g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, r = 42 + Math.sin(a * 3 + 1) * 7 + Math.sin(a * 5) * 5 + Math.sin(a * 2 + 2) * 5; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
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
  /** Macchia di sangue sotto un corpo. */
  blood() { const o = new THREE.Mesh(poolG, poolM ??= new THREE.MeshStandardMaterial({ map: poolTex(), transparent: true, depthWrite: false, roughness: .7, envMapIntensity: .35, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 })); o.rotation.y = Math.random() * 6.3; o.receiveShadow = true; return o; }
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
