// Kimi Lab: shapes. Every part becomes a closed triangle mesh, used three ways: drawn, cut into cells for the
// solvers, and written as STL for a 3D printer. Metres; x runs with the wind (the nose is at small x), y to the
// side, z up.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

/** A mesh from rings of points (each ring closed, all the same length), capped at both ends. */
export function loft(rings, { closed = false } = {}) {
  const m = rings[0].length, n = rings.length, pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  const at = (i, j) => (i % n) * m + (j % m);
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) {
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j);
    idx.push(a, b, c, a, c, d);
  }
  if (!closed) for (const [i, flip] of [[0, true], [n - 1, false]]) {
    const c = pos.length / 3; let x = 0, y = 0, z = 0;
    for (const p of rings[i]) { x += p[0] / m; y += p[1] / m; z += p[2] / m; }
    pos.push(x, y, z);
    for (let j = 0; j < m; j++) flip ? idx.push(c, at(i, j + 1), at(i, j)) : idx.push(c, at(i, j), at(i, j + 1));
  }
  return orient({ pos: new Float32Array(pos), idx: new Uint32Array(idx) });
}

export function volume({ pos, idx }) {
  let v = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return v / 6;
}
/** Outward triangles (a mirrored or inside-out mesh is turned round). */
export function orient(m) {
  if (volume(m) < 0) for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t]; m.idx[t] = m.idx[t + 1]; m.idx[t + 1] = a; }
  return m;
}
export function area({ pos, idx }) {
  let s = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return s;
}
export function bounds(meshes) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { pos } of [].concat(meshes)) for (let i = 0; i < pos.length; i++) { const a = i % 3; if (pos[i] < lo[a]) lo[a] = pos[i]; if (pos[i] > hi[a]) hi[a] = pos[i]; }
  return { lo, hi, size: hi.map((v, i) => v - lo[i]) };
}
export function merge(meshes) {
  let np = 0, ni = 0; for (const m of meshes) { np += m.pos.length; ni += m.idx.length; }
  const pos = new Float32Array(np), idx = new Uint32Array(ni); let p = 0, i = 0;
  for (const m of meshes) { pos.set(m.pos, p); for (let k = 0; k < m.idx.length; k++) idx[i + k] = m.idx[k] + p / 3; p += m.pos.length; i += m.idx.length; }
  return { pos, idx, pieces: meshes };      // pieces that overlap are cut into cells one by one, or their overlap would count as air
}
/** Moves a mesh: turned about its own origin (degrees: pitch nose-up, yaw, roll), then shifted. */
export function place(m, at = [0, 0, 0], rot = [0, 0, 0], flipY = false) {
  const [p, w, r] = rot.map((d) => d * Math.PI / 180), pos = new Float32Array(m.pos.length);
  const cp = Math.cos(p), sp = Math.sin(p), cw = Math.cos(w), sw = Math.sin(w), cr = Math.cos(r), sr = Math.sin(r);
  for (let i = 0; i < pos.length; i += 3) {
    let x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2], t;
    t = y * cr - z * sr; z = y * sr + z * cr; y = t;
    t = x * cp + z * sp; z = -x * sp + z * cp; x = t;       // nose (small x) goes up with positive pitch
    t = x * cw - y * sw; y = x * sw + y * cw; x = t;
    pos[i] = x + at[0]; pos[i + 1] = (y + at[1]) * (flipY ? -1 : 1); pos[i + 2] = z + at[2];
  }
  return orient({ pos, idx: Uint32Array.from(m.idx) });
}

/** Smooth, overshoot-free curve through evenly spaced values. */
export function curve(vals, u) {
  const n = vals.length - 1, t = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i;
  const d = (k) => (k < 0 || k >= n ? 0 : vals[k + 1] - vals[k]);
  const s = (k) => { if (k === 0) return d(0); if (k === n) return d(n - 1); const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const a = vals[i], b = vals[i + 1], f2 = f * f, f3 = f2 * f;
  return a * (2 * f3 - 3 * f2 + 1) + s(i) * (f3 - 2 * f2 + f) + b * (3 * f2 - 2 * f3) + s(i + 1) * (f3 - f2);
}
const superpt = (t, a, b, p) => { const c = Math.cos(t), s = Math.sin(t), e = 2 / p; return [a * Math.sign(c) * Math.abs(c) ** e, b * Math.sign(s) * Math.abs(s) ** e]; };

/** NACA four-digit section, closed trailing edge, from the trailing edge over the top and back. t may include a blunt edge. */
export function naca(camber, camberAt, thick, n = 28) {
  const up = [], lo = [], m = camber, p = clamp(camberAt, 0.1, 0.9);
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos(Math.PI * i / n)) / 2;
    const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4) + 0.002 * x;
    const yc = x < p ? m / p ** 2 * (2 * p * x - x * x) : m / (1 - p) ** 2 * (1 - 2 * p + 2 * p * x - x * x);
    const th = Math.atan(x < p ? 2 * m / p ** 2 * (p - x) : 2 * m / (1 - p) ** 2 * (p - x));
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]); lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  return [...up.reverse(), ...lo.slice(1)];
}

export const shapes = {
  /** A body drawn by its outline: top, floor and half-width along the length (fractions of height and width). */
  body({ length, width, height, top, bottom, side, square = 4 }) {
    const n = 56, m = 44, rings = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, zt = curve(top, u) * height, zb = Math.min(curve(bottom, u) * height, zt - 0.01 * height), w = Math.max(0.01, curve(side, u)) * width / 2;
      const ring = [];
      for (let j = 0; j < m; j++) { const [y, z] = superpt(j / m * TAU, w, (zt - zb) / 2, square); ring.push([u * length, y, (zt + zb) / 2 + z]); }
      rings.push(ring);
    }
    return loft(rings);
  },
  wing({ chord, span, camber = 4, camberAt = 40, thick = 12, angle = 0, inverted = false, taper = 1, sweep = 0, elements = 1, flap = 20, endplate = 0 }) {
    const out = [], add = (c, x0, z0, ang) => {
      const sec = naca(camber / 100, camberAt / 100, thick / 100), a = ang * Math.PI / 180, rings = [];
      for (const s of taper === 1 && !sweep ? [-1, 1] : [-1, 0, 1]) {
        const k = 1 - (1 - taper) * Math.abs(s), dx = Math.abs(s) * span / 2 * Math.tan(sweep * Math.PI / 180);
        rings.push(sec.map(([x, z]) => { let X = x * c * k, Z = z * c * k * (inverted ? -1 : 1); const A = inverted ? -a : a;
          return [x0 + dx + X * Math.cos(A) + Z * Math.sin(A), s * span / 2, z0 - X * Math.sin(A) + Z * Math.cos(A)]; }));
      }
      out.push(loft(rings));
    };
    if (elements < 2) add(chord, 0, 0, angle);
    else {
      const c1 = chord * 0.7, a = angle * Math.PI / 180, s = inverted ? 1 : -1; add(c1, 0, 0, angle);
      add(chord * 0.36, c1 * Math.cos(a) - chord * 0.03, s * c1 * Math.sin(a) + (inverted ? 1 : -1) * chord * 0.045, angle + flap);
    }
    if (endplate > 0) { const b = bounds(out), t = Math.max(0.004, chord * 0.03);
      for (const s of [-1, 1]) out.push(place(shapes.box({ length: b.size[0] * 1.08, width: t, height: Math.max(endplate, b.size[2] * 1.1), round: 0 }), [b.lo[0] - b.size[0] * 0.04, s * span / 2, (b.lo[2] + b.hi[2]) / 2 - Math.max(endplate, b.size[2] * 1.1) / 2])); }
    return merge(out);
  },
  /** A block; `round` 0–100 % rounds the front and the edges. Origin: front, middle, underside. */
  box({ length, width, height, round = 0 }) {
    const r = round / 100 * Math.min(length, width, height) / 2, a = width / 2, b = height / 2;
    if (r < 1e-6) { const q = (x) => [[x, a, 0], [x, a, height], [x, -a, height], [x, -a, 0]]; return loft([q(0), q(length)]); }
    const rings = [], k = 6, ring = (x, inset) => { const o = [];
      for (const [cy, cz, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let j = 0; j <= k; j++) { const t = (t0 + j / k) * Math.PI / 2, R = r - inset;
        o.push([x, cy * (a - r) + R * Math.cos(t), b + cz * (b - r) + R * Math.sin(t)]); } return o; };
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; rings.push(ring(r - r * Math.sin(t), Math.min(r * 0.999, r - r * Math.cos(Math.PI / 2 - t)))); }
    const back = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; back.push(ring(length - r + r * Math.sin(t), Math.min(r * 0.999, r - r * Math.cos(t)))); }
    return loft([...rings, ...back]);
  },
  ellipsoid({ length, width, height }) {
    const rings = [], n = 28, m = 32;
    for (let i = 0; i <= n; i++) { const t = clamp(i / n * Math.PI, 0.02, Math.PI - 0.02); rings.push(Array.from({ length: m }, (_, j) => { const f = j / m * TAU;
      return [length / 2 * (1 - Math.cos(t)), width / 2 * Math.sin(t) * Math.cos(f), height / 2 * (1 + Math.sin(t) * Math.sin(f))]; })); }
    return loft(rings);
  },
  teardrop({ length, width, height }) {
    const rings = [], n = 40, m = 32;
    for (let i = 0; i <= n; i++) { const u = clamp((1 - Math.cos(i / n * Math.PI)) / 2, 0.0008, 0.998);
      const y = 2.598 * Math.sqrt(u) * (1 - u); rings.push(Array.from({ length: m }, (_, j) => { const f = j / m * TAU; return [u * length, width / 2 * y * Math.cos(f), height / 2 * (1 + y * Math.sin(f))]; })); }
    return loft(rings);
  },
  /** A cylinder. along: "y" (a wheel, a rod across), "x" (a barrel) or "z" (a post). Origin: its middle for y, its base otherwise. */
  cylinder({ radius, length, along = "y", round = 0 }) {
    const m = 48, r = round / 100 * Math.min(radius * 0.6, length / 2), prof = [];
    if (r > 0) for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; prof.push([-length / 2 + r - r * Math.cos(t), radius - r + r * Math.sin(t)]); } else prof.push([-length / 2, radius]);
    for (const [a, b] of [...prof].reverse()) prof.push([-a, b]);
    return loft(prof.map(([s, R]) => Array.from({ length: m }, (_, j) => { const c = Math.cos(j / m * TAU) * R, d = Math.sin(j / m * TAU) * R;
      return along === "y" ? [c, s, d] : along === "x" ? [s + length / 2, c, d + radius] : [c, d, s + length / 2]; })));
  },
  cone({ length, radius, tip = 5 }) {
    const m = 40; return loft([tip / 100 * radius, radius].map((R, i) => Array.from({ length: m }, (_, j) => [i * length, Math.cos(j / m * TAU) * R, radius + Math.sin(j / m * TAU) * R])));
  },
  /** A ramp: high at one end (a diffuser, a splitter, a lip). */
  wedge({ length, width, front, back }) {
    const a = width / 2, q = (x, h) => [[x, a, 0], [x, a, Math.max(h, 1e-3)], [x, -a, Math.max(h, 1e-3)], [x, -a, 0]]; return loft([q(0, front), q(length, back)]);
  },
};

// ---- more shapes. Built along z where that is natural, then laid down by `aim`.
const ringAt = (z, m, f) => Array.from({ length: m }, (_, j) => { const t = j / m * TAU, r = f(t); return [Math.cos(t) * r, Math.sin(t) * r, z]; });
/** Lays a shape built from its base upwards along the wind ("x", underside at 0), across it ("y", middle at 0) or leaves it standing ("z"). */
function aim(m, along, R, H) { if (along === "z") return m; const p = m.pos; for (let i = 0; i < p.length; i += 3) { const [x, y, z] = [p[i], p[i + 1], p[i + 2]]; if (along === "x") { p[i] = z; p[i + 1] = y; p[i + 2] = x + R; } else { p[i] = x; p[i + 1] = z - H / 2; p[i + 2] = y; } } return orient(m); }
const at = (m, v) => { for (let i = 0; i < m.pos.length; i++) m.pos[i] += v[i % 3]; return m; };
const foil = (sections) => loft(sections.map(({ y, c, x, z, a, t }) => naca(0, 0.4, t, 14).map(([u, w]) => { const X = (u - 0.3) * c, Z = w * c; return [x + X * Math.cos(a) + Z * Math.sin(a), y, z - X * Math.sin(a) + Z * Math.cos(a)]; })));
Object.assign(shapes, {
  tube: ({ radius, wall, length, along = "x" }) => { const r = Math.max(radius * 0.02, radius - wall); return aim(lathe([[r, 0], [radius, 0], [radius, length], [r, length]], 56), along, radius, length); },
  ring: ({ radius, thick, along = "x" }) => { const n = 20; return aim(lathe(Array.from({ length: n }, (_, i) => { const t = i / n * TAU; return [Math.max(thick * 0.02, radius - thick / 2 + thick / 2 * Math.cos(t)), thick / 2 + thick / 2 * Math.sin(t)]; }), 64), along, radius, thick); },
  capsule: ({ length, radius, along = "x" }) => { const L = Math.max(length, 2 * radius), n = 9, P = []; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2; P.push([radius * Math.sin(t), radius - radius * Math.cos(t)]); } for (let i = n; i >= 0; i--) { const t = i / n * Math.PI / 2; P.push([radius * Math.sin(t), L - radius + radius * Math.cos(t)]); } return aim(lathe(P, 40), along, radius, L); },
  dome: ({ radius, height }) => lathe([[0, 0], ...Array.from({ length: 15 }, (_, i) => { const t = i / 14 * Math.PI / 2; return [radius * Math.cos(t), height * Math.sin(t)]; })], 56),
  prism: ({ sides, radius, length, along = "z", taper = 1 }) => { const n = Math.max(3, Math.round(sides)), q = (z, k) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * TAU; return [Math.cos(t) * radius * k, Math.sin(t) * radius * k, z]; }); return aim(loft([q(0, 1), q(length, Math.max(0.01, taper))]), along, radius * Math.cos(Math.PI / n), length); },
  pyramid: ({ length, width, height, top = 0 }) => { const q = (z, k) => [[length / 2 * (1 - k), width / 2 * k, z], [length / 2 * (1 - k), -width / 2 * k, z], [length / 2 * (1 + k), -width / 2 * k, z], [length / 2 * (1 + k), width / 2 * k, z]]; return loft([q(0, 1), q(height, Math.max(0.004, top / 100))]); },
  arch: ({ radius, thick, width, angle = 180 }) => { const n = Math.max(6, Math.round(angle / 6)), A = clamp(angle, 10, 350) * Math.PI / 180, r = Math.max(0.01 * radius, radius - thick); return loft(Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI / 2 + A / 2 - i / n * A, c = Math.cos(t), s = Math.sin(t); return [[radius + r * c, width / 2, r * s], [radius + radius * c, width / 2, radius * s], [radius + radius * c, -width / 2, radius * s], [radius + r * c, -width / 2, r * s]]; })); },
  bend: ({ radius, thick, angle = 90 }) => { const n = Math.max(6, Math.round(angle / 5)), A = clamp(angle, 5, 350) * Math.PI / 180, R = Math.max(radius, thick * 0.55), m = 28; return loft(Array.from({ length: n + 1 }, (_, i) => { const t = i / n * A; return Array.from({ length: m }, (_, j) => { const f = j / m * TAU, q = R + thick / 2 * Math.cos(f); return [q * Math.sin(t), thick / 2 * Math.sin(f), thick / 2 + R - q * Math.cos(t)]; }); })); },
  spring: ({ radius, wire, turns, height }) => { const n = Math.round(turns * 28), m = 10, H = Math.max(height, turns * wire * 1.05) - wire, R = radius - wire / 2, sl = H / (turns * TAU * R); return loft(Array.from({ length: n + 1 }, (_, i) => { const t = i / n * turns * TAU, z = wire / 2 + H * i / n, k = Math.hypot(1, sl); return Array.from({ length: m }, (_, j) => { const f = j / m * TAU, u = wire / 2 * Math.cos(f), v = wire / 2 * Math.sin(f); return [(R + u) * Math.cos(t) + v * sl / k * Math.sin(t), (R + u) * Math.sin(t) - v * sl / k * Math.cos(t), z + v / k]; }); })); },
  gear: ({ radius, width, teeth, along = "y" }) => { const n = Math.max(6, Math.round(teeth)), m = 2 * radius / (n + 2), ro = radius, ri = radius - 2.25 * m, prof = [[0, ri], [0.12, ri], [0.3, (ro + ri) / 2 + 0.1 * m], [0.4, ro], [0.6, ro], [0.7, (ro + ri) / 2 + 0.1 * m], [0.88, ri]], q = (z) => Array.from({ length: n * prof.length }, (_, i) => { const [u, r] = prof[i % prof.length], t = (Math.floor(i / prof.length) + u) / n * TAU; return [r * Math.cos(t), r * Math.sin(t), z]; }); return aim(loft([q(0), q(width)]), along, radius, width); },
  star: ({ points, radius, inner, length, along = "z" }) => { const n = Math.max(3, Math.round(points)); return aim(loft([0, length].map((z) => Array.from({ length: 2 * n }, (_, i) => { const r = i % 2 ? radius * inner / 100 : radius, t = i / (2 * n) * TAU; return [r * Math.cos(t), r * Math.sin(t), z]; }))), along, radius, length); },
  beam: ({ length, width, height, thick, kind = "i" }) => { const t = Math.min(thick, height / 2.2, width / 2.2), b = (x, y, z, w, h) => at(shapes.box({ length, width: w, height: h }), [x, y, z]); return merge(kind === "i" ? [b(0, 0, 0, width, t), b(0, 0, height - t, width, t), b(0, 0, t * 0.5, t, height - t)] : kind === "u" ? [b(0, 0, 0, width, t), b(0, width / 2 - t / 2, 0, t, height), b(0, t / 2 - width / 2, 0, t, height)] : kind === "l" ? [b(0, 0, 0, width, t), b(0, t / 2 - width / 2, 0, t, height)] : kind === "t" ? [b(0, 0, height - t, width, t), b(0, 0, 0, t, height - t * 0.5)] : [b(0, 0, 0, width, t), b(0, 0, height - t, width, t), b(0, width / 2 - t / 2, 0, t, height), b(0, t / 2 - width / 2, 0, t, height)]); },
  truss: ({ length, width, height, bays, bar }) => { const n = Math.max(1, Math.round(bays)), out = [], r = bar / 2, rod = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), w = d.map((v) => v / L), u = Math.abs(w[2]) < 0.9 ? [w[1], -w[0], 0] : [0, w[2], -w[1]], k = Math.hypot(...u), U = u.map((v) => v / k), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]]; out.push(loft([-r * 0.6 / L, 1 + r * 0.6 / L].map((s) => Array.from({ length: 10 }, (_, j) => { const c = Math.cos(j / 10 * TAU) * r, e = Math.sin(j / 10 * TAU) * r; return [0, 1, 2].map((i) => a[i] + d[i] * s + U[i] * c + V[i] * e); })))); }, P = (i, y, z) => [r + i / n * (length - bar), y * (width / 2 - r), r + z * (height - bar)]; for (const y of [-1, 1]) for (const z of [0, 1]) rod(P(0, y, z), P(n, y, z)); for (let i = 0; i <= n; i++) { rod(P(i, -1, 0), P(i, 1, 0)); rod(P(i, -1, 1), P(i, 1, 1)); for (const y of [-1, 1]) { rod(P(i, y, 0), P(i, y, 1)); if (i < n) i % 2 ? rod(P(i, y, 0), P(i + 1, y, 1)) : rod(P(i, y, 1), P(i + 1, y, 0)); } } return merge(out); },
  fins: ({ length, width, height, base, count, thick }) => { const n = Math.max(2, Math.round(count)); return merge([shapes.box({ length, width, height: base }), ...Array.from({ length: n }, (_, i) => at(shapes.box({ length, width: Math.min(thick, width / n * 0.8), height: height - base * 0.5 }), [0, -width / 2 + thick / 2 + i / (n - 1) * (width - thick), base * 0.5]))]); },
  steps: ({ length, width, height, count }) => { const n = Math.max(1, Math.round(count)); return merge(Array.from({ length: n }, (_, i) => at(shapes.box({ length: length * (n - i) / n, width, height: height / n * (i ? 1.05 : 1) }), [length * i / n, 0, height * i / n - (i ? height / n * 0.05 : 0)]))); },
  turned: ({ height, r1, r2, r3, r4, r5 }) => { const v = [r1, r2, r3, r4, r5].map((r) => Math.max(r, height * 0.001)), n = 40; return lathe([[0, 0], ...Array.from({ length: n + 1 }, (_, i) => [curve(v, i / n), height * i / n]), [0, height]], 56); },
  fuselage: ({ length, radius, nose = 18, tail = 34, lift = 40 }) => { const n = 44, m = 36, N = clamp(nose, 3, 60) / 100, Tl = clamp(tail, 3, 70) / 100; return loft(Array.from({ length: n + 1 }, (_, i) => { const u = clamp((1 - Math.cos(i / n * Math.PI)) / 2, 0.0004, 0.9996), k = u < N ? Math.sqrt(Math.max(1e-5, 1 - (1 - u / N) ** 2)) : u > 1 - Tl ? Math.max(0.03, 1 - ((u - 1 + Tl) / Tl) ** 1.7 * 0.97) : 1, r = radius * k, up = u > 1 - Tl ? (radius - r) * lift / 100 : 0; return Array.from({ length: m }, (_, j) => { const t = j / m * TAU; return [u * length, r * Math.cos(t), radius + up + r * Math.sin(t)]; }); })); },
  hull: ({ length, beam, depth, bow = 45, flat = 35 }) => { const n = 40, m = 24, B = clamp(bow, 10, 90) / 100, p = 1.4 + flat / 25; return loft(Array.from({ length: n + 1 }, (_, i) => { const u = clamp(i / n, 0.004, 1), w = beam / 2 * Math.max(0.012, u < B ? Math.sin(u / B * Math.PI / 2) ** 0.85 : 1 - 0.18 * ((u - B) / (1 - B)) ** 2), d = depth * Math.max(0.05, u < B ? 1 - (1 - u / B) ** 3 * 0.75 : 1 - 0.35 * Math.max(0, (u - 0.7) / 0.3) ** 2), rake = (1 - u) * 0; void rake; const under = Array.from({ length: m + 1 }, (_, j) => { const t = Math.PI * j / m, c = Math.cos(t), s = Math.sin(t); return [u * length, w * Math.sign(c) * Math.abs(c) ** (2 / p), depth - d * s ** (2 / p)]; }); return under; })); },
  propeller: ({ radius, chord, blades, pitch, hub }) => { const n = Math.max(1, Math.round(blades)), out = [aim(lathe([[0, 0], [hub, 0], [hub, chord * 0.7], [hub * 0.6, chord * 1.05], [0, chord * 1.15]], 28), "x", 0, 0)]; for (let b = 0; b < n; b++) { const S = Array.from({ length: 12 }, (_, i) => { const u = i / 11, r = hub * 0.7 + u * (radius - hub * 0.7), a = Math.atan(pitch / (TAU * Math.max(r, radius * 0.12))), c = chord * (0.62 + 1.1 * u - 1.35 * u * u); return { y: r, c: Math.max(c, chord * 0.12), x: chord * 0.45, z: 0, a: Math.PI / 2 - a, t: 0.16 - 0.08 * u }; }), m = foil(S), t = b / n * TAU, c = Math.cos(t), s = Math.sin(t), p = m.pos; for (let i = 0; i < p.length; i += 3) { const y = p[i + 1], z = p[i + 2]; p[i + 1] = y * c - z * s; p[i + 2] = y * s + z * c; } out.push(orient(m)); } return merge(out.map((m) => at(m, [0, 0, radius]))); },
});

/** A solid turned on a lathe about z: profile [[r, z], …], open if it starts and ends on the axis, a ring otherwise. */
export function lathe(profile, m = 72) {
  const ringed = profile[0][0] > 1e-9 || profile.at(-1)[0] > 1e-9;
  const rings = profile.map(([r, z]) => Array.from({ length: m }, (_, j) => [Math.max(r, 1e-7) * Math.cos(j / m * TAU), Math.max(r, 1e-7) * Math.sin(j / m * TAU), z]));
  return loft(rings, { closed: ringed });
}

// ---------------------------------------------------------------- a design: a list of parts
/** The meshes of a part, in place: [mesh] or [mesh, its twin on the other side]. */
export function partMeshes(part) {
  const p = part.p, base = part.type === "stl" ? stlFit(part) : shapes[part.type](p);
  const all = base.pieces || [base], out = all.map((m) => place(m, part.at, part.rot)); if (part.twin) for (const m of all) out.push(place(m, part.at, part.rot, true)); return out;
}
function stlFit(part) {
  const s = part.p.scale / 100, m = part.mesh; return { pos: Float32Array.from(m.pos, (v) => v * s), idx: m.idx };
}
/** Is the design the same on both sides? Then half of it is enough. */
export function symmetric(parts) {
  return parts.every((q) => !["propeller", "spring"].includes(q.type) && !(q.type === "beam" && q.p.kind === "l") && (q.twin || Math.abs(q.at[1]) < 1e-6) && (q.twin || (!q.rot?.[1] && !q.rot?.[2])) && (q.type !== "stl" || stlSym(q.mesh)));
}
function stlSym(m) { const b = bounds(m); return m.sym === true && Math.abs(b.lo[1] + b.hi[1]) < 0.01 * b.size[1]; }

/** What the wind sees: the area of the design's shadow along x (m²), from a fine grid. */
export function frontal(meshes, n = 420) {
  const b = bounds(meshes), h = Math.max(b.size[1], b.size[2]) / n, W = Math.ceil(b.size[1] / h) + 1, H = Math.ceil(b.size[2] / h) + 1, g = new Uint8Array(W * H);
  for (const { pos, idx } of meshes) for (let t = 0; t < idx.length; t += 3) {
    const P = [0, 1, 2].map((k) => { const v = idx[t + k] * 3; return [(pos[v + 1] - b.lo[1]) / h, (pos[v + 2] - b.lo[2]) / h]; });
    raster(P, (i, j) => { if (i >= 0 && j >= 0 && i < W && j < H) g[j * W + i] = 1; });
  }
  let c = 0; for (const v of g) c += v; return c * h * h;
}
/** Calls fn(i, j, w0, w1, w2) for every cell centre (i+½, j+½) inside a 2D triangle. A tiny shift keeps shared edges single. */
function raster([a, b, c], fn) {
  const e1 = 3.1e-5, e2 = 1.7e-5, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) return;
  const i0 = Math.floor(Math.min(a[0], b[0], c[0]) - 0.5), i1 = Math.ceil(Math.max(a[0], b[0], c[0])), j0 = Math.floor(Math.min(a[1], b[1], c[1]) - 0.5), j1 = Math.ceil(Math.max(a[1], b[1], c[1]));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i + 0.5 + e1, y = j + 0.5 + e2;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
    if (u >= 0 && v >= 0 && u + v < 1) fn(i, j, 1 - u - v, u, v); }
}

/** Cuts meshes into cells. grid: {n:[nx,ny,nz], h, o:[x,y,z]} (o: the low corner of cell 0). parts: [{meshes, id}].
 *  put(i,j,k,id) marks a cell; face(axis,i,j,k,nx,ny,nz) reports the surface direction between cell (i,j,k) and the next
 *  one along the axis. A plate thinner than a cell still becomes one cell thick, so thin wings do not vanish. */
export function voxelize(parts, { n, h, o }, put, face) {
  for (const { meshes, id } of parts) for (const mesh of meshes) for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, cols = new Map(), { pos, idx } = mesh;
    for (let t = 0; t < idx.length; t += 3) {
      const P = [0, 1, 2].map((k) => { const q = idx[t + k] * 3; return [(pos[q] - o[0]) / h, (pos[q + 1] - o[1]) / h, (pos[q + 2] - o[2]) / h]; });
      const e = [0, 1, 2].map((k) => P[1][k] - P[0][k]), f = [0, 1, 2].map((k) => P[2][k] - P[0][k]);
      const N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], L = Math.hypot(...N) || 1;
      raster(P.map((q) => [q[u], q[v]]), (i, j, a, b, c) => { if (i < 0 || j < 0 || i >= n[u] || j >= n[v]) return;
        const key = j * n[u] + i; let l = cols.get(key); if (!l) cols.set(key, l = []);
        l.push([a * P[0][ax] + b * P[1][ax] + c * P[2][ax], N[0] / L, N[1] / L, N[2] / L]); });
    }
    const cell = [0, 0, 0];
    for (const [key, l] of cols) {
      l.sort((a, b) => a[0] - b[0]); cell[u] = key % n[u]; cell[v] = Math.floor(key / n[u]);
      for (let q = 0; q + 1 < l.length; q += 2) {
        let a = Math.ceil(l[q][0] - 0.5), b = Math.ceil(l[q + 1][0] - 0.5) - 1;
        if (b < a) { if (l[q + 1][0] - l[q][0] < 1e-4) continue; a = b = Math.floor((l[q][0] + l[q + 1][0]) / 2); }
        else if (ax !== 2) { /* one axis fills; the others add only what is thin, and the surface's direction */ }
        for (let s = Math.max(0, a); s <= Math.min(n[ax] - 1, b); s++) if (ax === 2 || b === a) { cell[ax] = s; put(cell[0], cell[1], cell[2], id); }
        if (face) for (const [s, hit] of [[a - 1, l[q]], [b, l[q + 1]]]) if (s >= -1 && s < n[ax]) { cell[ax] = s; face(ax, cell[0], cell[1], cell[2], hit[1], hit[2], hit[3]); }
      }
    }
  }
}

// ---------------------------------------------------------------- STL
export function toSTL(meshes, scale = 1000, name = "Kimi Lab") {
  const tris = meshes.reduce((s, m) => s + m.idx.length / 3, 0), buf = new ArrayBuffer(84 + tris * 50), v = new DataView(buf);
  for (let i = 0; i < Math.min(79, name.length); i++) v.setUint8(i, name.charCodeAt(i) & 127);
  v.setUint32(80, tris, true); let o = 84;
  for (const { pos, idx } of meshes) for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], e = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), f = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], L = Math.hypot(...n) || 1;
    for (const q of n) { v.setFloat32(o, q / L, true); o += 4; }
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { v.setFloat32(o, pos[q + k] * scale, true); o += 4; }
    o += 2;
  }
  return buf;
}
/** Reads an STL (binary or text) into a mesh, corners joined. Throws in words a person can use. */
export function fromSTL(buf) {
  const v = new DataView(buf); let raw = [];
  const n = buf.byteLength >= 84 ? v.getUint32(80, true) : 0;
  if (n > 0 && buf.byteLength >= 84 + n * 50) {
    if (n > 600000) throw new Error(`This file has ${n.toLocaleString("en")} triangles. Simplify it to under 600,000 and try again.`);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) raw.push(v.getFloat32(84 + i * 50 + 12 + k * 4, true));
  } else for (const m of new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) raw.push(+m[1], +m[2], +m[3]);
  if (raw.length < 36 || raw.some((x) => !Number.isFinite(x))) throw new Error("This does not look like an STL file. Export your part as STL from your drawing program and try again.");
  const b = bounds({ pos: raw }), tol = Math.max(...b.size) * 1e-5 || 1e-6, seen = new Map(), pos = [], idx = [];
  for (let i = 0; i < raw.length; i += 3) { const key = `${Math.round(raw[i] / tol)},${Math.round(raw[i + 1] / tol)},${Math.round(raw[i + 2] / tol)}`; let k = seen.get(key);
    if (k === undefined) { seen.set(key, k = pos.length / 3); pos.push(raw[i], raw[i + 1], raw[i + 2]); } idx.push(k); }
  const good = []; for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) good.push(idx[t], idx[t + 1], idx[t + 2]);
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(good) };
}
/** Edges that do not join exactly two triangles, in opposite directions: 0 for a printable, watertight mesh. */
export function openEdges({ idx }) {
  const e = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a; e.set(key, (e.get(key) || 0) + (a < b ? 1 : 1000)); }
  let bad = 0; for (const c of e.values()) if (c % 1000 !== Math.floor(c / 1000)) bad++; return bad;
}
