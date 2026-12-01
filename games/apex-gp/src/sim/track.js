// A circuit as numbers (no drawing here, so the whole simulation also runs in node for tests).
// Coordinates: x east, z south, y up. A heading h points along (cos h, sin h); the right of it is
// (-sin h, cos h). s is the distance along the centre line from the start line, d the offset to the right.
// Curvature k is positive for right-hand corners.

export const DS = 2.5; // metres between samples
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPi = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

// how close the walls are: [verge to the wall on straights, extra run-off outside corners]; default is a
// permanent circuit with deep run-off
const WALLS = { monaco: [0.9, 1.5], baku: [1.1, 3], singapore: [1.1, 3], jeddah: [1.3, 3], lasvegas: [1.6, 5], miami: [4, 14], madrid: [3, 12],
  montreal: [3.5, 12], melbourne: [5, 20] };
const PIT_SIDE = { suzuka: 1 };
// run-off beyond the grass verge: gravel on the classic circuits, asphalt on the modern ones
const GRAVEL = new Set(["forest", "hills", "alpine", "dunes", "field", "park"]);

export function buildTrack(c) {
  const L0 = c.length, n = Math.round(L0 / DS), m = c.pts.length / 2;
  const P = (i) => { i = ((i % m) + m) % m; return [c.pts[i * 2], c.pts[i * 2 + 1]]; };
  // uniform Catmull-Rom through the 10 m points, sampled densely, then resampled evenly
  const dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t, q = [0, 0];
      for (let a = 0; a < 2; a++) q[a] = 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3);
      dense.push(q);
    }
  }
  const cum = [0];
  for (let i = 0; i < dense.length; i++) { const a = dense[i], b = dense[(i + 1) % dense.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const Ld = cum[dense.length];
  let x = new Float32Array(n), z = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / n) * Ld;
    while (cum[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length], u = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    x[i] = a[0] + (b[0] - a[0]) * u; z[i] = a[1] + (b[1] - a[1]) * u;
  }
  // where the start line is, when the map data begins somewhere else on the lap (c.start: a fraction of its own line)
  if (c.start) { const r = Math.round(c.start * n) % n, x2 = new Float32Array(n), z2 = new Float32Array(n); for (let i = 0; i < n; i++) { x2[i] = x[(i + r) % n]; z2[i] = z[(i + r) % n]; } x = x2; z = z2; }
  for (let pass = 0; pass < 14; pass++) { // a light smoothing: takes the map data's polygon corners out of the curvature
    const nx = new Float32Array(n), nz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; nx[i] = (x[a] + 2 * x[i] + x[b]) / 4; nz[i] = (z[a] + 2 * z[i] + z[b]) / 4; }
    x = nx; z = nz;
  }
  let L = 0;
  for (let i = 0; i < n; i++) { const b = (i + 1) % n; L += Math.hypot(x[b] - x[i], z[b] - z[i]); }
  const ds = L / n;
  const T = Object.assign(Object.create(proto), { id: c.id, c, n, ds, L, x, z, y: new Float32Array(n), h: new Float32Array(n), k: new Float32Array(n), slope: new Float32Array(n),
    bank: new Float32Array(n), hw: c.hw, limL: new Float32Array(n), limR: new Float32Array(n), kerb: new Uint8Array(n), deepL: new Uint8Array(n), deepR: new Uint8Array(n),
    straight: new Uint8Array(n), line: new Float32Array(n), lk: new Float32Array(n), vref: new Float32Array(n), gravel: GRAVEL.has(c.theme) });
  const idx = (i) => ((i % n) + n) % n;
  T.idx = idx;
  // heading and curvature
  for (let i = 0; i < n; i++) { const a = idx(i - 1), b = idx(i + 1); T.h[i] = Math.atan2(z[b] - z[a], x[b] - x[a]); }
  const kraw = new Float32Array(n);
  for (let i = 0; i < n; i++) kraw[i] = wrapPi(T.h[idx(i + 1)] - T.h[idx(i - 1)]) / (2 * ds);
  for (let i = 0; i < n; i++) { let a = 0; for (let j = -3; j <= 3; j++) a += kraw[idx(i + j)]; T.k[i] = a / 7; }
  let turn = 0; for (let i = 0; i < n; i++) turn += T.k[i] * ds;
  T.dir = turn >= 0 ? 1 : -1; // 1 clockwise

  // elevation: smooth interpolation through the key points, round the lap
  const E = c.elev.length ? c.elev : [[0, 0]];
  const elevAt = (f) => {
    let a = E[E.length - 1], b = E[0], fa = a[0] - 1, fb = b[0];
    for (let i = 0; i < E.length; i++) { if (E[i][0] <= f) { a = E[i]; fa = a[0]; b = E[(i + 1) % E.length]; fb = i + 1 < E.length ? b[0] : b[0] + 1; } }
    const u = clamp((f - fa) / (fb - fa || 1), 0, 1), w = u * u * (3 - 2 * u);
    return a[1] + (b[1] - a[1]) * w;
  };
  for (let i = 0; i < n; i++) T.y[i] = elevAt(i / n);
  // where the track crosses itself, the later part goes over on a bridge
  T.bridge = null;
  const cell = 20, hash = new Map(), key = (cx, cz) => cx * 100003 + cz;
  for (let i = 0; i < n; i++) { const kk = key(Math.floor(x[i] / cell), Math.floor(z[i] / cell)); (hash.get(kk) ?? hash.set(kk, []).get(kk)).push(i); }
  const other = new Float32Array(n).fill(1e9), otherSide = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell);
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const list = hash.get(key(cx + a, cz + b));
      if (!list) continue;
      for (const j of list) {
        let gap = Math.abs(j - i); gap = Math.min(gap, n - gap);
        if (gap * ds < 150) continue;
        const dx = x[j] - x[i], dz = z[j] - z[i], dd = Math.hypot(dx, dz);
        if (dd < other[i]) { other[i] = dd; otherSide[i] = -Math.sin(T.h[i]) * dx + Math.cos(T.h[i]) * dz > 0 ? 1 : -1; }
        if (dd < 3 && !T.bridge && j > i) T.bridge = { under: i, over: j };
      }
    }
  }
  if (T.bridge) for (let i = 0; i < n; i++) { let g = Math.abs(i - T.bridge.over); g = Math.min(g, n - g) * ds; T.y[i] += 7.5 * Math.exp(-(g * g) / (2 * 70 * 70)); }
  for (let pass = 0; pass < 8; pass++) { const ny = new Float32Array(n); for (let i = 0; i < n; i++) ny[i] = (T.y[idx(i - 1)] + 2 * T.y[i] + T.y[idx(i + 1)]) / 4; T.y = ny; }
  for (let i = 0; i < n; i++) T.slope[i] = (T.y[idx(i + 1)] - T.y[idx(i - 1)]) / (2 * ds);
  // banking (radians, towards the inside of the corner)
  for (const [f0, f1, deg] of c.bank) for (let i = 0; i < n; i++) {
    const f = i / n, e = 35 / L; // 35 m to roll in and out
    const w = clamp((f - f0) / e, 0, 1) * clamp((f1 - f) / e, 0, 1);
    if (w > 0) T.bank[i] = Math.max(T.bank[i], (deg * Math.PI / 180) * Math.min(1, w * 2));
  }

  // walls and run-off
  const [verge, extra] = WALLS[c.id] ?? [13, 38];
  T.street = verge < 3;
  const look = Math.round(90 / ds);
  for (let i = 0; i < n; i++) {
    let kmax = 0;
    for (let j = -Math.round(20 / ds); j <= look; j += 2) { const kk = T.k[idx(i + j)]; if (Math.abs(kk) > Math.abs(kmax)) kmax = kk; }
    const sharp = clamp((Math.abs(kmax) - 0.004) / 0.02, 0, 1);
    const out = verge + extra * sharp, inn = verge * (T.street ? 1 : 0.75);
    T.limL[i] = T.hw + (kmax > 0 ? out : inn); // a right-hand corner runs wide to the left
    T.limR[i] = T.hw + (kmax < 0 ? out : inn);
    if (Math.abs(T.k[i]) > 0.0045 || Math.abs(T.k[idx(i + 8)]) > 0.0045 || Math.abs(T.k[idx(i - 8)]) > 0.0045) T.kerb[i] = 3;
  }
  for (const A of [T.limL, T.limR]) for (let pass = 0; pass < 10; pass++) { const B = new Float32Array(n); for (let i = 0; i < n; i++) B[i] = (A[idx(i - 2)] + 2 * A[i] + A[idx(i + 2)]) / 4; A.set(B); }
  for (let i = 0; i < n; i++) { // never into another part of the track (except where one passes over the other)
    if (other[i] > 200) continue;
    if (T.bridge) { const g = (j) => { let v = Math.abs(i - j); return Math.min(v, n - v) * ds; }; if (g(T.bridge.over) < 60 || g(T.bridge.under) < 60) continue; }
    const cap = Math.max(T.hw + 0.6, other[i] / 2 - 0.3);
    if (otherSide[i] > 0) T.limR[i] = Math.min(T.limR[i], cap); else T.limL[i] = Math.min(T.limL[i], cap);
  }
  // where the track crosses itself the upper part is a bridge with parapets and the lower runs in a cutting:
  // both are narrow there
  if (T.bridge) for (let i = 0; i < n; i++) {
    const g = (j) => { let v = Math.abs(i - j); return Math.min(v, n - v) * ds; };
    const cap = g(T.bridge.over) < 34 ? T.hw + 2.2 : g(T.bridge.under) < 34 ? T.hw + 3 : 0;
    if (cap) { T.limL[i] = Math.min(T.limL[i], cap); T.limR[i] = Math.min(T.limR[i], cap); }
  }
  // tunnels (circuit data: [from, to] as fractions of the lap): walls close in on both sides
  T.tun = new Uint8Array(n);
  for (const [f0, f1] of c.tunnels ?? []) for (let i = Math.round(f0 * n); i <= Math.round(f1 * n); i++) { const k = idx(i); T.tun[k] = 1; T.limL[k] = Math.min(T.limL[k], T.hw + 1.4); T.limR[k] = Math.min(T.limR[k], T.hw + 1.4); }
  for (let i = 0; i < n; i++) { T.deepL[i] = T.limL[i] - T.hw > 18 ? 1 : 0; T.deepR[i] = T.limR[i] - T.hw > 18 ? 1 : 0; }

  // straights where the wings open (straight mode): at least 250 m of near-zero curvature
  let run = [];
  const flush = () => { if (run.length * ds >= 250) for (const i of run.slice(Math.round(30 / ds), run.length - Math.round(20 / ds))) T.straight[i] = 1; run = []; };
  let start = 0; while (start < n && Math.abs(T.k[start]) < 0.0016) start++;
  for (let q = 0; q <= n; q++) { const i = idx(start + q); if (Math.abs(T.k[i]) < 0.0016 && q < n) run.push(i); else flush(); }

  // the pit lane, beside the start straight
  const side = PIT_SIDE[c.id] ?? T.dir;
  let back = 0, fwd = 0;
  while (back < 420 / ds && Math.abs(T.k[idx(-back - 1)]) < 1 / 110) back++;
  while (fwd < 380 / ds && Math.abs(T.k[idx(fwd + 1)]) < 1 / 110) fwd++;
  // (the lane begins a good way into the straight: a car coming off the last corner needs the room to get across to it)
  let after = clamp(fwd * ds - 30, 70, 340), before = clamp(back * ds - 110, 120, 420);
  if (before + after < 330) before = 330 - after;
  const wallD = T.hw + 1.6, laneD = T.hw + 5.2, boxD = T.hw + 9.6, garageD = T.hw + 13.2;
  T.pit = { side, sIn: L - before, sOut: after, open: 55, taper: 70, wallD, laneD, boxD, garageD, limit: c.pitLimit / 3.6, boxes: [], length: before + after };
  const span = before + after - 2 * 75;
  for (let b = 0; b < 11; b++) T.pit.boxes.push(((L - before + 75 + (span * (b + 0.5)) / 11) % L + L) % L);
  // the lane needs room: push the wall on that side out to the garages for the whole lane
  // (and before the lane and after it, the wall opens out to it and closes back in over the taper, so that the way in
  // and the way out are roads of their own and not a step in the barrier)
  for (let i = 0; i < n; i++) { const w = T.pitTaper(i * ds); if (w > 0) { const A = side > 0 ? T.limR : T.limL; A[i] = Math.max(A[i], wallD + 0.9 + (garageD - wallD - 0.9) * w); (side > 0 ? T.deepR : T.deepL)[i] = 0; } }

  // another part of the track that passes behind the pits must not have its run-off reach into the pit building
  {
    const pts = [], p = T.pit;
    for (let st = -6; st <= p.length + 6; st += 4) for (const dd of [garageD + 0.6, garageD + 7, garageD + 14]) pts.push(T.pos(((p.sIn + st) % L + L) % L, side * dd));
    for (let i = 0; i < n; i++) {
      if (T.inPitSpan(i * ds, -40)) continue;
      const ch = Math.cos(T.h[i]), sh = Math.sin(T.h[i]);
      for (const q of pts) {
        const dx = q.x - T.x[i], dz = q.z - T.z[i]; if (Math.abs(dx) > 70 || Math.abs(dz) > 70) continue;
        const along = ch * dx + sh * dz, lat = -sh * dx + ch * dz; if (Math.abs(along) > ds * 1.5) continue;
        const A = lat > 0 ? T.limR : T.limL, cap = Math.max(T.hw + 0.6, Math.abs(lat) - 3);
        if (A[i] > cap) { A[i] = cap; if (cap - T.hw <= 18) (lat > 0 ? T.deepR : T.deepL)[i] = 0; }
      }
    }
  }

  // the grid: 22 slots, 8 m apart, staggered
  T.grid = [];
  for (let g = 0; g < 22; g++) T.grid.push({ s: (L - 9 - g * 8 + L) % L, d: (g % 2 ? 1 : -1) * side * 2.6 });
  T.sectors = [L / 3, (2 * L) / 3];
  racingLine(T);
  return T;
}

const proto = {
  /** World position and heading at (s, d). */
  pos(s, d = 0, out = {}) {
    const { n, ds, L } = this;
    s = ((s % L) + L) % L;
    const f = s / ds, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
    const h = this.h[i] + wrapPi(this.h[j] - this.h[i]) * u;
    const bank = (this.bank[i] + (this.bank[j] - this.bank[i]) * u) * Math.sign(this.k[i] || 1);
    out.x = this.x[i] + (this.x[j] - this.x[i]) * u - Math.sin(h) * d;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * u + Math.cos(h) * d;
    out.y = this.y[i] + (this.y[j] - this.y[i]) * u - d * Math.tan(bank);
    out.h = h; out.i = i; out.bank = bank; out.slope = this.slope[i];
    return out;
  },
  /** Track coordinates of a world point, searching near sample i0 (or everywhere when i0 < 0). */
  locate(px, pz, i0 = -1, out = {}) {
    const { n, x, z } = this;
    let best = 0, bd = 1e18;
    if (i0 < 0) { for (let i = 0; i < n; i += 2) { const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } } i0 = best; bd = 1e18; }
    for (let j = -14; j <= 14; j++) { const i = ((i0 + j) % n + n) % n; const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (d < bd) { bd = d; best = i; } }
    const h = this.h[best], dx = px - x[best], dz = pz - z[best];
    const along = dx * Math.cos(h) + dz * Math.sin(h);
    out.i = best; out.d = -dx * Math.sin(h) + dz * Math.cos(h);
    out.s = ((best * this.ds + along) % this.L + this.L) % this.L;
    return out;
  },
  /** Signed distance from s1 forward to s2 (-L/2..L/2). */
  gap(s1, s2) { let g = s2 - s1; const L = this.L; while (g > L / 2) g -= L; while (g < -L / 2) g += L; return g; },
  /** Is s within the pit lane's span (inset by `inset` metres at both ends)? */
  inPitSpan(s, inset = 0) {
    const p = this.pit, L = this.L;
    s = ((s % L) + L) % L;
    return s >= p.sIn + inset || s <= p.sOut - inset;
  },
  /** How much of the pit lane's width there is at s: 1 beside the lane, growing from 0 along the way in and shrinking to 0 along the way out. */
  pitTaper(s) {
    if (this.inPitSpan(s)) return 1;
    const p = this.pit, a = this.gap(s, p.sIn), b = this.gap(p.sOut, s);
    return a > 0 && a < p.taper ? 1 - a / p.taper : b > 0 && b < p.taper ? 1 - b / p.taper : 0;
  },
  at(s) { return ((Math.floor(s / this.ds) % this.n) + this.n) % this.n; },
  /** The surface under (i, d): 0 track, 1 kerb, 2 grass, 3 gravel, 4 asphalt run-off, 5 pit lane. */
  surface(i, d, s) {
    const a = Math.abs(d), hw = this.hw;
    if (a <= hw) return 0;
    const p = this.pit;
    if (d * p.side > p.wallD - 0.4 && this.inPitSpan(s ?? i * this.ds)) return 5;
    if (d * p.side > hw) { const w = this.pitTaper(s ?? i * this.ds); if (w > 0 && w < 1 && d * p.side < p.wallD + 0.9 + (p.garageD - p.wallD - 0.9) * w) return 5; } // the way in and the way out
    if (a <= hw + 1.5 && this.kerb[i]) return 1;
    if (this.street) return 4;
    const deep = d > 0 ? this.deepR[i] : this.deepL[i];
    if (deep && a > hw + 4.5) return this.gravel ? 3 : 4;
    return 2;
  },
};

// ---------------------------------------------------------------------------
// The racing line: lateral offsets that minimise the bending of the path (Gauss-Seidel on the discrete
// second difference), within the track's width. Then its curvature.
// ---------------------------------------------------------------------------
function racingLine(T) {
  const n = T.n, room = T.hw - 1.0;
  let prev = null, prevStep = 0;
  // coarse to fine: the bending energy relaxes very slowly over long distances, so solve the big shape with
  // few points first and refine it
  for (const [step, iters] of [[16, 900], [8, 500], [4, 250], [2, 120]]) {
    const m = Math.floor(n / step);
    const cx = new Float64Array(m), cz = new Float64Array(m), nx = new Float64Array(m), nz = new Float64Array(m), a = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const j = i * step; cx[i] = T.x[j]; cz[i] = T.z[j]; nx[i] = -Math.sin(T.h[j]); nz[i] = Math.cos(T.h[j]);
      if (prev) { const f = j / prevStep, q = Math.floor(f) % prev.length, u = f - Math.floor(f); a[i] = prev[q] + (prev[(q + 1) % prev.length] - prev[q]) * u; }
    }
    const px = (i) => { i = ((i % m) + m) % m; return cx[i] + nx[i] * a[i]; }, pz = (i) => { i = ((i % m) + m) % m; return cz[i] + nz[i] * a[i]; };
    for (let it = 0; it < iters; it++) for (let i = 0; i < m; i++) {
      const Ax = px(i - 2) - 2 * px(i - 1), Az = pz(i - 2) - 2 * pz(i - 1), Bx = px(i - 1) + px(i + 1), Bz = pz(i - 1) + pz(i + 1), Cx = -2 * px(i + 1) + px(i + 2), Cz = -2 * pz(i + 1) + pz(i + 2);
      const t = -(nx[i] * (Ax - 2 * Bx + Cx) + nz[i] * (Az - 2 * Bz + Cz)) / 6 - (nx[i] * cx[i] + nz[i] * cz[i]);
      a[i] = clamp(a[i] + (t - a[i]) * 0.95, -room, room);
    }
    prev = a; prevStep = step;
  }
  for (let i = 0; i < n; i++) { const f = i / prevStep, j = Math.floor(f) % prev.length, u = f - Math.floor(f); T.line[i] = prev[j] + (prev[(j + 1) % prev.length] - prev[j]) * u; }
  for (let pass = 0; pass < 4; pass++) { const B = new Float32Array(n); for (let i = 0; i < n; i++) B[i] = (T.line[T.idx(i - 1)] + 2 * T.line[i] + T.line[T.idx(i + 1)]) / 4; T.line.set(B); }
  // curvature of the line itself
  const lx = new Float64Array(n), lz = new Float64Array(n), raw = new Float64Array(n);
  T.lh = new Float32Array(n);
  for (let i = 0; i < n; i++) { lx[i] = T.x[i] - Math.sin(T.h[i]) * T.line[i]; lz[i] = T.z[i] + Math.cos(T.h[i]) * T.line[i]; }
  const g = 3;
  for (let i = 0; i < n; i++) {
    const p = T.idx(i - g), q = T.idx(i + g);
    const h1 = Math.atan2(lz[i] - lz[p], lx[i] - lx[p]), h2 = Math.atan2(lz[q] - lz[i], lx[q] - lx[i]);
    raw[i] = wrapPi(h2 - h1) / (0.5 * (Math.hypot(lx[i] - lx[p], lz[i] - lz[p]) + Math.hypot(lx[q] - lx[i], lz[q] - lz[i])));
    T.lh[i] = Math.atan2(lz[q] - lz[p], lx[q] - lx[p]);
  }
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -2; j <= 2; j++) s += raw[T.idx(i + j)]; T.lk[i] = s / 5; }
}
