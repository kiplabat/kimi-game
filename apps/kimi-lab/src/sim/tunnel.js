// Kimi Lab: the wind tunnel. Turns a design into a grid for the airflow solver (core/lbm.c) and its numbers back into
// newtons. Runs in a worker in the app and in node for the tests.
import { bounds, frontal, area, partMeshes, symmetric, voxelize } from "./geometry.js";
import { at as layerAt, medium } from "./air.js"; export { air } from "./air.js";

export const QUALITY = { quick: 160e3, normal: 480e3, fine: 1.4e6, finest: 3.2e6 };
const U0 = 0.08;                        // the wind in cells per step (Mach 0.14 on the grid: compressibility under 1 %)
const round4 = (v) => Math.max(8, Math.round(v / 4) * 4);

/** The tunnel around a design: size, cells, half or whole.
 *  set: {speed m/s, road, still (the ground stands still), temp, alt, fluid, layers, quality, slice, zoom: {lo, hi}} */
export function plan(parts, set) {
  const meshes = parts.map(partMeshes), all = meshes.flat(), b = bounds(all), A = frontal(all), a = medium(set), cross = !!set.layers?.some((q) => q.side);
  const [L, W, H] = b.size, s = set.slice ? Math.max(H, 0.6 * L) : Math.max(Math.sqrt(A), 0.3 * Math.sqrt(L * W)), half = !set.slice && !cross && symmetric(parts);
  if (set.zoom) {          // a close-up: a box of finer cells inside an earlier run
    let lo = set.zoom.lo.slice(), hi = set.zoom.hi.slice(); if (half) { lo[1] = 0; hi[1] = Math.max(Math.abs(set.zoom.lo[1]), Math.abs(set.zoom.hi[1])); } if (set.road) lo[2] = Math.max(0, lo[2]);
    const d = lo.map((v, k) => Math.max(hi[k] - v, 1e-6)), h = Math.max(Math.cbrt(d[0] * d[1] * d[2] / (set.cells || QUALITY[set.quality] || QUALITY.normal)), Math.max(...d) / 900), n = [Math.max(8, Math.round(d[0] / h)), Math.max(8, Math.round(d[1] / h)), round4(d[2] / h)];
    return { n, h, o: lo, half, zoom: true, slice: false, meshes, box: b, area: A, wet: 0, air: a, re: set.speed * L / a.nu, length: L, blockage: 0, passes: n[0] / U0, across: Math.min(W, H) / h, cross };
  }
  const up = 1.6 * s + 0.25 * L, down = 3.2 * s + 0.55 * L, gap = set.road ? Math.max(0, b.lo[2]) : 2.2 * s;
  const len = up + L + down, tall = (set.road ? gap + H : H + 2.2 * s) + 2.6 * s, side = W + 4.4 * s;
  let n, h;
  if (set.slice) { h = Math.sqrt(len * tall / (set.cells || 56000)); n = [Math.round(len / h), 1, round4(tall / h)]; }
  else { const wide = half ? side / 2 : side; h = Math.cbrt(len * tall * wide / (set.cells || QUALITY[set.quality] || QUALITY.normal)); n = [Math.round(len / h), Math.max(8, Math.round(wide / h)), round4(tall / h)]; }
  const o = [b.lo[0] - up, set.slice ? -h / 2 : half ? 0 : (b.lo[1] + b.hi[1]) / 2 - n[1] * h / 2, set.road ? 0 : b.lo[2] - gap];
  return { n, h, o, half, slice: !!set.slice, meshes, box: b, area: A, wet: all.reduce((t, m) => t + area(m), 0), air: a, re: set.speed * L / a.nu,
    length: L, blockage: set.slice ? H / tall : A / (side * tall), passes: n[0] / U0, across: Math.min(W, H) / h, cross };
}

/** The direction of a sharp edge between faces with these normals, twice as long as a normal (the solver tells them apart by that). */
function edge(ns) {
  let best = null, sin = 0.3;
  for (let a = 0; a < ns.length; a++) for (let b = a + 1; b < ns.length; b++) { const [p, q] = [ns[a], ns[b]], c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], m = Math.hypot(...c); if (m > sin) { sin = m; best = c.map((v) => 2 * v / m); } }
  return best;
}

/** Pressure coefficient and velocity at a point of a run's field, or false outside it. */
export function sample(g, f, x, y, z, out) {
  const [nx, ny, nz] = g.n; if (g.half) y = Math.abs(y); let a = (x - g.o[0]) / g.h - 0.5, b = (y - g.o[1]) / g.h - 0.5, c = (z - g.o[2]) / g.h - 0.5; const e = g.zoom ? -0.01 : -0.5; if (a < e || a > nx - 1.001 || b > ny - 1.001 || c > nz - 1.001 || c < -0.5 || (!g.half && b < -0.5)) return false;
  a = Math.max(0, a); b = Math.max(0, b); c = Math.max(0, c); const i = a | 0, j = b | 0, k = c | 0; a -= i; b -= j; c -= k; out[0] = out[1] = out[2] = out[3] = 0;
  for (let q = 0; q < 8; q++) { const w = (q & 4 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 1 ? c : 1 - c); if (!w) continue; const o = (((i + (q >> 2)) * ny + j + ((q >> 1) & 1)) * nz + k + (q & 1)) * 4; for (let m = 0; m < 4; m++) out[m] += w * f[o + m]; } return true;
}

export class Tunnel {
  constructor(module) { this.module = module; }
  /** Builds the tunnel. Throws when the computer cannot give the memory. */
  setup(parts, set) {
    const g = this.g = plan(parts, set), [nx, ny, nz] = g.n; this.set = set; this.parts = parts;
    const e = this.e = new WebAssembly.Instance(this.module, {}).exports;
    const solid = new Uint8Array((nx + 2) * (ny + 2) * (nz + 2)), SY = this.SY = nz + 2, SX = this.SX = (ny + 2) * SY; this.N = solid.length;
    const at = (i, j, k) => (i + 1) * SX + (j + 1) * SY + k + 1;
    const faces = new Map(), sum = new Map();
    const cells = { n: g.n, h: g.h, o: g.o };
    voxelize(parts.map((p, i) => ({ meshes: g.meshes[i], id: Math.min(63, i + 1) })), cells, (i, j, k, id) => { solid[at(i, j, k)] = id; }, (ax, i, j, k, x, y, z) => {
      const lo = at(i, j, k), hi = lo + [SX, SY, 1][ax]; faces.set(lo * 3 + ax, [x, y, z]);
      for (const c of [lo, hi]) { let s = sum.get(c); if (!s) sum.set(c, s = [0, 0, 0, 0, []]); s[0] += x; s[1] += y; s[2] += z; s[3]++; s[4].push([x, y, z]); } });
    let count = 0; for (let k = 0; k < solid.length; k++) if (solid[k]) count += 1;
    const links = Math.min(18 * count, 18 * solid.length) + 64;
    if (g.air.gas && g.air.free > 0.1 * g.length) throw new Error("Out here the gas is too thin to flow. Use the bench Lift in any fluid: it follows single molecules.");
    if (!e.init(nx, ny, nz, Math.min(links, Math.ceil(solid.length * 1.5) + 4096))) throw new Error("This computer does not have enough free memory for this quality. Choose a quicker one.");
    new Uint8Array(e.memory.buffer, e.ptr(0), solid.length).set(solid); this.solid = solid;
    const Lc = g.length / g.h, real = U0 * Lc / g.re, resolved = real > 4e-3, nu = Math.max(real, 1e-4), v = new Float32Array(e.memory.buffer, e.ptr(1), nx + 2);
    for (let x = 0; x < nx + 2; x++) { const s = Math.max(0, (x - nx * 0.9) / (nx * 0.1)); v[x] = nu + s * s * 0.1; }
    // layers can be faster than the wind that was set; the grid is then run slower, so that nothing moves too fast for it
    const lay = !!set.layers?.length && !set.slice, top = lay ? Math.max(1, ...set.layers.map((q) => Math.hypot(q.wind, q.side) / 100)) : 1; const U = this.U = U0 / Math.max(1, top / 1.25); g.passes = nx / U;
    e.config(U, set.road && !set.still ? U : 0, set.road ? 1 : 0, 1, 1, resolved ? 0 : 0.12); this.resolved = resolved;
    const nl = e.links(); if (nl < 0) throw new Error("This design is too intricate for the grid. Choose a finer quality, or simplify it.");
    this.links = nl;
    // the surface's direction at each link: straight links take the face they cross, slanted ones the solid cell's own
    const lk = new Uint32Array(e.memory.buffer, e.ptr(7), nl * 3), ln = new Float32Array(e.memory.buffer, e.ptr(8), nl * 3);
    const CX = [0, 1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0], CY = [0, 0, 0, 1, -1, 0, 0, 1, -1, -1, 1, 0, 0, 0, 0, 1, -1, 1, -1], CZ = [0, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 1, -1, -1, 1, 1, -1, -1, 1];
    // solid cells within three of a sharp edge that lies across the wind: the solver lets the flow separate easily there
    const near = new Set(); for (const [c, q] of sum) { const d = Math.hypot(q[0], q[1], q[2]) <= 0.82 * q[3] && edge(q[4]); if (!d || Math.abs(d[0]) > 1.4) continue; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let f = -3; f <= 3; f++) near.add(c + a * SX + b * SY + f); }
    for (let l = 0; l < nl; l++) {
      const k = lk[3 * l], i = lk[3 * l + 1] & 255; let f = null;
      if (i <= 6) { const ax = (i - 1) >> 1, back = (i - 1) & 1, st = [SX, SY, 1][ax]; f = faces.get((back ? k - st : k) * 3 + ax); }
      if (!f) { const s = sum.get(k + CX[i] * SX + CY[i] * SY + CZ[i]); if (s) { const m = Math.hypot(s[0], s[1], s[2]); f = m > 0.82 * s[3] ? [s[0] / m, s[1] / m, s[2] / m] : edge(s[4]); } }
      if (f) { const w = Math.hypot(...f) < 1.5 && near.has(k + CX[i] * SX + CY[i] * SY + CZ[i]) ? 1.25 : 1; ln[3 * l] = f[0] * w; ln[3 * l + 1] = f[1] * w; ln[3 * l + 2] = f[2] * w; }
    }
    if (!resolved) e.walls(1, real);
    parts.forEach((p, i) => { if (!p.spin || !set.road || set.still) return; const r = p.p.radius; e.spin(i + 1, (p.at[0] - g.o[0]) / g.h + 0.5, (p.at[2] - g.o[2]) / g.h + 0.5, -U / (r / g.h)); });
    if (g.zoom) this.within(set.from); else if (lay) this.layered(); else e.start(U);
    this.gap = set.road ? this.under(at) : Infinity; this.steps = 0; this.hist = []; this.F = new Float64Array(parts.length * 3); this.Fn = 0;
    this.settle = Math.round((g.zoom ? 1.3 : 1.1) * g.passes); return this;
  }
  /** Fills a face of given air: f(x, y, z) → [rho', u, v, w] in grid units (rho' above 9: take the air's own). */
  face(k, f) {
    const e = this.e, g = this.g, [nx, ny, nz] = g.n, p = e.face(k); if (!p) throw new Error("This computer does not have enough free memory for this quality. Choose a quicker one."); const SY = nz + 2, n = k < 2 ? (ny + 2) * SY : k < 4 ? (nx + 2) * SY : (nx + 2) * (ny + 2), a = new Float32Array(e.memory.buffer, p, n * 4), X = (i) => g.o[0] + (i - 0.5) * g.h, Y = (j) => g.o[1] + (j - 0.5) * g.h, Z = (q) => g.o[2] + (q - 0.5) * g.h;
    for (let c = 0; c < n; c++) a.set(k < 2 ? f(X(k ? nx + 1 : 0), Y(Math.floor(c / SY)), Z(c % SY)) : k < 4 ? f(X(Math.floor(c / SY)), Y(k === 3 ? ny + 1 : 0), Z(c % SY)) : f(X(Math.floor(c / (ny + 2))), Y(c % (ny + 2)), Z(nz + 1)), c * 4);
  }
  seed(f) { const e = this.e, g = this.g, [nx, ny, nz] = g.n, m = new Float32Array(e.memory.buffer, e.ptr(2), this.N * 4); for (let x = 0; x < nx + 2; x++) for (let y = 0; y < ny + 2; y++) for (let z = 0; z < nz + 2; z++) { const k = x * this.SX + y * this.SY + z, v = f(g.o[0] + (x - 0.5) * g.h, g.o[1] + (y - 0.5) * g.h, g.o[2] + (z - 0.5) * g.h); m[k] = v[0] > 9 ? 0 : v[0]; m[k + this.N] = v[1]; m[k + 2 * this.N] = v[2]; m[k + 3 * this.N] = v[3]; } e.seed(); }
  /** Wind that changes with height. Steady air of uneven density moves like even air once its speed is multiplied by the
   *  root of its density (Yih): that is what the grid is given, so forces come out right and speeds are turned back later. */
  layered() {
    const g = this.g, U = this.U, base = this.set.road ? 0 : g.box.lo[2], l = this.set.layers, f = (x, y, z) => { const q = layerAt(l, Math.max(0, z - base)), s = Math.sqrt(q.dense) * U; return [99, q.wind * s, q.side * s, 0]; };
    this.face(0, f); if (g.cross) { this.face(2, f); this.face(3, f); } this.seed(f); this.dense = (z) => Math.sqrt(layerAt(l, Math.max(0, z - base)).dense);
  }
  /** A close-up: the faces of the box get the air of the bigger run. from: {grid, f} as sent to the screen. */
  within(from) {
    const U = this.U, o = [0, 0, 0, 0], l = this.set.layers, base = this.set.road ? 0 : this.g.box.lo[2], d = l?.length ? (z) => Math.sqrt(layerAt(l, Math.max(0, z - base)).dense) : () => 1; if (l?.length) this.dense = d; const f = (x, y, z) => { if (!sample(from.grid, from.f, x, y, z, o)) return [0, U, 0, 0]; const k = U * d(z); return [o[0] * 1.5 * U * U, o[1] * k, o[2] * k, o[3] * k]; };
    this.face(0, f); this.face(1, f); if (!this.g.half) this.face(2, f); this.face(3, f); this.face(4, f); this.seed(f);
  }
  /** The air gap below the design in cells: the middle one of all columns that have the design above and air at the road. */
  under(at) { const [nx, ny, nz] = this.g.n, l = [], sp = new Set(this.parts.map((p, i) => p.spin ? i + 1 : 0)); for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { let z = 0; while (z < nz && !this.solid[at(x, y, z)]) z++; if (z && z < nz && !sp.has(this.solid[at(x, y, z)])) l.push(z); } if (l.length < 6) return 0; l.sort((a, b) => a - b); return l[Math.floor(l.length * 0.35)]; }
  /** Runs n steps; keeps the force on every part. */
  run(n) {
    const e = this.e, avg = this.steps >= this.settle; new Float64Array(e.memory.buffer, e.ptr(3), 192).fill(0); e.step(n, avg ? 1 : 0); this.steps += n;
    const f = new Float64Array(e.memory.buffer, e.ptr(3), 192), row = this.parts.map((_, i) => [f[3 * i + 3] / n, f[3 * i + 4] / n, f[3 * i + 5] / n]);
    const tot = row.reduce((s, r) => [s[0] + r[0], s[1] + r[1], s[2] + r[2]], [0, 0, 0]);
    if (!Number.isFinite(tot[0])) throw new Error("The flow became unstable. Choose a finer quality or a simpler shape.");
    this.hist.push({ t: this.steps / this.g.passes, fx: tot[0], fz: tot[2], n, avg });
    if (avg) { row.forEach((r, i) => r.forEach((v, k) => { this.F[3 * i + k] += v * n; })); this.Fn += n; }
  }
  /** Lattice force to newtons at the chosen speed. */
  get unit() { const g = this.g; return g.air.rho * this.set.speed ** 2 / this.U ** 2 * g.h ** 2 * (g.half ? 2 : 1); }
  result() {
    const g = this.g, k = this.unit, q = 0.5 * g.air.rho * this.set.speed ** 2, n = this.Fn || 1, src = this.Fn ? this.F : null;
    const per = this.parts.map((p, i) => ({ id: p.id, name: p.name, drag: src ? src[3 * i] / n * k : 0, lift: src ? src[3 * i + 2] / n * k : 0, side: src ? (g.half ? 0 : src[3 * i + 1] / n * k) : 0 }));
    const last = this.hist.at(-1), drag = src ? per.reduce((s, p) => s + p.drag, 0) : (last ? last.fx * k : 0), lift = src ? per.reduce((s, p) => s + p.lift, 0) : (last ? last.fz * k : 0);
    // how much the averaged drag still moves: halves of the averaged part compared
    const a = this.hist.filter((h) => h.avg), m = a.length >> 1, mean = (l, f) => l.reduce((s, h) => s + h[f] * h.n, 0) / (l.reduce((s, h) => s + h.n, 0) || 1);
    const wobble = m > 2 ? Math.abs(mean(a.slice(0, m), "fx") - mean(a.slice(m), "fx")) * k / 2 : null;
    const ref = g.slice ? g.box.size[2] * g.h : g.area;     // a slice is one cell deep
    return { gapCells: this.gap, rho: g.air.rho, mach: this.set.speed / g.air.c, zoom: !!g.zoom, drag, lift, cd: drag / (q * ref), cl: lift / (q * ref), cda: drag / q, area: g.area, power: drag * this.set.speed, per, wobble, passes: this.steps / g.passes, averaging: !!src, re: g.re, half: g.half,
      cells: g.n[0] * g.n[1] * g.n[2], across: g.across, blockage: g.blockage, slice: g.slice };
  }
  /** Fields (rho', u, v, w per cell; speeds as a fraction of the wind), averaged once averaging has begun, or live for a slice. */
  fields(live = false) {
    const U = this.U, dz = this.dense && Array.from({ length: this.g.n[2] }, (_, k) => 1 / this.dense(this.g.o[2] + (k + 0.5) * this.g.h)), [nx, ny, nz] = this.g.n, e = this.e, out = new Float32Array(nx * ny * nz * 4), c = e.means();
    if (c && !live) { const m = new Float32Array(e.memory.buffer, e.ptr(2), this.N * 4); let o = 0; const d = 1 / c, w = d / U, r = d * 2 / (3 * U * U);
      for (let x = 1; x <= nx; x++) for (let y = 1; y <= ny; y++) for (let z = 1; z <= nz; z++) { const k = x * this.SX + y * this.SY + z; const q = dz ? w * dz[z - 1] : w; out[o++] = m[k] * r; out[o++] = m[k + this.N] * q; out[o++] = m[k + 2 * this.N] * q; out[o++] = m[k + 3 * this.N] * q; }
      return out; }
    if (!this.buf) { this.buf = e.alloc(out.byteLength); if (!this.buf) throw new Error("Out of memory"); }
    e.fields(this.buf, 0); const f = new Float32Array(e.memory.buffer, this.buf, out.length);
    for (let i = 0; i < f.length; i += 4) { out[i] = f[i] * 2 / (3 * U * U); out[i + 1] = f[i + 1] / U; out[i + 2] = f[i + 2] / U; out[i + 3] = f[i + 3] / U; }
    return out;            // [pressure coefficient, u, v, w]
  }
}
