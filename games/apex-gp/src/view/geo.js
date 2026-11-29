// A small mesh builder (positions, normals, colours and UVs pushed quad by quad, merged into one
// BufferGeometry per material), and the textures the game paints for itself on canvases.
import * as THREE from "three";

const _c = new THREE.Color();
/** A colour as linear [r, g, b] from a hex string or number (cached). */
const cache = new Map();
export function col(hex, k = 1) {
  let v = cache.get(hex);
  if (!v) { _c.set(hex); v = [_c.r, _c.g, _c.b]; cache.set(hex, v); }
  return k === 1 ? v : [v[0] * k, v[1] * k, v[2] * k];
}
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  get verts() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, c, u = 0, w = 0) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0], c[1], c[2]); this.u.push(u, w);
    return this.p.length / 3 - 1;
  }
  /** A quad a-b-c-d (counter-clockwise seen from the front). uv: [u0, v0, u1, v1] across a→b and a→d. */
  quad(a, b, c, d, color, uv = UV0, color2) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const c2 = color2 ?? color;
    const i0 = this.v(a[0], a[1], a[2], nx, ny, nz, color, uv[0], uv[1]);
    this.v(b[0], b[1], b[2], nx, ny, nz, color, uv[2], uv[1]);
    this.v(c[0], c[1], c[2], nx, ny, nz, c2, uv[2], uv[3]);
    this.v(d[0], d[1], d[2], nx, ny, nz, c2, uv[0], uv[3]);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    return this;
  }
  /** A quad with the normal given (ground strips: lit as one smooth surface). */
  quadN(a, b, c, d, n, ca, cb, cc, cd, ua, ub, uc, ud) {
    // wound so that the front face is the side the normal points to (double-sided materials flip the
    // normal on back faces, which would leave the ground unlit from above)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) { [b, d] = [d, b]; [cb, cd] = [cd, cb]; [ub, ud] = [ud, ub]; }
    const i0 = this.v(a[0], a[1], a[2], n[0], n[1], n[2], ca, ua[0], ua[1]);
    this.v(b[0], b[1], b[2], n[0], n[1], n[2], cb, ub[0], ub[1]);
    this.v(c[0], c[1], c[2], n[0], n[1], n[2], cc, uc[0], uc[1]);
    this.v(d[0], d[1], d[2], n[0], n[1], n[2], cd, ud[0], ud[1]);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  /**
   * A box centred at (cx, cz) standing on y0, sx long (along its own x), sz deep, h high, turned by yaw
   * (the same convention as the track: its x axis points along (cos yaw, sin yaw)).
   * o: { top: colour, uv: metres per texture tile (walls), noBottom, faces: "xz" subset }
   */
  box(cx, y0, cz, sx, h, sz, yaw, color, o = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const P = (lx, y, lz) => [cx + lx * c - lz * s, y, cz + lx * s + lz * c];
    const y1 = y0 + h, t = o.uv ?? 0;
    const uvx = t ? [0, 0, sx / t, h / (o.uvy ?? t)] : UV0, uvz = t ? [0, 0, sz / t, h / (o.uvy ?? t)] : UV0;
    const side = o.side ?? color;
    this.quad(P(-hx, y0, hz), P(hx, y0, hz), P(hx, y1, hz), P(-hx, y1, hz), side, uvx);     // +z
    this.quad(P(hx, y0, -hz), P(-hx, y0, -hz), P(-hx, y1, -hz), P(hx, y1, -hz), side, uvx); // -z
    this.quad(P(hx, y0, hz), P(hx, y0, -hz), P(hx, y1, -hz), P(hx, y1, hz), side, uvz);     // +x
    this.quad(P(-hx, y0, -hz), P(-hx, y0, hz), P(-hx, y1, hz), P(-hx, y1, -hz), side, uvz); // -x
    if (!o.noTop) this.quad(P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), P(-hx, y1, -hz), o.top ?? color, UVT);
    if (o.bottom) this.quad(P(-hx, y0, -hz), P(hx, y0, -hz), P(hx, y0, hz), P(-hx, y0, hz), color, UVT);
    return this;
  }
  /** An upright cylinder (or cone when r1 = 0). */
  cyl(cx, y0, cz, r0, r1, h, seg, color, o = {}) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), sl = (r0 - r1) / h;
      const i0 = this.verts;
      this.v(cx + c0 * r0, y0, cz + s0 * r0, c0, sl, s0, color, k / seg, 0);
      this.v(cx + c0 * r1, y0 + h, cz + s0 * r1, c0, sl, s0, o.top ?? color, k / seg, 1);
      this.v(cx + c1 * r1, y0 + h, cz + s1 * r1, c1, sl, s1, o.top ?? color, (k + 1) / seg, 1);
      this.v(cx + c1 * r0, y0, cz + s1 * r0, c1, sl, s1, color, (k + 1) / seg, 0);
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      if (o.cap && r1 > 0) { const j = this.verts; this.v(cx, y0 + h, cz, 0, 1, 0, o.top ?? color); this.v(cx + c1 * r1, y0 + h, cz + s1 * r1, 0, 1, 0, o.top ?? color); this.v(cx + c0 * r1, y0 + h, cz + s0 * r1, 0, 1, 0, o.top ?? color); this.i.push(j, j + 1, j + 2); }
    }
    return this;
  }
  /** A beam between two points with a square section. */
  beam(a, b, w, color) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1;
    const ax = [dx / len, dy / len, dz / len];
    let ux = [0, 1, 0]; if (Math.abs(ax[1]) > 0.9) ux = [1, 0, 0];
    const cx = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let s = cx(ax, ux); const sl = Math.hypot(...s); s = s.map((v) => (v / sl) * w * 0.5);
    let t = cx(ax, s); const tl = Math.hypot(...t); t = t.map((v) => (v / tl) * w * 0.5);
    const P = (p, i, j) => [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const [i0, j0] = corners[k], [i1, j1] = corners[(k + 1) % 4]; this.quad(P(a, i0, j0), P(a, i1, j1), P(b, i1, j1), P(b, i0, j0), color); }
    return this;
  }
  /** A three.js geometry, transformed and painted one colour (c2: colour at the top, by height). */
  three(geom, m, color, c2) {
    const g = geom.index ? geom.toNonIndexed() : geom, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), base = this.verts;
    let y0 = 1e9, y1 = -1e9;
    if (c2) for (let i = 0; i < P.count; i++) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); }
    for (let i = 0; i < P.count; i++) {
      const t = c2 ? (P.getY(i) - y0) / (y1 - y0 || 1) : 0, c = c2 ? [color[0] + (c2[0] - color[0]) * t, color[1] + (c2[1] - color[1]) * t, color[2] + (c2[2] - color[2]) * t] : color;
      p.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(p.x, p.y, p.z);
      p.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(p.x, p.y, p.z);
      this.c.push(c[0], c[1], c[2]); this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      this.i.push(base + i);
    }
    return this;
  }
  add(g, m) { // another Geo, transformed by a Matrix4
    const base = this.verts, p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < g.p.length; i += 3) {
      p.set(g.p[i], g.p[i + 1], g.p[i + 2]).applyMatrix4(m); this.p.push(p.x, p.y, p.z);
      p.set(g.n[i], g.n[i + 1], g.n[i + 2]).applyMatrix3(nm).normalize(); this.n.push(p.x, p.y, p.z);
    }
    this.c.push(...g.c); this.u.push(...g.u);
    for (const i of g.i) this.i.push(base + i);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.verts > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
  mesh(material, o = {}) {
    if (!this.verts) return null;
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = !!o.cast; m.receiveShadow = o.receive ?? true; m.matrixAutoUpdate = false;
    return m;
  }
}
const UV0 = [0, 0, 1, 1], UVT = [0, 0, 0.02, 0.02];

// ---------------------------------------------------------------------------------------- textures
function canvas(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}
function tex(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = o.aniso ?? 8;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Tiling value noise in a grey canvas: several octaves, wrapped. */
function noiseCanvas(size, seed, octaves, base, amp, grain = 0) {
  return canvas(size, size, (g) => {
    const img = g.createImageData(size, size), d = img.data, r = rnd(seed);
    const layers = [];
    for (let o = 0; o < octaves.length; o++) { const n = octaves[o], a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); layers.push([n, a]); }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let v = 0, w = 0, k = 1;
      for (const [n, a] of layers) {
        const fx = (x / size) * n, fy = (y / size) * n, x0 = Math.floor(fx), y0 = Math.floor(fy), ux = fx - x0, uy = fy - y0;
        const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy);
        const A = a[(y0 % n) * n + (x0 % n)], B = a[(y0 % n) * n + ((x0 + 1) % n)], C = a[((y0 + 1) % n) * n + (x0 % n)], D = a[((y0 + 1) % n) * n + ((x0 + 1) % n)];
        v += (A + (B - A) * sx + (C - A) * sy + (A - B - C + D) * sx * sy) * k; w += k; k *= 0.55;
      }
      const q = base + (v / w - 0.5) * amp + (r() - 0.5) * grain, i = (y * size + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, q * 255)); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}

let T = null;
/** The shared textures (made once). */
export function textures() {
  if (T) return T;
  T = {};
  T.asphalt = tex(noiseCanvas(512, 11, [8, 32, 128], 0.8, 0.22, 0.2));
  T.ground = tex(noiseCanvas(512, 23, [4, 16, 64, 256], 0.88, 0.3, 0.1));
  T.noise = tex(noiseCanvas(256, 5, [4, 8, 16, 32], 0.5, 1, 0), { data: true });
  // a chain-link fence with posts: mostly see-through
  T.fence = tex(canvas(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(190,195,200,0.55)"; g.lineWidth = 1.2;
    for (let i = -h; i < w + h; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
    g.fillStyle = "rgba(120,125,130,0.95)"; g.fillRect(0, 0, 10, h); g.fillRect(0, 0, w, 8); g.fillRect(0, h * 0.5, w, 4);
  }));
  // windows: a grid of panes, a few lit (the lit ones are the emissive map)
  const win = (lit) => canvas(256, 256, (g, w, h) => {
    const r = rnd(77);
    g.fillStyle = lit ? "#000" : "#e4e4e2"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const on = r() < 0.3, k = r();
      g.fillStyle = lit ? (on ? `rgb(${200 + k * 55},${160 + k * 60},${90 + k * 80})` : "#000") : `rgb(${52 + k * 30},${68 + k * 35},${90 + k * 40})`;
      g.fillRect(x * 32 + 8, y * 32 + 7, 16, 19);
      if (!lit) { g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x * 32 + 8, y * 32 + 7, 16, 3); }
    }
  });
  T.windows = tex(win(false)); T.windowsLit = tex(win(true));
  // a crowd: rows of small heads and shirts
  T.crowd = tex(canvas(512, 256, (g, w, h) => {
    const r = rnd(9), cols = ["#d84a3a", "#2f6fd0", "#f0d04a", "#f2f2f2", "#2c9a5a", "#e8842c", "#7a4bc0", "#222831", "#d8d0c0", "#c2185b"];
    g.fillStyle = "#3a3f47"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 64; x++) {
      if (r() < 0.12) continue;
      const px = x * 8 + (y % 2) * 4, py = y * 16;
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(px + 1, py + 7, 6, 8);
      g.fillStyle = ["#e8c4a0", "#c89878", "#8a5a3c", "#f0d8c0", "#5a3a28"][Math.floor(r() * 5)]; g.fillRect(px + 2, py + 2, 4, 5);
    }
  }));
  T.chequer = tex(canvas(64, 64, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? "#f4f4f4" : "#101010"; g.fillRect(x * 16, y * 16, 16, 16); } }), { aniso: 4 });
  return T;
}

/** Rows of text as one texture (advertising boards, garage fascias). Returns { map, row(i): [v0, v1] }. */
export function textAtlas(lines, o = {}) {
  const w = o.w ?? 512, rh = o.rh ?? 64, h = THREE.MathUtils.ceilPowerOfTwo(lines.length * rh);
  const c = canvas(w, h, (g) => {
    lines.forEach((ln, i) => {
      const L = typeof ln === "string" ? { text: ln } : ln;
      g.fillStyle = L.bg ?? "#101418"; g.fillRect(0, i * rh, w, rh);
      if (L.stripe) { g.fillStyle = L.stripe; g.fillRect(0, i * rh + rh - 7, w, 7); }
      g.fillStyle = L.fg ?? "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
      let size = rh * 0.62; g.font = `800 ${size}px system-ui, "Segoe UI", Arial, sans-serif`;
      const m = g.measureText(L.text).width; if (m > w * 0.9) { size *= (w * 0.9) / m; g.font = `800 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; }
      g.fillText(L.text, w / 2, i * rh + rh / 2 + 1);
    });
  });
  const map = tex(c, { clamp: true });
  return { map, row: (i) => [1 - (i + 1) * rh / h, 1 - (i * rh) / h] };
}
export { canvas, tex, rnd };
