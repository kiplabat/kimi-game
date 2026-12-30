// Kimi Lab: the wind tunnel. Turns a design into a grid for the airflow solver (core/lbm.c) and its numbers back into
// newtons. Runs in a worker in the app and in node for the tests.
import { bounds, frontal, area, partMeshes, symmetric, voxelize } from "./geometry.js";

export const QUALITY = { quick: 160e3, normal: 480e3, fine: 1.4e6, finest: 3.2e6 };
const U = 0.08;                         // the wind in cells per step (Mach 0.14 on the grid: compressibility under 1 %)
const round4 = (v) => Math.max(8, Math.round(v / 4) * 4);

/** Air at a temperature (°C) and pressure (Pa): density, viscosity (Sutherland), speed of sound. */
export function air(tempC = 15, p = 101325) {
  const T = tempC + 273.15, rho = p / (287.05 * T), mu = 1.458e-6 * T ** 1.5 / (T + 110.4); return { rho, mu, nu: mu / rho, c: Math.sqrt(1.4 * 287.05 * T) };
}

/** The tunnel around a design: size, cells, half or whole. set: {speed m/s, road, temp, quality, slice} */
export function plan(parts, set) {
  const meshes = parts.map(partMeshes), all = meshes.flat(), b = bounds(all), A = frontal(all), a = air(set.temp ?? 15);
  const [L, W, H] = b.size, s = set.slice ? Math.max(H, 0.6 * L) : Math.max(Math.sqrt(A), 0.3 * Math.sqrt(L * W)), half = !set.slice && symmetric(parts);
  const up = 1.6 * s + 0.25 * L, down = 3.2 * s + 0.55 * L, gap = set.road ? Math.max(0, b.lo[2]) : 2.2 * s;
  const len = up + L + down, tall = (set.road ? gap + H : H + 2.2 * s) + 2.6 * s, side = W + 4.4 * s;
  let n, h;
  if (set.slice) { h = Math.sqrt(len * tall / (set.cells || 56000)); n = [Math.round(len / h), 1, round4(tall / h)]; }
  else { const wide = half ? side / 2 : side; h = Math.cbrt(len * tall * wide / (set.cells || QUALITY[set.quality] || QUALITY.normal)); n = [Math.round(len / h), Math.max(8, Math.round(wide / h)), round4(tall / h)]; }
  const o = [b.lo[0] - up, set.slice ? -h / 2 : half ? 0 : (b.lo[1] + b.hi[1]) / 2 - n[1] * h / 2, set.road ? 0 : b.lo[2] - gap];
  return { n, h, o, half, slice: !!set.slice, meshes, box: b, area: A, wet: all.reduce((t, m) => t + area(m), 0), air: a, re: set.speed * L / a.nu,
    length: L, blockage: set.slice ? H / tall : A / (side * tall), passes: n[0] / U, across: Math.min(W, H) / h };
}

/** The direction of a sharp edge between faces with these normals, twice as long as a normal (the solver tells them apart by that). */
function edge(ns) {
  let best = null, sin = 0.3;
  for (let a = 0; a < ns.length; a++) for (let b = a + 1; b < ns.length; b++) { const [p, q] = [ns[a], ns[b]], c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], m = Math.hypot(...c); if (m > sin) { sin = m; best = c.map((v) => 2 * v / m); } }
  return best;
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
    if (!e.init(nx, ny, nz, Math.min(links, Math.ceil(solid.length * 1.5) + 4096))) throw new Error("This computer does not have enough free memory for this quality. Choose a quicker one.");
    new Uint8Array(e.memory.buffer, e.ptr(0), solid.length).set(solid); this.solid = solid;
    const Lc = g.length / g.h, real = U * Lc / g.re, resolved = real > 4e-3, nu = Math.max(real, 1e-4), v = new Float32Array(e.memory.buffer, e.ptr(1), nx + 2);
    for (let x = 0; x < nx + 2; x++) { const s = Math.max(0, (x - nx * 0.9) / (nx * 0.1)); v[x] = nu + s * s * 0.1; }
    e.config(U, set.road ? U : 0, set.road ? 1 : 0, 1, 1, resolved ? 0 : 0.12); this.resolved = resolved;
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
    parts.forEach((p, i) => { if (!p.spin || !set.road) return; const r = p.p.radius; e.spin(i + 1, (p.at[0] - g.o[0]) / g.h + 0.5, (p.at[2] - g.o[2]) / g.h + 0.5, -U / (r / g.h)); });
    e.start(U); this.steps = 0; this.hist = []; this.F = new Float64Array(parts.length * 3); this.Fn = 0;
    this.settle = Math.round(1.1 * g.passes); return this;
  }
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
  get unit() { const g = this.g; return g.air.rho * this.set.speed ** 2 / U ** 2 * g.h ** 2 * (g.half ? 2 : 1); }
  result() {
    const g = this.g, k = this.unit, q = 0.5 * g.air.rho * this.set.speed ** 2, n = this.Fn || 1, src = this.Fn ? this.F : null;
    const per = this.parts.map((p, i) => ({ id: p.id, name: p.name, drag: src ? src[3 * i] / n * k : 0, lift: src ? src[3 * i + 2] / n * k : 0, side: src ? (g.half ? 0 : src[3 * i + 1] / n * k) : 0 }));
    const last = this.hist.at(-1), drag = src ? per.reduce((s, p) => s + p.drag, 0) : (last ? last.fx * k : 0), lift = src ? per.reduce((s, p) => s + p.lift, 0) : (last ? last.fz * k : 0);
    // how much the averaged drag still moves: halves of the averaged part compared
    const a = this.hist.filter((h) => h.avg), m = a.length >> 1, mean = (l, f) => l.reduce((s, h) => s + h[f] * h.n, 0) / (l.reduce((s, h) => s + h.n, 0) || 1);
    const wobble = m > 2 ? Math.abs(mean(a.slice(0, m), "fx") - mean(a.slice(m), "fx")) * k / 2 : null;
    const ref = g.slice ? g.box.size[2] * g.h : g.area;     // a slice is one cell deep
    return { drag, lift, cd: drag / (q * ref), cl: lift / (q * ref), cda: drag / q, area: g.area, power: drag * this.set.speed, per, wobble, passes: this.steps / g.passes, averaging: !!src, re: g.re, half: g.half,
      cells: g.n[0] * g.n[1] * g.n[2], across: g.across, blockage: g.blockage, slice: g.slice };
  }
  /** Fields (rho', u, v, w per cell; speeds as a fraction of the wind), averaged once averaging has begun, or live for a slice. */
  fields(live = false) {
    const [nx, ny, nz] = this.g.n, e = this.e, out = new Float32Array(nx * ny * nz * 4), c = e.means();
    if (c && !live) { const m = new Float32Array(e.memory.buffer, e.ptr(2), this.N * 4); let o = 0; const d = 1 / c, w = d / U, r = d * 2 / (3 * U * U);
      for (let x = 1; x <= nx; x++) for (let y = 1; y <= ny; y++) for (let z = 1; z <= nz; z++) { const k = x * this.SX + y * this.SY + z; out[o++] = m[k] * r; out[o++] = m[k + this.N] * w; out[o++] = m[k + 2 * this.N] * w; out[o++] = m[k + 3 * this.N] * w; }
      return out; }
    if (!this.buf) { this.buf = e.alloc(out.byteLength); if (!this.buf) throw new Error("Out of memory"); }
    e.fields(this.buf, 0); const f = new Float32Array(e.memory.buffer, this.buf, out.length);
    for (let i = 0; i < f.length; i += 4) { out[i] = f[i] * 2 / (3 * U * U); out[i + 1] = f[i + 1] / U; out[i + 2] = f[i + 2] / U; out[i + 3] = f[i + 3] / U; }
    return out;            // [pressure coefficient, u, v, w]
  }
}
