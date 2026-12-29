// Costruisce la scena statica da shared/map.js: superfici unite per materiale e zona, oggetti in istanze.
import * as THREE from 'three';
import { Soup, vmat } from './geo.js';
import { AS, surf, tint, meters, weather, SKY } from './assets.js';
import { PROPS } from '/shared/props.js';
import { rand } from '/shared/defs.js';
import { VOL } from '/shared/ship.js';
import { dressShip, wake } from './shipview.js';

const SUN = new THREE.Vector3(-.62, .44, .6).normalize(), HAZE = new THREE.Color().setRGB(.66, .62, .62);
const H = Math.PI / 2, M4 = THREE.Matrix4, V3 = THREE.Vector3, Q = THREE.Quaternion, UP = new V3(0, 1, 0);
const ALIAS = { concrete: 'wall', sand: 'dirt', cloth: 'wood' };

/** Raccoglie quad con UV in coordinate mondo. */
class Quads {
  constructor(k) { this.k = k; this.s = meters(k); this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uv, k0, k1) {
    const o = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) this.n.push(...n);
    for (const [u, v] of uv) this.u.push(u / this.s, v / this.s);
    this.c.push(...k0, ...k0, ...k1, ...k1); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(b) {
    const { x0, x1, y0, y1, z0, z1 } = b, c = tint(this.k, b.col), f = k => c.map(v => v * k);
    const lo = f(y0 < .3 ? .8 : .92), hi = f(1), t = f(1.02), u = f(.75);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], lo, hi);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[x1, y0], [x0, y0], [x0, y1], [x1, y1]], lo, hi);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[z1, y0], [z0, y0], [z0, y1], [z1, y1]], lo, hi);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], lo, hi);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], t, t);
    if (y0 > .3) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], u, u);
  }
  mesh(m) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; return o;
  }
}

// ---------------------------------------------------------------- cielo e luce d'ambiente
function skyMesh(low) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: AS.sky }, haze: { value: HAZE }, sun: { value: SUN }, low: { value: low } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform sampler2D t;uniform vec3 haze;uniform vec3 sun;uniform float low;
      void main(){vec3 v=normalize(d);float e=asin(clamp(v.y,-1.,1.)),row=(1.570796-e)/3.14159265*1024./530.;
      vec2 q=vec2(atan(v.z,v.x)/6.2831853+.5-.265,1.-min(row,.965));vec3 c=pow(textureGrad(t,q,vec2(0.),vec2(0.)).rgb,vec3(2.2));c=c/(1.004-c);
      c=mix(haze,c,smoothstep(-.02,.13,v.y));float s=max(dot(v,sun),0.);c+=vec3(1.,.72,.42)*(pow(s,9.)*.22+pow(s,90.)*.5);
      if(low>.5&&v.y<0.)c=mix(haze*.8,vec3(.34,.29,.23),smoothstep(0.,-.25,v.y));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = -1; return o;
}
let env = null;
export function environment(renderer) {
  if (env) return env; const p = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(); s.add(skyMesh(1)); env = p.fromScene(s, 0, .1, 10).texture; p.dispose(); return env;
}
/** Mappa dall'alto dei tetti: chi sta sotto riceve meno luce dal cielo. */
function skyMask(map) {
  const px = 512, S = Math.max(map.hx, map.hz) * 2 + 8, k = px / S, cov = new Float32Array(px * px), hgt = new Float32Array(px * px);
  for (const b of map.boxes) {
    if (!(b.mat || b.roof) || b.y0 < 1.9 || (b.x1 - b.x0) < .9 || (b.z1 - b.z0) < .9) continue;
    const i0 = Math.max(0, Math.round((b.x0 + S / 2) * k)), i1 = Math.min(px, Math.round((b.x1 + S / 2) * k)), j0 = Math.max(0, Math.round((b.z0 + S / 2) * k)), j1 = Math.min(px, Math.round((b.z1 + S / 2) * k));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { cov[j * px + i] = 1; hgt[j * px + i] = Math.max(hgt[j * px + i], b.y0); }
  }
  const blur = (a, r, max) => { for (const st of [1, px]) { const o = a.slice(); for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) { let v = 0, n = 0; const c = st === 1 ? i : j; for (let d = -r; d <= r; d++) { if (c + d < 0 || c + d >= px) continue; const q = o[j * px + i + d * st]; v = max ? Math.max(v, q) : v + q; n++; } a[j * px + i] = max ? v : v / n; } } };
  blur(cov, Math.max(1, Math.round(.9 * k))); blur(hgt, Math.max(1, Math.round(1.2 * k)), true);
  const d = new Uint8Array(px * px * 4); for (let i = 0; i < px * px; i++) { d[i * 4] = cov[i] * 255; d[i * 4 + 1] = Math.min(255, hgt[i] * 8); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, px, px); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, s: S };
}

// ---------------------------------------------------------------- istanze
const patched = new Set();
class Inst {
  constructor(scene, ship) { this.ship = ship; this.scene = scene; this.m = new Map(); this.lods = []; }
  add(key, parts, mx, size, x, z, col) {
    // sulla nave: 1 sottocoperta, 2 dentro la casa di poppa, 3 all'aperto
    const y = mx.elements[13], zone = !this.ship ? 0 : y < 7.9 ? 1 : x > -44 && x < -26 && Math.abs(z) < 8 && y < 16.5 || x > 34 && y < 10.9 ? 2 : 3;
    const C = this.ship ? size > 3 ? 40 : 16 : size > 3 ? 80 : 40, k = `${zone}${key}|${Math.floor(x / C)}|${Math.floor(z / C)}`; let e = this.m.get(k);
    if (!e) this.m.set(k, e = { zone, big: key === 'cont', parts, l: [], size, cx: (Math.floor(x / C) + .5) * C, cz: (Math.floor(z / C) + .5) * C, C }); e.l.push([mx, col]);
  }
  /** Parti di un modello; la versione leggera (nome@1) subentra da lontano. */
  parts(n) {
    const a = AS.props[n], b = AS.props[n + '@1']; if (!a || !b) return a; const lk = this.ship ? 'lodS' : 'lod'; if (a[lk]) return a[lk];
    const d = PROPS[n], sz = Math.max(...d), D = this.ship ? 6 + sz * 4 : sz > 20 ? 110 : 26 + sz * 3, C = this.ship ? sz > 3 ? 24 : 9.6 : sz > 3 ? 48 : 24; return a[lk] = [...a.map(p => ({ ...p, far: D })), ...b.map(p => ({ ...p, near: D + C, far: sz > 5 ? 500 : 16 + sz * 45 }))];
  }
  prop(n, x, y, z, a = 0, s = 1, col, tilt) {
    const p = this.parts(n); if (!p) return; const d = PROPS[n] ?? [1, 1, 1], q = new Q().setFromAxisAngle(UP, a); if (tilt) q.multiply(new Q().setFromEuler(new THREE.Euler(tilt[0], 0, tilt[1])));
    const sc = Array.isArray(s) ? new V3(...s) : new V3(s, s, s); this.add(n, p, new M4().compose(new V3(x, y, z), q, sc), Math.max(...d) * Math.max(sc.x, sc.y, sc.z), x, z, col);
  }
  build() {
    const t = new M4(), c = new THREE.Color();
    for (const e of this.m.values()) for (const p of e.parts) {
      if (!patched.has(p.mat) && !p.own) { patched.add(p.mat); weather(p.mat, 'prop'); p.mat.needsUpdate = true; }
      const o = new THREE.InstancedMesh(p.geo, p.mat, e.l.length); e.l.forEach(([m, col], i) => { o.setMatrixAt(i, p.mx ? t.multiplyMatrices(m, p.mx) : m); if (col || p.tinted) o.setColorAt(i, col?.isColor ? c.copy(col) : c.set(col ?? '#fff')); });
      o.castShadow = e.size > .35 && !p.noShadow && (!e.zone || e.zone === 3); o.receiveShadow = true; o.matrixAutoUpdate = false; o.computeBoundingSphere(); this.scene.add(o);
      this.lods.push({ o, zone: e.zone, big: e.big, grass: e.parts === shared?.grass ? e.l.length : 0, fix: (p.far ?? 0) >= 400, cx: e.cx, cz: e.cz, d: (p.far ?? Math.min(500, 16 + e.size * 40)) + e.C * .6, n: p.near ?? 0, s: o.castShadow ? (e.size > 3 ? 85 : 16 + e.size * 10) + e.C * .5 : 0 });
    }
  }
}

const canvasTex = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
let shared = null;
/** Geometrie comuni alle mappe: alberi, erba, sacchi. */
function common() {
  if (shared) return shared; const r = rand(77);
  // albero: tronco vero e chioma di ciuffi orientati verso l'esterno
  const crown = (step, planes, k) => {
    const P = [], N = [], U = [], C = [], I = [], cen = new V3(0, 9, 0), v = new V3(), n = new V3(), q = new Q();
  for (let ci = 0; ci < AS.clumps.length; ci += step) {
    const [x, y, z] = AS.clumps[ci];
    const c = new V3(x, z, -y), out = c.clone().sub(cen), dist = out.length(); out.normalize();
    for (let j = 0; j < planes; j++) {
      q.setFromEuler(new THREE.Euler((r() - .5) * 1.5 - (j ? .9 : 0), r() * 6.3, (r() - .5) * 1.2)); const s = (1.75 + r() * .7) * k, cell = r() * 3 | 0, b = P.length / 3, sh = Math.min(1.1, .38 + dist * .055 + Math.max(0, out.y) * .2) * (.85 + r() * .3);
      for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(a * s, e * s, 0).applyQuaternion(q); n.copy(out).multiplyScalar(1.2).add(v.clone().multiplyScalar(.25)).add(UP).normalize(); v.add(c); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); U.push((cell + (a + 1) / 2) / 3, (e + 1) / 2); C.push(sh, sh * 1.02, sh * .9); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  };
  const leaf = weather(new THREE.MeshStandardMaterial({ map: AS.leaf, alphaTest: .45, side: THREE.DoubleSide, vertexColors: true, roughness: .75, color: new THREE.Color(1.35, 1.32, .8) }), 'leaf');
  const TN = 72, stem = new THREE.CylinderGeometry(.35, .6, 8, 6); stem.translate(0, 4, 0);
  const tree = [...AS.trunk.map(p => ({ ...p, far: TN })), { geo: crown(1, 2, 1), mat: leaf, own: true, far: TN }, { geo: crown(3, 1, 1.75), mat: leaf, own: true, near: TN + 48, far: 500 }, { geo: stem, mat: AS.trunk[0].mat, near: TN + 48, far: 500 }];
  const woods = [{ geo: crown(3, 1, 1.75), mat: leaf, own: true, noShadow: true, far: 500 }, { geo: stem, mat: AS.trunk[0].mat, noShadow: true, far: 500 }];
  // erba: ciuffo di tre piani incrociati
  const blades = canvasTex(256, 128, (c, w, h) => { const q = rand(4); for (let i = 0; i < 150; i++) { const e = (q() + q() + q()) / 3 * 2 - 1, x = w * (.5 + e * .47), t = h * (.25 + q() * .7) * (1 - Math.abs(e) * .75), b = (q() - .5) * 40 + e * 34, d = .5 + q() * .5, dry = q() < .45; c.strokeStyle = dry ? `rgb(${232 * d | 0},${208 * d | 0},${140 * d | 0})` : `rgb(${168 * d | 0},${184 * d | 0},${92 * d | 0})`; c.lineWidth = 1.2 + q() * 2; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x, h - t * .6, x + b, h - t); c.stroke(); } });
  blades.wrapT = THREE.ClampToEdgeWrapping; const gg = { p: [], n: [], u: [], c: [], i: [] };
  for (let k = 0; k < 3; k++) { const a = k * 1.047, b = k * 4, x = Math.cos(a) * .5, z = Math.sin(a) * .5; for (const [s, y] of [[-1, 0], [1, 0], [1, .62], [-1, .62]]) { gg.p.push(x * s, y - .02, z * s); gg.n.push(0, 1, 0); gg.u.push((s + 1) / 2, y ? .98 : .01); const d = y ? 1 : .62; gg.c.push(d, d, d); } gg.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const G = new THREE.BufferGeometry(); for (const [k, a, d] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'u', 2], ['color', 'c', 3]]) G.setAttribute(k, new THREE.Float32BufferAttribute(gg[a], d)); G.setIndex(gg.i);
  const grass = [{ geo: G, mat: weather(new THREE.MeshStandardMaterial({ map: blades, alphaTest: .35, side: THREE.DoubleSide, vertexColors: true, roughness: .9 }), 'leaf'), own: true, noShadow: true, tinted: true, far: 48 }];
  // sacco di sabbia
  const bag = new THREE.SphereGeometry(1, 9, 6), bp = bag.attributes.position; for (let i = 0; i < bp.count; i++) { const f = (a, e) => Math.sign(a) * Math.pow(Math.abs(a), e); bp.setXYZ(i, f(bp.getX(i), .5) * .29, f(bp.getY(i), .75) * .085, f(bp.getZ(i), .55) * .19); } bag.computeVertexNormals();
  const burlap = canvasTex(128, 128, (c, w) => { c.fillStyle = '#a99a78'; c.fillRect(0, 0, w, w); const q = rand(6); for (let i = 0; i < 128; i += 2) for (let j = 0; j < 128; j += 2) { const k = ((i + j) / 2 % 2 ? 150 : 185) + q() * 30 | 0; c.fillStyle = `rgb(${k},${k * .9 | 0},${k * .7 | 0})`; c.fillRect(i, j, 2, 2); } }); burlap.repeat.set(3, 2);
  const bags = [{ geo: bag, mat: weather(new THREE.MeshStandardMaterial({ map: burlap, roughness: .95 }), 'prop'), own: true, tinted: true }];
  const waves = (() => { const s = 256, d = new Uint8Array(s * s * 4), q = rand(12), w = Array.from({ length: 26 }, () => [Math.round((q() - .5) * 22), Math.round((q() - .5) * 22), q() * 6.28]); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { let x = 0, y = 0; for (const [a, b, f] of w) { const c = Math.cos((a * i + b * j) / s * 6.2832 + f) / Math.sqrt(w.length); x += c * a * .05; y += c * b * .05; } const l = Math.hypot(x, y, 1), k = (j * s + i) * 4; d[k] = (x / l + 1) * 127; d[k + 1] = (y / l + 1) * 127; d[k + 2] = (1 / l + 1) * 127; d[k + 3] = 255; } const t = new THREE.DataTexture(d, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
  return shared = { tree, woods, grass, bags, waves };
}

// ---------------------------------------------------------------- scena
export function buildWorld(map, renderer) {
  const scene = new THREE.Scene(), ship = map.ship, dmz = map.hx > 60 && !ship, com = common(), inst = new Inst(scene, ship);
  scene.fog = new THREE.FogExp2(HAZE, dmz ? .0042 : .0055); scene.environment = environment(renderer); scene.environmentIntensity = .8; scene.add(new THREE.HemisphereLight('#c9c4b8', '#a8987f', .42)); scene.add(skyMesh(0));
  const sun = new THREE.DirectionalLight('#ffd6a4', 4.6); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 300 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.2;
  scene.add(sun, sun.target); const mask = ship ? null : skyMask(map), vol = ship && volume();

  const CH = 48, groups = new Map();
  const get = (k, x, z) => { const key = `${k}|${Math.floor(x / CH)}|${Math.floor(z / CH)}`; let q = groups.get(key); if (!q) groups.set(key, q = new Quads(k)); return q; };
  const put = (k, x0, x1, y0, y1, z0, z1, col) => get(k, (x0 + x1) / 2, (z0 + z1) / 2).box({ x0, x1, y0, y1, z0, z1, col });
  for (const b of map.boxes) {
    if (!b.mat || b.model) continue; const k = ALIAS[b.mat] ?? b.mat;
    if (b.mat === 'crate') { woodCrate(put, b); continue; }
    if (b.mat === 'cloth') { scene.add(awning(b)); continue; }
    if (b.dado && b.y0 < b.dado[0] && b.y1 > b.dado[0]) { put(k, b.x0, b.x1, b.y0, b.dado[0], b.z0, b.z1, b.dado[1]); put(k, b.x0, b.x1, b.dado[0], b.y1, b.z0, b.z1, b.col); continue; }
    put(b.mat === 'concrete' && b.y1 - b.y0 < .25 && b.x1 - b.x0 > 2 ? 'slab' : k, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, b.col);
  }
  for (const q of groups.values()) scene.add(q.mesh(surf(q.k)));

  if (map.model) model(scene, map);
  let sea;
  if (ship) { dressShip(scene, map, inst, { Quads, surf, tint, canvasTex }); sea = wake(scene, com.waves); } else {
  // terreno e pavimentazioni
  const G = dmz ? 420 : 200, gq = new Quads('grass'), gk = tint('grass', '#7d7850'), zs = dmz ? 120 : G;
  gq.quad([-G, 0, zs], [G, 0, zs], [G, 0, -G], [-G, 0, -G], [0, 1, 0], [[-G, zs], [G, zs], [G, -G], [-G, -G]], gk, gk);
  const t = AS.tex.grass, gm = gq.mesh(weather(new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, vertexColors: true }), 'ground', AS.tex.dirt.d)); gm.castShadow = false; if (map.floors) gm.position.y = -.15, gm.updateMatrix(); scene.add(gm);
  for (const f of map.flats) {
    const k = f.mat === 'concrete' ? 'slab' : f.mat, q = new Quads(k), c = tint(k, f.col), y = .012 * f.lv, x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
    q.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], c, c);
    const o = q.mesh(surf(k, f.lv)); o.castShadow = false; o.renderOrder = f.lv; scene.add(o);
    if (f.mat === 'asphalt' && dmz) { // mezzeria tratteggiata e bordi
      const s = new Soup(), ax = f.d > f.w, L = ax ? f.d : f.w, W = (ax ? f.w : f.d) / 2 - .35, B = (a, b, w, l) => ax ? s.B(f.x + b, y + .004, f.z + a, w, .004, l, '#b9b2a0') : s.B(f.x + a, y + .004, f.z + b, l, .004, w, '#b9b2a0');
      for (let i = -L / 2 + 2; i < L / 2 - 2; i += 6) B(i, 0, .14, 2.4); for (const e of [-W, W]) B(0, e, .1, L);
      const l = new THREE.Mesh(s.geo(), roadLine()); l.renderOrder = 4; l.receiveShadow = true; scene.add(l);
    }
  }
  sea = decorate(scene, map, dmz, inst, com, put); (map.floors ? weeds : plants)(map, dmz, inst, com); }
  inst.build();
  return {
    scene, sun, mask,
    follow(p, Q = { k: 1, g: 1 }) {
      const k = Q.k; // ombre e dettagli seguono il giocatore; le ombre a scatti, senza sfarfallio
      SKY.on.value = ship ? 1 : 0; if (mask) { SKY.t.value = mask.t; SKY.s.value = mask.s; } else { SKY.t.value ??= NOSKY; SKY.vol.value = vol.col; SKY.dir.value = vol.dir; SKY.vo.value.set(...VOL.o); SKY.vn.value.set(...VOL.n); SKY.vk.value = VOL.max * 1.35; }
      const g = 124 / 4096 * 16, x = Math.round(p.x / g) * g, z = Math.round(p.z / g) * g;
      sun.target.position.set(x, 0, z); sun.position.set(x + SUN.x * 140, SUN.y * 140, z + SUN.z * 140); SKY.time.value = performance.now() / 1000;
      if (sea) sea.offset.set(SKY.time.value * .006, SKY.time.value * .004);
      for (const l of inst.lods) { const d = Math.hypot(l.cx - p.x, l.cz - p.z); l.o.visible = d < (l.fix ? l.d : l.d * k) && d >= l.n * k && (!l.zone || (p.y < 7.9 ? l.zone === 1 || l.big : l.zone === 3 || d < (l.zone === 1 ? 24 : 34))); if (l.grass) l.o.count = Math.ceil(l.grass * Q.g); l.o.castShadow = d < l.s * k; }
    },
  };
}
/** Volumi di luce della nave: colore + cielo, direzione + peso. */
const NOSKY = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); NOSKY.needsUpdate = true;
function volume() {
  const n = VOL.n[0] * VOL.n[1] * VOL.n[2] * 4, mk = o => { const t = new THREE.Data3DTexture(new Uint8Array(AS.shipLight, o, n), ...VOL.n); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  return { col: mk(0), dir: mk(n) };
}
let rl; const roadLine = () => rl ??= weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 }), 'plain');

function woodCrate(put, b) {
  const { x0, x1, y0, y1, z0, z1 } = b, e = .035, w = .11, c = '#8c6a42', d = '#a58052'; put('wood', x0 + e, x1 - e, y0, y1 - e, z0 + e, z1 - e, c);
  for (const x of [x0, x1 - w]) { for (const z of [z0, z1 - w]) put('wood', x, x + w, y0, y1, z, z + w, d); for (const y of [y0, y1 - w]) put('wood', x, x + w, y, y + w, z0 + w, z1 - w, d); }
  for (const z of [z0, z1 - w]) for (const y of [y0, y1 - w]) put('wood', x0 + w, x1 - w, y, y + w, z, z + w, d);
}
function awning(b) {
  const w = b.x1 - b.x0, d = b.z1 - b.z0, g = new THREE.PlaneGeometry(w, d, 12, 8), p = g.attributes.position; g.rotateX(-H); for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getZ(i) / d * 2; p.setY(i, b.y1 + .12 - .28 * (1 - u * u) * (1 - v * v * .5) + Math.sin(u * 9 + v * 4) * .015); } g.computeVertexNormals();
  const t = canvasTex(256, 64, (c, W, h) => { c.fillStyle = '#cfc6b2'; c.fillRect(0, 0, W, h); c.fillStyle = b.col; for (let i = 0; i < 8; i += 2) c.fillRect(i * W / 8, 0, W / 8, h); const q = rand(8); for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(60,45,30,${q() * .12})`; c.fillRect(q() * W, q() * h, 1 + q() * 8, 1); } });
  const o = new THREE.Mesh(g, weather(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .95 }), 'plain')); o.position.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); o.castShadow = o.receiveShadow = true; return o;
}

/** Fabbricati della mappa importata. Le superfici grandi usano i materiali del gioco, piu' nitidi da vicino. */
const REMAP = { BAKE: ['plaster', '#a39c8c'], gedungM_wall: ['brick', '#8d7f70'], gedungM_floor: ['slab', '#8c867a'], gedungK_lantai: ['slab', '#7f7b72'], gedungK_dinding: ['wall', '#9a968a'], gedungM: ['wall', '#8f8d86'] };
function model(scene, map) {
  const n = new V3(), p = new V3();
  for (const o of AS[map.model]) {
    const r = REMAP[o.name]; let g = o.geometry, m = o.material, mx = o.matrixWorld;
    if (r) { // coordinate della trama prese dal mondo, lungo l'asse dominante
      const src = g.toNonIndexed(), A = src.attributes.position, F = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) p.fromBufferAttribute(A, i).applyMatrix4(mx).toArray(F, i * 3); // le posizioni compresse non reggono la trasformazione
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.computeVertexNormals(); mx = null; const P = g.attributes.position, N = g.attributes.normal, u = new Float32Array(P.count * 2), c = new Float32Array(P.count * 3), k = tint(...r), s = meters(r[0]);
      for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z); u[i * 2] = (x > y && x > z ? p.z : p.x) / s; u[i * 2 + 1] = (y >= x && y >= z ? p.z : p.y) / s; c.set(k, i * 3); }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); m = surf(r[0]);
    } else if (!patched.has(m)) { patched.add(m); m.map.anisotropy = 8; if (m.normalMap) m.normalMap.anisotropy = 4; weather(m, 'plain'); m.needsUpdate = true; }
    const q = new THREE.Mesh(g, m); if (mx) q.applyMatrix4(mx); q.updateMatrix(); q.matrixAutoUpdate = false; q.castShadow = !/jalanan|floor|lantai/.test(o.name); q.receiveShadow = true; scene.add(q);
  }
}
/** Erbacce negli angoli e bosco lontano, per le mappe con pavimento su piu' quote. */
function weeds(map, dmz, inst, com) {
  const r = rand(31), m = new M4(), q = new Q(), GC = ['#cfc9a0', '#b9bb8c', '#e0d3a6', '#a8ad7c'];
  for (let i = 0; i < 16000; i++) {
    const x = (r() * 2 - 1) * (map.hx - 1), z = (r() * 2 - 1) * (map.hz - 1); if (!map.walk(x, z) || !map.clear(x, z, .06) || map.clear(x, z, .5) && r() > .03) continue;
    const s = .3 + r() * .55; m.compose(new V3(x, map.gy(x, z), z), q.setFromAxisAngle(UP, r() * 6.3), new V3(s, s * (.6 + r() * .6), s)); inst.add('grass', com.grass, m.clone(), .5, x, z, GC[r() * 4 | 0]);
  }
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, o = 88 + r() * 40; tree(inst, com, Math.cos(a) * o, Math.sin(a) * o, .5 + r() * .25, r, 1); }
}
function plants(map, dmz, inst, com) {
  const r = rand(31), flat = (x, z) => { let q = null; for (const f of map.flats) if (Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2) { if (f.mat !== 'dirt') return 'hard'; q = 'dirt'; } return q; };
  const cell = new Map(); for (const b of map.boxes) if (b.y0 < .5) for (let i = Math.floor(b.x0 / 4); i <= Math.floor(b.x1 / 4); i++) for (let j = Math.floor(b.z0 / 4); j <= Math.floor(b.z1 / 4); j++) { const k = i * 1000 + j; (cell.get(k) ?? cell.set(k, []).get(k)).push(b); }
  const free = (x, z, m) => !(cell.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) ?? []).some(b => b.x0 - m < x && b.x1 + m > x && b.z0 - m < z && b.z1 + m > z), near = (x, z) => !free(x, z, .55);
  const m = new M4(), q = new Q(), GC = ['#cfc9a0', '#b9bb8c', '#e0d3a6', '#a8ad7c'], n = dmz ? 60000 : 5000, hx = map.hx - 1, hz = map.hz - 1;
  for (let i = 0; i < n; i++) {
    const x = (r() * 2 - 1) * hx, z = (r() * 2 - 1) * hz, f = flat(x, z), k = r(), nr = near(x, z); if (f === 'hard' && !(nr && k < .4) || f === 'dirt' && k > (nr ? .8 : .1) || !f && k > .8 || !free(x, z, .06)) continue;
    const s = (f === 'hard' ? .3 : f ? .4 : .7) + r() * .6; m.compose(new V3(x, 0, z), q.setFromAxisAngle(UP, r() * 6.3), new V3(s, s * (.6 + r() * .6), s)); inst.add('grass', com.grass, m.clone(), .5, x, z, GC[r() * 4 | 0]);
  }
  for (let i = 0; i < (dmz ? 1500 : 60); i++) { const x = (r() * 2 - 1) * hx, z = (r() * 2 - 1) * hz, f = flat(x, z); if (f === 'hard' || f && r() > .12 || !free(x, z, .7)) continue; for (let j = 0; j < 3; j++) inst.prop(r() < .5 ? 'shrub_a' : 'shrub_c', x + (r() - .5) * 1.3, -.05, z + (r() - .5) * 1.3, r() * 6.3, .45 + r() * .5); }
  // bosco fuori dai muri: chiude l'orizzonte
  if (dmz) for (let i = 0; i < 230; i++) { const s = i % 3, a = -118 + r() * 232, o = 124 + r() * 38, x = s === 0 ? -o : s === 1 ? o : a, z = s === 2 ? -o : a; tree(inst, com, x, z, .34 + r() * .22, r, 1); }
  else for (let i = 0; i < 46; i++) { const a = r() * 6.28, o = 62 + r() * 40; tree(inst, com, Math.cos(a) * o, Math.sin(a) * o, .36 + r() * .2, r, 1); }
}
const tree = (inst, com, x, z, s, r, wild) => inst.add(wild ? 'woods' : 'tree', wild ? com.woods : com.tree, new M4().compose(new V3(x, -.05, z), new Q().setFromAxisAngle(UP, r() * 6.3), new V3(s, s * (.9 + r() * .25), s)), 6, x, z);

function decorate(scene, map, dmz, inst, com, put) {
  const chunks = new Map(), at = (x, z) => { const k = Math.floor(x / 60) + '|' + Math.floor(z / 60); let s = chunks.get(k); if (!s) chunks.set(k, s = new Soup()); return s; };
  const cone = new THREE.ConeGeometry(1, 1, 26), r = rand(9), shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getStyle();
  for (const d of map.decor) {
    const s = at(d.x ?? 0, d.z ?? 0), { x, z } = d;
    if (d.n === 'pipe2') s.C(x, d.y + .98, z, .055, 1.96, '#77736a', 0, 0, 0, 8).C(x, d.y + .1, z, .07, .08, '#5f5c55', 0, 0, 0, 8);
    else if (d.t === 'p') inst.prop(d.n, x, d.y, z, d.a, d.s, d.col && new THREE.Color(d.col).lerp(new THREE.Color('#fff'), .3).multiplyScalar(5));
    else if (d.t === 'jersey') inst.prop('jersey2', x, d.y ?? 0, z, d.ax ? H : 0, [1.54, .91, 1.12]);
    else if (d.t === 'bags') {
      for (let j = 0; j < 7; j++) for (let k = 0; k < 2; k++) for (let i = 0; i < d.L / .54; i++) { const a = -d.L / 2 + (i + .5 + (j % 2) * .5 - .25) * .54 + (r() - .5) * .04, b = (k - .5) * .33 + (r() - .5) * .03, c = (d.y ?? 0) + .075 + j * .15; inst.add('bag', com.bags, new M4().compose(new V3(d.ax ? x + b : x + a, c, d.ax ? z + a : z + b), new Q().setFromEuler(new THREE.Euler((r() - .5) * .12, (d.ax ? H : 0) + (r() - .5) * .16, (r() - .5) * .1)), new V3(1, 1, 1)), .6, x, z, ['#fff', '#e8dcc4', '#d9d2c0'][r() * 3 | 0]); }
    } else if (d.t === 'win' || d.t === 'door') {
      const { nx, nz, w, h, y, th } = d, B = (a, b, c, W, Hh, D, col) => nx ? s.B(x + c * nx, y + b, z + a, D, Hh, W, col) : s.B(x + a, y + b, z + c * nz, W, Hh, D, col), fc = '#8f8878', o = th / 2;
      for (const k of [-1, 1]) B(k * (w / 2 - .035), h / 2, .02, .07, h, th * .55, d.t === 'door' ? '#5a4a38' : fc); B(0, h - .035, .02, w, .07, th * .55, d.t === 'door' ? '#5a4a38' : fc);
      if (d.t === 'win') { B(0, -.03, o * .6, w + .2, .07, th + .1, '#a29c8e'); B(0, .03, .02, w, .06, .08, fc); B(0, h / 2, .02, .045, h, .05, fc); }
      if (d.sh) for (const k of [-1, 1]) { const c = k * (w * .75 + .03), sw = w / 2; for (const e of [-1, 1]) B(c + e * (sw / 2 - .035), h / 2, o + .035, .07, h, .05, d.col); for (const e of [.04, h / 2, h - .04]) B(c, e, o + .035, sw, .08, .05, d.col); for (let e = .13; e < h - .08; e += .15) B(c, e, o + .025, sw - .12, .1, .02, shade(d.col, .8)); }
    } else if (d.t === 'cont') {
      const n = d.len / 6, c = new THREE.Color(d.col).lerp(new THREE.Color('#fff'), .06).multiplyScalar(2.7);
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 6; inst.prop('cont', d.ax ? x : x + o, d.y, d.ax ? z + o : z, (d.ax ? 0 : H) + (i ? 0 : Math.PI), 1, c); }
    } else if (d.t === 'rails') {
      for (const k of [-.76, .76]) s.B(x, .09, z + k, d.L, .14, .07, '#6b5a4c'); for (let i = -d.L / 2; i <= d.L / 2; i += .7) s.B(x + i, .02, z, .24, .06, 2.4, '#4d4236');
    }
    else if (d.t === 'aerial') { s.C(x, d.y + 1.4, z, .02, 2.8, '#77756f').B(x, d.y + 2.7, z, 1.3, .02, .02, '#8a8881'); for (let i = -3; i <= 3; i++) s.B(x + i * .19, d.y + 2.7, z, .015, .015, .55 - Math.abs(i) * .05, '#8a8881'); }
    else if (d.t === 'line') {
      d.pts.forEach(([a, b], i) => {
        const n = d.pts[i + 1] ?? d.pts[i - 1], dx = Math.sign(Math.round((n?.[0] ?? a) - a)), side = dx ? [0, 1] : [1, 0], c = at(a, b); c.C(a, 4, b, .13, 8.2, '#5b4a39', 0, 0, 0, 9).B(a, 7.4, b, side[0] ? 1.9 : .1, .12, side[1] ? 1.9 : .1, '#57483a');
        for (const o of [-.8, 0, .8]) c.C(a + side[0] * o, 7.55, b + side[1] * o, .035, .16, '#6f7d78'); if (i % 3 === 1) c.C(a + side[0] * .35, 6.3, b + side[1] * .35, .28, .8, '#6d716c', 0, 0, 0, 14);
        const e = d.pts[i + 1]; if (e) for (const o of [-.8, 0, .8]) wire(c, [a + side[0] * o, 7.63, b + side[1] * o], [e[0] + side[0] * o, 7.63, e[1] + side[1] * o]);
      });
    } else if (d.t === 'tree') tree(inst, com, x, z, .4 * d.s, r);
    else if (d.t === 'rock') inst.prop('boulder', x, -.1 * d.s, z, d.a, [1.4 * d.s, 1.3 * d.s, .95 * d.s], '#f2f0ea');
    else if (d.t === 'tank') {
      s.C(x, d.h / 2, z, d.r, d.h, d.col, 0, 0, 0, 40); for (let y = .15; y < d.h; y += d.h / 5) s.C(x, y, z, d.r + .04, .1, shade(d.col, .7), 0, 0, 0, 40);
      s.add(cone, x, d.h + .3, z, d.r, .6, d.r, '#a8a293'); for (let i = 0; i < d.h * 3; i++) s.B(x, i / 3 + .2, z + d.r + .2, .5, .03, .03, '#55524c'); for (const k of [-.27, .27]) s.B(x + k, d.h / 2 + .4, z + d.r + .2, .05, d.h + .8, .05, '#55524c');
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; s.B(x + Math.cos(a) * d.r, d.h + .5, z + Math.sin(a) * d.r, .04, 1, .04, '#8d8a80'); } const ring = new THREE.TorusGeometry(1, .025 / d.r, 5, 40); for (const y of [.55, 1]) s.add(ring, x, d.h + y, z, d.r, d.r, d.r, '#8d8a80', H); s.C(x + d.r * .72, .6, z + d.r * .72, .16, 1.6, '#77705f', H, .8);
    } else if (d.t === 'shop') { const y = d.y ?? 0; s.B(x, y + .95, z, 1.3, 1.9, .9, '#8f3a22').B(x, y + 1.35, z + .46, .94, .62, .03, '#1d2422').B(x, y + 1.35, z + .475, .86, .54, .01, '#7fb8a4').B(x, y + .7, z + .46, .9, .26, .05, '#1c1c1c').B(x, y + 2.0, z, 1.4, .12, 1, '#2b2b2b').B(x, y + .06, z, 1.36, .12, .96, '#2b2b2b').B(x, y + 1.35, z - .46, .9, .6, .04, '#2b2f2c').B(x + .52, y + 1.1, z + .46, .12, .3, .04, '#c9c2ae'); }
    else if (d.t === 'mast') { for (const [a, b] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) s.B(x + a, 17, z + b, .12, 34, .12, '#a13b26'); for (let y = 3; y < 34; y += 3) { for (const k of [-.8, .8]) s.B(x, y, z + k, 1.7, .07, .07, y % 2 ? '#cfc7b7' : '#a13b26').B(x + k, y, z, .07, .07, 1.7, '#cfc7b7').B(x, y + 1.5, z + k, 3.3, .05, .05, '#a13b26', 0, 0, 1.05).B(x + k, y + 1.5, z, .05, .05, 3.3, '#a13b26', 1.05); } s.C(x, 37, z, .06, 7, '#ddd'); for (const y of [22, 27]) s.C(x + 1.2, y, z, 1.1, .3, '#c6c1b4', 0, 0, H, 24); }
    else if (d.t === 'crane') {
      for (const [a, b] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) { s.B(x + a, 9, z + b, .8, 18, .8, d.col).B(x + a, .5, z + b, 1.4, 1, 1.4, '#3a3833'); for (let y = 3; y < 17; y += 3.4) s.B(x + a, y, z, .16, .16, 7.6, d.col, y % 2 ? .5 : -.5); }
      for (const b of [-3, 3]) s.B(x, 18, z + b, 13, 1.3, 1, d.col).B(x, 7, z + b, 13, .6, .6, d.col); for (const a of [-6, 6]) s.B(x + a, 12, z, .6, .6, 6, d.col).B(x + a, 18, z, 1, 1.2, 6, d.col);
      for (const a of [-1, 1]) { s.B(x + a, 20.9, z + 2, .22, .22, 46, d.col).B(x + a, 19.3, z + 2, .22, .22, 46, d.col); for (let i = -20; i < 25; i += 2.2) s.B(x + a, 20.1, z + i, .1, 2.6, .1, d.col, i % 4.4 ? .9 : -.9).B(x, 19.3, z + i, 2, .1, .1, d.col); }
      s.B(x, 26, z - 2, .7, 12, .7, d.col).B(x, 27, z + 11, .18, .18, 28, '#333', .42).B(x, 27, z - 11, .18, .18, 20, '#333', -.5).B(x + 2.4, 18.2, z + 8, 2.2, 2, 2.6, '#c9c1ae').B(x + 2.4, 18.4, z + 9.32, 1.9, 1.2, .04, '#1c2529'); for (const a of [-1, 1]) s.B(x + a, 14, z + 16, .04, 11, .04, '#222'); s.B(x, 8.6, z + 16, 6, .5, 2.4, '#b98a2c');
      for (let i = 0; i < 50; i++) s.B(x - 6.6, .5 + i * .36, z + 3, .5, .03, .03, '#444');
    } else if (d.t === 'ship') inst.prop('ship', x, -4.2, z);
  }
  // colline all'orizzonte
  const R0 = dmz ? 175 : 110, seg = 160, rows = 14, hp = [], hn = new Q(), hi = [], hc = [], hu = [], nz = (() => { const q = rand(5), w = Array.from({ length: 16 }, (_, i) => [Math.round(1 + i * 1.6 + q() * 2), q() * 6.3, 1 / (1 + i * .55), q() * .02]); return (a, d) => w.reduce((s, [f, p, k, g]) => s + Math.sin(a * f + p + d * g * f) * k, 0); })();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * 6.2832, d = R0 + Math.pow(j / rows, 1.4) * 360, up = Math.min(1, j / 5), cut = dmz ? Math.min(1, Math.max(0, (.32 - Math.sin(a)) / .22)) : 1, h = (Math.max(0, 15 + nz(a, d) * 9) * up * (1 + j * .11)) * cut - (cut < .2 ? 5 : .4), k = .75 + .35 * Math.sin(nz(a * 3, d) * 2);
    hp.push(Math.cos(a) * d, h, Math.sin(a) * d); hc.push(k * .95, k, k * .8); hu.push(Math.cos(a) * d / 14, Math.sin(a) * d / 14); if (i < seg && j < rows) { const o = j * (seg + 1) + i; hi.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
  }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(hu, 2)); hg.setIndex(hi); hg.computeVertexNormals();
  scene.add(new THREE.Mesh(hg, weather(new THREE.MeshStandardMaterial({ map: AS.tex.grass.d, color: '#8a9468', vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'plain')));
  for (const s of chunks.values()) if (s.p.length) { const o = new THREE.Mesh(s.geo(), vmat); o.castShadow = o.receiveShadow = true; scene.add(o); }
  if (!dmz) return null;
  const wn = com.waves.clone(); wn.needsUpdate = true; wn.repeat.set(90, 45); const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700), new THREE.MeshStandardMaterial({ color: '#16323a', roughness: .16, metalness: .15, normalMap: wn, normalScale: new THREE.Vector2(.55, .55) }));
  sea.rotation.x = -H; sea.position.set(0, -1.6, 120 + 350); scene.add(sea);
  const quay = new Quads('wall'); quay.box({ x0: -420, x1: 420, y0: -6, y1: -.02, z0: 120, z1: 121, col: '#6d685e' }); scene.add(quay.mesh(surf('wall'))); for (let i = -110; i < 115; i += 14) for (const k of [0, 1]) inst.prop('tyre', i + k * .8, -1.2, 121.15, 0, 1.5);
  return wn;
}
function wire(s, a, b) { const n = 8, L = Math.hypot(b[0] - a[0], b[2] - a[2]), P = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(Math.PI * t) * L * .035, a[2] + (b[2] - a[2]) * t]; }; for (let i = 0; i < n; i++) { const p = P(i), q = P(i + 1), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz); Math.abs(dx) > Math.abs(dz) ? s.B((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2], l, .025, .025, '#1b1b1b', 0, 0, Math.atan2(dy, dx)) : s.B(p[0], (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, .025, .025, l, '#1b1b1b', -Math.atan2(dy, dz)); } }
