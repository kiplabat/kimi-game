// Kimi Lab: lift and drag in any medium, from a hair in honey to a wing in orbit. Which theory holds depends on four
// numbers: Reynolds (push against stickiness), Mach (speed against sound), Knudsen (the path between two hits against the
// size) and the cavitation number (how much pressure is left before a liquid boils).
import { layerLoss, section } from "./wing.js"; export { layerLoss }; import { naca } from "./geometry.js"; import { MEDIA, state } from "./media.js";
const { PI, sin, cos, tan, sqrt, log: ln, exp, abs, min, max, atan, asin } = Math, RAD = PI / 180, clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * clamp(t, 0, 1), between = (rows, x) => { if (x <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) return mix(rows[i - 1][1], rows[i][1], (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])); return rows.at(-1)[1]; };
export function erf(x) { if (x < 0) return -erf(-x); if (x < 2.2) { let s = x, t = x; for (let n = 1; n < 40; n++) { t *= -x * x / n; s += t / (2 * n + 1); } return 2 / sqrt(PI) * s; } let f = 0; for (let k = 40; k > 0; k--) f = k / 2 / (x + f); return 1 - exp(-x * x) / sqrt(PI) / (x + f); }

// ---------------------------------------------------------------- shocks and fans in an ideal gas
const beta2 = (M) => M * M - 1;
/** How far a stream of Mach number M has turned since it was at the speed of sound (Prandtl and Meyer). */
export const turned = (M, g) => { const k = sqrt((g + 1) / (g - 1)); return M <= 1 ? 0 : k * atan(sqrt(beta2(M)) / k) - atan(sqrt(beta2(M))); };
const p0 = (M, g) => (1 + (g - 1) / 2 * M * M) ** (g / (g - 1));
/** Pressure against the free stream's on a side that turns away by a. */
export function fan(M, g, a) { const nu = turned(M, g) + a, most = PI / 2 * (sqrt((g + 1) / (g - 1)) - 1); if (nu >= most) return 0; let lo = M, hi = 1e4; for (let i = 0; i < 80; i++) { const m = sqrt(lo * hi); turned(m, g) < nu ? lo = m : hi = m; } return p0(M, g) / p0(lo, g); }
/** Pressure behind the weak slanted shock that turns the stream by a; null when no slanted shock can. */
export function slanted(M, g, a) { const t = (b) => 2 / tan(b) * (M * M * sin(b) ** 2 - 1) / (M * M * (g + cos(2 * b)) + 2); let lo = asin(1 / M), hi = PI / 2, top = lo, best = 0; for (let i = 0; i <= 400; i++) { const b = lo + (hi - lo) * i / 400, v = t(b); if (v > best) { best = v; top = b; } } if (tan(a) > best) return null; hi = top; for (let i = 0; i < 60; i++) { const b = (lo + hi) / 2; t(b) < tan(a) ? lo = b : hi = b; } const m = (M * sin(lo)) ** 2; return 1 + 2 * g / (g + 1) * (m - 1); }
/** Highest pressure coefficient, where the stream is stopped behind a straight shock (Rayleigh's formula). */
export const stopped = (M, g) => M <= 1 ? (p0(M, g) - 1) / (g / 2 * M * M) : 2 / (g * M * M) * (((g + 1) ** 2 * M * M / (4 * g * M * M - 2 * (g - 1))) ** (g / (g - 1)) * (1 - g + 2 * g * M * M) / (g + 1) - 1);
/** Normal force coefficient of a thin plate faster than sound, without rubbing. */
export function plateFast(M, g, a) { const s = a < 0 ? -1 : 1; a = abs(a); const q = g / 2 * M * M, lee = (fan(M, g, a) - 1) / q, shock = slanted(M, g, a), wind = shock === null ? stopped(M, g) * sin(a) ** 2 : (shock - 1) / q; return s * (wind - lee); }

// ---------------------------------------------------------------- so thin that molecules fly straight (Schaaf and Chambré; Bird)
/** Pressure and rubbing coefficients on a small face leaning th towards the stream; s: speed over the molecules' likeliest speed; w: root of wall against gas temperature. */
export function face(s, th, w, full = 1) { const q = s * sin(th), E = exp(-q * q), F = 1 + erf(q); return [((2 - full) / sqrt(PI) * q + full / 2 * w) * E / (s * s) + ((2 - full) * (q * q + 0.5) + full / 2 * sqrt(PI) * w * q) * F / (s * s), full * cos(th) / (s * sqrt(PI)) * (E + sqrt(PI) * q * F)]; }
export function plateThin(s, a, w, full = 1) { const [p1, t1] = face(s, a, w, full), [p2, t2] = face(s, -a, w, full), n = p1 - p2, t = t1 + t2; return { cl: n * cos(a) - t * sin(a), cd: n * sin(a) + t * cos(a) }; }
/** A ball (on its disc) or a roller side-on (on its width): the faces added up. */
export function roundThin(s, w, ball, full = 1) { let d = 0; const n = 400; for (let i = 0; i < n; i++) { const a = -PI / 2 + PI * (i + 0.5) / n, [p, t] = face(s, a, w, full), f = p * sin(a) + t * cos(a); d += ball ? f * 2 * cos(a) * PI / n : f * PI / n; } return d; }

// ---------------------------------------------------------------- balls and rollers in ordinary flow
/** Drag of a smooth ball at any Reynolds number to 10⁶ (Morrison, 2013). */
export const ballDrag = (re) => 24 / re + 2.6 * (re / 5) / (1 + (re / 5) ** 1.52) + 0.411 * (re / 2.63e5) ** -7.94 / (1 + (re / 2.63e5) ** -8) + 0.25 * (re / 1e6) / (1 + re / 1e6);
/** Drag of a long smooth roller: Lamb's solution when it creeps, then the measured curve. */
export const rollerDrag = (re, ar = 1e9) => { const l = re < 1 ? 8 * PI / (re * min(0.5 - 0.5772 + ln(8 / re), ln(2 * ar) + 0.5)) : 0, m = re > 0.5 ? exp(between([[-0.7, ln(17.5)], [0, ln(10.4)], [1, ln(2.77)], [1.602, ln(1.55)], [2, ln(1.3)], [2.7, ln(1.1)], [3, ln(0.98)], [3.5, ln(0.93)], [4, ln(1.15)], [5, ln(1.2)], [5.3, ln(1.1)], [5.55, ln(0.35)], [6, ln(0.38)], [6.5, ln(0.6)], [7, ln(0.7)]], ln(re) / Math.LN10)) : 0; return re < 0.5 ? l : re < 1 ? mix(l, m, (re - 0.5) / 0.5) : m; };
const roundMach = (M, cd, ball) => { const fast = ball ? between([[0.6, 0.5], [0.8, 0.62], [1, 0.84], [1.3, 1.0], [1.6, 1.02], [2, 1.0], [3, 0.95], [5, 0.92]], M) : between([[0.4, 1.2], [0.6, 1.35], [0.8, 1.65], [1, 1.9], [1.2, 1.8], [1.6, 1.55], [2, 1.45], [4, 1.28], [8, 1.24]], M); return mix(cd, max(fast, M > 1 ? 0 : cd), (M - 0.4) / 0.35); };
/** Lift of a turning ball: Rubinow and Keller when it creeps, measured balls when it flies. spin: rim speed over flow speed. */
export const ballLift = (re, spin) => { const s = abs(spin), fast = s < 0.1 ? 1.5 * s : 0.09 + 0.6 * s, slow = 2 * s, top = 0.5; return Math.sign(spin) * mix(min(slow, 2), min(fast, top), (ln(max(re, 1)) - 0) / ln(1e4)); };
/** Lift and added drag of a long turning roller with discs on its ends, after the tunnel tests of the 1920s (Reid; Betz and Ackeret). */
export const rollerLift = (spin) => Math.sign(spin) * between([[0, 0], [0.5, 0.7], [1, 2.1], [1.5, 3.7], [2, 5.1], [2.5, 6.6], [3, 7.9], [4, 9.3], [5, 9.8], [8, 10.2]], abs(spin)); const rollerExtra = (spin) => between([[0, 0], [2, -0.1], [2.5, 0], [3, 0.5], [4, 2], [5, 3], [8, 4]], abs(spin));

// ---------------------------------------------------------------- wings
/** Angle without lift and a whole section's slope in ideal flow, by the panel method. thick and camber in % of the chord. */
const kept = new Map(); export function ideal(thick, camber) { const key = `${thick}|${camber}`; if (kept.has(key)) return kept.get(key); const t = max(2, thick), pts = naca(camber / 100, 0.4, t / 100, 24), loop = (a) => pts.map(([x, z]) => [x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a)]), A = section([loop(0)], 1), B = section([loop(4 * RAD)], 1), slope = (B.cl - A.cl) / (4 * RAD), o = { slope, zero: -A.cl / slope, loop, run: (a) => section([loop(a)], 1), low: (a) => { const d = a / RAD, i = Math.floor(d), one = (k) => (o.lows[k] ??= section([loop(k * RAD)], 1).low); return mix(one(i), one(i + 1), d - i); }, lows: {} }; if (kept.size > 60) kept.clear(); kept.set(key, o); return o; }
/** Highest lift of a section before it stalls: thickness sets it, a small Reynolds number lowers it, camber helps. */
export const most = (re, thick, camber) => { const t = between([[0, 0.75], [3, 0.82], [6, 0.95], [9, 1.3], [12, 1.58], [15, 1.62], [18, 1.55], [24, 1.35], [40, 1.0]], thick), r = between([[3, 0.62], [4, 0.52], [5, 0.58], [5.7, 0.74], [6, 0.84], [6.48, 0.94], [6.78, 1], [7.3, 1.05]], ln(max(re, 1)) / Math.LN10), thin = clamp(1 - (thick - 6) / 8, 0, 1); return max(t * mix(r, max(r, 0.95), thin), 0.3) + abs(camber) * 0.02 * (1 + 2 * thin); };
/** Rubbing on both sides of a plate against its area: smooth flow (Imai's second term counts when slow), then turbulent. */
export const rubbing = (re) => { const smooth = 1.328 / sqrt(re) + 2.67 / re ** 0.875; return 2 * (re < 5e5 ? smooth : 0.455 / (ln(re) / Math.LN10) ** 2.58 - 1700 / re); };
/** Plate far beyond its stall (Hoerner), less for a short one: a broad wake on one side. */
const stalledN = (a, ar) => { const s = sin(abs(a)); return Math.sign(a) * (1.11 + 0.018 * min(50, ar)) / 1.98 / (0.222 + 0.283 / max(s, 1e-6)); };
/** Lift and drag coefficients on the plan area. f: {re, M, g, kn, s, w, sigma}; b: {thick, camber, ar, plate}; a: angle in radians. */
export function wing(b, f, a) {
  const thick = b.plate ? 2 : b.thick, camber = b.plate ? 0 : b.camber, id = ideal(thick, camber), ar = b.ar, e = 0.9, out = {}; const M = f.M, re = max(f.re, 1e-6);
  // ordinary flow, slower than sound
  const k = layerLoss(re) * (b.plate ? 2 * PI / id.slope : 1), m = min(M, 0.85), be = sqrt(1 - m * m), a0 = id.slope * k, kap = a0 / (2 * PI), sl = 2 * PI * ar / (2 + sqrt(4 + (ar * be / kap) ** 2)), top = mix(0.9, 1, (ar - 10) / 40) * most(re, thick, camber * (a < id.zero ? 0 : 1)) * (1 - 0.35 * clamp((M - 0.3) / 0.5, 0, 1)) * mix(1.15, 1, (ar - 1) / 3), lin = sl * (a - id.zero) * (abs(a) > 0.3 ? sin(abs(a)) / abs(a) : 1), vortex = ar < 3 ? PI * sin(a) ** 2 * cos(a) * Math.sign(a) * clamp((3 - ar) / 2.5, 0, 1) * 0.8 : 0, att = lin + vortex, stall = id.zero + top / sl;
  const over = clamp((abs(att) - top) / (top * 0.25), 0, 1), dead = stalledN(a, ar), soft = re < 2000 ? 0.5 * over : over; let cl = mix(Math.sign(att) * min(abs(att), top), dead * cos(a), soft), cd0 = rubbing(re) * (1 + 2 * thick / 100 + 60 * (thick / 100) ** 4), cdi = cl * cl / (PI * e * ar), cdp = cd0 * 0.4 * min(1.5, cl / top) ** 2 + (1 - layerLoss(re) / 0.93) * abs(cl * sin(a - id.zero)) + soft * max(0, abs(dead * sin(a)) - cd0), cd = cd0 + cdi + cdp; out.stall = stall; out.stalled = over > 0.15; out.parts = { rub: cd0, lift: cdi, shape: cdp, wave: 0 };
  if (re < 5) { const n = min(ln(16 / re) - 0.577, ln(4 * ar)), nor = 8 * PI / (re * max(0.4, n)), par = 8 * PI / (re * max(0.9, n + 1)), t = clamp((re - 1) / 4, 0, 1); cl = mix((nor - par) * sin(a) * cos(a), cl, t); cd = mix(nor * sin(a) ** 2 + par * cos(a) ** 2, cd, t); out.creep = re < 1; out.stalled = false; out.parts = { rub: cd, lift: 0, shape: 0, wave: 0 }; }
  // near and above the speed of sound
  if (M > 0.6) {
    const drag = 0.9 - thick / 100 - abs(cl) / 10, rise = M > drag ? 20 * (min(M, 1) - drag) ** 4 * 10 : 0; if (M > 1) { const F = (q) => { const B = sqrt(beta2(q)), t = thick / 100, N = plateFast(q, f.g, a), bar = B * ar, fin = bar >= 1 ? 1 - 1 / (2 * bar) : 0.5 * bar, cn = N * fin; return { cl: cn * cos(a), cd: cn * sin(a) + (b.plate ? 0 : min(5.33 * t * t / B, 1.8 * t * 0.5) + 0.06 * t + 4 / B * 2.7 * (camber / 100) ** 2) + rubbing(re) * (1 + 0.12 * q * q) ** -0.6 }; }, x = F(max(M, 1.25)), t = M < 1.25 ? (M - 1) / 0.25 : 1, near = { cl: cl, cd: cd + 0.9 * (thick / 100) ** (5 / 3) * 1.6 + 0.02 }; cl = mix(near.cl, x.cl, t); cd = mix(near.cd, x.cd, t); out.stalled = false; out.parts = { rub: rubbing(re), lift: 0, shape: 0, wave: max(0, cd - rubbing(re)) }; }
    else { const w = min(rise, 0.9 * (thick / 100) ** (5 / 3) * 1.6 + 0.02); cd += w; out.parts.wave = w; }
  }
  // bubbles: the suction side cannot fall below the boiling pressure, so the lift has a ceiling (Kirchhoff's open wake)
  if (f.sigma !== undefined) { const open = (1 + f.sigma) * 2 * PI * sin(abs(a)) * cos(a) / (4 + PI * sin(abs(a))), low = -id.low(clamp(a, -0.35, 0.35)) * layerLoss(re) ** 2; out.starts = low; out.cav = clamp((low - f.sigma) / max(0.3, low), 0, 1); if (out.cav > 0 && abs(cl) > open) { cl = Math.sign(cl) * open; cd = max(cd, open * tan(abs(a)) + cd0 / 2); out.held = true; } }
  // thin gas: between ordinary flow and straight-flying molecules
  if (f.kn > 1e-3) { const t = 0.5 * (1 + erf(sqrt(PI) / 2.2 * ln(f.kn / 0.35) / Math.LN10)), q = plateThin(f.s, a, f.w, 1); cl = mix(cl, q.cl, t); cd = mix(cd, q.cd, t); out.thin = t; if (t > 0.3) { out.stalled = false; out.parts = { rub: cd, lift: 0, shape: 0, wave: 0 }; } }
  return { ...out, cl, cd, zero: id.zero, slope: sl };
}
/** Wagner's answer to "how fast does lift build up": share of the final lift after s half-chords travelled (R. T. Jones's fit). */
export const wagner = (s) => 1 - 0.165 * exp(-0.0455 * s) - 0.335 * exp(-0.3 * s);

// ---------------------------------------------------------------- the bench
export const SHAPES = { wing: "Wing", plate: "Flat plate", ball: "Ball", roller: "Turning roller (Magnus sail)" };
export const GRAV = { here: "As in this medium's world", earth: "Earth", moon: "The Moon", mars: "Mars", none: "None, as in orbit" }, G0 = { earth: 9.807, moon: 1.625, mars: 3.728, none: 0 };
const REG = (r) => r.kind === "gas" && r.kn > 10 ? ["free", "Single molecules hit it one by one"] : r.kn > 0.1 ? ["thin", "Too thin to flow, too thick for single hits"] : r.kn > 0.01 ? ["slip", "Thin: the gas slips along the surface"] : r.cav > 0.15 ? ["bubbles", "Bubbles: the liquid boils on the low-pressure side"] : r.M > 5 ? ["hyper", "More than five times the speed of sound"] : r.M > 1.2 ? ["super", "Faster than sound: shocks carry the lift"] : r.M > 0.75 ? ["trans", "Near the speed of sound: the least certain range"] : r.re < 1 ? ["creep", "Creeping: stickiness rules, and things coast to a stop at once"] : r.re < 2000 ? ["slow", "Small and sticky, as for an insect"] : r.re < 5e5 ? ["smooth", "Smooth layers on the surface, as for a bird or a model"] : ["full", "Ordinary flight or sailing"];
/** Forces on one body in a state at a speed and angle. */
export function forces(p, s, V, aDeg = p.angle) {
  const a = aDeg * RAD, c = p.size, wingy = p.shape === "wing" || p.shape === "plate", S = wingy ? c * c * p.ar : p.shape === "ball" ? PI / 4 * c * c : c * c * p.ar, q = 0.5 * s.rho * V * V, re = s.rho * V * c / s.mu, M = V / s.c, kn = s.free / c, sr = s.gas ? V / sqrt(2 * s.Rg * s.T) : 0, sigma = s.gas ? undefined : max(0, (s.p - s.ps) / q), f = { re, M, g: s.g, kn: s.gas ? kn : 0, s: sr, w: sqrt(300 / s.T), sigma }; let o;
  if (wingy) o = wing({ thick: p.thick, camber: p.camber, ar: p.ar, plate: p.shape === "plate" }, f, a);
  else { const ball = p.shape === "ball", spin = V > 0 ? p.rpm * PI / 30 * c / 2 / V : 0; let cd = ball ? ballDrag(max(re, 1e-9)) : rollerDrag(max(re, 1e-9), p.ar), cl = ball ? ballLift(re, spin) : rollerLift(spin) * mix(0.35, 1, (ln(max(re, 1)) / Math.LN10 - 2) / 2) * (p.ar / (p.ar + 1.2)); if (ball && re > 1e6) cd = max(cd, 0.2); cd = s.gas ? roundMach(M, cd, ball) : cd; if (!ball) cd = max(0.05, cd + rollerExtra(spin) + cl * cl / (PI * 0.9 * p.ar) * 0.6); if (M > 0.6) cl *= clamp(1.4 - M, 0.15, 1); o = { cl, cd, spin, parts: null }; if (sigma !== undefined) { const low = (ball ? 1.25 : 3) * (1 + abs(spin)) ** 2 * 0.45; o.starts = low; o.cav = clamp((low - sigma) / low, 0, 1); if (o.cav > 0) { cl = o.cl = Math.sign(cl) * min(abs(cl), (1 + sigma) * 0.9); o.held = true; } } if (f.kn > 1e-3) { const t = 0.5 * (1 + erf(sqrt(PI) / 2.2 * ln(kn / 0.35) / Math.LN10)); o.cd = mix(cd, roundThin(sr, f.w, ball), t); o.cl = mix(cl, ball ? -4 / 3 * spin * (1 / 1) * 1 : -PI / 2 * spin * 1, t); o.thin = t; } }
  const r = { ...o, S, q, re, M, kn: s.gas ? kn : 0, sigma, sr, lift: o.cl * q * S, drag: o.cd * q * S, kind: s.gas ? "gas" : "liquid" }; [r.regime, r.say] = REG(r); return r;
}
/** Room that the body takes up, m³. */
export const room = (p) => { const c = p.size; return p.shape === "ball" ? PI / 6 * c ** 3 : p.shape === "roller" ? PI / 4 * c ** 3 * p.ar : p.shape === "plate" ? 0.02 * c ** 3 * p.ar : 0.685 * p.thick / 100 * c ** 3 * p.ar; };
export const medium = (p) => state(p.med, { temp: p.temp, bar: p.bar, alt: p.alt });
export function solve(p, quick) {
  const s = medium(p), m = MEDIA[p.med], V = max(p.speed, s.wind || 0); if (!s.gas && V / s.c > 0.95) throw new Error("In a liquid this is as fast as sound. Nothing here can follow that: choose a lower speed."); const r = forces(p, s, V), g = p.grav === "here" ? s.grav : G0[p.grav], vol = room(p), W = p.mass * g, B = s.rho * vol * g, need = W - B; 
  // slowest speed that carries it, at the best angle
  let carry = null; if (need > 0) { const best = (v) => p.shape === "wing" || p.shape === "plate" ? max(...[2, 4, 6, 8, 10, 12, 15, 18, 25, 40].map((a) => forces(p, s, v, a).lift)) : forces({ ...p, rpm: p.rpm }, s, v).lift; const top = s.gas ? 12000 : 0.9 * s.c; let lo = null; for (let v = 0.01; v < top; v *= 1.25) if (best(v) > need) { lo = v; break; } if (lo) { let a = lo / 1.25, b = lo; for (let i = 0; i < (quick ? 8 : 18); i++) { const c = sqrt(a * b); best(c) > need ? b = c : a = c; } carry = b; } }
  const sun = s.sun ? 1361 * s.sun / 299792458 * 1.3 * r.S * abs(sin(p.angle * RAD)) : 0, t90 = (() => { let x = 0; while (wagner(x) < 0.9) x += 0.05; return x; })() * p.size / 2 / V, added = p.shape === "ball" ? 0.5 * s.rho * vol : p.shape === "roller" ? s.rho * vol : PI / 4 * s.rho * p.size ** 3 * p.ar * p.ar / (p.ar + 1);
  return { ...r, state: s, V, g, weight: W, buoy: B, need, held: r.held, share: need > 0 ? r.lift / need * 100 : 999, floats: need <= 0, ld: r.drag ? r.lift / r.drag : 0, power: r.drag * V, carry, sun, t90, added, stallDeg: r.stall !== undefined ? r.stall / RAD : null, heat: s.gas ? s.T * (1 + (s.g - 1) / 2 * r.M ** 2) : s.T, kinetic: m.kind, perArea: r.lift / r.S, cavPct: (r.cav || 0) * 100, name: m.name, ...(quick ? {} : { curves: curves(p, s) }) };
}
function curves(p, s) {
  const wingy = p.shape === "wing" || p.shape === "plate", angle = wingy ? Array.from({ length: 56 }, (_, i) => -10 + i) .map((a) => { const r = forces(p, s, p.speed, a); return [a, r.cl, r.cd, r.lift, r.drag]; }) : Array.from({ length: 41 }, (_, i) => { const k = i / 40 * 5, r = forces({ ...p, rpm: k * p.speed / (p.size / 2) * 30 / PI }, s, p.speed); return [k, r.cl, r.cd, r.lift, r.drag]; });
  const top = s.gas ? 12000 : 0.9 * s.c, v0 = max(1e-3, p.speed / 30), v1 = min(top, p.speed * 30), speed = Array.from({ length: 60 }, (_, i) => v0 * (v1 / v0) ** (i / 59)).map((v) => { const r = forces(p, s, v); return [v, r.lift, r.drag, r.regime, r.cl, r.cd]; });
  const every = Object.keys(MEDIA).map((id) => { const q = state(id, id === p.med ? { temp: p.temp, bar: p.bar, alt: p.alt } : { alt: id === "earth" ? 0 : 0 }); if (!q.gas && p.speed > 0.9 * q.c) return { id, name: q.name, kind: q.kind, out: true }; const r = forces(p, q, max(p.speed, q.wind || 0)); return { id, name: q.name, kind: q.kind, lift: r.lift, drag: r.drag, cl: r.cl, cd: r.cd, re: r.re, M: r.M, kn: r.kn, regime: r.regime, rho: q.rho, mu: q.mu }; });
  return { angle, speed, every, start: Array.from({ length: 60 }, (_, i) => [i / 59 * 30, wagner(i / 59 * 30) * 100]) };
}
