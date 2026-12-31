// Kimi Lab: a pair of gears. Real involute teeth; strength at the tooth root and on the tooth face by the ISO 6336 idea
// (nominal stress times factors for speed, load sharing and shape); friction loss; whine; the shaft and bearings behind it.
import { orient } from "./geometry.js";
const RAD = Math.PI / 180, PA = 20 * RAD;
// E GPa, nu, root and face limits MPa (long life), rho, mu friction, w: slope of the life curve
export const GEARSTUFF = {
  hard: { name: "Hardened steel", E: 206, nu: 0.3, root: 430, face: 1400, rho: 7850, mu: 0.06, w: 9 }, tough: { name: "Tough steel, not hardened", E: 206, nu: 0.3, root: 290, face: 720, rho: 7850, mu: 0.06, w: 7 }, iron: { name: "Cast iron", E: 118, nu: 0.27, root: 80, face: 360, rho: 7200, mu: 0.07, w: 7 }, brass: { name: "Brass", E: 100, nu: 0.34, root: 60, face: 200, rho: 8500, mu: 0.08, w: 7 }, nylon: { name: "Nylon", E: 2.8, nu: 0.39, root: 26, face: 45, rho: 1140, mu: 0.12, w: 7, dry: true }, pla: { name: "PLA, 3D printed", E: 2.8, nu: 0.35, root: 12, face: 25, rho: 1240, mu: 0.25, w: 5, dry: true },
};
export const FINISH = { printed: { name: "Printed or rough", q: 4 }, cut: { name: "Cut", q: 7 }, ground: { name: "Ground smooth", q: 11 } };
const form = (z) => 0.484 - 2.87 / z; // Lewis form factor, 20° full-depth teeth
const BORE = [[4, 1], [6, 2.3], [8, 3.3], [10, 5.4], [12, 7.3], [15, 8.1], [17, 9.9], [20, 13.5], [25, 14.8], [30, 20.3], [35, 27], [40, 32.5], [50, 37.1], [60, 55.3], [80, 72.8], [100, 124], [150, 176]]; // common 62-series ball bearings: bore mm, kN
export function solve(p) {
  const g = GEARSTUFF[p.stuff], b = p.helix * RAD, z1 = Math.round(p.teeth), z2 = Math.max(z1, Math.round(z1 * p.ratio)), m = p.module / 1000, mt = m / Math.cos(b), d1 = mt * z1, d2 = mt * z2, w = p.width * m, u = z2 / z1, om = p.rpm * 2 * Math.PI / 60, T1 = p.power * 1000 / om, Ft = 2 * T1 / d1, v = om * d1 / 2, at = Math.atan(Math.tan(PA) / Math.cos(b)), Fr = Ft * Math.tan(at), Fa = Ft * Math.tan(b);
  const rb1 = d1 / 2 * Math.cos(at), rb2 = d2 / 2 * Math.cos(at), ea = (Math.sqrt((d1 / 2 + m) ** 2 - rb1 ** 2) + Math.sqrt((d2 / 2 + m) ** 2 - rb2 ** 2) - (d1 + d2) / 2 * Math.sin(at)) / (Math.PI * mt * Math.cos(at)), eb = w * Math.sin(b) / (Math.PI * m), under = z1 < 17 * Math.cos(b) ** 3;
  const Q = FINISH[p.finish].q, B = 0.25 * (12 - Q) ** (2 / 3), A = 50 + 56 * (1 - B), Kv = ((A + Math.sqrt(200 * v)) / A) ** B, Kb = 1 + 0.12 * Math.max(0, w / d1 - 0.3) + (Q < 6 ? 0.25 : 0.1), K = p.shock * Kv * Kb, zn = z1 / Math.cos(b) ** 3, Ye = 1 - 0.25 * Math.min(1, eb) * p.helix / 30;
  const root = K * Ft / (w * m * form(Math.max(zn, 10))) * Ye / 1e6 * (under ? 1.25 : 1), root2 = root * form(Math.max(zn, 10)) / form(z2 / Math.cos(b) ** 3), E = g.E * 1e9, ZE = Math.sqrt(1 / (Math.PI * 2 * (1 - g.nu ** 2) / E)), ZH = Math.sqrt(2 * Math.cos(b) / (Math.cos(at) ** 2 * Math.tan(at))), Ze = eb >= 1 ? Math.sqrt(1 / ea) : Math.sqrt((4 - ea) / 3 * (1 - eb) + eb / ea), face = ZE * ZH * Ze * Math.sqrt(Math.cos(b)) * Math.sqrt(K * Ft / (d1 * w) * (u + 1) / u) / 1e6;
  const cyc = p.hours * p.rpm * 60, life = (lim, n0, k) => lim * Math.max(0.8, Math.min(k, (n0 / Math.max(cyc, 1e3)) ** (1 / g.w / (k > 2 ? 1 : 1.6)))), rootOK = life(g.root, 3e6, 2.5), faceOK = life(g.face, 5e7, 1.6), sr = rootOK / root, sf = (faceOK / face) ** 1, lost = (g.mu * (p.oil || g.dry ? 1 : 3)) * Math.PI * (1 / z1 + 1 / z2) * (1 - ea + ea * ea / 2) / Math.cos(b), Fn = Math.hypot(Ft, Fr);
  // the shaft carries the turning force and the push of the teeth, held by a bearing on each side
  const span = 2.2 * w + 0.01, Mb = Fn * span / 4, need = (32 / (Math.PI * 70e6) * Math.sqrt(Mb ** 2 + 0.75 * T1 ** 2)) ** (1 / 3), shaft = BORE.find(([x]) => x >= need * 1000) || BORE.at(-1), L10 = (shaft[1] * 1000 / Math.max(1, Fn / 2 + Fa * 0.8)) ** 3 * 1e6 / (60 * p.rpm);
  const mesh = z1 * p.rpm / 60, kW = Math.max(1e-4, p.power), whine = 20 * (1 - Math.tan(b / 2)) * u ** 0.125 / (ea + eb) ** 0.25 * Math.sqrt((5.56 + Math.sqrt(v)) / 5.56) + 20 + 20 * Math.log10(kW) * 0.75 + (Q < 6 ? 8 : Q < 9 ? 3 : -3) - (g.dry ? 8 : 0), tones = [1, 2, 3, 4].map((k) => [mesh * k, whine - [2, 8, 13, 18][k - 1]]), rpm2 = p.rpm / u, side = [1, 2].map((k) => [mesh + k * p.rpm / 60, whine - 14 - 4 * k]);
  const mass = g.rho * Math.PI / 4 * w * (d1 ** 2 + d2 ** 2) * 0.85, heat = p.power * 1000 * lost, temp = 25 + heat / (12 * (Math.PI / 2 * (d1 ** 2 + d2 ** 2) + Math.PI * w * (d1 + d2)) * (1 + 0.5 * Math.sqrt(v)));
  return { z1, z2, d1, d2, w, m, mt, b, v, T1, T2: T1 * u * (1 - lost), rpm2, Ft, Fr, Fa, root, root2, face, safety: Math.min(sr, sf), sr, sf, weak: sr < sf ? "root" : "face", eta: (1 - lost) * 100, heat, temp, contact: ea + eb, mesh, noise: whine, tones: [...tones, ...side].filter((t) => t[0] < 14000), shaft: shaft[0], shaftNeed: need * 1000, bearing: L10, mass, under, hot: g.dry && temp > 60, real: u, size: (d1 + d2) * 1000 };
}
/** One tooth's outline, from the middle of a gap to the middle of the next: [[r, angle], …]. */
export function tooth(z, m, at = PA, slack = 0.03) {
  const r = m * z / 2, rb = r * Math.cos(at), ra = r + m, rf = Math.max(r - 1.25 * m, 0.15 * r), inv = (a) => Math.tan(a) - a, half = Math.PI / (2 * z) - slack / z, th = (q) => q <= rb ? half + inv(at) : half + inv(at) - inv(Math.acos(rb / q)), out = [], n = 9; const r0 = Math.max(rb, rf); if (r0 > rf) out.push([rf, half + inv(at) + (r0 - rf) / r * 0.15]); for (let i = 0; i <= n; i++) { const q = r0 + (ra - r0) * i / n; out.push([q, Math.max(0.0015, th(q))]); }
  const left = out.map(([q, a]) => [q, -a]), right = [...out].reverse(), gap = Math.PI / z, foot = Math.min(gap * 0.985, out[0][1] + 0.12 * (gap - out[0][1])); return [[rf, -gap * 0.999], [rf, -foot], ...left, [ra, 0], ...right, [rf, foot]];
}
/** A gear as a printable solid: outline swept along its width (turning for helical teeth), with a hole for the shaft. */
export function gearMesh(z, m, w, helix = 0, bore = 0, turn = 0) {
  const at = Math.atan(Math.tan(PA) / Math.cos(helix)), T = tooth(z, m, at), prof = []; for (let k = 0; k < z; k++) for (const [r, a] of T) prof.push([r, a + 2 * Math.PI * k / z]); const n = prof.length, twist = Math.tan(helix) * w / (m * z / 2), L = helix ? 9 : 2, pos = [], idx = [], b = Math.max(bore, 1e-5);
  for (let l = 0; l < L; l++) { const t = l / (L - 1), a0 = twist * (t - 0.5) + turn; for (const [r, a] of prof) pos.push(r * Math.cos(a + a0), r * Math.sin(a + a0), t * w); for (const [, a] of prof) pos.push(b * Math.cos(a + a0), b * Math.sin(a + a0), t * w); }
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; for (let l = 0; l + 1 < L; l++) { const o = l * 2 * n, q = o + 2 * n; idx.push(o + j, o + k, q + k, o + j, q + k, q + j, o + n + k, o + n + j, q + n + j, o + n + k, q + n + j, q + n + k); } const o = 0, q = (L - 1) * 2 * n; idx.push(o + j, o + n + j, o + n + k, o + j, o + n + k, o + k, q + j, q + k, q + n + k, q + j, q + n + k, q + n + j); }
  return orient({ pos: Float32Array.from(pos), idx: Uint32Array.from(idx) });
}
