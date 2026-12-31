// Kimi Lab: a piston engine, one cylinder followed through a cycle a quarter of a degree at a time. First law for the
// trapped gas with a specific heat that rises with temperature, Wiebe burning, Woschni heat loss, Douglas–Eyzat knock.
// Left out: dissociation and detailed gas exchange, so peak temperature and power read a little high.
import { clamp } from "./geometry.js";
export const FUELS = {
  petrol: { name: "Petrol (95)", lhv: 43.4e6, afr: 14.6, on: 95, co2: 3.09 }, premium: { name: "Racing petrol (102)", lhv: 43e6, afr: 14.4, on: 102, co2: 3.09 }, ethanol: { name: "Ethanol", lhv: 26.8e6, afr: 9, on: 109, co2: 1.91 },
  methanol: { name: "Methanol", lhv: 19.9e6, afr: 6.45, on: 109, co2: 1.37 }, lpg: { name: "Bottled gas (LPG)", lhv: 46.1e6, afr: 15.6, on: 108, co2: 3.0 }, hydrogen: { name: "Hydrogen", lhv: 120e6, afr: 34.3, on: 130, co2: 0 }, ammonia: { name: "Ammonia with a little hydrogen", lhv: 20.5e6, afr: 6.3, on: 125, co2: 0 }, biodiesel: { name: "Biodiesel", lhv: 37.5e6, afr: 12.5, on: 0, co2: 0.4, ci: true },
  gas: { name: "Natural gas", lhv: 50e6, afr: 17.2, on: 122, co2: 2.75 }, diesel: { name: "Diesel", lhv: 42.6e6, afr: 14.5, on: 0, co2: 3.16, ci: true },
};
const R = 287, cv = (T) => R / (0.35 - 6e-5 * T + 1e-8 * T * T), RAD = Math.PI / 180;     // gamma = 1.35 - 6e-5 T + 1e-8 T² (Brunt)

/** o.ideal: no heat loss, instant burn, constant gamma – to compare with the textbook limit. */
export function cycle(p, o = {}) {
  const f = FUELS[p.fuel], B = p.bore / 1000, S = p.stroke / 1000, A = Math.PI / 4 * B * B, Vd = A * S, r = p.cr, Vc = Vd / (r - 1), l = 1.65 * S, a = S / 2, N = p.rpm / 60, Up = 2 * S * N;
  const vol = (t) => { const s = a * Math.cos(t * RAD) + Math.sqrt(l * l - (a * Math.sin(t * RAD)) ** 2); return Vc + A * (l + a - s); };      // t: degrees from top dead centre of combustion
  const pin = p.map * 1e5 * (0.97 - 0.0009 * Math.max(0, Up - 8) ** 2), boosted = p.map > 1.0, tb = 298 * (1 + (Math.max(1, p.map) ** 0.2857 - 1) / 0.72), Tin = 298 + (tb - 298) * 0.3, pex = 1.05e5 + (boosted ? 0.7 * (p.map - 1) * 1e5 : 0) + 25 * Up * Up;
  const ivc = -180 + p.late, xr = o.ideal ? 0 : clamp(1 / r * (pex / pin) ** (1 / 1.3) * Tin / 900 * 1.3, 0.01, 0.3), T0 = o.ideal ? 300 : (Tin + 25) * (1 - xr) + 900 * xr, V0 = vol(ivc), m = pin * V0 / (R * T0), mf = m * (1 - xr) / (1 + p.lambda * f.afr), eff = 0.97 * Math.min(1, p.lambda * 1.02), Qf = o.ideal ? o.q * m : mf * f.lhv * eff;
  const start = f.ci ? -p.spark + 4 : -p.spark, dur = p.burn, Tw = 273 + p.wall, cvf = o.ideal ? () => R / 0.4 : cv, dt = 0.25, dts = dt / (360 * N), h = [];
  let T = T0, P = pin, W = 0, Qw = 0, knock = 0, hs = 0, hts = 0, pmax = 0, Tmax = 0, xb = 0; const pm = (V) => pin * (V0 / V) ** 1.33;
  const wiebe = (t) => o.ideal ? (t >= 0 ? 1 : 0) : t <= start ? 0 : 1 - Math.exp(-5 * ((t - start) / dur) ** 3);
  // intake stroke past bottom dead centre and exhaust are at port pressure: pumping work is added below
  for (let t = ivc; t < 180 - (o.ideal ? 0 : 0); t += dt) {
    const V = vol(t), V2 = vol(t + dt), dV = V2 - V, x2 = wiebe(t + dt), dQ = Qf * (x2 - xb); let dq = 0;
    if (!o.ideal) { const w = 2.28 * Up + 3.24e-3 * Math.max(0, P - pm(V)) * Vd * T0 / (pin * V0), hc = 3.26 * B ** -0.2 * (P / 1000) ** 0.8 * T ** -0.55 * Math.max(w, 0.5) ** 0.8, As = 2 * A + Math.PI * B * (V - Vc) / A; dq = hc * As * (T - Tw) * dts; hs += hc; hts += hc * T; h.n = (h.n || 0) + 1; }
    // midpoint step
    const c = m * cvf(T), Tm = T + (dQ - dq - P * dV) / c / 2, Pm = m * R * Tm / (V + dV / 2); T += (dQ - dq - Pm * dV) / (m * cvf(Tm)); P = m * R * T / V2; W += Pm * dV; Qw += dq; xb = x2;
    if (!f.ci && !o.ideal && xb < 0.85) { const Tu = T0 * (P / pin) ** (0.34 / 1.34), tau = 17.68 * (f.on / 100) ** 3.402 * (P / 101325) ** -1.7 * Math.exp(3800 / Tu); knock += dts * 1000 / tau; }
    pmax = Math.max(pmax, P); Tmax = Math.max(Tmax, T); if (Math.abs(t % 1) < 1e-9) h.push([t, V2, P, T, xb]);
  }
  if (o.ideal) return { eta: W / Qf };
  const pushed = pin * (vol(180) - V0);                                                          // late closing: the piston pushes this back at port pressure
  const Wn = W - pushed + (pin - pex) * Vd, imep = Wn / Vd, fmep = 0.7e5 * (0.97 + 0.15 * p.rpm / 1000 + 0.05 * (p.rpm / 1000) ** 2) + 0.004 * pmax, bmep = imep - fmep, n = p.cylinders, fuel = mf * f.lhv;
  const power = bmep * Vd * n * N / 2, eta = bmep * Vd / fuel, Tex = T * (pex / P) ** (0.28 / 1.28), flow = (m * (1 - xr)) * n * N / 2, wall = Qw / fuel, fric = fmep * Vd / fuel, unburnt = 1 - eff;
  return { power: power / 1000, torque: power / (2 * Math.PI * N), eta: eta * 100, bmep: bmep / 1e5, imep: imep / 1e5, bsfc: power > 0 ? mf * n * N / 2 / power * 3.6e9 : 0, co2: power > 0 ? mf * n * N / 2 * f.co2 / power * 3.6e9 : 0, pmax: pmax / 1e5, tmax: Tmax, knock: f.ci ? 0 : knock, knocks: !f.ci && knock >= 1, speed: Up,
    split: { work: eta, friction: fric, coolant: wall, exhaust: Math.max(0, 1 - eta - fric - wall - unburnt), unburnt }, history: h, size: Vd * n * 1000, exhaustT: Tex - 273, flow, firing: N * n / 2, hc: hs / h.n * 0.5, Tgas: hts / hs, A, B, S, Vc, balance: (Qf - Qw - W - m * (uT(T) - uT(T0))) / Qf };
}
const uT = (T) => { let s = 0; const n = 200; for (let i = 0; i < n; i++) s += cv(T * (i + 0.5) / n) * T / n; return s; };
export function solve(p) {
  const r = cycle(p), curve = []; for (let n = 1000; n <= p.redline; n += Math.max(250, Math.round((p.redline - 1000) / 14 / 50) * 50)) { const c = cycle({ ...p, rpm: n }); curve.push([n, c.torque, c.power, c.eta]); } return { ...r, curve };
}
/** The spark (or injection) that gives the most work without knocking. */
export function bestSpark(p) { let best = p.spark, top = -1; for (let s = 0; s <= 50; s += 1) { const r = cycle({ ...p, spark: s }); if (!r.knocks && r.pmax < 190 && r.eta > top) { top = r.eta; best = s; } } return best; }
