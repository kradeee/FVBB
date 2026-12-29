// Carica modelli e texture e prepara i materiali condivisi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { vmat } from './geo.js';

export const AS = { tex: {}, props: {}, loot: {}, guns: {}, trunk: null, clumps: null, chars: {}, sky: null, leaf: null };
const CHARS = ['swat', 'fsb', 'army', 'cro', 'cult'], BASE = '/assets/', VER = '?v=4', // da aumentare quando cambiano i file: il browser li tiene in cache un giorno
   KINDS = ['wall', 'slab', 'asphalt', 'dirt', 'grass', 'gravel', 'plaster', 'brick', 'cont', 'metal', 'wood', 'floor', 'paint', 'roof'];

export const SKY = { t: { value: null }, s: { value: 1 }, time: { value: 0 }, lite: { value: 0 } };
// Rumore e sporco in coordinate mondo: rompono la ripetizione delle texture.
const NOISE = `
uniform sampler2D skT;uniform float skS;uniform float lite;
float skyVis(vec3 p,vec3 n){vec4 q=texture2D(skT,p.xz/skS+.5);return 1.-.6*q.r*smoothstep(-.1,.35,q.g*31.875+.1-p.y+n.y*.02);}
varying vec3 vWp;varying vec3 vWn;
float hsh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
`;
/** kind: 'wall' (sporco alla base), 'ground' (due texture mescolate), 'plain'. */
export function weather(m, kind, second) {
  m.onBeforeCompile = s => {
    s.uniforms.skT = SKY.t; s.uniforms.skS = SKY.s; s.uniforms.time = SKY.time; s.uniforms.lite = SKY.lite;
    if (second) s.uniforms.map2 = { value: second };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying vec3 vWn;uniform float time;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + (kind === 'leaf' ? `
        #ifdef USE_INSTANCING
        {vec3 b=instanceMatrix[3].xyz;float ph=b.x*.4+b.z*.3+position.y*.35+position.x*.2;transformed.x+=sin(time*1.5+ph)*.035*uv.y*min(position.y+.3,2.5);transformed.z+=cos(time*1.15+ph*1.3)*.03*uv.y*min(position.y+.3,2.5);}
        #endif` : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;
        #endif
        vWp=(modelMatrix*wq).xyz;vWn=mat3(modelMatrix)*wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE + (second ? 'uniform sampler2D map2;' : ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (second ? `
        float g1=vns(vWp.xz*.09)*.55+vns(vWp.xz*.31+7.)*.3+vns(vWp.xz*1.3)*.15;
        diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map2,vWp.xz*.23).rgb*diffuse*vec3(1.05,.98,.9),smoothstep(.42,.6,g1));` : '') + (kind === 'plaster' ? `
        {float pw=vns(vec2(vWp.x+vWp.z,vWp.y)*.33+floor(vWp.xz*.04).x*7.)*.65+vns(vec2(vWp.x-vWp.z,vWp.y)*1.1)*.35;pw=max(pw,smoothstep(1.2,.1,vWp.y)*.62);diffuseColor.rgb=mix(vec3(.36,.335,.295)*(.9+.2*vns(vec2(vWp.x+vWp.z,vWp.y)*3.)),diffuseColor.rgb,smoothstep(.55,.66,pw));}` : '') + `
        ${['prop', 'leaf'].includes(kind) ? 'float mc=.52;' : ''}${['prop', 'leaf'].includes(kind) ? '//' : ''}float mc=.52;if(lite<.5)mc=vns(vWp.xz*.13+vWp.y*.11)*.6+vns(vWp.xz*.7+vWp.y*.5)*.4;diffuseColor.rgb*=.74+.5*mc;` + (['wall', 'plaster'].includes(kind) ? `
        if(lite<.5&&abs(vWn.y)<.5){float st=vns(vec2((vWp.x+vWp.z)*2.6,vWp.y*.22));diffuseColor.rgb*=1.-.3*smoothstep(.55,.9,st);
        float lo=smoothstep(1.1,.0,vWp.y+vns(vec2((vWp.x+vWp.z)*1.7,3.))*.6-.25);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.47,.4),lo);}` : ''))
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + (kind === 'leaf' ? '\nnormal=normalize(vNormal);' : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (kind === 'wet' ? `
        float pud=smoothstep(.6,.74,vns(vWp.xz*.17+3.1)*.72+vns(vWp.xz*.9)*.28)*step(.98,skyVis(vWp,vWn));roughnessFactor=mix(roughnessFactor,.07,pud);diffuseColor.rgb*=1.-.45*pud;` : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (kind === 'wet' ? '\nnormal=normalize(mix(normal,nonPerturbedNormal,pud*.92));' : ''))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {float sv=skyVis(vWp,vWn);reflectedLight.indirectDiffuse*=sv;reflectedLight.indirectSpecular*=sv;}`);
  };
  m.customProgramCacheKey = () => kind + !!second; return m;
}

const cache = {};
/** Materiale di una superficie; il colore vertice arriva gia' normalizzato (vedi tint). */
export function surf(k, over = 0) {
  return cache[k + over] ??= (() => {
    const t = AS.tex[k], m = new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, metalnessMap: ['cont', 'metal'].includes(k) ? null : t.r, metalness: k === 'cont' || k === 'metal' ? .25 : 1, vertexColors: true });
    if (k === 'cont') m.roughness = .85; if (k === 'plaster' || k === 'wall') m.normalScale.setScalar(1.3);
    if (over) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -over * 2, polygonOffsetUnits: -over * 4 });
    return weather(m, k === 'plaster' ? 'plaster' : ['wall', 'brick', 'cont', 'metal'].includes(k) ? 'wall' : ['asphalt', 'slab'].includes(k) && over ? 'wet' : 'plain');
  })();
}
export const meters = k => AS.tex[k].m;
// quanto la tinta chiesta dalla mappa vince sul colore naturale, e luminosita' naturale
const NAT = { wall: [.8, .3], slab: [.5, .15], asphalt: [.3, .085], dirt: [.3, .2], grass: [.2, .13], gravel: [.3, .2], plaster: [.85, .4], brick: [.35, .2], cont: [1, .2], metal: [1, .2], wood: [.7, .18], floor: [.45, .22], paint: [1, .2], roof: [.4, .12] };
export function tint(k, col) {
  const c = new THREE.Color(col), a = AS.tex[k].avg, [t, l] = NAT[k], f = l / .32;
  return ['r', 'g', 'b'].map((q, i) => (a[i] * f * (1 - t) + c[q] * t) / a[i]);
}

function split(gltf) {
  const out = {}; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; let n = o; while (n.parent && n.parent !== gltf.scene) n = n.parent;
    const m = o.material; if (m.map) m.map.anisotropy = 4; if (m.transparent || m.alphaTest) { m.transparent = false; m.alphaTest = .5; m.side = THREE.DoubleSide; }
    (out[n.name] ??= []).push({ geo: o.geometry, mat: m, mx: o.matrixWorld.clone() });
  });
  return out;
}

export async function loadAll(progress) {
  let done = 0, total = 0;
  const job = (w, p) => { total += w; return p.then(v => { done += w; progress(done / total); return v; }); };
  const get = async (u, k) => { const r = await fetch(BASE + u + VER); if (!r.ok) throw new Error(u); return r[k](); };
  const tl = new THREE.TextureLoader(), tx = (u, srgb) => tl.loadAsync(BASE + 'tex/' + u + '.webp' + VER).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glb = u => gl.loadAsync(BASE + u + '.glb' + VER).then(split);
  const ctx = async (n, k) => { const t = await tl.loadAsync(BASE + `chars/${n}_${k}.webp` + VER); t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (k === 'd') t.colorSpace = THREE.SRGBColorSpace; return t; };
  const loadChar = async n => {
    const [b, d, nm, r] = await Promise.all([get(`chars/${n}.bin`, 'arrayBuffer'), ctx(n, 'd'), ctx(n, 'n'), ctx(n, 'r')]);
    AS.chars[n] = { ...readChar(b), mat: weather(new THREE.MeshStandardMaterial({ map: d, normalMap: nm, roughnessMap: r, metalnessMap: r, metalness: 1, roughness: 1 }), 'prop') };
  };
  const man = get('tex/tex.json', 'json');
  await Promise.all([
    ...KINDS.flatMap(k => { const t = AS.tex[k] = {}; return ['d', 'n', 'r'].map(c => job(1, tx(k + '_' + c, c === 'd').then(q => { t[c] = q; }))); }),
    man.then(m => { for (const k of KINDS) { AS.tex[k].m = m[k][0]; AS.tex[k].avg = m[k].slice(1); } }),
    job(16, glb('props').then(p => { Object.assign(AS.props, p); })), job(21, glb('city').then(p => { Object.assign(AS.props, p); })), job(4, gl.loadAsync(BASE + 'ghost.glb' + VER).then(g => { g.scene.updateMatrixWorld(true); AS.ghost = []; g.scene.traverse(o => { if (o.isMesh) AS.ghost.push(o); }); })), job(1, glb('loot').then(p => { AS.loot = p; })), job(5, glb('guns').then(p => { AS.guns = p; })), job(1, glb('trunk').then(p => { AS.trunk = p.trunk; })),
    job(1, tx('leaf', true).then(t => { AS.leaf = t; })), job(3, tx('sky').then(t => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; AS.sky = t; })),
    get('clumps.json', 'json').then(c => { AS.clumps = c; }), get('arms.bin', 'arrayBuffer').then(b => { AS.armMorph = b; }), ...CHARS.map(n => job(3, loadChar(n))),
  ]);
  const p = AS.tex.paint; Object.assign(vmat, { map: p.d, normalMap: p.n, roughness: .62, metalness: .1 }); vmat.color.setRGB(...p.avg.map(a => 1 / a)); vmat.normalScale.setScalar(.6); weather(vmat, 'plain'); vmat.needsUpdate = true;
}

/** Personaggio: intestazione JSON, vertici quantizzati e quattro liste di indici (tre livelli di dettaglio e le braccia). */
function readChar(buf) {
  const len = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), n = h.n; let o = 4 + len;
  const rd = (T, c) => { const a = new T(buf, o, c); o += a.byteLength; return a; }, at = (T, k, norm) => new THREE.BufferAttribute(rd(T, n * k), k, norm);
  const attr = { position: at(Float32Array, 3), normal: at(Int8Array, 4, true), uv: at(Uint16Array, 2, true), skinWeight: at(Uint8Array, 4, true), skinIndex: at(Uint8Array, 4) };
  const lods = h.lods.map(c => { const g = new THREE.BufferGeometry(); for (const k in attr) g.setAttribute(k, attr[k]); g.setIndex(new THREE.BufferAttribute(rd(Uint16Array, c), 1)); return g; });
  return { ...h, lods: lods.slice(0, 3), arms: lods[3] };
}
