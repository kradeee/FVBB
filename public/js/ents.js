// Personaggi, oggetti a terra, casse, elicottero ed effetti.
import * as THREE from 'three';
import { Soup, vmat, gunGeo, GUNS } from './geo.js';
import { FLAG, TIERS } from '/shared/defs.js';

export const FFA_COL = ['#2f8f8a', '#c4512f', '#d0a02e', '#6d5a94', '#5f7d3a', '#a8a08e'];
export const teamCol = (mode, team) => team === 99 ? '#5d5a48' : mode === 'ffa' ? FFA_COL[team % 6] : ['#2f8f8a', '#c4512f'][team];

const bodies = {};
function bodyGeo(col, type) {
  return bodies[col + type] ??= (() => {
    const dark = new THREE.Color(col).multiplyScalar(.55).getStyle(), skin = '#b98863', vest = type === 1 ? '#34372f' : '#3b3a32';
    const top = new Soup().B(0, .3, 0, .42, .56, .24, col).B(0, .33, 0, .46, .42, .31, vest).B(0, .02, 0, .38, .12, .24, '#2a2723').B(-.12, .22, -.175, .09, .14, .06, '#4a483c').B(0, .22, -.175, .09, .14, .06, '#4a483c').B(.12, .22, -.175, .09, .14, .06, '#4a483c')
      .B(0, .34, .21, .32, .4, .13, dark).C(0, .61, 0, .06, .1, skin).B(0, .75, 0, .2, .24, .22, skin).B(0, .69, -.02, .21, .11, .23, dark);
    if (type === 2) top.C(.02, .88, 0, .15, .06, '#a3231c', .12).B(0, .77, -.115, .19, .045, .02, '#111');
    else top.B(0, .85, .01, .25, .12, .27, type === 1 ? '#2c2e28' : col).B(0, .81, .02, .26, .08, .28, type === 1 ? '#2c2e28' : dark).B(0, .77, -.115, .2, .05, .02, '#1b1d1f');
    if (type === 1) top.B(-.28, .5, 0, .16, .1, .26, '#2c2e28').B(.28, .5, 0, .16, .1, .26, '#2c2e28').B(0, .3, -.19, .4, .4, .06, '#2c2e28');
    const leg = new Soup().B(0, -.22, 0, .17, .46, .19, dark).B(0, -.62, .01, .14, .42, .16, dark).B(0, -.83, -.03, .15, .11, .28, '#1f1b17').B(0, -.42, -.09, .13, .13, .04, '#2a2723');
    const arms = new Soup().B(.23, -.1, -.05, .11, .3, .12, col, .55).B(.17, -.23, -.24, .1, .1, .3, dark, .25, .35).B(-.23, -.08, -.1, .11, .3, .12, col, .9).B(-.12, -.2, -.34, .1, .1, .34, dark, .1, -.55).B(.1, -.2, -.36, .08, .09, .09, '#2a2723').B(0, -.18, -.52, .08, .08, .09, '#2a2723');
    return { top: top.geo(), leg: leg.geo(), arms: arms.geo() };
  })();
}

export class Char {
  constructor(col, type) {
    const g = bodyGeo(col, type), m = q => { const o = new THREE.Mesh(q, vmat); o.castShadow = true; return o; };
    this.root = new THREE.Group(); this.hip = new THREE.Group(); this.root.add(this.hip); if (type === 2) this.root.scale.setScalar(1.12);
    this.top = new THREE.Group(); this.top.add(m(g.top)); this.arms = new THREE.Group(); this.arms.position.y = .48; this.arms.add(m(g.arms)); this.top.add(this.arms);
    this.legs = [m(g.leg), m(g.leg)]; this.legs[0].position.x = -.11; this.legs[1].position.x = .11; this.hip.add(this.top, ...this.legs);
    this.gun = null; this.gid = -1; this.phase = 0; this.v = 0; this.cr = 0; this.dn = 0; this.kick = 0; this.last = null; this.dead = 0;
  }
  setGun(id) { if (id === this.gid) return; this.gid = id; if (this.gun) this.arms.remove(this.gun); this.gun = new THREE.Mesh(gunGeo(id), vmat); this.gun.position.set(.08, -.1, -.4); this.gun.castShadow = true; this.arms.add(this.gun); }
  update(x, y, z, yaw, pitch, fl, dt) {
    if (this.last) { const vx = (x - this.last[0]) / dt, vz = (z - this.last[1]) / dt, s = Math.min(9, Math.hypot(vx, vz)); this.v += (s - this.v) * Math.min(1, dt * 10); this.fwd = (-Math.sin(yaw) * vx - Math.cos(yaw) * vz) < -.5 ? -1 : 1; }
    this.last = [x, z]; const k = Math.min(1, dt * 12);
    this.cr += (+!!(fl & FLAG.CROUCH) - this.cr) * k; this.dn += (+!!(fl & FLAG.DOWN) - this.dn) * k; this.kick *= Math.exp(-14 * dt);
    this.root.position.set(x, y, z); this.root.rotation.y = yaw;
    this.phase += this.v * dt * 1.75 * (this.fwd || 1);
    const a = Math.min(1, this.v / 5) * .75, s = Math.sin(this.phase), air = fl & FLAG.GROUND ? 0 : .5;
    this.legs[0].rotation.x = s * a - air + this.cr * .95; this.legs[1].rotation.x = -s * a + air * .6 - this.cr * .55;
    this.hip.position.y = .9 - this.cr * .42 - this.dn * .72 + Math.abs(Math.cos(this.phase)) * a * .05; this.hip.rotation.x = -this.dn * 1.35;
    const run = fl & FLAG.SPRINT ? 1 : 0; this.top.rotation.x = -this.cr * .15 - run * .22;
    this.arms.rotation.x = pitch - this.top.rotation.x + (fl & (FLAG.RELOAD | FLAG.PLATE) ? -.5 : 0) - run * .35 + this.dn * 1.35; this.arms.position.z = this.kick * .06;
  }
  fall(t) { const k = Math.min(1, t / .45); this.hip.rotation.x = k * k * 1.5; this.hip.position.y = .9 - k * k * .76; this.legs[0].rotation.x = -.2 * k; this.legs[1].rotation.x = .3 * k; this.arms.rotation.x = -.9 * k; }
  muzzle(v) { v.set(.08, -.1, -.4 + (GUNS[this.gid]?.muzzle ?? -.4)); return this.arms.localToWorld(v); }
}

const itemG = {};
const mk = f => { const s = new Soup(); f(s); return s.geo(); };
export function itemMesh(k, a, b) {
  const key = k === 'wpn' ? 'wpn' : k === 'val' ? 'val' + a : k;
  const g = k === 'wpn' ? gunGeo(a) : itemG[key] ??= mk({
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
  const o = new THREE.Group(), m = new THREE.Mesh(g, vmat); m.castShadow = true;
  if (k === 'wpn') { m.rotation.z = Math.PI / 2; m.position.y = .06; m.scale.setScalar(1.1); } else if (k === 'val') m.scale.setScalar(1.25);
  const col = k === 'wpn' ? TIERS[b].col : k === 'val' ? (a > 5 ? '#f2b632' : a > 3 ? '#4fb3bf' : '#e9e0cc') : null;
  if (col) { const r = new THREE.Mesh(ringG, ringM[col] ??= new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 })); r.rotation.x = -Math.PI / 2; r.position.y = .05; o.add(r); }
  o.add(m); o.rotation.y = Math.random() * 6; return o;
}
const ringG = new THREE.RingGeometry(.3, .34, 24), ringM = {};

const BOXC = { scorte: '#77754a', armi: '#4f5b41', medico: '#e3ddcf', forte: '#4b545a', drop: '#c4512f' };
export function boxMesh(b) {
  const o = new THREE.Group(), c = BOXC[b.t], w = b.w ?? 1.4, h = b.h ?? .9, d = .64, s = new Soup();
  s.B(0, h * .4, 0, w, h * .8, d, c).B(0, h * .4, 0, w + .02, .05, d + .02, '#23211d'); for (const x of [-.38, .38]) s.B(x * w, h * .4, 0, .06, h * .8 + .01, d + .03, '#2f2c26');
  if (b.t === 'medico') s.B(0, h * .45, d / 2 + .012, .26, .08, .01, '#c0321f').B(0, h * .45, d / 2 + .012, .08, .26, .01, '#c0321f');
  if (b.t === 'forte') s.C(.05, h * .45, d / 2 + .03, .12, .06, '#c9a14a', Math.PI / 2);
  if (b.t === 'armi') s.B(0, h * .5, d / 2 + .012, .5, .1, .01, '#e8dcc0');
  o.add(new THREE.Mesh(s.geo(), vmat));
  o.lid = new THREE.Mesh(new Soup().B(0, h * .1, d / 2, w + .03, h * .2, d + .03, c).B(0, h * .1, d + .02, .16, .08, .04, '#d2b46a').geo(), vmat); o.lid.position.set(0, h * .8, -d / 2); o.add(o.lid);
  if (b.t === 'drop') { const p = new THREE.Mesh(new THREE.CylinderGeometry(.25, .7, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ff8a4d', transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide, fog: false })); p.position.y = 30; o.add(p); }
  o.traverse(m => { m.castShadow = m.isMesh && !m.material.transparent; });
  o.position.set(b.x, b.y, b.z); return o;
}

export function heliMesh() {
  const o = new THREE.Group(), c = '#565d48', s = new Soup();
  s.B(0, 1.5, 0, 2, 1.7, 4.4, c).B(0, 1.35, -2.6, 1.7, 1.3, 1.2, c).B(0, 1.75, -2.75, 1.5, .8, 1.1, '#1c2529').B(0, 2.45, .4, 1.1, .5, 2.6, '#454b3a').B(0, 1.9, 4.4, .55, .6, 5, c).B(0, 2.7, 6.7, .16, 1.7, .9, c).B(0, 2.1, 6.4, 2, .1, .6, c).B(1.02, 1.5, .1, .04, 1.2, 1.7, '#1a1c18').B(-1.02, 1.5, .1, .04, 1.2, 1.7, '#1a1c18').C(0, 2.9, .2, .09, .5, '#222');
  for (const x of [-1, 1]) s.B(x, .1, 0, .12, .12, 4, '#2b2b2b').B(x * .95, .45, -1.1, .1, .7, .1, '#2b2b2b').B(x * .95, .45, 1.1, .1, .7, .1, '#2b2b2b');
  const m = new THREE.Mesh(s.geo(), vmat); m.castShadow = true; o.add(m);
  o.rotor = new THREE.Mesh(new Soup().B(0, 0, 0, 11, .06, .3, '#1f1f1f').B(0, 0, 0, .3, .06, 11, '#1f1f1f').geo(), vmat); o.rotor.position.set(0, 3.15, .2); o.rotor.castShadow = true; o.add(o.rotor);
  o.tail = new THREE.Mesh(new Soup().B(0, 0, 0, .06, 1.8, .14, '#1f1f1f').geo(), vmat); o.tail.position.set(.2, 2.9, 6.8); o.add(o.tail); return o;
}

/** Traccianti, scintille, fumo, fori e vampate: tutto in pool a dimensione fissa. */
export class Fx {
  constructor(scene) {
    this.scene = scene; this.n = 500; this.i = 0; this.pt = Array.from({ length: this.n }, () => ({ l: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(this.n * 3).fill(-999); this.col = new Float32Array(this.n * 4); this.sz = new Float32Array(this.n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.sz, 1));
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=sz*h/max(.2,-p.z);}',
      fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(c.rgb,c.a*(1.-d*d));\n#include <colorspace_fragment>\n}' });
    const p = new THREE.Points(g, this.pm); p.frustumCulled = false; scene.add(p);
    const tg = new THREE.BoxGeometry(.03, .03, 1), tm = new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: .85, depthWrite: false });
    this.tr = Array.from({ length: 40 }, () => { const o = new THREE.Mesh(tg, tm); o.visible = false; o.frustumCulled = false; scene.add(o); return o; }); this.ti = 0;
    this.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(.025, 8), new THREE.MeshBasicMaterial({ color: '#1d1814', polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 }), 160); this.holes.frustumCulled = false; this.hi = 0;
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 160; i++) this.holes.setMatrixAt(i, z); scene.add(this.holes);
    this.light = new THREE.PointLight('#ffb060', 0, 14, 1.6); scene.add(this.light); this.dummy = new THREE.Object3D();
  }
  p(x, y, z, vx, vy, vz, life, size, col, a = 1, grav = 0, grow = 0) { const q = this.pt[this.i]; Object.assign(q, { x, y, z, vx, vy, vz, l: life, m: life, s: size, a, grav, grow }); q.c = CC[col] ??= new THREE.Color(col); this.i = (this.i + 1) % this.n; }
  tracer(a, b) { const o = this.tr[this.ti++ % 40], d = b.clone().sub(a), L = d.length(); if (L < 2) return; d.divideScalar(L); o.a = a.clone(); o.d = d; o.L = L; o.t = Math.min(2, L * .1); o.len = Math.min(5, L * .4); o.lookAt(0, 0, 0); o.quaternion.setFromUnitVectors(FWD, d); o.visible = true; }
  impact(b, n, blood) {
    const r = () => Math.random() - .5;
    if (blood) { for (let i = 0; i < 7; i++) this.p(b.x, b.y, b.z, r() * 3, r() * 3 + .8, r() * 3, .35, .07, '#7d1c12', .9, 7); return; }
    for (let i = 0; i < 4; i++) this.p(b.x, b.y, b.z, n.x * 3 + r() * 4, n.y * 3 + r() * 4 + 1, n.z * 3 + r() * 4, .25, .035, '#ffd48a', 1, 9);
    for (let i = 0; i < 2; i++) this.p(b.x, b.y, b.z, n.x * .7 + r() * .5, n.y * .7 + .3, n.z * .7 + r() * .5, .6, .13, '#b3a48c', .35, 0, .7);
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
const CC = {}, FWD = new THREE.Vector3(0, 0, 1);
