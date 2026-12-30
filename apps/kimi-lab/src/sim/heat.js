// Kimi Lab: heat and thermal stress inside a round part. Finite elements on its cross-section (axisymmetric, bilinear
// quads): steady conduction with convection at the faces and heat made inside, then thermo-elastic stress.
/** m: {r:[…], z:[…] grid lines (m), mat(i,j) → null or {k|kr,kz, E, nu, al, q}, face(i,j,side,r,z) → null or {h, T}, press?(…) → Pa}. */
export function heat(m) {
  const nr = m.r.length - 1, nz = m.z.length - 1, cell = [], node = new Int32Array((nr + 1) * (nz + 1)).fill(-1), at = (i, j) => j * (nr + 1) + i; let n = 0; const mats = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const t = m.mat(i, j); mats.push(t); if (t) { cell.push([i, j, t]); for (const q of [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]) if (node[q] < 0) node[q] = n++; } }
  const nr2 = new Float64Array(n), nz2 = new Float64Array(n); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nr; i++) { const q = node[at(i, j)]; if (q >= 0) { nr2[q] = m.r[i]; nz2[q] = m.z[j]; } }
  const G = 1 / Math.sqrt(3), gp = [[-G, -G], [G, -G], [G, G], [-G, G]], K = sparse(n), f = new Float64Array(n), ids = ([i, j]) => [node[at(i, j)], node[at(i + 1, j)], node[at(i + 1, j + 1)], node[at(i, j + 1)]];
  const shape = (x, e, r0, r1, z0, z1) => { const N = [(1 - x) * (1 - e) / 4, (1 + x) * (1 - e) / 4, (1 + x) * (1 + e) / 4, (1 - x) * (1 + e) / 4], a = r1 - r0, b = z1 - z0; return { N, r: r0 + (1 + x) * a / 2, J: a * b / 4, dr: [-(1 - e), 1 - e, 1 + e, -(1 + e)].map((v) => v / 2 / a), dz: [-(1 - x), -(1 + x), 1 + x, 1 - x].map((v) => v / 2 / b) }; };
  const loads = [];
  for (const c of cell) { const [i, j, t] = c, id = ids(c), r0 = m.r[i], r1 = m.r[i + 1], z0 = m.z[j], z1 = m.z[j + 1];
    for (const [x, e] of gp) { const s = shape(x, e, r0, r1, z0, z1), w = s.J * s.r; for (let a = 0; a < 4; a++) { f[id[a]] += (t.q || 0) * s.N[a] * w; for (let b = 0; b < 4; b++) K.add(id[a], id[b], w * ((t.kr ?? t.k) * s.dr[a] * s.dr[b] + (t.kz ?? t.k) * s.dz[a] * s.dz[b])); } }
    for (const [side, di, dj, a, b] of [["in", -1, 0, 3, 0], ["out", 1, 0, 1, 2], ["low", 0, -1, 0, 1], ["top", 0, 1, 2, 3]]) { const I = i + di, J = j + dj; if (I >= 0 && J >= 0 && I < nr && J < nz && mats[J * nr + I]) continue;
      const ra = nr2[id[a]], rb = nr2[id[b]], len = Math.hypot(rb - ra, nz2[id[b]] - nz2[id[a]]); if (side === "in" && ra < 1e-9) continue; const q = m.face(i, j, side, (ra + rb) / 2, (nz2[id[a]] + nz2[id[b]]) / 2);
      if (q?.h) for (const g of [-G, G]) { const Na = (1 - g) / 2, Nb = (1 + g) / 2, w = len / 2 * (Na * ra + Nb * rb) * q.h; K.add(id[a], id[a], w * Na * Na); K.add(id[b], id[b], w * Nb * Nb); K.add(id[a], id[b], w * Na * Nb); K.add(id[b], id[a], w * Na * Nb); f[id[a]] += w * Na * q.T; f[id[b]] += w * Nb * q.T; }
      if (q?.p) loads.push([side, id[a], id[b], ra, rb, len, q.p]); } }
  const T = K.solve(f);
  // stress: strains rr, zz, tt (hoop), rz
  const S = sparse(2 * n), g = new Float64Array(2 * n), ref = m.ref ?? 293;
  const D = (t) => { const c = t.E / ((1 + t.nu) * (1 - 2 * t.nu)); return [c * (1 - t.nu), c * t.nu, c * (1 - 2 * t.nu) / 2]; };
  for (const c of cell) { const [i, j, t] = c, id = ids(c), [d, o, s4] = D(t);
    for (const [x, e] of gp) { const s = shape(x, e, m.r[i], m.r[i + 1], m.z[j], m.z[j + 1]), w = s.J * s.r; let dT = -ref; for (let a = 0; a < 4; a++) dT += s.N[a] * T[id[a]]; const th = (d + 2 * o) * t.al * dT;
      for (let a = 0; a < 4; a++) { const ra = s.dr[a], za = s.dz[a], ha = s.N[a] / s.r; g[2 * id[a]] += w * th * (ra + ha); g[2 * id[a] + 1] += w * th * za;
        for (let b = 0; b < 4; b++) { const rb = s.dr[b], zb = s.dz[b], hb = s.N[b] / s.r;
          S.add(2 * id[a], 2 * id[b], w * (ra * (d * rb + o * hb) + ha * (o * rb + d * hb) + s4 * za * zb)); S.add(2 * id[a], 2 * id[b] + 1, w * (ra * o * zb + ha * o * zb + s4 * za * rb)); S.add(2 * id[a] + 1, 2 * id[b], w * (za * o * (rb + hb) + s4 * ra * zb)); S.add(2 * id[a] + 1, 2 * id[b] + 1, w * (d * za * zb + s4 * ra * rb)); } } } }
  for (const [side, a, b, ra, rb, len, p] of loads) { const s = { top: [0, -1], low: [0, 1], in: [1, 0], out: [-1, 0] }[side]; for (const [q, r] of [[a, ra], [b, rb]]) { const w = p * len / 2 * (2 * r + (ra + rb)) / 4 * 1; g[2 * q] += s[0] * w; g[2 * q + 1] += s[1] * w; } }
  for (let q = 0; q < n; q++) if (nr2[q] < 1e-9) S.fix(2 * q);
  const hold = m.hold ? m.hold(nr2, nz2) : [nz2.indexOf(Math.min(...nz2))]; for (const q of hold) S.fix(2 * q + 1);
  const u = S.solve(g), out = [];
  for (const c of cell) { const [i, j, t] = c, id = ids(c), [d, o, s4] = D(t), s = shape(0, 0, m.r[i], m.r[i + 1], m.z[j], m.z[j + 1]); let er = 0, ez = 0, eh = 0, g4 = 0, Tc = 0;
    for (let a = 0; a < 4; a++) { const U = u[2 * id[a]], V = u[2 * id[a] + 1]; er += s.dr[a] * U; ez += s.dz[a] * V; eh += s.N[a] * U / s.r; g4 += s.dz[a] * U + s.dr[a] * V; Tc += s.N[a] * T[id[a]]; }
    const e0 = t.al * (Tc - ref), sr = d * (er - e0) + o * (ez + eh - 2 * e0), sz = d * (ez - e0) + o * (er + eh - 2 * e0), sh = d * (eh - e0) + o * (er + ez - 2 * e0), sq = s4 * g4;
    out.push({ i, j, T: Tc, sr, sz, sh, vm: Math.sqrt(((sr - sz) ** 2 + (sz - sh) ** 2 + (sh - sr) ** 2) / 2 + 3 * sq * sq), mat: t }); }
  return { cells: out, r: m.r, z: m.z, Tmax: Math.max(...T), Tmin: Math.min(...T), vmax: Math.max(...out.map((c) => c.vm)), grow: Math.max(...u.map(Math.abs)) };
}
/** A symmetric sparse matrix, assembled row by row and solved by conjugate gradients with a diagonal preconditioner. */
function sparse(n) {
  const rows = Array.from({ length: n }, () => new Map()), fixed = new Uint8Array(n);
  return { add(i, j, v) { rows[i].set(j, (rows[i].get(j) || 0) + v); }, fix(i) { fixed[i] = 1; },
    solve(b) { const ptr = new Int32Array(n + 1), J = [], V = [], d = new Float64Array(n); rows.forEach((r, i) => { for (const [j, v] of r) if (fixed[i] || fixed[j] ? i === j : true) { J.push(j); V.push(fixed[i] ? 1 : v); if (i === j) d[i] = fixed[i] ? 1 : v; } ptr[i + 1] = J.length; });
      const j = Int32Array.from(J), v = Float64Array.from(V), x = new Float64Array(n), r = Float64Array.from(b, (w, i) => fixed[i] ? 0 : w), z = r.map((w, i) => w / d[i]), p = Float64Array.from(z), q = new Float64Array(n); let rz = r.reduce((s, w, i) => s + w * z[i], 0); const stop = Math.abs(rz) * 1e-18;
      for (let it = 0; it < 12 * Math.sqrt(n) + 4000 && rz > stop && rz > 0; it++) { let pq = 0; for (let i = 0; i < n; i++) { let s = 0; for (let k = ptr[i]; k < ptr[i + 1]; k++) s += v[k] * p[j[k]]; q[i] = s; pq += s * p[i]; } const a = rz / pq; let nz = 0; for (let i = 0; i < n; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; z[i] = r[i] / d[i]; nz += r[i] * z[i]; } const be = nz / rz; rz = nz; for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i]; }
      return x; } };
}
export const lines = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export const METALS = {
  aluminium: { name: "Aluminium", k: 155, E: 72e9, nu: 0.33, al: 21e-6, limit: 230, strength: 160e6, rho: 2700 }, steel: { name: "Steel", k: 42, E: 205e9, nu: 0.29, al: 12.3e-6, limit: 450, strength: 600e6, rho: 7850 },
  iron: { name: "Cast iron", k: 48, E: 120e9, nu: 0.26, al: 11e-6, limit: 420, strength: 280e6, rho: 7200 }, titanium: { name: "Titanium", k: 7.5, E: 112e9, nu: 0.34, al: 9e-6, limit: 420, strength: 800e6, rho: 4430 },
};
