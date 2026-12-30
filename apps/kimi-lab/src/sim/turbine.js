// Kimi Lab: a wind turbine. Power by blade-element momentum theory (Ning's bracketed solution, Prandtl tip and hub
// loss, Buhl's high-thrust correction). Sound by the Brooks–Pope–Marcolini (1989) trailing-edge model along every
// blade, with its directivity, summed round the turn. Not included: inflow-turbulence and gearbox noise.
import { clamp, loft, merge, naca, place, shapes } from "./geometry.js";
import { bands, aWeight, absorption } from "./sound.js";
const RAD = Math.PI / 180, RHO = 1.225, NU = 1.46e-5, C0 = 340;

/** Lift and drag of a cambered 15 % section: attached line, a soft stall, a flat plate beyond. al in degrees. */
export function polar(al, re) {
  const a = al * RAD, low = re < 3e5 ? Math.sqrt(3e5 / Math.max(re, 2e4)) : 1, stall = clamp(13.5 - 2.2 * Math.log10(3e6 / clamp(re, 2e4, 3e6)), 8, 13.5);
  const f = 1 / (1 + Math.exp((Math.abs(al + 0) - stall) / 1.1)), att = 0.95 * 2 * Math.PI * (a + 4.2 * RAD), sep = 1.1 * Math.sin(2 * a);
  const cd0 = 0.0085 * (3e6 / clamp(re, 3e5, 2e7)) ** 0.2 * low;
  return { cl: f * att + (1 - f) * sep, cd: f * cd0 * (1 + (al / 12) ** 2) + (1 - f) * (0.02 + 1.7 * Math.sin(a) ** 2) };
}

export function blade(p) {
  const B = p.blades, R = p.radius, n = 18, hub = 0.08 * R, el = [], ald = 5.5, cld = polar(ald, 2e6).cl;
  for (let i = 0; i < n; i++) { const r0 = hub + (R - hub) * i / n, r1 = hub + (R - hub) * (i + 1) / n, r = (r0 + r1) / 2, lr = p.tsr * r / R, phi = 2 / 3 * Math.atan(1 / lr);
    const c = Math.min(0.24 * R * 0.55, 8 * Math.PI * r / (B * cld) * (1 - Math.cos(phi))) * p.chord / 100; el.push({ r, dr: r1 - r0, c, tw: (phi / RAD - ald) * p.twist / 100 }); }
  return { B, R, hub, el };
}
/** One annulus. Returns the loads per metre of blade and the local flow. */
export function annulus(b, e, V, om, pitch) {
  const lr = om * e.r / V, sg = b.B * e.c / (2 * Math.PI * e.r), at = (phi) => { const s = Math.sin(phi), c = Math.cos(phi), W0 = Math.hypot(V, om * e.r) * 0.95, al = phi / RAD - e.tw - pitch, { cl, cd } = polar(al, W0 * e.c / NU);
    const cn = cl * c + cd * s, ct = cl * s - cd * c, F = Math.max(1e-3, 2 / Math.PI * Math.acos(Math.exp(-b.B / 2 * (b.R - e.r) / (e.r * Math.abs(s)))) * 2 / Math.PI * Math.acos(Math.exp(-b.B / 2 * (e.r - b.hub) / (b.hub * Math.abs(s)))));
    const k = sg * cn / (4 * F * s * s), kp = sg * ct / (4 * F * s * c); let a;
    if (k <= 2 / 3) a = k / (1 + k); else { const g1 = 2 * F * k - (10 / 9 - F), g2 = 2 * F * k - F * (4 / 3 - F), g3 = 2 * F * k - (25 / 9 - 2 * F); a = Math.abs(g3) < 1e-6 ? 1 - 1 / (2 * Math.sqrt(g2)) : (g1 - Math.sqrt(g2)) / g3; }
    const ap = kp / (1 - kp); return { res: s / (1 - a) - c / (lr * (1 + ap)), a, ap, cn, ct, al, F, phi, cl, cd }; };
  let lo = 1e-4, hi = Math.PI / 2 - 1e-4, flo = at(lo).res; const fhi = at(hi).res;
  if (flo * fhi > 0) { const z = at(0.05); return { ...z, W: om * e.r, dT: 0, dQ: 0, al: z.al }; }
  for (let i = 0; i < 48; i++) { const m = (lo + hi) / 2, f = at(m).res; if (f * flo > 0) { lo = m; flo = f; } else hi = m; }
  const z = at((lo + hi) / 2), W = Math.hypot(V * (1 - z.a), om * e.r * (1 + z.ap)), q = 0.5 * RHO * W * W * e.c;
  return { ...z, W, dT: q * z.cn, dQ: q * z.ct * e.r };
}
export function rotor(b, V, om, pitch) {
  let P = 0, T = 0; const el = b.el.map((e) => { const s = annulus(b, e, V, om, pitch); P += b.B * s.dQ * e.dr * om; T += b.B * s.dT * e.dr; return { ...e, ...s }; });
  const q = 0.5 * RHO * Math.PI * b.R ** 2; return { P, T, cp: P / (q * V ** 3), ct: T / (q * V ** 2), el, om, pitch, V };
}
/** How the turbine runs in a wind: best tip-speed ratio until the tip limit, then pitch to hold rated power. */
export function operate(b, p, V) {
  const om = Math.min(p.tsr * V, p.tip) / b.R, rated = p.rated * 1000 / 0.92; let r = rotor(b, V, om, p.pitch || 0);
  if (r.P > rated) { let lo = p.pitch || 0, hi = 45; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, t = rotor(b, V, om, m); if (t.P > rated) lo = m; else hi = m; r = t; } }
  return r;
}

// ---------------------------------------------------------------- Brooks, Pope and Marcolini
const lg = Math.log10;
function Acurve(a, rc) {
  const mn = (x) => x < 0.204 ? Math.sqrt(Math.max(0, 67.552 - 886.788 * x * x)) - 8.219 : x <= 0.244 ? -32.665 * x + 3.981 : -142.795 * x ** 3 + 103.656 * x * x - 57.757 * x + 6.006;
  const mx = (x) => x < 0.13 ? Math.sqrt(Math.max(0, 67.552 - 886.788 * x * x)) - 8.219 : x <= 0.321 ? -15.901 * x + 1.098 : -4.669 * x ** 3 + 3.491 * x * x - 16.699 * x + 1.149;
  const a0 = rc < 9.52e4 ? 0.57 : rc <= 8.57e5 ? -9.57e-13 * (rc - 8.57e5) ** 2 + 1.13 : 1.13, ar = (-20 - mn(a0)) / (mx(a0) - mn(a0)); return mn(a) + ar * (mx(a) - mn(a));
}
function Bcurve(b, rc) {
  const mn = (x) => x < 0.13 ? Math.sqrt(Math.max(0, 16.888 - 886.788 * x * x)) - 4.109 : x <= 0.145 ? -83.607 * x + 8.138 : -817.81 * x ** 3 + 355.21 * x * x - 135.024 * x + 10.619;
  const mx = (x) => x < 0.1 ? Math.sqrt(Math.max(0, 16.888 - 886.788 * x * x)) - 4.109 : x <= 0.187 ? -31.33 * x + 1.854 : -80.541 * x ** 3 + 44.174 * x * x - 39.381 * x + 2.344;
  const b0 = rc < 9.52e4 ? 0.3 : rc <= 8.57e5 ? -4.48e-13 * (rc - 8.57e5) ** 2 + 0.56 : 0.56, br = (-20 - mn(b0)) / (mx(b0) - mn(b0)); return mn(b) + br * (mx(b) - mn(b));
}
/** Trailing-edge noise of a blade strip (the model was measured on an uncambered NACA 0012, so a cambered blade is given the
 *  angle at which that section lifts as much): third-octave dB at 1 m with unit directivity (tripped boundary layer). */
export function trailingEdge(U, c, L, alDeg, freqs = bands) {
  const al = clamp(alDeg, 0, 25), M = U / C0, rc = U * c / NU, l = lg(rc);
  const d0 = c * (rc <= 3e5 ? 0.0601 * rc ** -0.114 : 10 ** (3.411 - 1.5397 * l + 0.1059 * l * l)), dp = d0 * 10 ** (-0.0432 * al + 0.00113 * al * al);
  const ds = d0 * (al <= 5 ? 10 ** (0.0679 * al) : al <= 12.5 ? 0.381 * 10 ** (0.1516 * al) : 14.296 * 10 ** (0.0258 * al));
  const st1 = 0.02 * M ** -0.6, st2 = st1 * (al < 1.33 ? 1 : al <= 12.5 ? 10 ** (0.0054 * (al - 1.33) ** 2) : 4.72), stb = (st1 + st2) / 2;
  const k1 = rc < 2.47e5 ? -4.31 * l + 156.3 : rc <= 8e5 ? -9 * l + 181.6 : 128.5, rdp = U * dp / NU, dk1 = rdp <= 5000 ? al * (1.43 * lg(rdp) - 5.29) : 0;
  const g = 27.094 * M + 3.31, g0 = 23.43 * M + 4.651, be = 72.65 * M + 10.74, be0 = -34.19 * M - 13.82, k2 = k1 + (al < g0 - g ? -1000 : al <= g0 + g ? Math.sqrt(Math.max(0, be * be - (be / g) ** 2 * (al - g0) ** 2)) + be0 : -12);
  const gone = al > 12.5 || al > g0, lp = 10 * lg(dp * M ** 5 * L), ls = 10 * lg(ds * M ** 5 * L);
  return freqs.map((f) => { const sp = f * dp / U, ss = f * ds / U; let e = 0;
    if (!gone) { e += 10 ** ((lp + Acurve(Math.abs(lg(sp / st1)), rc) + k1 - 3 + dk1) / 10) + 10 ** ((ls + Acurve(Math.abs(lg(ss / stb)), rc) + k1 - 3) / 10) + 10 ** ((ls + Bcurve(Math.abs(lg(ss / st2)), rc) + k2) / 10); }
    else e += 10 ** ((ls + Acurve(Math.abs(lg(ss / st2)), 3 * rc) + k2) / 10); return e; });     // energies, not dB
}
/** Level at a listener [x downwind, y across, z up from the ground]; the average over a turn, and through it. */
export function listen(run, p, at, spectra, turns = 12) {
  const b = run.b, turn = new Float64Array(turns), spec = new Float64Array(bands.length), aw = bands.map((f) => 10 ** (aWeight(f) / 10));
  for (let t = 0; t < turns; t++) for (let k = 0; k < b.B; k++) { const psi = 2 * Math.PI * (t / turns + k) / b.B, er = [0, Math.sin(psi), Math.cos(psi)], et = [0, Math.cos(psi), -Math.sin(psi)];
    run.el.forEach((e, i) => { const src = [0, er[1] * e.r, p.hub + er[2] * e.r], d = at.map((v, q) => v - src[q]), r = Math.hypot(...d), bt = (e.tw + run.pitch) * RAD;
      const x = [Math.sin(bt), -et[1] * Math.cos(bt), -et[2] * Math.cos(bt)], z = [x[1] * er[2] - x[2] * er[1], x[2] * er[0] - x[0] * er[2], x[0] * er[1] - x[1] * er[0]];
      const dx = d[0] * x[0] + d[1] * x[1] + d[2] * x[2], dy = d[1] * er[1] + d[2] * er[2], dz = d[0] * z[0] + d[1] * z[1] + d[2] * z[2], cth = clamp(dx / r, -1, 1), M = e.W / C0;
      const Dh = (1 - cth) * (dz * dz / (dy * dy + dz * dz + 1e-12)) / ((1 + M * cth) * (1 + 0.2 * M * cth) ** 2);
      for (let f = 0; f < bands.length; f++) { const E = spectra[i][f] * Dh / (r * r) * 10 ** (-absorption(bands[f]) * r / 10); spec[f] += E / turns; turn[t] += E * aw[f]; } }); }
  const dBA = 10 * lg([...turn].reduce((s, v) => s + v, 0) / turns + 1e-12); return { dBA, spectrum: [...spec].map((v) => 10 * lg(v + 1e-12)), swish: 10 * lg(Math.max(...turn) / Math.min(...turn)), turn: [...turn].map((v) => 10 * lg(v)) };
}

export function solve(p, quick = false) {
  const b = blade(p), run = { ...operate(b, p, p.wind), b }, cut = p.serrated ? 10 ** -0.32 : 1;      // serrations: 3.2 dB, the mean measured on a full-size turbine (Oerlemans 2009)
  const spectra = run.el.map((e) => trailingEdge(e.W, e.c, e.dr, Math.abs(e.cl) < 1.45 && e.al < 13 ? Math.max(0, e.cl) / 0.11 : e.al + 4.2).map((v) => v * cut));
  const near = listen(run, p, [p.hub + p.radius, 0, 0], spectra, quick ? 2 : 12), far = listen(run, p, [p.distance, 0, 1.5], spectra, quick ? 4 : 12), R1 = Math.hypot(p.hub, p.hub + p.radius);
  if (quick) return { power: run.P * 0.92 / 1000, cp: run.cp, noise: far.dBA, rpm: run.om * 30 / Math.PI };
  const curve = []; for (let V = 3; V <= 25; V += 1) curve.push([V, operate(b, p, V).P * 0.92 / 1000]);
  const k = Math.PI / 4 / p.average ** 2; let year = 0; curve.forEach(([V, P]) => { year += P * (Math.exp(-k * (V - 0.5) ** 2) - Math.exp(-k * (V + 0.5) ** 2)) * 8760; });
  let max = 0; for (const t of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) max = Math.max(max, rotor(b, 8, t * 8 / b.R, p.pitch || 0).cp);
  return { power: run.P * 0.92 / 1000, cp: run.cp, ct: run.ct, year, rpm: run.om * 30 / Math.PI, tipSpeed: run.om * b.R, noise: far.dBA, swish: far.swish, source: near.dBA + 10 * lg(4 * Math.PI * R1 * R1), spectrum: far.spectrum, turn: far.turn,
    stalled: run.el.filter((e) => e.al > 13).length / run.el.length, solidity: b.el.reduce((s, e) => s + e.c * e.dr, 0) * b.B / (Math.PI * b.R ** 2), curve, run, spectra, best: max, passing: run.om * b.B / (2 * Math.PI), b };
}
/** Sound on the ground around the turbine: n×n levels over ±reach metres. */
export function noiseMap(r, p, n = 25, reach = 4) {
  const D = reach * p.radius, out = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = listen(r.run, p, [(i / (n - 1) * 2 - 1) * D, (j / (n - 1) * 2 - 1) * D, 1.5], r.spectra, 6).dBA; return { n, D, dBA: out };
}
/** The blade as a solid: root towards the hub. Metres, along z. */
export function bladeMesh(b, p) {
  const rings = [], thick = (u) => 0.15 + 0.22 * Math.max(0, 1 - u / 0.3) ** 2;
  for (const e of b.el) { const u = (e.r - b.hub) / (b.R - b.hub), sec = naca(0.04, 0.4, thick(u), 20), a = (e.tw + (p.pitch || 0)) * RAD;
    rings.push(sec.map(([x, y]) => { const X = (x - 0.3) * e.c, Y = y * e.c; return [X * Math.cos(a) + Y * Math.sin(a), -X * Math.sin(a) + Y * Math.cos(a), e.r]; })); }
  const f = rings[0], l = rings.at(-1); rings.unshift(f.map(([x, y]) => [x * 0.6, y * 0.6, b.hub * 0.55])); rings.push(l.map(([x, y]) => [x * 0.7, y * 0.7, b.R])); return loft(rings);
}
export function rotorMeshes(b, p) {
  const one = bladeMesh(b, p), out = [];
  for (let k = 0; k < b.B; k++) { const t = 2 * Math.PI * k / b.B, pos = new Float32Array(one.pos.length); for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [one.pos[i], one.pos[i + 1], one.pos[i + 2]]; pos[i] = -y; pos[i + 1] = x * Math.cos(t) + z * Math.sin(t); pos[i + 2] = -x * Math.sin(t) + z * Math.cos(t); } out.push({ pos, idx: Uint32Array.from(one.idx) }); }
  out.push(place(shapes.ellipsoid({ length: b.hub * 2.2, width: b.hub * 1.5, height: b.hub * 1.5 }), [-b.hub * 1.1, 0, -b.hub * 0.75])); return out;
}
