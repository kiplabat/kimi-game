// Kimi Lab: lift of wings by the Hess–Smith panel method (sources and a vortex per element, the road as a mirror),
// carried to a finite span with lifting-line theory. Thin wings are where a coarse airflow grid is weakest and this
// is strongest: attached flow. It says when a wing is likely to stall; it cannot follow one that has.
import { at as layerAt } from "./air.js"; import { bounds, partMeshes, shapes } from "./geometry.js";

/** How much of the ideal lift is left when a layer of slowed fluid rides on the wing: nearly all at full size, little for an insect or in oil. */
export const layerLoss = (re) => 0.93 / (1 + 48 / Math.sqrt(Math.max(re, 1e-3)));
function solve(A, b) {           // Gauss elimination, partial pivoting; A is an array of rows
  const n = b.length;
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
  for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) b[r] -= A[r][k] * b[k]; b[r] /= A[r][r]; } return b;
}
/** Velocity at (x,z) from a panel a→b with unit source strength; the vortex's is the same turned by 90°. */
function panel(x, z, a, b, self) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L, X = (x - a[0]) * c + (z - a[1]) * s, Z = -(x - a[0]) * s + (z - a[1]) * c;
  const u = self ? 0 : Math.log((X * X + Z * Z) / ((X - L) ** 2 + Z * Z)) / (4 * Math.PI), w = self ? 0.5 : (Math.atan2(Z, X - L) - Math.atan2(Z, X)) / (2 * Math.PI);
  return [u * c - w * s, u * s + w * c];
}
/** elements: outlines from the trailing edge round to the trailing edge (its blunt end left open: the Kutta condition
 *  joins the first and last panels), in metres. floor: height of the road, or null. Returns lift coefficient per metre of `chord`. */
export function section(elements, chord, floor = null) {
  const P = []; elements.forEach((pts, e) => { let q = pts; let ar = 0; for (let i = 0; i + 1 < q.length; i++) ar += q[i][0] * q[i + 1][1] - q[i + 1][0] * q[i][1]; if (ar < 0) q = [...q].reverse();   // anticlockwise
    for (let i = 0; i + 1 < q.length; i++) { const a = q[i], b = q[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) continue; P.push({ a, b, L, e, t: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); } });
  const n = P.length, ne = elements.length, N = n + ne, A = Array.from({ length: N }, () => new Float64Array(N)), b = new Float64Array(N), Vs = [];
  const mir = (p) => [p[0], 2 * floor - p[1]];
  for (let i = 0; i < n; i++) { const p = P[i], nrm = [p.t[1], -p.t[0]], row = Vs[i] = [];
    for (let j = 0; j < n; j++) { const q = P[j]; let s, v;
      if (i === j) { s = [nrm[0] / 2, nrm[1] / 2]; v = [p.t[0] / 2, p.t[1] / 2]; } else { s = panel(p.m[0], p.m[1], q.a, q.b); v = [-s[1], s[0]]; }
      if (i !== j) v = [-s[1], s[0]];
      if (floor !== null) { const r = panel(p.m[0], p.m[1], mir(q.b), mir(q.a)); s = [s[0] + r[0], s[1] + r[1]]; v = [v[0] + r[1], v[1] - r[0]]; }     // the image: same source, opposite vortex
      row.push([s, v]); A[i][j] = s[0] * nrm[0] + s[1] * nrm[1]; A[i][n + q.e] += v[0] * nrm[0] + v[1] * nrm[1]; }
    b[i] = -nrm[0]; }
  for (let e = 0; e < ne; e++) { const f = P.findIndex((p) => p.e === e), l = P.findLastIndex((p) => p.e === e);
    for (const i of [f, l]) { const t = P[i].t; for (let j = 0; j < n; j++) { const [s, v] = Vs[i][j]; A[n + e][j] += s[0] * t[0] + s[1] * t[1]; A[n + e][n + P[j].e] += v[0] * t[0] + v[1] * t[1]; } b[n + e] -= t[0]; } }
  const x = solve(A.map((r) => Array.from(r)), Array.from(b)); let fx = 0, fz = 0, low = 0;
  for (let i = 0; i < n; i++) { let u = 1, w = 0; for (let j = 0; j < n; j++) { const [s, v] = Vs[i][j], g = x[n + P[j].e]; u += s[0] * x[j] + v[0] * g; w += s[1] * x[j] + v[1] * g; }
    const cp = 1 - u * u - w * w; low = Math.min(low, cp); fz += cp * P[i].t[0] * P[i].L; fx -= cp * P[i].t[1] * P[i].L; }
  const at = (X, Z) => { let u = 1, w = 0; for (let j = 0; j < n; j++) { const s = panel(X, Z, P[j].a, P[j].b), g = x[n + P[j].e]; u += s[0] * x[j] - s[1] * g; w += s[1] * x[j] + s[0] * g; } return [u, w]; }; return { cl: fz / chord, cd: fx / chord, low, at };
}

/** The lift and drag of one wing part at a speed: newtons, up positive. */
export function wing(part, speed, air, road) {
  const p = part.p, one = { ...p, span: 1, sweep: 0, taper: 1, endplate: 0 }, m = shapes.wing({ ...one }), b = bounds(m), per = m.pos.length / 3, els = [];
  // the outline of each element is the first ring of its loft
  const n = p.elements > 1 ? 2 : 1, ring = (per / n - 2) / 2;
  const pitch = (part.rot?.[0] || 0) * Math.PI / 180;
  for (let e = 0; e < n; e++) { const o = [], k = e * per / n; for (let i = 0; i < ring; i++) { const x = m.pos[(k + i) * 3], z = m.pos[(k + i) * 3 + 2]; o.push([x * Math.cos(pitch) + z * Math.sin(pitch), -x * Math.sin(pitch) + z * Math.cos(pitch)]); } els.push(o); }
  const c = p.chord, mean = c * (1 + p.taper) / 2, S = mean * p.span, r = section(els, c, road ? -part.at[2] : null);
  const AR = p.span / mean * (1 + 1.9 * (p.endplate || 0) / p.span), limit = n > 1 ? 2.6 : 1.5;           // endplates act like extra span
  let cl = layerLoss(speed * mean / air.nu) * r.cl * AR / (AR + 2); const stall = Math.abs(cl * (AR + 2) / AR) > limit; if (stall) cl = Math.sign(cl) * limit * AR / (AR + 2);
  const re = speed * mean / air.nu, cf = 0.455 / Math.log10(Math.max(re, 1e4)) ** 2.58, cd = 2 * cf * (1 + 2 * p.thick / 100 + 60 * (p.thick / 100) ** 4) * (n > 1 ? 1.4 : 1) + cl * cl / (Math.PI * 0.9 * AR) + (stall ? 0.05 : 0);
  const q = 0.5 * air.rho * speed ** 2; return { lift: cl * q * S, drag: cd * q * S, cl, cd, cl2d: r.cl, cd2d: r.cd, stall, area: S, n: part.twin ? 2 : 1 };
}

/** The whole answer for a design: bodies from the tunnel, wings from wing theory, and lift under a car only when the gap
 *  beneath it is wide enough in cells for air to have flowed there. r: Tunnel.result(); h: cell size. */
export function combine(r, parts, set, air, h) {
  if (r.slice) return r; const wings = [], out = { ...r, tunnelDrag: r.drag };
  for (const p of parts) if (p.type === "wing") { try { const y = layerAt(set.layers, Math.max(0, p.at[2])), w = wing(p, set.speed * y.wind, y.dense === 1 ? air : { ...air, rho: air.rho * y.dense }, set.road && p.at[2] < p.p.chord * 2); if (Number.isFinite(w.lift)) wings.push({ id: p.id, name: p.name, ...w }); } catch { /* keep the tunnel's own figure */ } }
  out.per = r.per.map((q) => { const w = wings.find((x) => x.id === q.id); return w ? { ...q, drag: w.drag * w.n, lift: w.lift * w.n, theory: true } : q; });
  const body = out.per.filter((q) => !q.theory), low = parts.filter((p) => p.type !== "wing" && !p.spin).map((p) => bounds(partMeshes(p)).lo[2]);
  out.gap = !set.road || !low.length ? Infinity : r.gapCells !== undefined ? Math.max(r.gapCells, Math.min(...low) / h) : Math.min(...low) / h; out.bodyDrag = body.reduce((s, q) => s + q.drag, 0); out.wingLift = wings.reduce((s, w) => s + w.lift * w.n, 0); out.bodyLift = out.gap >= 4 ? body.reduce((s, q) => s + q.lift, 0) : null;
  out.drag = out.per.reduce((s, q) => s + q.drag, 0); const k = r.drag ? out.drag / r.drag : 1; out.cd = r.cd * k; out.cda = r.cda * k; out.power = out.drag * set.speed; out.lift = out.bodyLift === null ? null : out.bodyLift + out.wingLift; out.wings = wings;
  const e = Math.min(1.4, (10 / Math.max(r.across, 4)) ** 1.8), wd = out.drag - out.bodyDrag; out.likely = [out.bodyDrag / (1 + e) + wd * 0.8, out.bodyDrag * 1.15 + wd * 1.3];
  if (set.road && wings.length > 1 && parts.some((p) => p.spin)) out.likely[1] = Math.max(out.likely[1], out.drag * 2.2);        // open-wheel race cars read low here
  return out;
}
