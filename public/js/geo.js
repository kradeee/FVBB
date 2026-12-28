// Piccoli strumenti per costruire mesh unendo primitive colorate per vertice.
import * as THREE from 'three';

const cBox = new THREE.BoxGeometry(1, 1, 1), cache = {};
const cyl = n => cache[n] ??= new THREE.CylinderGeometry(1, 1, 1, n);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

/** Accumulatore: B(x,y,z, w,h,d, colore, rotazione) aggiunge un blocco, C un cilindro. */
export class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(g, x, y, z, sx, sy, sz, col, rx = 0, ry = 0, rz = 0) {
    const base = this.p.length / 3, pos = g.attributes.position, nor = g.attributes.normal, v = new THREE.Vector3(), k = new THREE.Color(col);
    m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    const nm = new THREE.Matrix3().getNormalMatrix(m4);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m4); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(k.r, k.g, k.b);
    }
    if (g.index) for (const i of g.index.array) this.i.push(base + i); else for (let i = 0; i < pos.count; i++) this.i.push(base + i);
    return this;
  }
  B(x, y, z, w, h, d, col, rx, ry, rz) { return this.add(cBox, x, y, z, w, h, d, col, rx, ry, rz); }
  C(x, y, z, r, len, col, rx, ry, rz, n = 10) { return this.add(cyl(n), x, y, z, r, len, r, col, rx, ry, rz); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const { p, n } = this, uv = new Float32Array(p.length / 3 * 2); // UV per proiezione sull'asse dominante
    for (let i = 0, k = 0; i < p.length; i += 3, k += 2) { const x = Math.abs(n[i]), y = Math.abs(n[i + 1]), z = Math.abs(n[i + 2]); uv[k] = (x > y && x > z ? p[i + 2] : p[i]) / 2; uv[k + 1] = (y >= x && y >= z ? p[i + 2] : p[i + 1]) / 2; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
}
export const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 });

/** Armi: canna verso -z, impugnatura nell'origine. `pos` sposta il modello, `fore` e' il palmo sinistro. */
export const GUNS = [
  { mesh: 'pistol', pos: [0, -.048, -.055], rot: Math.PI / 2, muzzle: -.17, my: .065, sight: .085, fore: [-.03, -.03, .0] },
  { mesh: 'm4', pos: [0, .118, .215], muzzle: -.585, my: .058, sight: .108, fore: [0, .012, -.31] },
  { mesh: 'akm', pos: [0, .105, .265], muzzle: -.615, my: .062, sight: .108, fore: [0, .022, -.32] },
  { mesh: 'shot', pos: [0, .085, .3], muzzle: -.7, my: .065, sight: .09, fore: [0, .015, -.33] },
  { mesh: 'ksr', pos: [0, .2, .375], muzzle: -.905, my: .07, sight: .17, fore: [0, .0, -.36] },
  { mesh: 'rpk', pos: [0, .105, .265], muzzle: -.78, my: .062, sight: .108, fore: [0, .022, -.34] },
];
