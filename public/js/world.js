// Costruisce la scena statica da shared/map.js: geometria unita per materiale e zona.
import * as THREE from 'three';
import { Soup, vmat } from './geo.js';
import { rand } from '/shared/defs.js';

const SUN = new THREE.Vector3(-.62, .5, .6).normalize();

function tex(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size, rand(size + draw.length * 31 + 7));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const speck = (g, s, r, n, lo, hi, a, max = 3) => { for (let i = 0; i < n; i++) { const v = lo + r() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; const k = 1 + r() * max; g.fillRect(r() * s, r() * s, k, k); } };
const stain = (g, s, r, n, col, rad) => { for (let i = 0; i < n; i++) { const x = r() * s, y = r() * s, q = rad * (.4 + r()); for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) { const d = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); d.addColorStop(0, col); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, s, s); } } };
const fill = (g, s, c) => { g.fillStyle = c; g.fillRect(0, 0, s, s); };
// [scala in metri, disegno]
const TEX = {
  concrete: [7, (g, s, r) => { fill(g, s, '#e4e2dc'); stain(g, s, r, 7, 'rgba(70,60,45,.055)', 110); speck(g, s, r, 2600, 90, 255, .16); g.strokeStyle = 'rgba(40,36,30,.35)'; g.strokeRect(0, 0, s, s); g.beginPath(); let x = 40, y = 0; g.moveTo(x, y); while (y < s) { x += (r() - .5) * 26; y += 10 + r() * 14; g.lineTo(x, y); } g.strokeStyle = 'rgba(40,36,30,.25)'; g.stroke(); }],
  asphalt: [8, (g, s, r) => { fill(g, s, '#d6d4d0'); speck(g, s, r, 6000, 60, 255, .22, 2); stain(g, s, r, 5, 'rgba(20,20,20,.08)', 90); }],
  dirt: [11, (g, s, r) => { fill(g, s, '#e2dccf'); stain(g, s, r, 12, 'rgba(90,70,40,.07)', 110); speck(g, s, r, 3000, 80, 255, .16, 3); }],
  plaster: [9, (g, s, r) => { fill(g, s, '#efece6'); stain(g, s, r, 6, 'rgba(90,60,30,.07)', 110); speck(g, s, r, 1500, 120, 255, .12); for (let i = 0; i < 3; i++) { const x = r() * s, y = r() * s, w = 6 + r() * 12; g.fillStyle = 'rgba(120,70,45,.28)'; g.beginPath(); for (let k = 0; k < 9; k++) g.lineTo(x + Math.cos(k * .7) * w * (.6 + r() * .5), y + Math.sin(k * .7) * w * (.5 + r() * .5)); g.fill(); } }],
  brick: [2, (g, s, r) => { fill(g, s, '#b9ab9b'); const h = s / 10, w = s / 4; for (let j = 0; j < 10; j++) for (let i = -1; i < 4; i++) { const v = 195 + r() * 60 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 10})`; g.fillRect(i * w + (j % 2) * w / 2 + 2, j * h + 2, w - 4, h - 4); if (i < 0) g.fillRect(3 * w + w + 2 - (j % 2 ? w / 2 : w), j * h + 2, 0, 0); } speck(g, s, r, 1500, 60, 220, .12); }],
  metal: [2.4, (g, s, r) => { for (let x = 0; x < s; x++) { const v = Math.sin(x / s * Math.PI * 16), k = 205 + Math.sign(v) * Math.min(1, Math.abs(v) * 2.2) * 38 | 0; g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, 0, 1, s); } for (let i = 0; i < 26; i++) { const x = r() * s, y = r() * s * .8, h = 10 + r() * 70; const d = g.createLinearGradient(0, y, 0, y + h); d.addColorStop(0, 'rgba(110,55,25,.5)'); d.addColorStop(1, 'rgba(110,55,25,0)'); g.fillStyle = d; g.fillRect(x, y, 1 + r() * 4, h); } speck(g, s, r, 400, 40, 120, .2); }],
  wood: [1.6, (g, s, r) => { for (let i = 0; i < 6; i++) { const v = 200 + r() * 45 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i * s / 6, s, s / 6 - 2); for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(60,40,20,.13)'; g.fillRect(0, i * s / 6 + r() * s / 6, s, 1); } } }],
  crate: [1.2, (g, s, r) => { fill(g, s, '#c9c2b6'); for (let i = 0; i < 6; i++) { const v = 190 + r() * 45 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * s / 6 + 1, 0, s / 6 - 3, s); } g.strokeStyle = '#efe6d6'; g.lineWidth = s * .11; g.strokeRect(s * .05, s * .05, s * .9, s * .9); g.lineWidth = s * .09; g.beginPath(); g.moveTo(s * .08, s * .92); g.lineTo(s * .92, s * .08); g.stroke(); g.strokeStyle = 'rgba(50,35,20,.5)'; g.lineWidth = 2; g.strokeRect(s * .11, s * .11, s * .78, s * .78); speck(g, s, r, 700, 60, 220, .15); }],
  sand: [1, (g, s, r) => { fill(g, s, '#8d8473'); for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) { g.fillStyle = `rgb(${225 + r() * 25 | 0},${222 + r() * 20 | 0},212)`; g.beginPath(); g.ellipse((i + .5 + (j % 2) * .5) * s / 2, (j + .5) * s / 4, s / 4.2, s / 8.6, 0, 0, 7); g.fill(); } speck(g, s, r, 1500, 100, 230, .14); }],
  cloth: [1.6, (g, s) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f4efe4' : '#bdb6a8'; g.fillRect(i * s / 6, 0, s / 6 + 1, s); } }],
  floor: [2, (g, s, r) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = ((i + j) % 2 ? 232 : 196) + r() * 14 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * s / 4, j * s / 4, s / 4 - 1, s / 4 - 1); } speck(g, s, r, 900, 40, 160, .12); }],
};
const mats = {};
const mat = (k, over = 0) => mats[k + over] ??= new THREE.MeshLambertMaterial({ map: tex(TEX[k][1]), vertexColors: true, ...(over ? { polygonOffset: true, polygonOffsetFactor: -over * 2, polygonOffsetUnits: -over * 4 } : {}) });

/** Raccoglie quad con UV in coordinate mondo. */
class Quads {
  constructor(scale) { this.s = scale; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uv, k0, k1) {
    const o = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) this.n.push(...n);
    for (const [u, v] of uv) this.u.push(u / this.s, v / this.s);
    this.c.push(...k0, ...k0, ...k1, ...k1); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(b) {
    const { x0, x1, y0, y1, z0, z1 } = b, c = new THREE.Color(b.col), f = (k) => [c.r * k, c.g * k, c.b * k];
    // finta occlusione ambientale: piu' scuro vicino a terra
    const lo = f(y0 < .3 ? .62 : .8), hi = f(y1 - y0 > 1 ? 1 : y0 < .3 ? .88 : 1), t = f(1.04), u = f(.55);
    const ux = b.mat === 'crate' ? 0 : 1, X0 = ux * x0, X1 = X0 + (x1 - x0), Z0 = ux * z0, Z1 = Z0 + (z1 - z0), Y0 = ux * y0, Y1 = Y0 + (y1 - y0);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], lo, hi);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[X1, Y0], [X0, Y0], [X0, Y1], [X1, Y1]], lo, hi);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[Z1, Y0], [Z0, Y0], [Z0, Y1], [Z1, Y1]], lo, hi);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[Z0, Y0], [Z1, Y0], [Z1, Y1], [Z0, Y1]], lo, hi);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[X0, Z1], [X1, Z1], [X1, Z0], [X0, Z0]], t, t);
    if (y0 > .3) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], u, u);
  }
  mesh(m) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; return o;
  }
}

function sky(scene) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p*=2.1;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);
      vec3 c=mix(vec3(.80,.60,.42),vec3(.42,.55,.60),smoothstep(0.,.22,y));c=mix(c,vec3(.13,.27,.38),smoothstep(.15,.85,y));
      float s=max(dot(v,sun),0.);c+=vec3(1.,.55,.25)*(pow(s,6.)*.28+pow(s,60.)*.45);c+=vec3(1.,.85,.6)*smoothstep(.9992,.9996,s)*3.;
      if(v.y>.02){vec2 p=v.xz/(v.y+.18);float k=smoothstep(.48,.8,fb(p*1.3+3.))*smoothstep(.02,.2,v.y);c=mix(c,mix(vec3(.62,.50,.46),vec3(1.05,.78,.55),pow(s,2.)*.7+.25),k*.75);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); o.frustumCulled = false; o.renderOrder = -1; scene.add(o);
}

export function buildWorld(map) {
  const scene = new THREE.Scene(), dmz = map.hx > 60;
  scene.fog = new THREE.Fog('#c49a77', dmz ? 60 : 50, dmz ? 330 : 210);
  sky(scene);
  scene.add(new THREE.HemisphereLight('#cfdbe0', '#a89078', 2.5));
  const sun = new THREE.DirectionalLight('#ffc98f', 3.3); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
  scene.add(sun, sun.target);

  const CH = 48, groups = new Map();
  const get = (k, m, x, z) => { const key = `${k}|${Math.floor(x / CH)}|${Math.floor(z / CH)}`; let q = groups.get(key); if (!q) groups.set(key, q = Object.assign(new Quads(TEX[k][0]), { m })); return q; };
  for (const b of map.boxes) if (b.mat) get(b.mat, mat(b.mat), (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2).box(b);
  for (const q of groups.values()) scene.add(q.mesh(q.m));
  // terreno e pavimentazioni
  const G = dmz ? 420 : 200, gq = new Quads(9), gc = new THREE.Color(dmz ? '#8f8458' : '#7b776d'), gk = [gc.r, gc.g, gc.b], zs = dmz ? 120 : G;
  gq.quad([-G, 0, zs], [G, 0, zs], [G, 0, -G], [-G, 0, -G], [0, 1, 0], [[-G, zs], [G, zs], [G, -G], [-G, -G]], gk, gk);
  const gm = gq.mesh(mat('dirt')); gm.castShadow = false; scene.add(gm);
  for (const f of map.flats) {
    const q = new Quads(TEX[f.mat][0]), c = new THREE.Color(f.col), k = [c.r, c.g, c.b], y = .012 * f.lv, x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
    q.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], k, k);
    const o = q.mesh(mat(f.mat, f.lv)); o.castShadow = false; o.renderOrder = f.lv; scene.add(o);
    if (f.mat === 'asphalt' && dmz) { // mezzeria tratteggiata
      const s = new Soup(), ax = f.d > f.w, L = ax ? f.d : f.w;
      for (let i = -L / 2 + 2; i < L / 2 - 2; i += 6) ax ? s.B(f.x, y + .006, f.z + i, .16, .004, 2.4, '#c9bd98') : s.B(f.x + i, y + .006, f.z, 2.4, .004, .16, '#c9bd98');
      const l = new THREE.Mesh(s.geo(), roadLine); l.renderOrder = 4; l.receiveShadow = true; scene.add(l);
    }
  }
  decorate(scene, map, dmz);
  return {
    scene, sun,
    follow(p) { // la mappa delle ombre segue il giocatore a scatti, senza sfarfallio
      const k = 110 / 2048 * 16, x = Math.round(p.x / k) * k, z = Math.round(p.z / k) * k;
      sun.target.position.set(x, 0, z); sun.position.set(x + SUN.x * 120, SUN.y * 120, z + SUN.z * 120);
    },
  };
}
const roadLine = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 });

function decorate(scene, map, dmz) {
  const chunks = new Map(), at = (x, z) => { const k = Math.floor(x / 60) + '|' + Math.floor(z / 60); let s = chunks.get(k); if (!s) chunks.set(k, s = new Soup()); return s; };
  const cone = new THREE.ConeGeometry(1, 1, 7), ico = new THREE.IcosahedronGeometry(1, 0), r = rand(9);
  for (const d of map.decor) {
    const s = at(d.x, d.z), { x, z } = d;
    if (d.t === 'tree') {
      const h = 5 * d.s; s.C(x, h * .25, z, .2 * d.s, h * .5, '#5a4632', 0, 0, 0, 6);
      for (let i = 0; i < 4; i++) { const w = (2.1 - i * .45) * d.s; s.add(cone, x, h * (.45 + i * .24), z, w, h * .42, w, ['#3f5136', '#48593a', '#52633f', '#5e6d45'][i], 0, r() * 6, 0); }
    } else if (d.t === 'rock') s.add(ico, x, .35 * d.s, z, 1.05 * d.s, .95 * d.s, .9 * d.s, '#8d8474', d.a, d.a * 2, 0).add(ico, x + .7 * d.s, .1, z + .4 * d.s, .5 * d.s, .4 * d.s, .5 * d.s, '#7f7768', 0, d.a, 0);
    else if (d.t === 'tank') {
      s.C(x, d.h / 2, z, d.r, d.h, d.col, 0, 0, 0, 26); for (const y of [.3, d.h * .5, d.h - .15]) s.C(x, y, z, d.r + .07, .22, '#77705f', 0, 0, 0, 26);
      s.add(cone, x, d.h + .3, z, d.r, .6, d.r, '#a8a293'); for (let i = 0; i < d.h * 2; i++) s.B(x, i * .5 + .3, z + d.r + .2, .5, .05, .05, '#444'); for (const k of [-.27, .27]) s.B(x + k, d.h / 2, z + d.r + .2, .05, d.h, .05, '#444');
    } else if (d.t === 'lamp') s.C(x, 3, z, .08, 6, '#4a4c4b').B(x + .7, 6, z, 1.6, .1, .12, '#4a4c4b').B(x + 1.4, 5.92, z, .6, .1, .25, '#ffe2a8');
    else if (d.t === 'car') {
      const B = (a, y, b, w, h, l, c) => d.ax ? s.B(x + a, y, z + b, w, h, l, c) : s.B(x + b, y, z + a, l, h, w, c);
      B(0, .55, 0, 1.8, .55, 4.2, d.col); B(0, 1.12, .15, 1.6, .6, 2, d.col); B(0, 1.13, .15, 1.63, .42, 1.8, '#1d2326'); B(0, 1.13, .15, 1.4, .42, 2.03, '#1d2326'); B(0, .42, 0, 1.84, .14, 4.24, '#2b2b2b');
      for (const a of [-.8, .8]) for (const b of [-1.3, 1.3]) d.ax ? s.C(x + a, .34, z + b, .34, .24, '#1a1a1a', 0, 0, Math.PI / 2) : s.C(x + b, .34, z + a, .34, .24, '#1a1a1a', Math.PI / 2);
    } else if (d.t === 'shop') s.B(x, .95, z, 1.3, 1.9, .9, '#c4552d').B(x, 1.35, z + .46, .9, .6, .04, '#bfe3d6').B(x, .7, z + .46, .9, .3, .05, '#2b2b2b').B(x, 2.0, z, 1.4, .12, 1, '#2b2b2b').B(x, 1.35, z - .46, .9, .6, .04, '#bfe3d6');
    else if (d.t === 'mast') { for (const [a, b] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) s.B(x + a, 17, z + b, .16, 34, .16, '#b5432a'); for (let y = 3; y < 34; y += 3) { for (const k of [-.8, .8]) s.B(x, y, z + k, 1.7, .1, .1, y % 2 ? '#ddd5c4' : '#b5432a').B(x + k, y, z, .1, .1, 1.7, '#ddd5c4').B(x, y + 1.5, z + k, 3.3, .07, .07, '#b5432a', 0, 0, 1.05); } s.C(x, 37, z, .06, 7, '#ddd'); for (const y of [22, 27]) s.C(x + 1.2, y, z, 1.1, .3, '#d6d1c4', 0, 0, Math.PI / 2, 14); }
    else if (d.t === 'crane') {
      for (const [a, b] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) s.B(x + a, 9, z + b, 1, 18, 1, d.col);
      for (const b of [-3, 3]) s.B(x, 18, z + b, 13, 1.3, 1, d.col).B(x, 7, z + b, 13, .6, .6, d.col); for (const a of [-6, 6]) s.B(x + a, 12, z, .6, .6, 6, d.col).B(x + a, 18, z, 1, 1.2, 6, d.col);
      s.B(x, 20, z + 2, 2.2, 1.6, 46, d.col).B(x, 26, z - 2, 1, 12, 1, d.col).B(x, 27, z + 11, .25, .25, 26, '#333', .42).B(x, 27, z - 11, .25, .25, 20, '#333', -.5).B(x + 2.4, 18.4, z + 8, 2.2, 2, 2.6, '#ddd5c4').B(x, 14, z + 16, .1, 11, .1, '#222').B(x, 8.6, z + 16, 6, .5, 2.4, '#d6a13c');
    } else if (d.t === 'ship') {
      s.B(x, 1.5, z, 110, 10, 20, '#6b2d22').B(x, 6.8, z, 110.2, .8, 20.2, '#e0d8c6').B(x - 42, 13, z, 12, 13, 17, '#e0d8c6').B(x - 42, 18, z - 8.6, 11, 1.4, .3, '#24333a').B(x - 44, 22, z, 5, 6, 5, '#c4552d');
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) if (r() < .78) s.B(x - 26 + i * 13, 8.5 + k * 2.65, z - 6 + j * 6, 12, 2.6, 5, ['#a8482a', '#2f6f73', '#c08a2d', '#37506b', '#cfc3a5'][r() * 5 | 0]);
    }
  }
  // colline all'orizzonte
  const dome = new THREE.SphereGeometry(1, 9, 6, 0, 6.2832, 0, 1.5708), hills = new Soup(), hr = rand(5), R = dmz ? 300 : 170;
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283; if (dmz && Math.sin(a) > .45) continue; const h = 22 + hr() * 34, w = 60 + hr() * 50; hills.add(dome, Math.cos(a) * R * (1 + hr() * .3), -4, Math.sin(a) * R * (1 + hr() * .3), w, h, w, ['#6b6a57', '#75705a', '#5f6656'][i % 3], 0, hr() * 6, 0); }
  scene.add(new THREE.Mesh(hills.geo(), vmat));
  for (const s of chunks.values()) { const o = new THREE.Mesh(s.geo(), vmat); o.castShadow = o.receiveShadow = true; scene.add(o); }
  if (dmz) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700, 1, 1), new THREE.MeshStandardMaterial({ color: '#31586a', roughness: .32, metalness: .1 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, -1.6, 120 + 350); scene.add(sea);
    const quay = new THREE.Mesh(new THREE.BoxGeometry(840, 6, 1), new THREE.MeshLambertMaterial({ color: '#6d685e' })); quay.position.set(0, -3.02, 120.4); scene.add(quay);
  }
}
