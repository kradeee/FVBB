// Griglia di navigazione con A*: un solo livello, con la quota del suolo di ogni cella.
export class Nav {
  constructor(world) {
    const { hx, hz } = world;
    this.hx = hx; this.hz = hz; this.w = hx * 2; this.h = hz * 2;
    const n = this.w * this.h;
    this.ok = new Uint8Array(n); this.y = new Float32Array(n); this.world = world;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = i - hx + .5, z = j - hz + .5;
      const y = this.y[j * this.w + i] = world.gy(x, z); let free = world.raised && !y ? 0 : 1;
      world.each(x - .4, y + .43, z - .4, x + .4, y + 1.85, z + .4, () => { free = 0; });
      this.ok[j * this.w + i] = free;
    }
    // tiene solo la componente connessa piu' grande
    const comp = new Int32Array(n), size = [0]; let best = 0;
    for (let s = 0; s < n; s++) {
      if (!this.ok[s] || comp[s]) continue;
      const id = size.length, st = [s]; size.push(0); comp[s] = id;
      while (st.length) {
        const c = st.pop(), x = c % this.w; size[id]++;
        for (const d of [x > 0 ? -1 : 0, x < this.w - 1 ? 1 : 0, -this.w, this.w]) {
          const q = c + d; if (d && q >= 0 && q < n && this.ok[q] && !comp[q] && this.link(c, q)) { comp[q] = id; st.push(q); }
        }
      }
      if (size[id] > (size[best] || 0)) best = id;
    }
    for (let i = 0; i < n; i++) if (comp[i] !== best) this.ok[i] = 0;
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.gen = 0;
  }
  /** Si passa a piedi fra due celle vicine: nessun gradino piu' alto del passo. */
  link(a, b) {
    if (!this.world.raised) return true; const k = (this.lk ??= new Map()), id = Math.min(a, b) * 65536 + Math.max(a, b); let v = k.get(id); if (v !== undefined) return v;
    const [x, z] = this.pos(a), [u, w] = this.pos(b); let p = this.y[a]; v = true;
    for (let i = 1; i <= 8 && v; i++) { const y = i < 8 ? this.world.gy(x + (u - x) * i / 8, z + (w - z) * i / 8) : this.y[b]; if (!y || Math.abs(y - p) > .42) v = false; p = y; }
    k.set(id, v); return v;
  }
  idx(x, z) {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor(x + this.hx))), j = Math.max(0, Math.min(this.h - 1, Math.floor(z + this.hz)));
    return j * this.w + i;
  }
  pos(c) { return [c % this.w - this.hx + .5, Math.floor(c / this.w) - this.hz + .5, this.y[c]]; }
  walkable(x, z) { return !!this.ok[this.idx(x, z)]; }
  /** Cella percorribile piu' vicina. */
  snap(x, z) {
    const c = this.idx(x, z); if (this.ok[c]) return c;
    const ci = c % this.w, cj = Math.floor(c / this.w);
    for (let r = 1; r < 40; r++) {
      let best = -1, bd = 1e9;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = ci + i, b = cj + j;
        if (a < 0 || b < 0 || a >= this.w || b >= this.h || !this.ok[b * this.w + a]) continue;
        const d = i * i + j * j; if (d < bd) { bd = d; best = b * this.w + a; }
      }
      if (best >= 0) return best;
    }
    return c;
  }
  near(x, z, r, y, rnd = Math.random) {
    for (let k = 0; k < 12; k++) {
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      if (this.walkable(px, pz)) return this.pos(this.idx(px, pz));
    }
    return this.pos(this.snap(x, z));
  }
  /** Percorso come lista di [x,z]; null se troppo lontano. */
  path(x0, z0, x1, z1, y0, y1, max = 14000) {
    const s = this.snap(x0, z0), e = this.snap(x1, z1), W = this.w, gen = ++this.gen;
    if (s === e) return [this.pos(e)];
    const ei = e % W, ej = Math.floor(e / W), heap = [], { g, from, stamp, ok } = this;
    const push = (f, c) => {
      let i = heap.length; heap.push([f, c]);
      while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; }
      heap[i] = [f, c];
    };
    const pop = () => {
      const top = heap[0], l = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= l[0]) break; heap[i] = heap[k]; i = k; }
        heap[i] = l;
      }
      return top;
    };
    const H = c => { const a = Math.abs(c % W - ei), b = Math.abs(Math.floor(c / W) - ej); return Math.max(a, b) + .414 * Math.min(a, b); };
    g[s] = 0; stamp[s] = gen; from[s] = -1; push(H(s), s);
    while (heap.length && max--) {
      const [f, c] = pop();
      if (c === e) {
        const out = []; for (let q = c; q !== -1; q = from[q]) out.push(this.pos(q));
        return out.reverse();
      }
      if (f > g[c] + H(c) + .01) continue;
      const x = c % W, y = Math.floor(c / W);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue;
        const n = ny * W + nx; if (!ok[n]) continue;
        if (dx && dy && (!ok[y * W + nx] || !ok[ny * W + x]) || !this.link(c, n)) continue;
        const ng = g[c] + (dx && dy ? 1.414 : 1);
        if (stamp[n] !== gen || ng < g[n] - .001) { stamp[n] = gen; g[n] = ng; from[n] = c; push(ng + H(n), n); }
      }
    }
    return null;
  }
}

/** Navigazione su piu' ponti: ogni cella ha un nodo per ciascun piano calpestabile. Le posizioni sono [x, z, y]. */
export class DeckNav {
  constructor(world) {
    this.world = world; const { hx, hz } = world; this.hx = hx; this.hz = hz; this.w = hx * 2; this.h = hz * 2;
    const N = this.nodes = [], at = this.at = Array.from({ length: this.w * this.h }, () => []), min = world.levels[0] - .1;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = i - hx + .5, z = j - hz + .5, tops = new Set();
      world.each(x - .05, min, z - .05, x + .05, 40, z + .05, b => { if (b.y1 >= min) tops.add(b.y1); });
      for (const y of [...tops].sort((a, b) => a - b)) {
        let ok = true; world.each(x - .4, y + .43, z - .4, x + .4, y + 1.82, z + .4, () => { ok = false; }); if (!ok || !world.free(x, y + .32, z, 1.45, .1)) continue;
        at[j * this.w + i].push(N.length); N.push({ x, z, y, i, j, l: [] });
      }
    }
    for (const a of N) for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const i = a.i + di, j = a.j + dj; if (i >= this.w || j < 0 || j >= this.h) continue;
      for (const n of at[j * this.w + i]) { const b = N[n]; if (this.link(a, b, di && dj)) { const c = di && dj ? 1.414 : 1; a.l.push([n, c]); b.l.push([at[a.j * this.w + a.i].find(k => N[k] === a), c]); } }
    }
    // solo la componente connessa piu' grande
    const comp = new Int32Array(N.length), size = [0]; let best = 0;
    for (let s = 0; s < N.length; s++) { if (comp[s]) continue; const id = size.length, st = [s]; size.push(0); comp[s] = id; while (st.length) { const c = st.pop(); size[id]++; for (const [q] of N[c].l) if (!comp[q]) { comp[q] = id; st.push(q); } } if (size[id] > size[best]) best = id; }
    this.ok = comp.map(c => +(c === best)); this.size = size[best];
    this.g = new Float32Array(N.length); this.from = new Int32Array(N.length); this.stamp = new Uint32Array(N.length); this.gen = 0;
  }
  link(a, b, diag) {
    if (Math.abs(a.y - b.y) > (diag ? .35 : 1)) return false; const w = this.world; let p = a.y;
    for (let i = 1; i <= 8; i++) { const x = a.x + (b.x - a.x) * i / 8, z = a.z + (b.z - a.z) * i / 8, y = w.floor(x, p + .4, z, .06, 1); if (!y || Math.abs(y - p) > .42) return false; p = y; if (i < 8 && !w.free(x, y + .43, z, 1.35, .33)) return false; }
    if (diag) for (const [x, z] of [[a.x, b.z], [b.x, a.z]]) if (!w.free(x, Math.max(a.y, b.y) + .43, z, 1.35, .33)) return false;
    return Math.abs(p - b.y) < .1;
  }
  cell(x, z) { return [Math.max(0, Math.min(this.w - 1, Math.floor(x + this.hx))), Math.max(0, Math.min(this.h - 1, Math.floor(z + this.hz)))]; }
  pos(n) { const q = this.nodes[n]; return [q.x, q.z, q.y]; }
  /** Nodo della cella alla quota y; senza quota vale quella di gy. */
  pickAt(i, j, y, tol) { let r = -1, d = tol; for (const n of this.at[j * this.w + i]) if (this.ok[n]) { const k = Math.abs(this.nodes[n].y - y); if (k < d) { d = k; r = n; } } return r; }
  walkable(x, z, y = this.world.gy(x, z)) { return this.pickAt(...this.cell(x, z), y, .75) >= 0; }
  snap(x, z, y = this.world.gy(x, z) || 8) {
    const [ci, cj] = this.cell(x, z); let best = -1, bd = 1e9;
    for (let r = 0; r < 60 && r <= bd; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue;
      for (const n of this.at[b * this.w + a]) if (this.ok[n]) { const d = Math.hypot(i, j) + Math.max(0, Math.abs(this.nodes[n].y - y) - .3) * 4; if (d < bd) { bd = d; best = n; } }
    }
    return best;
  }
  near(x, z, r, y = this.world.gy(x, z) || 8, rnd = Math.random) {
    for (let k = 0; k < 14; k++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * r, n = this.pickAt(...this.cell(x + Math.cos(a) * q, z + Math.sin(a) * q), y, .75); if (n >= 0) return this.pos(n); }
    return this.pos(this.snap(x, z, y));
  }
  path(x0, z0, x1, z1, y0, y1, max = 14000) {
    const s = this.snap(x0, z0, y0), e = this.snap(x1, z1, y1), N = this.nodes, E = N[e], gen = ++this.gen, heap = [], { g, from, stamp } = this; if (s === e) return [this.pos(e)];
    const H = n => { const q = N[n], a = Math.abs(q.x - E.x), b = Math.abs(q.z - E.z); return Math.max(a, b) + .414 * Math.min(a, b); };
    const push = (f, c) => { let i = heap.length; heap.push([f, c]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, c]; };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= l[0]) break; heap[i] = heap[k]; i = k; } heap[i] = l; } return top; };
    g[s] = 0; stamp[s] = gen; from[s] = -1; push(H(s), s);
    while (heap.length && max--) {
      const [f, c] = pop(); if (c === e) { const out = []; for (let q = c; q !== -1; q = from[q]) out.push(this.pos(q)); return out.reverse(); }
      if (f > g[c] + H(c) + .01) continue;
      for (const [n, k] of N[c].l) { const ng = g[c] + k; if (stamp[n] !== gen || ng < g[n] - .001) { stamp[n] = gen; g[n] = ng; from[n] = c; push(ng + H(n), n); } }
    }
    return null;
  }
}
export const makeNav = w => w.levels ? new DeckNav(w) : new Nav(w);
