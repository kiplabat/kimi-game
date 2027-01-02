// Kimi Lab: the air (or water) a design meets: the standard atmosphere at any height, and layers of wind and density.
import { MEDIA, state } from "./media.js";
const G = 9.80665, R = 287.05;
/** The standard atmosphere (ISO 2533) up to 20 km: °C, Pa, kg/m³. warmer: °C away from standard. */
export function atmosphere(alt = 0, warmer = 0) {
  const h = Math.min(20000, Math.max(-500, alt)), T0 = h < 11000 ? 288.15 - 0.0065 * h : 216.65, p = h < 11000 ? 101325 * (T0 / 288.15) ** (G / (R * 0.0065)) : 22632 * Math.exp(-G * (h - 11000) / (R * 216.65)), T = T0 + warmer;
  return { alt: h, temp: T - 273.15, p, rho: p / (R * T) };
}
/** A gas or liquid at a temperature: density, viscosity, speed of sound. */
export function air(tempC = 15, p = 101325) { const T = tempC + 273.15, rho = p / (R * T), mu = 1.458e-6 * T ** 1.5 / (T + 110.4); return { rho, mu, nu: mu / rho, c: Math.sqrt(1.4 * R * T), T: tempC, p }; }
export function water(tempC = 15) { const mu = 2.414e-5 * 10 ** (247.8 / (tempC + 273.15 - 140)), rho = 1000 * (1 - (tempC - 4) ** 2 * 6.5e-6); return { rho, mu, nu: mu / rho, c: 1402 + 5 * tempC - 0.055 * tempC ** 2, T: tempC, p: 101325, water: true }; }
/** What a tunnel setting means: {fluid, alt, temp}. temp alone keeps the old meaning: °C at sea level. */
export function medium(set) { if (set.fluid && set.fluid !== "water" && set.fluid !== "air" && MEDIA[set.fluid]) { const s = state(set.fluid, { temp: set.temp, bar: set.bar, alt: (set.alt || 0) / 1000 }); return { ...s, rho: s.rho, mu: s.mu, nu: s.nu, c: s.c, T: s.T - 273.15, p: s.p, other: true }; } if (set.fluid === "water") return water(set.temp ?? 15); const a = atmosphere(set.alt || 0); return air(set.temp ?? a.temp, a.p); }

/** Layers: [{z, wind %, side %, dense %}] by height above the ground (or above the design's lowest point in the open sky). */
export const LAYERS = {
  same: { name: "The same everywhere", about: "One wind, one density.", make: () => [] },
  open: { name: "Over open country", about: "Slower near the ground, as over fields.", make: (H) => power(H, 0.14) },
  town: { name: "Over a town", about: "Buildings slow the lower air a lot.", make: (H) => power(H, 0.3) },
  jet: { name: "Edge of a jet stream", about: "Much faster above than below.", make: (H) => [[0, 80], [0.35, 90], [0.65, 120], [1, 140]].map(([z, w]) => L(z * H, w)) },
  cold: { name: "Cold air lying below", about: "Dense air underneath, warmer and thinner on top.", make: (H) => [[0, 106], [0.4, 105], [0.6, 97], [1, 95]].map(([z, d]) => L(z * H, 100, 0, d)) },
  side: { name: "Wind from the side", about: "A steady cross-wind, a quarter of the speed.", make: (H) => [L(0, 100, 25), L(H, 100, 25)] },
};
const L = (z, wind = 100, side = 0, dense = 100) => ({ z: +z.toPrecision(3), wind: Math.round(wind), side, dense });
const power = (H, a) => [0.02, 0.1, 0.25, 0.5, 1].map((z) => L(z * H, 100 * z ** a));
/** The layer values at a height, straight lines between the ones given. */
export function at(layers, z) {
  if (!layers?.length) return { wind: 1, side: 0, dense: 1 }; const l = [...layers].sort((a, b) => a.z - b.z); let i = l.findIndex((q) => q.z >= z); const a = i < 0 ? l.at(-1) : l[Math.max(0, i - 1)], b = i < 0 ? l.at(-1) : l[i], t = b.z > a.z ? Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z))) : 0, m = (k, d) => ((a[k] ?? d) + ((b[k] ?? d) - (a[k] ?? d)) * t) / 100; void i;
  return { wind: m("wind", 100), side: m("side", 0), dense: m("dense", 100) };
}
export const cleanLayers = (l) => (Array.isArray(l) ? l : []).slice(0, 12).map((q) => ({ z: lim(q.z, 0, 1e5, 0), wind: lim(q.wind, 5, 250, 100), side: lim(q.side, -100, 100, 0), dense: lim(q.dense, 20, 300, 100) })).sort((a, b) => a.z - b.z);
const lim = (v, a, b, d) => Number.isFinite(+v) && v !== null && v !== "" ? Math.min(b, Math.max(a, +v)) : d;
/** The same shape at the same speed, at other heights: drag, lift, power, and the Mach number. */
export function climb(cda, cla, speed, tops = [0, 1000, 2000, 4000, 6000, 8000, 10000, 12000]) { return tops.map((alt) => { const s = atmosphere(alt), a = air(s.temp, s.p), q = 0.5 * a.rho * speed ** 2; return { alt, rho: a.rho, temp: s.temp, drag: q * cda, lift: q * cla, power: q * cda * speed, mach: speed / a.c, same: speed * Math.sqrt(1.225 / a.rho) }; }); }
