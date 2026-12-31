// Kimi Lab: an electric car's battery pack. Every cell makes heat (current squared times a resistance that falls as it
// warms), passes it through itself and the cooling surface to the coolant, and the coolant warms along its way.
import { channel, COOLANTS } from "./coolant.js";
import { clamp } from "./geometry.js";
export const CELLS = { "18650": { name: "18650 (small)", d: 0.0184, L: 0.065, ah: 3.4, r: 0.034, m: 0.048 }, "21700": { name: "21700 (common)", d: 0.0211, L: 0.07, ah: 5, r: 0.021, m: 0.07 }, "4680": { name: "4680 (large)", d: 0.046, L: 0.08, ah: 23.3, r: 0.0042, m: 0.355 } };
export const DUTIES = {
  charge: { name: "Fast charging", mins: 25, c: (t, k) => k * Math.min(1, Math.exp(-(t - 6 / k * 1.2) / 14)) }, track: { name: "Track laps", mins: 20, c: (t, k) => { const s = (t * 60) % 90; return s < 28 ? k * 1.5 : s < 40 ? -k * 0.9 : s < 62 ? k * 1.35 : s < 72 ? -k * 0.8 : k * 0.5; } },
  climb: { name: "Towing uphill", mins: 40, c: (t, k) => k }, city: { name: "City driving", mins: 40, c: (t, k) => { const s = (t * 60) % 60; return s < 12 ? k : s < 34 ? k * 0.2 : s < 42 ? -k * 0.6 : 0; } },
};
export const KR = 1.0, KZ = 26, CP = 950;          // a wound cell: poor across its layers, good along them (W/m·K)
export function solve(p) {
  const c = CELLS[p.cell], pitch = c.d * (1 + p.gap / 100), nx = p.cols, ny = p.rows, n = nx * ny, series = p.serpentine ? [4, 3, 2, 1].find((k) => ny % k === 0) : 1, lanes = ny / series, fl = p.method === "air" ? "air" : p.method === "immersion" ? "oil" : p.coolant, fluid = COOLANTS[fl];
  const Q = p.flow / 60000 * (fl === "air" ? 100 : 1), Lp = nx * pitch * series, As = Math.PI * c.d * c.L, Ab = Math.PI / 4 * c.d ** 2; let ch, Rin, Rout, area;     // air: the slider is ×100 litres a minute
  if (p.method === "plate") { ch = channel(fl, Q / lanes, pitch * 0.8, p.height / 1000, Lp, p.inlet); area = pitch * pitch * 0.8 * 1.5; Rin = c.L / (3 * KZ * Ab); Rout = 0.001 / (3 * Ab) + 1 / (ch.h * area); }           // cooled at the bottom, through a 1 mm pad
  else if (p.method === "ribbon") { ch = channel(fl, Q / lanes, p.height / 1000, c.L * 0.85, Lp, p.inlet); area = c.d * Math.PI * 0.3 * c.L * 0.85; Rin = 1 / (8 * Math.PI * KR * c.L) / 0.55; Rout = 0.0006 / (2 * area) + 1 / (ch.h * area); }      // a ribbon touches 30 % of the side
  else { const g = Math.max(pitch - c.d, 0.0005); ch = channel(fl, Q / lanes, g, c.L, Lp, p.inlet); ch.h *= 1.35; area = As * 0.8; Rin = 1 / (8 * Math.PI * KR * c.L); Rout = 1 / (ch.h * area); }                                       // all round the cell, stirred by the rows
  const R = Rin + Rout, mc = c.m * CP, d = DUTIES[p.duty], dt = 1, steps = Math.round(d.mins * 60), T = new Float32Array(n).fill(p.start), Tf = new Float32Array(n), hist = [], frames = [], cap = Q * fluid.rho * fluid.cp / lanes, k = Math.exp(-dt / (R * mc)), out = [];
  let Tmax = -1e9, spread = 0, heatSum = 0, over = null, hot = 0, took = 0, age = 0;
  for (let s = 0; s <= steps; s++) { const I = d.c(s / 60, p.rate) * c.ah; let mx = -1e9, mn = 1e9, q = 0, tout = 0;
    for (let l = 0; l < lanes; l++) { let tf = p.inlet; for (let w = 0; w < series; w++) for (let i = 0; i < nx; i++) { const row = l * series + w, x = w % 2 ? nx - 1 - i : i, id = row * nx + x, r = c.r * Math.exp(1400 * (1 / (T[id] + 273) - 1 / 298)), g = I * I * r;
        // the cell against its coolant, exactly over the step; the coolant warms by what it takes
        const eq = tf + g * R, was = T[id]; T[id] = eq + (T[id] - eq) * k; const to = g - (T[id] - was) * mc / dt; tf += to / cap; Tf[id] = tf; q += g; const core = T[id] + g * Rin * 0.5; if (core > mx) { mx = core; hot = id; } mn = Math.min(mn, T[id]); took += to * dt; age += 2 ** ((T[id] - 25) / 10); } tout += tf / lanes; }
    heatSum += q * dt; Tmax = Math.max(Tmax, mx); spread = Math.max(spread, mx - mn); if (over === null && mx > 60) over = s / 60; if (s % 15 === 0) { hist.push([s / 60, mx, mn, tout, q]); frames.push(Float32Array.from(T)); } }
  const pump = ch.dp * Q / 0.45, wh = n * c.ah * 3.65, stored = [...T].reduce((s, t) => s + (t - p.start) * mc, 0);
  return { tmax: Tmax, spread, pump, dp: ch.dp / 1000, heat: heatSum / steps / 1000, peak: Math.max(...hist.map((h) => h[4])) / 1000, over, energy: wh / 1000, cells: n, mass: n * c.m, tout: hist.at(-1)[3], h: ch.h, re: ch.re, v: ch.v, series, wear: age / n / (steps + 1), hist, frames, pitch, cell: c, nx, ny, R, Rin, Rout, hot, balance: (heatSum - took - stored) / heatSum, area, inlet: p.inlet, method: p.method, qhot: (() => { const i = p.rate * c.ah; return i * i * c.r * Math.exp(1400 * (1 / (Math.min(Tmax, 90) + 273) - 1 / 298)); })(), limitR: clamp(R, 0, 1e3) };
}
