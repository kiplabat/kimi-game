// Kimi Lab: an electric motor held at a torque and speed. Losses from its size (copper from the current its torque
// needs, iron by Bertotti's two terms), then a network of heat paths from the windings to the coolant.
import { channel } from "./coolant.js";
export const STEELS = { standard: { name: "Standard steel, 0.50 mm", w: 5.3, eddy: 0.42 }, good: { name: "Thin steel, 0.35 mm", w: 2.6, eddy: 0.3 }, best: { name: "Very thin steel, 0.20 mm", w: 2.1, eddy: 0.16 } };
const RHOCU = 1.72e-8;
export function geometry(p) { const D = p.gap / 1000, L = p.length / 1000, slot = 0.17 * D, yoke = 0.095 * D, Ds = D + 2 * (slot + yoke), wall = 0.004, dep = p.depth / 1000; return { D, L, slot, yoke, Ds, wall, dep, Dh: Ds + 2 * (wall + dep + 0.003), pp: 4, end: 0.32 * D }; }
export function losses(p, g, Tw) {
  const T = p.torque, B = 0.82, kw = 0.92, A = T * Math.SQRT2 / (Math.PI / 2 * g.D ** 2 * g.L * B * kw), slots = Math.PI * (g.D + g.slot) * g.slot * 0.5, J = A * Math.PI * g.D / (slots * p.fill / 100), f = p.rpm / 60 * g.pp;
  const rho = RHOCU * (1 + 0.00393 * (Tw - 20)), turn = 1 + 2 * g.end * 1.1 / g.L, skin = 1 + 0.55 * (f / 1000) ** 1.6 * (p.hairpin ? 1.7 : 0.6), act = J * J * rho * slots * p.fill / 100 * g.L, cuA = act * skin, cuE = act * (turn - 1);
  const st = STEELS[p.steel], at = (Bk, m) => m * st.w * ((1 - st.eddy) * (f / 50) + st.eddy * (f / 50) ** 2) * (Bk / 1.5) ** 2, my = 7650 * Math.PI * (g.Ds - g.yoke) * g.yoke * g.L, mt = 7650 * Math.PI * (g.D + g.slot) * g.slot * 0.5 * g.L, weak = p.rpm > 6000 ? (6000 / p.rpm) ** 0.8 : 1, fe = 2.2 * (at(1.45 * weak, my) + at(1.6 * weak, mt));
  const mag = 0.08 * fe + T * p.rpm * 1e-6 * 1.5, wind = 1.2e-3 * Math.PI * 1.2 * (p.rpm * Math.PI / 30) ** 3 * (g.D / 2) ** 4 * g.L;
  return { J: J / 1e6, cuA, cuE, fe, mag, wind, total: cuA + cuE + fe + mag + wind, out: T * p.rpm * Math.PI / 30, f, A };
}
export function solve(p) {
  const g = geometry(p), Q = p.flow / 60000, turns = Math.max(2, Math.round(g.L / 0.022)), w = g.L / turns * 0.75, ch = channel(p.coolant, Q, w, g.dep, Math.PI * g.Dh * turns, p.inlet), Aj = Math.PI * (g.Ds + 2 * g.wall) * g.L * 0.75 * 1.6;
  const slotA = Math.PI * (g.D + g.slot) * 0.5 * g.L + 2 * 48 * g.slot * g.L;                                   // slot walls the copper touches (48 slots)
  const Rws = (0.0003 / 0.2 + g.slot * 0.12 / (p.potted ? 1.4 : 0.6)) / slotA, Rsh = (g.yoke / 2 / 28 + 1 / 2500) / (Math.PI * g.Ds * g.L), Rhc = 1 / (ch.h * Aj) + g.wall / 160 / (Math.PI * g.Ds * g.L), Rwe = (g.L / 4 + g.end / 2) / (390 * Math.PI * (g.D + g.slot) * g.slot * 0.5 * p.fill / 100);
  const v = p.rpm * Math.PI / 30 * g.D / 2, he = 15 * (1 + 0.35 * v ** 0.7), Ae = 4 * Math.PI * (g.D + g.slot) * g.end, ho = p.spray > 0 ? 220 * p.spray ** 0.55 : 0, Rrs = 1 / (Math.max(60, 9 * v ** 0.65) * Math.PI * g.D * g.L), Rair = 1 / (he * Ae * 1.4);
  // nodes: 0 winding in the slots, 1 end windings, 2 stator iron, 3 rotor and magnets; the coolant (and the oil) are the sinks
  const heatC = Q * 1060 * 3400, run = (torque) => { let T = [90, 90, 70, 80], l; for (let it = 0; it < 40; it++) { l = losses({ ...p, torque }, g, Math.max(T[0], T[1])); const tc = p.inlet + l.total / heatC / 2, oil = p.inlet + 10; const G = Array.from({ length: 4 }, () => [0, 0, 0, 0]), q = [l.cuA, l.cuE, l.fe, l.mag + l.wind];
      const link = (a, b, R) => { G[a][a] += 1 / R; G[b][b] += 1 / R; G[a][b] -= 1 / R; G[b][a] -= 1 / R; }, sink = (a, R, t) => { G[a][a] += 1 / R; q[a] += t / R; };
      link(0, 1, Rwe); link(0, 2, Rws); link(2, 3, Rrs); link(1, 3, Rair * 2); sink(2, Rsh + Rhc, tc); sink(1, Rair * 2, tc + 15); if (ho) { sink(1, 1 / (ho * Ae), oil); sink(3, 1 / (ho * 0.5 * Math.PI * g.D * g.end * 2), oil); }
      const n = gauss(G, q).map((x) => Math.min(x, 900)); T = T.map((t, i) => t + 0.7 * (n[i] - t)); } return { T, l }; };
  const { T, l } = run(p.torque), ok = (t) => { const r = run(t).T; return Math.max(r[0], r[1]) < 180 && r[3] < 150; }; let lo = 0, hi = 4 * p.torque + 50; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  const tw = Math.max(T[0], T[1]); return { winding: tw, slotT: T[0], endT: T[1], stator: T[2], magnet: T[3], loss: l.total / 1000, split: l, eta: l.out / (l.out + l.total) * 100, power: l.out / 1000, hold: lo, holdPower: lo * p.rpm * Math.PI / 30000, pump: ch.dp * Q / 0.45, dp: ch.dp / 1000, h: ch.h, re: ch.re, tout: p.inlet + l.total / heatC, J: l.J, g, turns, w, density: l.out / 1000 / (Math.PI / 4 * g.Dh ** 2 * (g.L + 2 * g.end) * 1000), tc: p.inlet + l.total / heatC / 2, hj: ch.h, Aj, ho, he,
    balance: (() => { const s = (T[2] - (p.inlet + l.total / heatC / 2)) / (Rsh + Rhc) + (T[1] - (p.inlet + l.total / heatC / 2 + 15)) / (Rair * 2) + (ho ? (T[1] - p.inlet - 10) * ho * Ae + (T[3] - p.inlet - 10) * ho * 0.5 * Math.PI * g.D * g.end * 2 : 0); return (l.total - s) / l.total; })() };
}
function gauss(A, b) { const n = b.length; b = [...b]; for (let c = 0; c < n; c++) for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) b[r] -= A[r][k] * b[k]; b[r] /= A[r][r]; } return b; }
