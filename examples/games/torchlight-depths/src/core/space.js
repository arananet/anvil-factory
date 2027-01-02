// What is where: solids, bodies and the walking grid. Nothing in here knows
// the rules of the game; it only answers "does this fit" and "which way".
const { hypot, abs, max, min, floor, ceil, sign } = Math;
const HASH = 2;

export class Space {
  constructor(solids, areas) {
    this.solids = solids; this.areas = areas; this.hash = new Map();
    for (const s of solids) this.enlist(s);
    this.buildGrid();
  }
  enlist(s) {
    const hw = s.shape === "circle" ? s.r : s.w / 2, hd = s.shape === "circle" ? s.r : s.d / 2;
    for (let i = floor((s.x - hw) / HASH); i <= floor((s.x + hw) / HASH); i++)
      for (let j = floor((s.z - hd) / HASH); j <= floor((s.z + hd) / HASH); j++) {
        const k = i * 4096 + j, cell = this.hash.get(k);
        if (cell) cell.push(s); else this.hash.set(k, [s]);
      }
  }
  // A solid that comes to stand here during play. `solids` is the dungeon's own list.
  // It can only close ground or narrow it: dear ground stays dear.
  add(s) {
    this.solids.push(s); this.enlist(s);
    const was = this.cost.slice(), wide = this.wide.slice();
    this.regauge(s.x, s.z, max(s.w, s.d) / 2 + 0.8);
    for (let k = 0; k < was.length; k++) { if (this.cost[k]) this.cost[k] = was[k] && max(was[k], this.cost[k]); this.wide[k] &= wide[k]; }
  }
  near(x, z, r, visit) {
    for (let i = floor((x - r) / HASH); i <= floor((x + r) / HASH); i++)
      for (let j = floor((z - r) / HASH); j <= floor((z + r) / HASH); j++) {
        const cell = this.hash.get(i * 4096 + j);
        if (cell) for (const s of cell) if (s.solid && visit(s) === true) return true;
      }
    return false;
  }
  // How deep a circle sits in a solid; negative when it is clear of it.
  static depth(x, z, r, s) {
    if (s.shape === "circle") return r + s.r - hypot(x - s.x, z - s.z);
    const dx = abs(x - s.x) - s.w / 2, dz = abs(z - s.z) - s.d / 2;
    if (dx > 0 || dz > 0) return r - hypot(max(dx, 0), max(dz, 0));
    return r - max(dx, dz);
  }
  blocked(x, z, r) { return this.near(x, z, r, (s) => Space.depth(x, z, r, s) > 1e-5); }
  onFloor(x, z, grow = 0) {
    return this.areas.some((a) => abs(x - a.x) <= a.w / 2 + grow && abs(z - a.z) <= a.d / 2 + grow);
  }

  // Moves one body by (dx, dz). It slides along what it meets. A step that would
  // leave it inside a solid or another body is refused, so bodies never overlap.
  move(body, dx, dz, bodies) {
    const length = hypot(dx, dz);
    if (length < 1e-7) return 0;
    const n = ceil(length / 0.12), x0 = body.x, z0 = body.z;
    for (let i = 0; i < n; i++)
      if (!this.tryStep(body, dx / n, dz / n, bodies) && !this.tryStep(body, dx / n, 0, bodies) && !this.tryStep(body, 0, dz / n, bodies)) break;
    return hypot(body.x - x0, body.z - z0);
  }
  tryStep(body, dx, dz, bodies) {
    const p = this.settle(body.x + dx, body.z + dz, body.radius, body, bodies);
    if (!p) return false;
    // Sliding may push sideways, but never farther than the step itself allows.
    if (hypot(p.x - body.x, p.z - body.z) > hypot(dx, dz) * 1.5 + 1e-6) return false;
    body.x = p.x; body.z = p.z;
    return true;
  }
  settle(x, z, r, self, bodies) {
    for (let round = 0; round < 5; round++) {
      let moved = false;
      this.near(x, z, r, (s) => {
        if (Space.depth(x, z, r, s) <= 1e-6) return;
        moved = true;
        if (s.shape === "circle") {
          const d = hypot(x - s.x, z - s.z) || 1e-6, k = (r + s.r + 1e-5) / d;
          x = s.x + (x - s.x) * k; z = s.z + (z - s.z) * k;
          return;
        }
        const hx = s.w / 2, hz = s.d / 2, cx = max(s.x - hx, min(x, s.x + hx)), cz = max(s.z - hz, min(z, s.z + hz));
        const ox = x - cx, oz = z - cz, d = hypot(ox, oz);
        if (d > 1e-6) { x = cx + (ox / d) * (r + 1e-5); z = cz + (oz / d) * (r + 1e-5); }
        else if (hx - abs(x - s.x) < hz - abs(z - s.z)) x = s.x + (sign(x - s.x) || 1) * (hx + r + 1e-5);
        else z = s.z + (sign(z - s.z) || 1) * (hz + r + 1e-5);
      });
      for (const b of bodies) {
        if (b === self || b.health <= 0) continue;
        const ox = x - b.x, oz = z - b.z, want = r + b.radius;
        if (abs(ox) >= want || abs(oz) >= want) continue;
        const d = hypot(ox, oz);
        if (d >= want) continue;
        moved = true;
        const k = (want + 1e-5) / (d || 1e-6);
        x = b.x + (d ? ox * k : want); z = b.z + oz * k;
      }
      if (!moved) return { x, z };
    }
    if (this.blocked(x, z, r)) return null;
    for (const b of bodies) if (b !== self && b.health > 0 && hypot(x - b.x, z - b.z) < r + b.radius - 1e-5) return null;
    return { x, z };
  }
  // The free spot nearest to a wanted one, for things that appear.
  freeSpot(x, z, r, bodies, limit = 3) {
    for (let d = 0; d <= limit; d += 0.15)
      for (let a = 0, n = d ? 16 : 1; a < n; a++) {
        const px = x + d * Math.cos((a / n) * 2 * Math.PI), pz = z + d * Math.sin((a / n) * 2 * Math.PI);
        if (!this.onFloor(px, pz) || this.blocked(px, pz, r)) continue;
        if (bodies.some((b) => b.health > 0 && hypot(px - b.x, pz - b.z) < r + b.radius)) continue;
        return { x: px, z: pz };
      }
    return null;
  }
  // Can something see from a to b? Only tall solids are in the way.
  sees(ax, az, bx, bz, tall = 1.3) {
    const n = ceil(hypot(bx - ax, bz - az) / 0.2);
    for (let i = 1; i < n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      if (this.near(x, z, 0.01, (s) => s.h >= tall && Space.depth(x, z, 0.01, s) > 0)) return false;
    }
    return true;
  }

  // ---- walking grid ------------------------------------------------------
  buildGrid() {
    const c = (this.cell = 0.4), a = this.areas;
    this.x0 = min(...a.map((q) => q.x - q.w / 2)) - 1; this.z0 = min(...a.map((q) => q.z - q.d / 2)) - 1;
    this.nx = ceil((max(...a.map((q) => q.x + q.w / 2)) + 1 - this.x0) / c);
    this.nz = ceil((max(...a.map((q) => q.z + q.d / 2)) + 1 - this.z0) / c);
    this.cost = new Float32Array(this.nx * this.nz);      // 0 = no walking here
    this.wide = new Uint8Array(this.nx * this.nz);        // room for the boss
    for (const q of a)
      for (let i = max(0, floor((q.x - q.w / 2 - this.x0) / c)); i <= min(this.nx - 1, (q.x + q.w / 2 - this.x0) / c); i++)
        for (let j = max(0, floor((q.z - q.d / 2 - this.z0) / c)); j <= min(this.nz - 1, (q.z + q.d / 2 - this.z0) / c); j++) this.gauge(i, j);
  }
  gauge(i, j) {
    const k = i * this.nz + j, x = this.x0 + (i + 0.5) * this.cell, z = this.z0 + (j + 0.5) * this.cell;
    const stops = (r) => this.near(x, z, r, (s) => s.door !== "open-able" && Space.depth(x, z, r, s) > 0);
    this.cost[k] = !this.onFloor(x, z) || stops(0.39) ? 0 : stops(0.62) ? 1.5 : 1;
    this.wide[k] = this.cost[k] && !stops(0.9) ? 1 : 0;
  }
  regauge(x, z, r) {
    const c = this.cell;
    for (let i = max(0, floor((x - r - this.x0) / c)); i <= min(this.nx - 1, floor((x + r - this.x0) / c)); i++)
      for (let j = max(0, floor((z - r - this.z0) / c)); j <= min(this.nz - 1, floor((z + r - this.z0) / c)); j++) this.gauge(i, j);
  }
  // Pockets behind props are no ground to walk on: whoever is knocked into one
  // is steered to the nearest floor that leads somewhere.
  nooks(field) { let n = 0; for (let k = 0; k < this.cost.length; k++) if (this.cost[k] && field.dist[k] === Infinity) n++; return n; }
  keepOnly(field) { for (let k = 0; k < this.cost.length; k++) if (field.dist[k] === Infinity) this.cost[k] = this.wide[k] = 0; }
  // Makes the ground round a trap dear, so paths lead around it.
  avoid(x, z, hw, hd) {
    const c = this.cell;
    for (let i = 0; i < this.nx; i++) for (let j = 0; j < this.nz; j++) {
      const k = i * this.nz + j;
      if (this.cost[k] && abs(this.x0 + (i + 0.5) * c - x) <= hw && abs(this.z0 + (j + 0.5) * c - z) <= hd) this.cost[k] = 14;
    }
  }
  index(x, z) {
    const i = floor((x - this.x0) / this.cell), j = floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : i * this.nz + j;
  }
  // The walkable cell at or beside a point, or -1.
  cellNear(x, z, reach = 1.3, wide = false) {
    const ok = (k) => k >= 0 && (wide ? this.wide[k] : this.cost[k]);
    const own = this.index(x, z);
    if (ok(own)) return own;
    const i0 = floor((x - this.x0) / this.cell), j0 = floor((z - this.z0) / this.cell), n = ceil(reach / this.cell);
    let best = -1, near = reach;
    for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
      const d = hypot(this.x0 + (i + 0.5) * this.cell - x, this.z0 + (j + 0.5) * this.cell - z);
      if (d < near && ok(i * this.nz + j)) { near = d; best = i * this.nz + j; }
    }
    return best;
  }
  // Walking distance from everywhere to (x, z); null when nothing can stand there.
  field(x, z, { reach = 2.2, wide = false } = {}) {
    const from = this.cellNear(x, z, reach, wide);
    if (from < 0) return null;
    const { nx, nz, cost, cell } = this, dist = new Float32Array(nx * nz).fill(Infinity), ok = wide ? this.wide : cost;
    const heap = [[0, from]]; dist[from] = 0;
    while (heap.length) {
      const [d, k] = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = last;
      }
      if (d > dist[k]) continue;
      const i = (k / nz) | 0, j = k % nz;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= nx || j + b >= nz) continue;
        const q = (i + a) * nz + j + b;
        if (!ok[q] || (a && b && (!ok[(i + a) * nz + j] || !ok[i * nz + j + b]))) continue;
        const nd = Math.fround(d + cell * (a && b ? Math.SQRT2 : 1) * cost[q]); // as the array stores it
        if (nd >= dist[q] - 1e-6) continue;
        dist[q] = nd;
        let c = heap.length; heap.push(null);
        while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= nd) break; heap[c] = heap[p]; c = p; }
        heap[c] = [nd, q];
      }
    }
    return { dist, x, z, wide };
  }
  distance(field, x, z) {
    if (!field) return Infinity;
    const k = this.cellNear(x, z, 2.2, field.wide);
    return k < 0 ? Infinity : field.dist[k];
  }
  // Is the straight walk from a to b free, without stepping into dear ground?
  straight(ax, az, bx, bz, wide = false, dear = 3) {
    const n = ceil(hypot(bx - ax, bz - az) / 0.18);
    for (let i = 1; i <= n; i++) {
      const k = this.index(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (k < 0 || !(wide ? this.wide[k] : this.cost[k]) || this.cost[k] > dear) return false;
    }
    return true;
  }
  // The direction to walk from (x, z) to follow a field: toward the farthest
  // point of the path that can be reached in a straight line.
  heading(field, x, z) {
    let k = this.cellNear(x, z, 2.2, field.wide);
    if (k < 0 || field.dist[k] === Infinity) return null;
    const { nz, cell, cost } = this, mired = this.cost[k] > 3; // on dear ground the first aim is the nearest way off it
    let best = null, onward = null, steps = 0;
    for (let n = 0; n < 16; n++) {
      const i = (k / nz) | 0, j = k % nz, px = this.x0 + (i + 0.5) * cell, pz = this.z0 + (j + 0.5) * cell;
      if (!best || this.straight(x, z, px, pz, field.wide, mired ? 99 : 3)) { best = { x: px, z: pz }; steps = n; }
      if (n === 1) onward = { x: px, z: pz, dear: cost[k] > 3 };
      else if (n > 2) break;
      if (mired && this.cost[k] <= 3) break;
      let next = k;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (i + a < 0 || j + b < 0 || i + a >= this.nx || j + b >= nz) continue;
        const q = (i + a) * nz + j + b;
        if (a && b && (field.dist[(i + a) * nz + j] === Infinity || field.dist[i * nz + j + b] === Infinity)) continue;
        if (field.dist[q] < field.dist[next]) next = q;
      }
      if (next === k) { if (n === 0 || this.straight(x, z, field.x, field.z, field.wide)) best = { x: field.x, z: field.z }; break; }
      k = next;
    }
    // When the only way on is across dear ground, say so and take it.
    if (!steps && onward && (onward.dear || hypot(best.x - x, best.z - z) < 0.1)) best = onward;
    const d = hypot(best.x - x, best.z - z);
    return d < 1e-3 ? null : { x: (best.x - x) / d, z: (best.z - z) / d, d, dear: !!best.dear };
  }
}
