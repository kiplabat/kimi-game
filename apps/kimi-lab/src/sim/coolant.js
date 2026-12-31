// Kimi Lab: coolants and what they do in a channel. Laminar and turbulent (Gnielinski) heat transfer, Churchill friction.
export const COOLANTS = {
  glycol: { name: "Water and glycol, half and half", rho: 1060, cp: 3400, k: 0.4, mu: (T) => 3.4e-3 * Math.exp(-0.024 * (T - 25)) }, water: { name: "Water", rho: 995, cp: 4180, k: 0.61, mu: (T) => 0.89e-3 * Math.exp(-0.019 * (T - 25)) },
  propyl: { name: "Water and propylene glycol (food-safe)", rho: 1035, cp: 3600, k: 0.37, mu: (T) => 5.2e-3 * Math.exp(-0.032 * (T - 25)) }, fluoro: { name: "Fluorinated liquid (never burns)", rho: 1610, cp: 1100, k: 0.063, mu: (T) => 6.1e-4 * Math.exp(-0.012 * (T - 25)) }, ester: { name: "Plant-based transformer fluid", rho: 920, cp: 1900, k: 0.165, mu: (T) => 5e-2 * Math.exp(-0.033 * (T - 25)) }, gallium: { name: "Liquid metal (gallium alloy)", rho: 6440, cp: 370, k: 16.5, mu: (T) => 2.2e-3 * Math.exp(-0.005 * (T - 25)) },
  oil: { name: "Dielectric oil", rho: 800, cp: 2150, k: 0.135, mu: (T) => 8e-3 * Math.exp(-0.027 * (T - 25)) }, air: { name: "Air", rho: 1.18, cp: 1006, k: 0.026, mu: (T) => 1.84e-5 * (1 + 0.0025 * (T - 25)) },
};
/** Q m³/s through a channel of width w, height h, length L (m) at T °C. */
export function channel(fluid, Q, w, h, L, T) {
  const c = COOLANTS[fluid], mu = c.mu(T), D = 2 * w * h / (w + h), v = Q / (w * h), re = Math.max(1, c.rho * v * D / mu), pr = mu * c.cp / c.k;
  const f = 8 * ((8 / re) ** 12 + 1 / ((2.457 * Math.log(1 / ((7 / re) ** 0.9 + 0.27 * 2e-5 / D))) ** 16 + (37530 / re) ** 16) ** 1.5) ** (1 / 12), ar = Math.min(w, h) / Math.max(w, h);
  const lam = Math.cbrt((8.235 * (1 - 2.04 * ar + 3.08 * ar ** 2 - 2.48 * ar ** 3 + 1.06 * ar ** 4 - 0.19 * ar ** 5)) ** 3 + (1.6 ** 3) * re * pr * D / L);   // developed, and developing from the inlet
  const tur = (r) => f / 8 * (r - 1000) * pr / (1 + 12.7 * Math.sqrt(f / 8) * (pr ** (2 / 3) - 1)), nu = re < 2300 ? lam : re > 4000 ? tur(re) : lam + (Math.max(lam, tur(4000)) - lam) * (re - 2300) / 1700;
  return { v, re, nu, h: nu * c.k / D, dp: (f * L / D + 1.5) * c.rho * v * v / 2, c, D };
}
