// Aspetto della nave: scafo curvo, ringhiere, tubi, lampade, porte stagne, alberi di carico, mare.
import * as THREE from 'three';
import { Soup, vmat } from './geo.js';
import { AS, weather } from './assets.js';
import { beam, hull, L2, L3, L4, L5 } from '/shared/ship.js';
import { rand } from '/shared/defs.js';

const H = Math.PI / 2, WHITE = '#d9d6c8', DARK = '#2c3436', YEL = '#c79a2e';

export function dressShip(scene, map, inst, { Quads, surf, tint, canvasTex }) {
  const chunks = new Map(), at = (x, z) => { const k = Math.floor(x / 40) + '|' + (z > 0); let s = chunks.get(k); if (!s) chunks.set(k, s = new Soup()); return s; };
  const solid = (x0, x1, y0, y1, z0, z1) => map.boxes.some(b => !b.vis && b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0 && b.z0 < z1 && b.z1 > z0);
  /** Barra fra due punti qualsiasi. */
  const v = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const rod = (s, a, b, r, col, n = 7) => { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = v.length(); e.setFromQuaternion(q.setFromUnitVectors(UP, v.divideScalar(L))); s.C((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, col, e.x, e.y, e.z, n); };
  const glow = [], glass = [];

  for (const d of map.decor) {
    const s = at(d.x ?? 0, d.z ?? 0), { x, y, z } = d;
    if (d.t === 'p') inst.prop(d.n, x, y, z, d.a, d.s, d.col && new THREE.Color(d.col).multiplyScalar(3));
    else if (d.t === 'cont') { const c = new THREE.Color(d.col).lerp(new THREE.Color('#fff'), .06).multiplyScalar(2.7); for (let i = 0; i < d.len / 6; i++) { const o = (i - (d.len / 6 - 1) / 2) * 6; inst.prop('cont', d.ax ? x : x + o, y, d.ax ? z + o : z, (d.ax ? 0 : H) + (i ? 0 : Math.PI), 1, c); } }
    else if (d.t === 'frame') {
      const { ax, fix, c, w, h, th } = d, B = (a, b, W, Hh, D, col) => ax ? s.B(fix, b, c + a, D, Hh, W, col) : s.B(c + a, b, fix, W, Hh, D, col), win = h < 1.7, col = win ? '#7d8482' : '#8c8f86', t = th + .09;
      for (const k of [-1, 1]) B(k * (w / 2 + .03), y + h / 2, .1, h + .16, t, col); B(0, y + h + .03, w + .16, .1, t, col); if (win) { B(0, y - .03, w + .16, .1, t, col); if (w > 1.5) B(0, y + h / 2, .06, h, .06, col); } else B(0, y + .012, w, .024, t, YEL);
      if (!d.leaf) continue; // porta aperta, appoggiata alla parete dove c'e' posto
      let done = false;
      for (const k of [1, -1]) for (const f of [1, -1]) {
        if (done) continue; const a = c + k * (w / 2 + .68), o = fix + f * (th / 2 + .2), n = .58, V = ax ? [o - .09, o + .16, y + .3, y + 2, a - n, a + n] : [a - n, a + n, y + .3, y + 2, o - .09, o + .16];
        const wl = map.boxes.some(b => !b.vis && b.mat === 'plate' && (ax ? Math.abs((b.x0 + b.x1) / 2 - fix) < .05 && b.z0 < a - n + .06 && b.z1 > a + n - .06 : Math.abs((b.z0 + b.z1) / 2 - fix) < .05 && b.x0 < a - n + .06 && b.x1 > a + n - .06) && b.y0 < y + .1 && b.y1 > y + 2);
        if (!wl || solid(...V)) continue; done = true; inst.prop('wdoor', ax ? o : a, y + .06, ax ? a : o, ax ? (f > 0 ? 0 : Math.PI) : f > 0 ? -H : H);
      }
    } else if (d.t === 'rail') {
      const ax = d.x0 === d.x1, L = ax ? d.z1 - d.z0 : d.x1 - d.x0, n = Math.max(1, Math.round(Math.abs(L) / 1.4)), out = y >= L2, c = out ? WHITE : YEL;
      for (let i = 0; i <= n; i++) { const o = L * i / n; s.C(ax ? d.x0 : d.x0 + o, y + .5, ax ? d.z0 + o : d.z0, .022, 1, c, 0, 0, 0, 6); }
      for (const [h, r] of [[1.0, .027], [.68, .016], [.36, .016]]) s.C(x, y + h, z, r, Math.abs(L), c, ax ? H : 0, 0, ax ? 0 : H, 6);
      if (!out) s.B(x, y + .05, z, ax ? .02 : Math.abs(L), .1, ax ? Math.abs(L) : .02, c);
    } else if (d.t === 'stringer') {
      const { ax, a0, b0, up, w } = d, lo = up > 0 ? a0 : a0 + 4, hi = up > 0 ? a0 + 4 : a0, P = (a, h, b) => ax ? [b, y + h, a] : [a, y + h, b];
      for (const b of [b0 + .03, b0 + w - .03]) { for (let i = 0; i < 10; i++) { const a = lo + (hi - lo) * (i + .5) / 10; ax ? s.B(b, y + (i + 1) * .3 - .12, a, .05, .3, .44, '#7c7f78') : s.B(a, y + (i + 1) * .3 - .12, b, .44, .3, .05, '#7c7f78'); } }
      for (const b of [b0 + .05, b0 + w - .05]) if (!solid(...(ax ? [b - .3, b + .3, y + 1.4, y + 1.6, a0 + 1.8, a0 + 2.2] : [a0 + 1.8, a0 + 2.2, y + 1.4, y + 1.6, b - .3, b + .3]))) { rod(s, P(lo, 1.0, b), P(hi, 3.9, b), .022, YEL); for (const k of [.08, .5, .92]) { const a = lo + (hi - lo) * k; rod(s, P(a, 3 * k, b), P(a, 3 * k + .95, b), .016, YEL); } }
    } else if (d.t === 'tubo') { rod(s, d.a, d.b, d.r, d.col, 10); const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1], d.b[2] - d.a[2]), n = Math.floor(L / 3); for (let i = 1; i < n; i++) { const k = i / n, p = d.a.map((c, j) => c + (d.b[j] - c) * k), o = d.a.map((c, j) => (d.b[j] - c) / L * .03); rod(s, p.map((c, j) => c - o[j]), p.map((c, j) => c + o[j]), d.r * 1.5, d.col, 10); } }
    else if (d.t === 'lampada') { const w = Math.abs(z) > 6; inst.prop('blamp', w ? x : x - .125, y - .085, w ? z - .125 : z, w ? 0 : H, 1.35, null, [H, 0]); glow.push([x, y - .09, z, d.c]); }
    else if (d.t === 'oblo') { const o = Math.sign(z); inst.prop('port', x, y - .26, z, o * H, 1.15); glass.push([x, y + .04, z + o * .03, o]); inst.prop('port', x, y - .26, o * 11.02, o * -H, 1.15); }
    else if (d.t === 'shop') s.B(x, y + .95, z, 1.3, 1.9, .9, '#8f3a22').B(x, y + 1.35, z + .46, .94, .62, .03, '#1d2422').B(x, y + 1.35, z + .475, .86, .54, .01, '#7fb8a4').B(x, y + .7, z + .46, .9, .26, .05, '#1c1c1c').B(x, y + 1.96, z, 1.36, .1, .96, '#2b2b2b').B(x, y + .06, z, 1.36, .12, .96, '#2b2b2b').B(x + .52, y + 1.1, z + .46, .12, .3, .04, '#c9c2ae').B(x, y + 1.35, z - .46, .9, .6, .04, '#2b2f2c');
    else if (d.t === 'bitta') { s.B(x, y + .04, z, 1, .08, .4, '#3c4142'); for (const k of [-.28, .28]) s.C(x + k, y + .28, z, .11, .44, DARK, 0, 0, 0, 14).C(x + k, y + .5, z, .15, .06, DARK, 0, 0, 0, 14); }
    else if (d.t === 'argano') { for (const k of [-.62, .62]) s.B(x, y + .6, z + k, 1.1, 1.2, .12, '#57615c'); s.C(x, y + .7, z, .34, 1.1, '#6d4a34', H, 0, 0, 18).C(x, y + .7, z - .4, .5, .06, '#57615c', H, 0, 0, 20).C(x, y + .7, z + .4, .5, .06, '#57615c', H, 0, 0, 20).B(x - .55, y + .35, z, .5, .6, .7, '#4d5653'); for (let i = 0; i < 14; i++) s.B(x + .5 + i * .3, y + .75 - Math.min(.66, i * .13), z, .22, .06, .14, '#4a3a30', i % 2 ? H : 0); }
    else if (d.t === 'bigo') { const k = Math.sign(z), a = [x + 7.6, y + 13.4, z]; rod(s, [x + .3, y + 2.2, z], a, .16, YEL, 10); rod(s, [x, y + 11, z], a, .03, DARK); rod(s, [x, y + 11, z], [x + 5, y + 8.7, z], .02, DARK); rod(s, a, [a[0], y + 6.5, z], .02, DARK); s.B(a[0], y + 6.4, z, .18, .4, .12, '#8a4433').B(x, y + 1.3, z + k * .55, .9, .8, .3, '#57615c'); for (let i = 0; i < 26; i++) s.B(x - .5, y + .5 + i * .4, z, .03, .03, .4, DARK); for (const e of [-.2, .2]) s.B(x - .5, y + 5.4, z + e, .03, 10.6, .03, DARK); }
    else if (d.t === 'fumaiolo') { s.C(x, y + 3.6, z, 1.55, 7.2, '#8a4433', 0, 0, 0, 24).C(x, y + 5.6, z, 1.58, 1.1, WHITE, 0, 0, 0, 24).C(x, y + 7.3, z, 1.62, .5, DARK, 0, 0, 0, 24); for (const [a, b] of [[-.5, .4], [.5, .3], [0, -.6]]) s.C(x + a, y + 7.8, z + b, .28, 1.2, '#1c1c1c', 0, 0, 0, 12); s.B(x, y + .25, z, 3.6, .5, 2.6, WHITE); }
    else if (d.t === 'antenna') { s.C(x, y + 2.6, z, .12, 5.2, WHITE, 0, 0, 0, 10).B(x, y + 3.4, z, .12, .12, 3.4, WHITE).B(x, y + 5.3, z, .24, .3, 2.6, '#c6c1b4').C(x + 1.5, y + 1, z + 2, .5, 1, WHITE, 0, 0, 0, 16).C(x, y + 6.6, z, .02, 2.6, DARK); for (const k of [-1.6, 1.6]) { s.C(x, y + 4.6, z + k, .015, 2.4, DARK); rod(s, [x, y + 5, z], [x + 3, y, z + k * 2], .012, DARK); } }
  }

  // ---- scafo: due fianchi curvi, specchio di poppa, parapetto
  const top = x => x >= 34 ? L3 + 1.12 : L2 + 1.12, dk = x => x >= 34 ? L3 : L2, X = []; for (let x = -56; x < 34; x += 3) X.push(x); X.push(33.99, 34); for (let x = 35; x <= 56; x += .75) X.push(x); X.push(56);
  const Y = [-3, 0, 1.15, 1.35, 3, 5, 7, 1e3], qd = new Quads('plate'), C = c => tint('plate', c), HC = '#2f4350', red = C('#7c3426'), wl = C(WHITE), hc = C(HC), inn = C('#b9b8a8'), dc = C('#5d6f62'), rim = C('#8a8d86');
  const P = (x, i, s) => { const y = Y[i] > 99 ? top(x) : Y[i], sh = Math.max(0, x - 34) / 22, w = x > 34 ? hull(x, y) : beam(x); return [x + sh * sh * Math.max(0, y - 6) * .28, y, s * w]; };
  const tri = (a, b, c, d, k, flip) => { const u = new THREE.Vector3(...b).sub(v.set(...a)), w = new THREE.Vector3(...d).sub(v.set(...a)); let n = u.cross(w); if (n.lengthSq() < 1e-9) n = new THREE.Vector3(...c).sub(v.set(...b)).cross(new THREE.Vector3(...d).sub(v.set(...b))); n.normalize(); const uv = p => [p[0] + p[2] * .3, p[1]]; flip ? qd.quad(b, a, d, c, n.negate().toArray(), [uv(b), uv(a), uv(d), uv(c)], k, k) : qd.quad(a, b, c, d, n.toArray(), [uv(a), uv(b), uv(c), uv(d)], k, k); };
  for (const s of [-1, 1]) for (let j = 0; j + 1 < X.length; j++) {
    const a = X[j], b = X[j + 1]; if (b - a < .1 && b > a) continue; if (a === b) continue;
    for (let i = 0; i < 7; i++) tri(P(a, i, s), P(b, i, s), P(b, i + 1, s), P(a, i + 1, s), i < 2 ? red : i === 2 ? wl : hc, s < 0);
    const p0 = P(a, 7, s), p1 = P(b, 7, s), y = dk(a), k = .14, i0 = [p0[0], y, p0[2] - s * k], i1 = [p1[0], y, p1[2] - s * k], t0 = [p0[0], p0[1], p0[2] - s * k], t1 = [p1[0], p1[1], p1[2] - s * k];
    if (a < -50 || a >= 34) { const f = b >= 56 ? 0 : 1; tri([p0[0], y - .012, 0], [p0[0], y - .012, p0[2]], [p1[0], y - .012, p1[2] * f], [p1[0], y - .012, 0], dc, s < 0); }
    tri(i1, i0, t0, t1, inn, s < 0); tri(p0, p1, t1, t0, rim, s < 0);
  }
  { const w = beam(-56); for (let i = 0; i < 7; i++) { const y0 = Y[i], y1 = i === 6 ? top(-56) : Y[i + 1], k = i < 2 ? red : i === 2 ? wl : hc; qd.quad([-56, y0, -w], [-56, y0, w], [-56, y1, w], [-56, y1, -w], [-1, 0, 0], [[-w, y0], [w, y0], [w, y1], [-w, y1]], k, k); } const t = top(-56); qd.quad([-55.86, L2, w], [-55.86, L2, -w], [-55.86, t, -w], [-55.86, t, w], [1, 0, 0], [[w, L2], [-w, L2], [-w, t], [w, t]], inn, inn); qd.quad([-56, t, w], [-55.86, t, w], [-55.86, t, -w], [-56, t, -w], [0, 1, 0], [[0, 0], [.1, 0], [.1, w], [0, w]], rim, rim); }
  const hm = qd.mesh(surf('plate')); scene.add(hm);
  const S = at(0, 1); for (let x = -54; x < 34; x += 2) for (const s of [-1, 1]) S.B(x, L2 + .5, s * (beam(x) - .22), .05, 1, .16, '#a9a99b'); S.C(48, 5.2, 0, .001, .001, DARK);
  for (const s of [-1, 1]) { const w = hull(47, 8); at(47, s).B(47.4, 7.4, s * (w - .05), .5, 1.6, .5, DARK).B(47.2, 6.5, s * (w + .1), 1.5, .26, .3, DARK); }

  // ---- nome
  const name = (txt, w) => { const t = canvasTex(1024, 160, (g, W, h) => { g.clearRect(0, 0, W, h); g.fillStyle = '#e6e1d0'; g.font = '700 120px "Saira Condensed",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, h / 2, W - 40); }); return new THREE.Mesh(new THREE.PlaneGeometry(w, w * .156), weather(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 'plain')); };
  { const o = name('AURELIA  ·  PORTO CENERE', 9); o.position.set(-56.03, 6.4, 0); o.rotation.y = -H; scene.add(o); for (const s of [-1, 1]) { const o = name('AURELIA', 7), a = 41.5, w0 = hull(a - 3, 9.4), w1 = hull(a + 3, 9.4); o.position.set(a, 9.4, s * (Math.max(hull(a, 9.4), (w0 + w1) / 2) + .1)); o.rotation.y = (s > 0 ? 0 : Math.PI) + s * Math.atan2(w0 - w1, 6); scene.add(o); } }

  for (const s of chunks.values()) if (s.p.length) { const o = new THREE.Mesh(s.geo(), vmat); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); }
  // ombra di contatto sotto casse, macchinari e arredi
  { const t = canvasTex(128, 128, (g, W) => { g.clearRect(0, 0, W, W); g.filter = 'blur(9px)'; g.fillStyle = 'rgba(8,8,8,.85)'; g.fillRect(22, 22, W - 44, W - 44); }), l = map.boxes.filter(b => !b.vis && !b.hull && !b.thin && !b.step && (!b.mat || b.mat === 'crate' || b.mat === 'cont' || b.y1 - b.y0 < 1) && b.y1 - b.y0 > .4 && Math.min(b.x1 - b.x0, b.z1 - b.z0) > .25 && b.x1 - b.x0 < 7 && b.z1 - b.z0 < 7 && [2, 5, 8, 11, 14, 9.2].some(y => Math.abs(y - b.y0) < .01)), M = new THREE.Matrix4();
    const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-H), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), l.length);
    l.forEach((b, i) => o.setMatrixAt(i, M.makeScale(b.x1 - b.x0 + .16, 1, b.z1 - b.z0 + .16).setPosition((b.x0 + b.x1) / 2, b.y0 + .008, (b.z0 + b.z1) / 2))); o.computeBoundingSphere(); o.renderOrder = 1; scene.add(o); }
  // vetri accesi delle lampade e degli oblo'
  const M = new THREE.Matrix4(), I = (geo, list, col, f) => { const o = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#fff' }), list.length); list.forEach((l, i) => { o.setMatrixAt(i, f(l)); o.setColorAt(i, col(l)); }); o.computeBoundingSphere(); scene.add(o); };
  I(new THREE.SphereGeometry(1, 10, 6), glow, l => new THREE.Color(...l[3]).multiplyScalar(2.6), l => M.makeScale(Math.abs(l[2]) > 6 ? .18 : .09, .05, Math.abs(l[2]) > 6 ? .09 : .18).setPosition(l[0], l[1], l[2]));
  I(new THREE.CircleGeometry(.24, 18), glass, () => new THREE.Color(1.1, 1.05, 1.0), l => M.makeRotationY(l[3] > 0 ? Math.PI : 0).setPosition(l[0], l[1], l[2]));
}

/** Mare aperto con la scia di schiuma lungo lo scafo. Ritorna la trama delle onde da far scorrere. */
export function wake(scene, waves) {
  const w = waves.clone(); w.needsUpdate = true; w.repeat.set(110, 110);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#14303a', roughness: .17, metalness: .15, normalMap: w, normalScale: new THREE.Vector2(.6, .6) })); sea.rotation.x = -H; scene.add(sea);
  const r = rand(3), W = 512, c = document.createElement('canvas'); c.width = W; c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 900; i++) { const y = Math.pow(r(), 2.2) * 60, a = .5 * (1 - y / 64) * r(); g.fillStyle = `rgba(226,232,228,${a})`; g.beginPath(); g.ellipse(r() * W, y, 3 + r() * 14, 1 + r() * 2.5, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; const p = [], u = [], ix = [];
  for (const s of [-1, 1]) for (let x = -62, i = 0; x <= 56; x += 2, i++) { const b = p.length / 3, h = x < -56 ? hull(-56, 0) : hull(x, 0); p.push(x, .03, s * h, x, .03, s * (h + 2.6 + Math.max(0, -x - 20) * .05)); u.push(x / 26, 1, x / 26, 0); if (i) s > 0 ? ix.push(b - 2, b - 1, b, b, b - 1, b + 1) : ix.push(b - 2, b, b - 1, b, b + 1, b - 1); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); G.setIndex(ix);
  const f = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: '#b9b0a6', side: THREE.DoubleSide })); f.renderOrder = 2; scene.add(f); return w;
}
