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
  pos(c) { return [c % this.w - this.hx + .5, Math.floor(c / this.w) - this.hz + .5]; }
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
  near(x, z, r, rnd = Math.random) {
    for (let k = 0; k < 12; k++) {
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      if (this.walkable(px, pz)) return this.pos(this.idx(px, pz));
    }
    return this.pos(this.snap(x, z));
  }
  /** Percorso come lista di [x,z]; null se troppo lontano. */
  path(x0, z0, x1, z1, max = 14000) {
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
