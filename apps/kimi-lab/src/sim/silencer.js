// Kimi Lab: a silencer (muffler) for an exhaust or a duct. Plane-wave transfer matrices for the loss at every
// frequency, a wave picture by finite differences on its cross-section, and an estimate of what a person hears.
import { aWeight } from "./sound.js";
// complex numbers as [re, im]
const add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sc = (a, s) => [a[0] * s, a[1] * s];
const csqrt = (z) => { const m = Math.hypot(...z), r = Math.sqrt((m + z[0]) / 2), i = Math.sqrt(Math.max(0, (m - z[0]) / 2)); return [r, z[1] < 0 ? -i : i]; }, ccos = (z) => [Math.cos(z[0]) * Math.cosh(z[1]), -Math.sin(z[0]) * Math.sinh(z[1])], csin = (z) => [Math.sin(z[0]) * Math.cosh(z[1]), Math.cos(z[0]) * Math.sinh(z[1])];
const mm = (A, B) => [add(mul(A[0], B[0]), mul(A[1], B[2])), add(mul(A[0], B[1]), mul(A[1], B[3])), add(mul(A[2], B[0]), mul(A[3], B[2])), add(mul(A[2], B[1]), mul(A[3], B[3]))];
export const gas = (tC) => { const T = tC + 273.15; return { rho: 101325 / 287 / T, c: Math.sqrt(1.4 * 287 * T * (tC > 200 ? 0.97 : 1)) }; };

/** The sections along the way: [{L, S}] pipes and chambers, with a branch at the start of some. */
export function layout(p) {
  const d = p.pipe / 1000, D = Math.max(p.body, p.pipe * 1.05) / 1000, L = p.length / 1000, n = p.chambers, S = Math.PI / 4 * d * d, Sc = Math.PI / 4 * D * D, tube = 0.05, out = [], free = L - (n - 1) * tube;
  // unequal chambers cover for each other's gaps
  const w = Array.from({ length: n }, (_, i) => 1 + (i - (n - 1) / 2) * 0.28), sum = w.reduce((a, b) => a + b, 0); w.forEach((x, i) => { out.push({ L: free * x / sum, S: Sc, D, chamber: true }); if (i < n - 1) out.push({ L: tube, S, D: d }); });
  return { d, D, L, S, Sc, out };
}
/** Transmission loss (dB) at f. */
export function loss(p, f, g = gas(p.temp)) {
  const y = layout(p), w = 2 * Math.PI * f, k = w / g.c, Z0 = g.rho * g.c / y.S; let M = [[1, 0], [0, 0], [0, 0], [1, 0]];
  if (p.side > 0) { const V = p.side / 1000, Sn = Math.PI / 4 * (0.45 * y.d) ** 2, f0 = p.tune, Le = Sn * g.c ** 2 / (V * (2 * Math.PI * f0) ** 2), X = w * g.rho * Le / Sn - g.rho * g.c ** 2 / (V * w), Rr = g.rho * g.c / Sn * 0.02; M = mm(M, [[1, 0], [0, 0], div([1, 0], [Rr, X]), [1, 0]]); }      // a side chamber tuned to one note
  for (const e of y.out) { let kc = [k, -k * 0.002], Zc = [g.rho * g.c / e.S, 0];
    if (e.chamber && p.packing > 0) { // packed round a perforated tube: the gas passage stays open, its wall takes up sound (Miki's fibre model, locally reacting)
      const t = Math.min(p.packing / 1000, (e.D - y.d) / 2), Di = e.D - 2 * t, Si = Math.PI / 4 * Di * Di, X = f / 12000 * (1 / 1), z = [g.rho * g.c * (1 + 0.07 * X ** -0.632), -g.rho * g.c * 0.107 * X ** -0.632], kp = [k * (1 + 0.109 * X ** -0.618), -k * 0.16 * X ** -0.618], kd = sc(kp, t), cot = div(ccos(kd), csin(kd)), Zs = mul([0, -1], mul(z, cot)), beta = div([g.rho * g.c, 0], Zs);
      kc = csqrt(add([k * k, 0], mul([0, -1], sc(beta, k * Math.PI * Di / Si)))); if (kc[1] > 0) kc = sc(kc, -1); Zc = sc(div([k, 0], kc), g.rho * g.c / Si); }
    const kl = sc(kc, e.L), c = ccos(kl), s = csin(kl); M = mm(M, [c, mul([0, 1], mul(Zc, s)), mul([0, 1], div(s, Zc)), c]); }
  const t = add(add(M[0], sc(M[1], 1 / Z0)), add(sc(M[2], Z0), M[3])); return Math.max(0, 20 * Math.log10(Math.hypot(...t) / 2));
}
/** What the engine sends in: its firing note and overtones, dB inside the pipe, falling 6 dB for every doubling (an assumption: engines differ). */
export function source(p) { const f1 = p.firing, out = []; for (let n = 1; n <= 40 && n * f1 < 5000; n++) out.push([n * f1, 160 - 6 * Math.log2(n) - (n % 2 ? 0 : 1.5)]); return out; }
export function solve(p) {
  const g = gas(p.temp), y = layout(p), curve = []; for (let i = 0; i <= 240; i++) { const f = 20 * (5000 / 20) ** (i / 240); curve.push([f, loss(p, f, g)]); }
  // at 7.5 m from the tailpipe, over the ground: sound power in the pipe, what the open end lets out, spreading
  const hear = (cut) => source(p).map(([f, l]) => { const ka = 2 * Math.PI * f / g.c * y.d / 2, out = 4 * ka * ka / (1 + ka) ** 2 > 1 ? 1 : 4 * (ka / 2) ** 2 / (1 + (ka / 2) ** 2) ** 1; return [f, l + 10 * Math.log10(y.S * Math.min(1, Math.max(out, 1e-4))) - 10 * Math.log10(2 * Math.PI * 7.5 ** 2) - (cut ? loss(p, f, g) : 0)]; });
  const tot = (l) => 10 * Math.log10(l.reduce((s, [f, v]) => s + 10 ** ((v + aWeight(f)) / 10), 0)), open = hear(false), quiet = hear(true), v = p.flow / 1000 / g.rho / y.S, m = y.S / y.Sc, one = (1 - m) ** 2 + 0.5 * (1 - m);
  const back = (one * p.chambers + 0.02 * y.L / y.d) * g.rho * v * v / 2; let e = 0; for (let f = 60; f <= 1000; f += 5) e += loss(p, f, g) / 189;
  return { open: tot(open), level: tot(quiet), cut: tot(open) - tot(quiet), mean: e, back: back / 1000, speed: v, mach: v / g.c, valid: 1.84 * g.c / (Math.PI * y.D), curve, tonesOpen: open, tones: quiet, layout: y, gas: g, atFiring: loss(p, p.firing, g), volume: y.Sc * y.L * 1000 + p.side };
}

/** The wave picture: pressure and velocity on a staggered grid over radius and length, a steady tone from the left. */
export class Waves {
  constructor(p, f) { this.p = p; this.f = f; const y = layout(p), g = this.g = gas(p.temp), h = this.h = Math.max(y.D / 2 / 26, (y.L + 0.4) / 420), pad = 0.2; this.nr = Math.max(4, Math.round(y.D / 2 / h)); this.nx = Math.round((y.L + 2 * pad) / h); this.t = 0;
    const { nr, nx } = this, rp = Math.max(1, Math.round(y.d / 2 / h)), rad = this.rad = new Int32Array(nx); for (let i = 0; i < nx; i++) { let x = (i + 0.5) * h - pad, r = rp; if (x >= 0 && x < y.L) for (const e of y.out) { if (x < e.L) { r = Math.max(1, Math.round(e.D / 2 / h)); break; } x -= e.L; } rad[i] = r; }
    this.P = new Float32Array(nx * nr); this.U = new Float32Array((nx + 1) * nr); this.V = new Float32Array(nx * (nr + 1)); this.dt = 0.6 * h / g.c; this.in = 0; this.out = 0; this.rp = rp; this.pack = p.packing > 0 ? Math.max(1, Math.round(Math.min(p.packing / 1000, (y.D - y.d) / 2) / h)) : 0; this.env = new Float32Array(nx * nr); }
  step(n = 1) { const { nx, nr, P, U, V, rad, g, h, dt } = this, a = dt / (g.rho * h), b = dt * g.rho * g.c ** 2 / h, w = 2 * Math.PI * this.f, Y = 1 / (g.rho * g.c), damp = this.pack ? Math.exp(-dt * 12000 / g.rho) : 1;
    for (; n--;) { this.t += dt; const ramp = Math.min(1, this.t * this.f / 2), s = Math.sin(w * this.t) * ramp;
      for (let i = 1; i < nx; i++) { const r = Math.min(rad[i], rad[i - 1]); for (let j = 0; j < r; j++) { U[i * nr + j] -= a * (P[i * nr + j] - P[(i - 1) * nr + j]); if (damp < 1 && rad[i] > this.rp && j >= rad[i] - this.pack) U[i * nr + j] *= damp; } }
      for (let j = 0; j < rad[0]; j++) U[j] = Y * (2 * s - P[j]);                                                  // sends the tone in, lets echoes out
      for (let j = 0; j < rad[nx - 1]; j++) U[nx * nr + j] = Y * P[(nx - 1) * nr + j];
      for (let i = 0; i < nx; i++) for (let j = 1; j < rad[i]; j++) { V[i * (nr + 1) + j] -= a * (P[i * nr + j] - P[i * nr + j - 1]); if (damp < 1 && rad[i] > this.rp && j >= rad[i] - this.pack) V[i * (nr + 1) + j] *= damp; }
      for (let i = 0; i < nx; i++) for (let j = 0; j < rad[i]; j++) { const q = i * nr + j, k = i * (nr + 1) + j; P[q] -= b * (U[q + nr] - U[q] + ((j + 1) * V[k + 1] - j * V[k]) / (j + 0.5)); const e = Math.abs(P[q]); this.env[q] = Math.max(this.env[q] * (1 - this.f * dt * 0.5), e); } } }
  /** Loss measured on the picture once it has settled: against the steady wave that goes in. */
  get loss() { return -20 * Math.log10(Math.max(1e-6, this.env[(this.nx - 2) * this.nr])); }
}
