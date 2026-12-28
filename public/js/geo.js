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
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
}
export const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .25 });

const S = '#23262a', M = '#3c4145', W = '#7a4f2e', T = '#a08a62', L = '#15171a', H = Math.PI / 2;
/** Armi: canna verso -z, impugnatura vicino all'origine. `muzzle` e `sight` in coordinate locali. */
export const GUNS = [
  { muzzle: -.24, sight: .072, len: .3, build: s => s.B(0, .035, -.08, .032, .036, .24, M).B(0, .008, -.07, .028, .022, .2, S).B(0, -.05, .015, .03, .11, .045, L, .2).B(0, -.012, -.045, .008, .03, .05, S).B(0, .06, -.185, .005, .012, .008, '#e8dcc0').B(-.01, .06, .03, .006, .012, .008, L).B(.01, .06, .03, .006, .012, .008, L) },
  { muzzle: -.42, sight: .1, len: .55, build: s => s.B(0, .03, -.1, .045, .06, .32, M).C(0, .03, -.33, .012, .18, S, H).B(0, -.07, .02, .032, .12, .045, L, .2).B(0, -.09, -.12, .028, .17, .042, S, -.08).B(0, .02, .17, .02, .025, .2, S).B(0, -.005, .27, .03, .1, .02, S).B(0, .068, -.08, .02, .012, .2, L).B(0, .083, -.28, .005, .03, .008, L).B(0, .083, .02, .03, .018, .012, L) },
  { muzzle: -.62, sight: .118, len: .85, build: s => s.B(0, .03, -.06, .05, .075, .32, M).B(0, .032, -.34, .046, .055, .26, T).C(0, .035, -.54, .011, .16, S, H).C(0, .035, -.6, .017, .06, L, H).B(0, -.07, .045, .034, .12, .045, L, .25).B(0, -.1, -.09, .03, .17, .06, S, -.18).B(0, .015, .2, .035, .05, .2, T).B(0, -.005, .31, .04, .12, .03, L).B(0, .075, -.1, .022, .014, .34, L).B(-.018, .1, -.07, .005, .045, .05, L).B(.018, .1, -.07, .005, .045, .05, L).B(0, .124, -.07, .04, .005, .05, L).B(0, .083, -.07, .04, .006, .05, L).B(0, .1, -.44, .005, .035, .008, L) },
  { muzzle: -.62, sight: .078, len: .9, build: s => s.B(0, .03, -.02, .045, .07, .24, S).C(0, .045, -.38, .016, .5, M, H).C(0, .012, -.34, .014, .4, S, H).C(0, .012, -.3, .027, .18, W, H).B(0, -.03, .13, .036, .06, .12, W, -.35).B(0, -.045, .27, .038, .1, .22, W, -.08).B(0, -.03, .02, .008, .03, .06, L).B(0, .068, -.61, .008, .012, .008, '#e8dcc0') },
  { muzzle: -.95, sight: .115, len: 1.2, build: s => s.B(0, .02, -.02, .05, .07, .4, '#565b45').C(0, .035, -.56, .013, .72, S, H).C(0, .035, -.92, .021, .07, L, H).B(0, -.07, .09, .034, .11, .045, L, .25).B(0, -.05, -.04, .034, .08, .09, S).B(0, .0, .28, .042, .1, .24, '#565b45').B(0, .06, .27, .036, .03, .14, L).C(0, .115, -.02, .022, .26, L, H).C(0, .115, -.17, .031, .07, L, H).C(0, .115, .12, .027, .05, L, H).B(0, .08, -.09, .018, .03, .03, S).B(0, .08, .05, .018, .03, .03, S).B(.045, .03, .05, .05, .012, .012, M) },
  { muzzle: -.72, sight: .125, len: 1, build: s => s.B(0, .03, -.06, .065, .09, .38, S).C(0, .045, -.46, .014, .44, M, H).C(0, .045, -.42, .026, .2, L, H, 0, 0, 8).B(0, -.08, .07, .036, .12, .05, L, .25).B(-.02, -.08, -.08, .12, .12, .13, '#5c6044').B(0, .01, .23, .045, .09, .22, S).B(-.03, -.03, -.56, .012, .16, .012, M, .5, 0, .3).B(.03, -.03, -.56, .012, .16, .012, M, .5, 0, -.3).B(0, .09, -.05, .03, .02, .3, L).B(0, .112, .05, .035, .025, .014, L).B(0, .1, -.6, .006, .05, .01, L) },
];
const gg = [];
export const gunGeo = id => gg[id] ??= (() => { const s = new Soup(); GUNS[id].build(s); return s.geo(); })();
