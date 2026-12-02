// The shape of the cars: an original, generic open-wheel single-seater made in code. One shape for the whole grid,
// in two levels of detail:
//
//   near  the car as it is seen close up: a smooth body with its airbox and undercut sidepods, a front wing of four
//         curved elements, a rear wing with its beam wing and swan neck, the floor and diffuser, halo, mirrors,
//         suspension, and wheels with rounded shoulders and covers (about 6,000 triangles, 10 draw calls)
//   far   the same outline in a few hundred triangles and 3 draw calls, for cars that are small in the picture
//
// The painted parts take their colour from the livery (view/carview.js), which has three views of the car: from
// above, from the right and from the left. Every face here is mapped to the view that sees it best, so names and
// numbers on the sides are read from the side, the right way round.
import * as THREE from "three";

// ---- where a point of the car is in the livery's picture (u, v as three.js has them: v = 1 is the top of the canvas)
export const LIVERY = { x0: -2.75, x1: 2.75, yTop: 1.2, top: 0.375, side: 0.3125 }; // (top, side: the share of the picture's height each view has)
const U = (x) => (x - LIVERY.x0) / (LIVERY.x1 - LIVERY.x0);
const uvTop = (x, y, z) => [U(x), 1 - LIVERY.top + LIVERY.top * ((z + 1) / 2)];
const uvRight = (x, y) => [U(x), LIVERY.side * (1 + Math.min(1, Math.max(0, y / LIVERY.yTop)))];
const uvLeft = (x, y) => [1 - U(x), LIVERY.side * Math.min(1, Math.max(0, y / LIVERY.yTop))];
/** The view that sees a face with normal (nx, ny, nz) best. */
const uvFor = (nx, ny, nz) => (ny > 0.62 || Math.abs(nz) < 0.3 ? uvTop : nz > 0 ? uvRight : uvLeft);

/** Collects triangles with their normals and texture coordinates. */
class Shell {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  v(x, y, z, nx, ny, nz, uv) { this.p.push(x, y, z); this.n.push(nx, ny, nz); const t = uv ?? uvFor(nx, ny, nz)(x, y, z); this.u.push(t[0], t[1]); return this.p.length / 3 - 1; }
  /** A flat quad a-b-c-d; its normal is worked out, or given. uv: a function (x, y, z) → [u, v], or left to the face's direction. */
  quad(a, b, c, d, uv, n) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); }
    const f = uv ?? uvFor(n[0], n[1], n[2]), k = [a, b, c, d].map((q) => this.v(q[0], q[1], q[2], n[0], n[1], n[2], f(q[0], q[1], q[2])));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    return this;
  }
  box(x0, x1, y0, y1, z0, z1, uv) {
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const N = [[0, 0, -1], [0, 0, 1], [0, -1, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0]];
    [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].forEach((f, q) => this.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], uv, N[q]));
    return this;
  }
  /**
   * A smooth body from cross-sections along the car. sections: [x, halfWidth, y0, y1, squareness?] in order of x;
   * zc: sideways offset of the whole body; K: points round each section. The normals are worked out from the
   * surface itself, so the body is smooth across the lines where the livery changes from one view to another.
   */
  loft(sections, zc = 0, K = 20, o = {}) {
    const R = sections.length, pt = (r, k) => { const [x, w, y0, y1, e = 0.55] = sections[r], a = (((k % K) + K) % K / K) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x, (y0 + y1) / 2 + Math.sign(s) * Math.pow(Math.abs(s), e) * (y1 - y0) / 2, zc + Math.sign(c) * Math.pow(Math.abs(c), e) * w]; };
    const P = [], Nn = [];
    for (let r = 0; r < R; r++) { P.push([]); for (let k = 0; k < K; k++) P[r].push(pt(r, k)); }
    for (let r = 0; r < R; r++) { Nn.push([]); for (let k = 0; k < K; k++) {
      const a = P[r][(k + 1) % K], b = P[r][(k + K - 1) % K], c = P[Math.min(R - 1, r + 1)][k], d = P[Math.max(0, r - 1)][k];
      const t = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [t[1] * l[2] - t[2] * l[1], t[2] * l[0] - t[0] * l[2], t[0] * l[1] - t[1] * l[0]];
      const [, , y0, y1] = sections[r], out = [0, P[r][k][1] - (y0 + y1) / 2, P[r][k][2] - zc];
      if (n[1] * out[1] + n[2] * out[2] < 0) n = n.map((q) => -q);
      const len = Math.hypot(...n) || 1; Nn[r].push(n.map((q) => q / len));
    } }
    // each strip round the body is mapped to the view that sees it best: above, the right side or the left
    const sets = new Map(), vert = (r, k, f, tag) => { const key = r * 1000 + (k % K) + tag * 1e6; let id = sets.get(key); if (id === undefined) { const p = P[r][k % K], n = Nn[r][k % K]; id = this.v(p[0], p[1], p[2], n[0], n[1], n[2], f(p[0], p[1], p[2])); sets.set(key, id); } return id; };
    for (let k = 0; k < K; k++) {
      const am = ((k + 0.5) / K) * Math.PI * 2, top = Math.sin(am) > (o.topFrom ?? 0.6), f = o.uv ?? (top ? uvTop : Math.cos(am) > 0 ? uvRight : uvLeft), tag = o.uv ? 0 : top ? 0 : Math.cos(am) > 0 ? 1 : 2;
      for (let r = 0; r < R - 1; r++) { const a = vert(r, k, f, tag), b = vert(r, k + 1, f, tag), c = vert(r + 1, k + 1, f, tag), d = vert(r + 1, k, f, tag); this.i.push(a, c, b, a, d, c); }
    }
    for (const [r, nx] of [[0, -1], [R - 1, 1]]) { // the ends
      if (o.open) break;
      const s = sections[r], c = this.v(s[0], (s[2] + s[3]) / 2, zc, nx, 0, 0, uvTop(s[0], 0, zc)), ring = P[r].map((p) => this.v(p[0], p[1], p[2], nx, 0, 0, uvTop(p[0], 0, p[2])));
      for (let k = 0; k < K; k++) this.i.push(c, ring[k], ring[(k + 1) % K]);
    }
    return this;
  }
  /**
   * A wing element: a thin curved blade lofted across the car. stations: [z, x of the leading edge, chord, y, tilt
   * (how much higher the trailing edge is), thickness] from one tip to the other.
   */
  blade(stations, uv = uvTop) {
    const ring = ([z, x, c, y, tilt = 0, th = 0.014]) => [[x, y, z], [x - c * 0.35, y + tilt * 0.3 + th, z], [x - c, y + tilt + th * 0.3, z], [x - c, y + tilt - th * 0.3, z], [x - c * 0.35, y + tilt * 0.3 - th * 0.6, z]];
    const N = [[1, 0.2, 0], [0.15, 1, 0], [-0.3, 1, 0], [-0.3, -1, 0], [0.1, -1, 0]].map((n) => { const l = Math.hypot(...n); return n.map((q) => q / l); });
    const rows = stations.map((s) => ring(s).map((p, k) => this.v(p[0], p[1], p[2], N[k][0], N[k][1], N[k][2], uv(p[0], p[1], p[2]))));
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < 5; k++) { const a = rows[r][k], b = rows[r][(k + 1) % 5], c = rows[r + 1][(k + 1) % 5], d = rows[r + 1][k]; this.i.push(a, b, c, a, c, d); }
    return this;
  }
  /** A flat plate cut to an outline in the x-y plane (points in order), standing at z, t thick. Both faces are mapped from their own side. */
  plate(outline, z, t = 0.012, uv) {
    for (const [zz, nz] of [[z + t / 2, 1], [z - t / 2, -1]]) {
      const f = uv ?? (nz > 0 ? uvRight : uvLeft), ids = outline.map(([x, y]) => this.v(x, y, zz, 0, 0, nz, f(x, y, zz)));
      for (let k = 1; k < ids.length - 1; k++) this.i.push(ids[0], ids[k], ids[k + 1]);
    }
    for (let k = 0; k < outline.length; k++) { const a = outline[k], b = outline[(k + 1) % outline.length]; this.quad([a[0], a[1], z - t / 2], [b[0], b[1], z - t / 2], [b[0], b[1], z + t / 2], [a[0], a[1], z + t / 2], uv ?? uvTop); }
    return this;
  }
  /** A tube along a line of points. r: its radius; seg: sides; flat: squashed across (a suspension arm's section). */
  tube(pts, r, seg = 6, flat = 1) {
    const V = pts.map((p) => new THREE.Vector3(...p)), rings = [];
    for (let k = 0; k < V.length; k++) {
      const t = new THREE.Vector3().subVectors(V[Math.min(V.length - 1, k + 1)], V[Math.max(0, k - 1)]).normalize();
      const up = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), a = new THREE.Vector3().crossVectors(t, up).normalize(), b = new THREE.Vector3().crossVectors(a, t).normalize();
      rings.push(Array.from({ length: seg }, (_, q) => { const an = (q / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an) * flat, nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s, l = Math.hypot(a.x * c + b.x * Math.sin(an), a.y * c + b.y * Math.sin(an), a.z * c + b.z * Math.sin(an)) || 1; return this.v(V[k].x + nx * r, V[k].y + ny * r, V[k].z + nz * r, (a.x * c + b.x * Math.sin(an)) / l, (a.y * c + b.y * Math.sin(an)) / l, (a.z * c + b.z * Math.sin(an)) / l, [0.5, 0.5]); }));
    }
    for (let k = 0; k < rings.length - 1; k++) for (let q = 0; q < seg; q++) { const a = rings[k][q], b = rings[k][(q + 1) % seg], c = rings[k + 1][(q + 1) % seg], d = rings[k + 1][q]; this.i.push(a, b, c, a, c, d); }
    return this;
  }
  geometry() {
    // every triangle is turned to face the way its normals point, so nothing here depends on the order it was written in
    const p = this.p, n = this.n, ix = this.i;
    for (let k = 0; k < ix.length; k += 3) {
      const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      if (fx * (n[a] + n[b] + n[c]) + fy * (n[a + 1] + n[b + 1] + n[c + 1]) + fz * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(ix); g.computeBoundingSphere();
    return g;
  }
}

export const WHEEL = { r: 0.36, rim: 0.236, front: 0.31, rear: 0.38, face: 0.375 }; // (face: the radius the wheel's picture covers)
export const AXLES = [[1.7, -0.79, 1], [1.7, 0.79, 1], [-1.7, -0.76, 0], [-1.7, 0.76, 0]]; // x, z, front?

/**
 * A wheel: a tyre with rounded shoulders, and a cover over the rim. Its outer face (towards +z) is one picture, a
 * disc: the cover in the middle and the tyre's sidewall round it (view/carview.js paints it). The tread and the
 * inner face take the picture's corner, which is plain rubber.
 */
function wheelGeometry(w, seg = 24) {
  const h = w / 2, R = WHEEL.r, prof = [[0.2, -h + 0.03], [WHEEL.rim, -h + 0.01], [R - 0.045, -h], [R - 0.012, -h + 0.035], [R, -h + 0.08], [R, h - 0.08], [R - 0.012, h - 0.035], [R - 0.045, h], [WHEEL.rim, h - 0.004], [WHEEL.rim - 0.03, h - 0.012], [0.06, h - 0.03], [0, h - 0.03]];
  const p = [], n = [], u = [], ix = [], F = WHEEL.face * 2;
  // (the row at the outer shoulder is there twice: once as the end of the plain rubber, once as the edge of the picture)
  const rows = []; prof.forEach((_, q) => { if (q === 6) rows.push([q, false]); rows.push([q, q >= 6]); });
  for (const [q, outer] of rows) {
    const [r, z] = prof[q], a = prof[Math.max(0, q - 1)], b = prof[Math.min(prof.length - 1, q + 1)];
    let nr = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nr, nz) || 1; nr /= l; nz /= l; // (outwards from the profile)
    for (let k = 0; k <= seg; k++) {
      const an = (k / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
      p.push(c * r, s * r, z); n.push(c * nr, s * nr, nz);
      if (outer) u.push(0.5 + (c * r) / F, 0.5 + (s * r) / F); else u.push(0.012, 0.012);
    }
  }
  for (let q = 0; q < rows.length - 1; q++) { if (rows[q][0] === rows[q + 1][0]) continue; for (let k = 0; k < seg; k++) { const a = q * (seg + 1) + k, b = a + 1, c = a + seg + 2, d = a + seg + 1; ix.push(a, b, c, a, c, d); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
  // turned to face the way the normals point
  for (let k = 0; k < ix.length; k += 3) { const A = ix[k] * 3, B = ix[k + 1] * 3, C = ix[k + 2] * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    if ((uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]) < 0) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
  g.setIndex(ix); g.computeBoundingSphere();
  return g;
}

// ---- the sections of the body, from the gearbox to the tip of the nose: [x, half width, underside, top, squareness]
const BODY = [[-2.36, 0.1, 0.17, 0.3], [-2.1, 0.16, 0.13, 0.4], [-1.75, 0.21, 0.1, 0.5], [-1.4, 0.26, 0.09, 0.62], [-1.05, 0.3, 0.08, 0.76], [-0.75, 0.32, 0.08, 0.9, 0.62], [-0.5, 0.33, 0.08, 0.99, 0.66], [-0.3, 0.34, 0.08, 1.0, 0.7],
  [-0.16, 0.36, 0.08, 0.8, 0.6], [0.02, 0.38, 0.08, 0.63, 0.5], [0.4, 0.375, 0.08, 0.61, 0.48], [0.78, 0.35, 0.09, 0.6, 0.5], [1.1, 0.3, 0.12, 0.56], [1.4, 0.25, 0.15, 0.51], [1.7, 0.2, 0.18, 0.46], [2.0, 0.155, 0.2, 0.4], [2.3, 0.115, 0.21, 0.34], [2.52, 0.085, 0.215, 0.295], [2.66, 0.05, 0.225, 0.27]];
const POD = [[-1.8, 0.07, 0.08, 0.19], [-1.5, 0.15, 0.08, 0.27], [-1.15, 0.23, 0.07, 0.37], [-0.75, 0.29, 0.07, 0.47, 0.6], [-0.35, 0.32, 0.08, 0.55, 0.64], [0.05, 0.33, 0.12, 0.58, 0.66], [0.32, 0.32, 0.21, 0.585, 0.68], [0.5, 0.3, 0.29, 0.58, 0.7], [0.6, 0.275, 0.33, 0.565, 0.72]];
const mirror = (fn) => { for (const s of [-1, 1]) fn(s); };
const span = (n, fn) => Array.from({ length: n + 1 }, (_, k) => fn(k / n));

function near() {
  const body = new Shell(), wingF = new Shell(), carbon = new Shell();
  body.loft(BODY, 0, 22);
  mirror((s) => body.loft(POD, s * 0.61, 16));
  // the fin along the engine cover (it carries the number, read from each side)
  body.plate([[-1.98, 0.5], [-0.62, 0.96], [-0.56, 1.06], [-1.2, 1.06], [-1.98, 0.78]], 0, 0.016);
  // the camera pod on top of the airbox, and the mirrors on their stalks
  carbon.box(-0.48, -0.32, 1.0, 1.06, -0.035, 0.035); carbon.box(-0.44, -0.37, 1.06, 1.09, -0.1, 0.1);
  mirror((s) => { body.loft([[0.42, 0.065, 0.655, 0.72, 0.8], [0.5, 0.075, 0.64, 0.73, 0.8], [0.545, 0.06, 0.65, 0.72, 0.8]], s * 0.56, 8); carbon.tube([[0.48, 0.6, s * 0.36], [0.48, 0.67, s * 0.5]], 0.012, 5); carbon.quad([0.418, 0.66, s * 0.5], [0.418, 0.66, s * 0.62], [0.418, 0.715, s * 0.62], [0.418, 0.715, s * 0.5], () => [0.5, 0.5], [-1, 0, 0]); });
  // ---- the rear wing: two curved elements between shaped endplates, a beam wing below, a swan-neck pylon
  const rw = 0.5;
  body.blade(span(10, (t) => { const z = (t * 2 - 1) * rw, e = Math.abs(t * 2 - 1); return [z, -2.2, 0.36, 0.8 - 0.05 * (1 - e * e), 0.075, 0.018]; }));
  body.blade(span(10, (t) => { const z = (t * 2 - 1) * rw, e = Math.abs(t * 2 - 1); return [z, -2.44, 0.19, 0.885 - 0.012 * (1 - e * e), 0.07, 0.012]; }));
  mirror((s) => body.plate([[-2.66, 0.34], [-2.06, 0.34], [-2.0, 0.5], [-2.06, 0.74], [-2.12, 0.97], [-2.66, 0.97]], s * (rw + 0.008), 0.014));
  carbon.blade(span(4, (t) => [(t * 2 - 1) * rw, -2.28, 0.2, 0.43, 0.05, 0.012]), () => [0.5, 0.5]);
  carbon.plate([[-2.36, 0.3], [-2.2, 0.3], [-2.24, 0.62], [-2.3, 0.78], [-2.42, 0.78], [-2.38, 0.6]], 0, 0.03, () => [0.5, 0.5]);
  carbon.box(-2.5, -2.36, 0.2, 0.3, -0.06, 0.06); // the crash structure the rain light sits on
  // ---- the front wing: four elements that sweep back and rise towards the tips, endplates, and the pylons under the nose
  const fw = 0.93, el = (x0, c, y0, rise, from, tilt, th) => span(9, (t) => { const e = from + (1 - from) * t; return [e * fw, x0 - 0.16 * e * e, c * (1 - 0.18 * e), y0 + rise * Math.sin(e * 1.45), tilt, th]; });
  for (const s of [-1, 1]) {
    const side = (st) => st.map(([z, ...r]) => [z * s, ...r]);
    wingF.blade(side(el(2.69, 0.3, 0.085, 0.012, 0, 0.012, 0.016)));
    wingF.blade(side(el(2.42, 0.21, 0.115, 0.05, 0.14, 0.03, 0.012)));
    wingF.blade(side(el(2.27, 0.17, 0.165, 0.065, 0.18, 0.04, 0.011)));
    wingF.blade(side(el(2.15, 0.13, 0.215, 0.07, 0.24, 0.045, 0.01)));
    wingF.plate([[1.98, 0.055], [2.6, 0.055], [2.56, 0.13], [2.3, 0.3], [1.98, 0.33]], s * (fw + 0.006), 0.012);
    wingF.plate([[2.3, 0.1], [2.6, 0.1], [2.56, 0.225], [2.34, 0.215]], s * 0.085, 0.016);
  }
  // ---- carbon: the floor with its raised edges, the tray under the nose, the diffuser and its strakes
  carbon.box(-1.98, 1.32, 0.045, 0.075, -0.8, 0.8); carbon.box(1.32, 1.9, 0.055, 0.08, -0.27, 0.27);
  mirror((s) => { carbon.box(-1.2, 1.25, 0.075, 0.12, s * 0.785, s * 0.8); carbon.plate([[0.62, 0.075], [1.28, 0.075], [1.2, 0.2], [0.75, 0.31], [0.62, 0.3]], s * 0.74, 0.012, () => [0.5, 0.5]); });
  carbon.quad([-1.98, 0.075, -0.52], [-1.98, 0.075, 0.52], [-2.4, 0.25, 0.52], [-2.4, 0.25, -0.52], () => [0.5, 0.5]);
  carbon.quad([-1.98, 0.045, 0.52], [-1.98, 0.045, -0.52], [-2.4, 0.21, -0.52], [-2.4, 0.21, 0.52], () => [0.5, 0.5]);
  for (const z of [-0.52, -0.26, 0, 0.26, 0.52]) carbon.plate([[-1.98, 0.045], [-2.4, 0.045], [-2.4, 0.25], [-1.98, 0.075]], z, 0.012, () => [0.5, 0.5]);
  // the cockpit: its opening, the padding round the driver's head and shoulders, the sidepods' inlets
  carbon.box(-0.12, 0.74, 0.585, 0.612, -0.235, 0.235);
  mirror((s) => { carbon.box(-0.2, 0.42, 0.6, 0.68, s * 0.2, s * 0.285); carbon.box(0.596, 0.606, 0.365, 0.535, s * 0.39, s * 0.83); });
  carbon.box(-0.24, -0.1, 0.6, 0.86, -0.2, 0.2); carbon.box(-0.05, 0.3, 0.52, 0.66, -0.2, 0.2);
  // the halo: a pillar ahead of the driver and a hoop round the cockpit
  carbon.tube([[1.04, 0.57, 0], [0.9, 0.76, 0], [0.8, 0.86, 0]], 0.03, 7);
  mirror((s) => carbon.tube(span(9, (t) => [0.8 - t * 0.98, 0.865 - t * t * 0.055, s * Math.sin(t * 1.5) * 0.345]), 0.033, 7));
  // ---- suspension: two wishbones, a push rod and a track rod (or drive shaft) at each corner
  mirror((s) => {
    for (const [x, zi, yu, yl, zo] of [[1.7, 0.19, 0.44, 0.2, 0.69], [-1.7, 0.2, 0.47, 0.19, 0.66]]) {
      const arm = (a, b) => carbon.tube([a, b], 0.019, 5, 0.45);
      arm([x + 0.3, yu, s * zi], [x, 0.455, s * zo]); arm([x - 0.32, yu - 0.02, s * zi], [x, 0.455, s * zo]);
      arm([x + 0.27, yl, s * zi], [x, 0.25, s * zo]); arm([x - 0.3, yl, s * zi], [x, 0.25, s * zo]);
      arm([x + 0.05, yu - 0.03, s * (zi - 0.02)], [x, 0.27, s * zo]);
      if (x > 0) arm([x - 0.12, 0.36, s * zi], [x - 0.1, 0.37, s * zo]); else carbon.tube([[x, 0.36, s * 0.16], [x, 0.36, s * zo]], 0.026, 6);
    }
  });
  return { body: body.geometry(), wingF: wingF.geometry(), carbon: carbon.geometry(), tyreF: wheelGeometry(WHEEL.front), tyreR: wheelGeometry(WHEEL.rear) };
}

/** The same car for the distance: the outline, the wings as flat plates, four plain wheels. */
function far() {
  const body = new Shell(), dark = new Shell(), pick = (list, ks) => ks.map((k) => list[k]);
  body.loft(pick(BODY, [0, 2, 4, 6, 7, 9, 11, 13, 15, 18]), 0, 8);
  mirror((s) => body.loft(pick(POD, [0, 2, 4, 6, 8]), s * 0.61, 6));
  body.plate([[-1.98, 0.5], [-0.62, 0.96], [-0.56, 1.06], [-1.2, 1.06], [-1.98, 0.78]], 0, 0.016);
  body.box(-2.56, -2.2, 0.79, 0.81, -0.5, 0.5); body.box(-2.6, -2.44, 0.88, 0.9, -0.5, 0.5);
  mirror((s) => body.plate([[-2.66, 0.34], [-2.06, 0.34], [-2.12, 0.97], [-2.66, 0.97]], s * 0.508, 0.014));
  body.box(2.3, 2.69, 0.08, 0.1, -0.93, 0.93); body.box(2.02, 2.36, 0.16, 0.18, -0.93, 0.93);
  mirror((s) => body.plate([[1.98, 0.055], [2.6, 0.055], [2.3, 0.3], [1.98, 0.33]], s * 0.936, 0.012));
  dark.box(-1.98, 1.32, 0.045, 0.075, -0.8, 0.8);
  dark.tube(span(4, (t) => [1.04 - t * 1.2, 0.57 + Math.sin(t * 2.2) * 0.3, 0]), 0.035, 4);
  const g = dark.geometry(), parts = [g];
  for (const [x, z, front] of AXLES) { const c = new THREE.CylinderGeometry(WHEEL.r, WHEEL.r, front ? WHEEL.front : WHEEL.rear, 10, 1); c.rotateX(Math.PI / 2); c.translate(x, WHEEL.r, z); parts.push(c); }
  // one geometry for the floor and the four wheels
  const P = [], N = [], I = []; let base = 0;
  for (const q of parts) { const p = q.attributes.position, n = q.attributes.normal; for (let k = 0; k < p.count; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); N.push(n.getX(k), n.getY(k), n.getZ(k)); } for (let k = 0; k < q.index.count; k++) I.push(base + q.index.getX(k)); base += p.count; q.dispose(); }
  const merged = new THREE.BufferGeometry(); merged.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); merged.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); merged.setIndex(I); merged.computeBoundingSphere();
  return { body: body.geometry(), dark: merged };
}

let MODEL = null;
/** The car's geometries, made once: { near: { body, wingF, carbon, tyreF, tyreR }, far: { body, dark }, helmet, steering }. */
export function carModel() {
  if (MODEL) return MODEL;
  const helmet = new THREE.SphereGeometry(0.137, 16, 10); helmet.scale(1.1, 1.0, 0.94);
  // the steering wheel, for the view from the cockpit: a flat-bottomed rim with a screen in the middle
  const sw = new Shell(), ring = span(12, (t) => { const a = -0.6 + t * (Math.PI + 1.2); return [0, Math.sin(a) * 0.115 + 0.01, Math.cos(a) * 0.135]; });
  sw.tube(ring, 0.014, 5); sw.box(-0.012, 0.012, -0.045, 0.06, -0.085, 0.085);
  MODEL = { near: near(), far: far(), helmet, steering: sw.geometry() };
  return MODEL;
}
/** How many triangles each level of detail has (for the tests and the notes). */
export function carTriangles() { const m = carModel(), t = (g) => g.index.count / 3; return { near: t(m.near.body) + t(m.near.wingF) + t(m.near.carbon) + 2 * t(m.near.tyreF) + 2 * t(m.near.tyreR) + t(m.helmet), far: t(m.far.body) + t(m.far.dark) }; }
