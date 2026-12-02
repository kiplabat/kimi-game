// The circuit as meshes: the road with its rubbered racing line, kerbs, verges and run-off, walls and
// fences, the pit lane with its wall, boxes and garages, the grid and the start lights, and the ground
// around it (terrain that follows the track's heights, water where the place has water).
// Scenery (stands, buildings, trees, landmarks) is added by scenery.js on the same builder.
import * as THREE from "three";
import { Geo, col, mix, textures, textAtlas, rnd } from "./geo.js";
import { TEAMS } from "../data/teams.js";
import { ads, crowd } from "kimi/game";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// the look of each kind of place: ground, verge, far ground, kerb colours, hills, trees
export const THEMES = {
  park:   { grass: "#5c9c46", far: "#62904a", gravel: "#d8c8a0", runoff: "#3c4046", kerb: ["#e23030", "#f4f4f4"], hills: 6, trees: ["leaf", 1.0], wall: "#d7d9dc" },
  modern: { grass: "#66a050", far: "#779c56", gravel: "#d6c8a4", runoff: "#3a4a6a", kerb: ["#e23030", "#f4f4f4"], hills: 4, trees: ["leaf", 0.35], wall: "#d7d9dc" },
  forest: { grass: "#4c9140", far: "#40793a", gravel: "#d8c49a", runoff: "#3c4046", kerb: ["#e23030", "#f4f4f4"], hills: 26, trees: ["mixed", 2.6], wall: "#cfd2d6" },
  desert: { grass: "#c9ab78", far: "#c7a56e", gravel: "#d8c092", runoff: "#3d4654", kerb: ["#e23030", "#f4f4f4"], hills: 14, trees: ["palm", 0.12], wall: "#d9d4c8", dry: true },
  coast:  { grass: "#c2b189", far: "#cdb98c", gravel: "#d6c49a", runoff: "#2f4f7a", kerb: ["#2a62d4", "#f2f2f2"], hills: 3, trees: ["palm", 0.35], wall: "#dcdcdc", dry: true },
  street: { grass: "#4a4d52", far: "#56595e", gravel: "#4a4d52", runoff: "#3a3d42", kerb: ["#e23030", "#f4f4f4"], hills: 2, trees: ["leaf", 0.12], wall: "#c9ccd0", city: true },
  hills:  { grass: "#7ba048", far: "#96a25a", gravel: "#dcc79a", runoff: "#3c4046", kerb: ["#e23030", "#f4f4f4"], hills: 34, trees: ["leaf", 0.7], wall: "#d2d4d8" },
  alpine: { grass: "#58ac46", far: "#549c44", gravel: "#d8c6a0", runoff: "#3c4046", kerb: ["#e23030", "#f4f4f4"], hills: 70, trees: ["conifer", 2.2], wall: "#d2d4d8", peaks: true },
  field:  { grass: "#6ca64a", far: "#82aa56", gravel: "#dccba0", runoff: "#3c4046", kerb: ["#e23030", "#f4f4f4", "#2a8a3a"], hills: 3, trees: ["leaf", 0.25], wall: "#d2d4d8" },
  dunes:  { grass: "#8f9a58", far: "#c2b07c", gravel: "#cdb98a", runoff: "#3c4046", kerb: ["#e8601c", "#f2f2f2"], hills: 9, trees: ["leaf", 0.2], wall: "#d2d4d8", bumpy: true },
};
const KERB = { austin: ["#b3121d", "#f4f4f4", "#1d3f9a"], yasmarina: ["#2a62d4", "#f2f2f2"], miami: ["#1fb5a8", "#f2f2f2"], lasvegas: ["#d4a52a", "#111111"], singapore: ["#e23030", "#f4f4f4"], spielberg: ["#e23030", "#f4f4f4", "#f4d024"], lusail: ["#8a1538", "#f2f2f2"], jeddah: ["#1d8f4e", "#f2f2f2"], mexico: ["#1d8f4e", "#f2f2f2", "#d42a2a"], saopaulo: ["#1d8f4e", "#f4d024"], monza: ["#e23030", "#f4f4f4", "#1d8f4e"], zandvoort: ["#e8601c", "#f2f2f2"] };

/** Value noise on the plane (for terrain and colour variation). */
function noise2(seed) {
  const r = rnd(seed), N = 64, a = new Float32Array(N * N);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return (x, z) => {
    const x0 = Math.floor(x), z0 = Math.floor(z), ux = x - x0, uz = z - z0, sx = ux * ux * (3 - 2 * ux), sz = uz * uz * (3 - 2 * uz);
    const g = (i, j) => a[(((j % N) + N) % N) * N + (((i % N) + N) % N)];
    const A = g(x0, z0), B = g(x0 + 1, z0), C = g(x0, z0 + 1), D = g(x0 + 1, z0 + 1);
    return A + (B - A) * sx + (C - A) * sz + (A - B - C + D) * sx * sz;
  };
}

export class TrackBuilder {
  constructor(T, sky, quality = 2) {
    this.T = T; this.c = T.c; this.sky = sky; this.quality = quality;
    this.theme = THEMES[T.c.theme] ?? THEMES.park;
    this.night = sky.night > 0.5;
    this.group = new THREE.Group(); this.group.name = "circuit";
    this.rand = rnd(T.n * 31 + T.c.round);
    this.noise = noise2(T.c.round * 97 + 5);
    this.tex = textures();
    this.dynamic = [];            // things that move or change: { update(dt, S, t) }
    this.keepOut = [];            // boxes already used by buildings and stands: [x, z, r]
    this.tv = [];                 // trackside camera positions
    this.makeMaterials();
    this.hashTrack();
    this.bounds();
    // at a crossing: how far the bridge runs each way along the upper track, and the cutting along the lower one
    const b = T.bridge;
    this.spanOver = b ? Math.max(T.limL[b.under], T.limR[b.under]) + 7 : -1;
    this.spanUnder = b ? Math.max(T.limL[b.over], T.limR[b.over]) + 7 : -1;
  }

  makeMaterials() {
    const t = this.tex, sky = this.sky, S = THREE.MeshStandardMaterial;
    const M = (this.mat = {});
    M.road = new S({ map: t.asphalt, vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide });
    M.ground = new S({ map: t.ground, vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    M.paint = new S({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
    M.solid = new S({ vertexColors: true, roughness: 0.85, metalness: 0 });
    M.metal = new S({ vertexColors: true, roughness: 0.45, metalness: 0.6 });
    M.fence = new S({ map: t.fence, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
    M.build = sky.lit(new S({ map: t.windows, emissiveMap: t.windowsLit, emissive: 0xffffff, vertexColors: true, roughness: 0.55, metalness: 0.15 }), 0.55);
    M.crowd = crowd.material(); // the engine's: every figure moves
    M.water = new S({ color: 0x1d4f6b, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 });
    M.glow = sky.lit(new S({ vertexColors: true, emissive: 0xffffff, roughness: 0.6 }), 2.2, 0.0);
    M.glow.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb;"); };
    M.lamp = sky.lit(new S({ color: 0x222222, emissive: 0xfff4dd, roughness: 0.5 }), 7, 0);
  }

  // ------------------------------------------------------------------ geometry helpers
  /** World point at sample i (fractional allowed), d metres to the right, dy above the surface. */
  P(i, d, dy = 0) {
    const T = this.T, n = T.n, i0 = ((Math.floor(i) % n) + n) % n, i1 = (i0 + 1) % n, u = i - Math.floor(i);
    let dh = T.h[i1] - T.h[i0]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    const h = T.h[i0] + dh * u, bank = (T.bank[i0] + (T.bank[i1] - T.bank[i0]) * u) * Math.sign(T.k[i0] || 1);
    // banking carries on to the wall and flattens out beyond it
    const lim = d > 0 ? T.limR[i0] : T.limL[i0], db = Math.sign(d) * Math.min(Math.abs(d), lim + 2);
    return [T.x[i0] + (T.x[i1] - T.x[i0]) * u - Math.sin(h) * d, T.y[i0] + (T.y[i1] - T.y[i0]) * u - db * Math.tan(bank) + dy, T.z[i0] + (T.z[i1] - T.z[i0]) * u + Math.cos(h) * d];
  }
  si(s) { return (((s % this.T.L) + this.T.L) % this.T.L) / this.T.ds; }
  hAt(i) { const T = this.T; return T.h[((Math.round(i) % T.n) + T.n) % T.n]; }
  normal(i) {
    const T = this.T, h = T.h[i], tb = Math.tan(T.bank[i] * Math.sign(T.k[i] || 1)), sl = T.slope[i];
    // dP/ds = (cos h, sl, sin h), dP/dd = (-sin h, -tb, cos h); up = dd x ds
    const ax = -Math.sin(h), ay = -tb, az = Math.cos(h), bx = Math.cos(h), by = sl, bz = Math.sin(h);
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l];
  }
  hashTrack() {
    const T = this.T, cell = (this.cell = 50), map = (this.hash = new Map());
    for (let i = 0; i < T.n; i += 2) { const k = Math.floor(T.x[i] / cell) * 100003 + Math.floor(T.z[i] / cell); (map.get(k) ?? map.set(k, []).get(k)).push(i); }
    // control points for the terrain's height
    this.ctrl = [];
    for (let i = 0; i < T.n; i += Math.round(50 / T.ds)) this.ctrl.push([T.x[i], T.z[i], T.y[i]]);
  }
  /** The nearest track sample to (x, z) within R metres: { i, dist, d (signed offset) } or null. */
  near(x, z, R = 150, skipNear = -1, skipLen = 0) {
    const T = this.T, cell = this.cell, cx = Math.floor(x / cell), cz = Math.floor(z / cell), rr = Math.ceil(R / cell);
    let best = -1, bd = R * R;
    for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) {
      const list = this.hash.get((cx + a) * 100003 + (cz + b));
      if (!list) continue;
      for (const i of list) {
        if (skipNear >= 0) { let g = Math.abs(i - skipNear); g = Math.min(g, T.n - g); if (g * T.ds < skipLen) continue; }
        const dd = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2;
        if (dd < bd) { bd = dd; best = i; }
      }
    }
    if (best < 0) return null;
    const h = T.h[best];
    return { i: best, dist: Math.sqrt(bd), d: -(x - T.x[best]) * Math.sin(h) + (z - T.z[best]) * Math.cos(h) };
  }
  /**
   * Is a footprint clear of the track: every part of it, measured to the footprint's edge, with the run-off, the
   * barriers and the pit lane with its buildings counted as track? The footprint is a rectangle w (along yaw) by d,
   * or a circle of radius w when d is left out. Nothing may be built where this says no.
   */
  free(x, z, w, d, yaw = 0, margin = 1.5) {
    const T = this.T, c = Math.cos(yaw), s = Math.sin(yaw), pit = T.pit, circle = d === undefined;
    const R = (circle ? w : Math.hypot(w, d) / 2) + 60 + margin, cell = this.cell, rr = Math.ceil(R / cell), gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) {
      const list = this.hash.get((gx + a) * 100003 + (gz + b));
      if (!list) continue;
      for (const i of list) {
        const dx = T.x[i] - x, dz = T.z[i] - z;
        let dist;
        if (circle) dist = Math.max(0, Math.hypot(dx, dz) - w);
        else { const lx = dx * c + dz * s, lz = -dx * s + dz * c; dist = Math.hypot(Math.max(0, Math.abs(lx) - w / 2), Math.max(0, Math.abs(lz) - d / 2)); }
        if (dist > 58) continue;
        const right = dx * Math.sin(T.h[i]) - dz * Math.cos(T.h[i]) > 0; // which side of this piece of track the footprint is on
        let lim = right ? T.limR[i] : T.limL[i];
        if ((right ? 1 : -1) === pit.side && T.inPitSpan(i * T.ds)) lim = Math.max(lim, pit.garageD + 14);
        if (dist < lim + margin) return false;
      }
    }
    return true;
  }
  /** Is a footprint of radius r at (x, z) clear of the track and of other things? (iSelf is no longer needed.) */
  clear(x, z, r, iSelf = -1, margin = 3) {
    if (!this.free(x, z, r, undefined, 0, Math.max(0.6, margin))) return false;
    for (const k of this.keepOut) if ((k[0] - x) ** 2 + (k[1] - z) ** 2 < (k[2] + r) ** 2) return false;
    return !this.underwater(x, z);
  }
  /** The same for a rectangle (w along yaw, d deep). */
  clearBox(x, z, w, d, yaw, margin = 1.5) {
    if (!this.free(x, z, w, d, yaw, margin)) return false;
    const r = Math.hypot(w, d) / 2 * 0.8;
    for (const k of this.keepOut) if ((k[0] - x) ** 2 + (k[1] - z) ** 2 < (k[2] + r) ** 2) return false;
    return !this.underwater(x, z);
  }
  // ---- where the track passes over itself
  /** How far sample i is from the crossing, along the track, on the upper ("over") or the lower ("under") part. */
  crossGap(i, which) { const b = this.T.bridge; if (!b) return 1e9; let g = Math.abs(i - b[which]); return Math.min(g, this.T.n - g) * this.T.ds; }
  /** The nearest point of the lower track near the crossing: { i, dist, lim } (the cutting it runs in). */
  cutting(x, z) {
    const T = this.T, b = T.bridge; if (!b) return null;
    let best = -1, bd = 1e12;
    for (let k = -Math.round(110 / T.ds); k <= Math.round(110 / T.ds); k++) { const i = T.idx(b.under + k), dd = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (dd < bd) { bd = dd; best = i; } }
    return bd < 80 * 80 ? { i: best, dist: Math.sqrt(bd), lim: Math.max(T.limL[best], T.limR[best]) } : null;
  }
  bounds() {
    const T = this.T; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, sx = 0, sz = 0;
    for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); y0 = Math.min(y0, T.y[i]); y1 = Math.max(y1, T.y[i]); sx += T.x[i]; sz += T.z[i]; }
    this.bb = { x0, x1, z0, z1, y0, y1, cx: sx / T.n, cz: sz / T.n };
    let r = 0; for (let i = 0; i < T.n; i += 8) r += Math.hypot(T.x[i] - this.bb.cx, T.z[i] - this.bb.cz);
    this.bb.r = r / (T.n / 8);
    const w = this.c.water;
    this.waterY = w ? y0 - (w.sea ? 3 : 1.6) : -1e9;
  }
  /** Water here? (from the circuit's description: a side of the track, both sides, or a lake inside) */
  underwater(x, z, q) {
    const w = this.c.water;
    if (!w) return false;
    if (w.inside) { const dd = Math.hypot(x - this.bb.cx, z - this.bb.cz); if (dd > this.bb.r * w.r) return false; q = q ?? this.near(x, z, 60); return !q || q.dist > (q.d > 0 ? this.T.limR[q.i] : this.T.limL[q.i]) + 22; }
    q = q ?? this.near(x, z, 2500);
    if (!q) return !!w.sea;
    const f = q.i / this.T.n, from = w.from ?? 0, to = w.to ?? 1;
    const inSpan = to > 1 ? f >= from || f <= to - 1 : f >= from && f <= to;
    if (!inSpan) return false;
    const side = q.d > 0 ? 1 : -1;
    if (!w.both && side !== w.side) return false;
    return q.dist > w.d;
  }
  /** Ground height away from the track: the track's own heights carried outwards, plus the land's shape. */
  ground(x, z, q) {
    let sw = 0, sy = 0;
    for (const p of this.ctrl) { const d2 = (p[0] - x) ** 2 + (p[1] - z) ** 2 + 400, w = 1 / (d2 * d2); sw += w; sy += w * p[2]; }
    let y = sy / sw;
    q = q === undefined ? this.near(x, z, 400) : q;
    const dist = q ? q.dist : 400, th = this.theme;
    const far = smooth(40, 420, dist);
    y += (this.noise(x / 310, z / 310) - 0.45) * th.hills * 2 * far + (this.noise(x / 90 + 7, z / 90) - 0.5) * th.hills * 0.5 * far;
    if (th.bumpy) y += (this.noise(x / 38, z / 38) - 0.4) * 5 * smooth(8, 60, dist - (q ? (q.d > 0 ? this.T.limR[q.i] : this.T.limL[q.i]) : 0));
    for (const hl of this.hillsExtra ?? []) { const dd = Math.hypot(x - hl[0], z - hl[1]); y += hl[3] * smooth(hl[2], hl[2] * 0.25, dd); }
    if (this.underwater(x, z, q ?? undefined)) y = Math.min(y, this.waterY - 3);
    // the lower track at a crossing runs in a cutting: the land comes down to it, with sloping sides
    const cut = this.cutting(x, z);
    if (cut) y = Math.min(y, this.T.y[cut.i] - 0.4 + smooth(cut.lim + 26, cut.lim + 66, cut.dist) * 60);
    return y;
  }

  groundColor(x, z, y) {
    const th = this.theme, v = this.noise(x / 60, z / 60);
    if (y < this.waterY + 0.6) return mix(col("#c9b78c"), [0.2, 0.3, 0.3], smooth(0.5, -3, y - this.waterY));
    if (th.city) return mix(col("#55585d"), [0.38, 0.39, 0.4], v);
    const far = col(th.far);
    return mix(far, mix(far, [0.05, 0.12, 0.04], th.dry ? 0.05 : 0.35), v * 0.7);
  }

  // ------------------------------------------------------------------ the ribbon
  buildRibbon() {
    const T = this.T, n = T.n, th = this.theme, pit = T.pit, hw = T.hw, M = this.mat;
    const cAsph = [0.27, 0.27, 0.285], cRub = [0.13, 0.13, 0.14], cEdge = [0.24, 0.24, 0.255], cPit = [0.36, 0.36, 0.375];
    const cGrass = col(th.grass), cGravel = col(th.gravel), cRun = col(th.runoff), cWall = col(th.wall), cFar = col(th.far);
    const kerbCols = (KERB[T.id] ?? th.kerb).map((h) => col(h));
    const tyre = col("#17181a"), armco = col("#aeb3b8"), white = [0.9, 0.9, 0.9];
    const chunk = 80, paint = new Geo(), fence = new Geo();
    const surfCol = (s) => (s === 3 ? cGravel : s === 4 ? cRun : s === 5 ? cPit : cGrass);
    const inSpan = (i) => T.inPitSpan(i * T.ds), walled = (i) => T.inPitSpan(i * T.ds, pit.open);
    this.pitA = this.si(pit.boxes[0] - 17); this.pitB = this.si(pit.boxes[10] + 11);
    const inBuilding = (i) => { const a = this.pitA, b = this.pitB; return a < b ? i >= a && i <= b : i >= a || i <= b; };
    for (let c0 = 0; c0 < n; c0 += chunk) {
      const road = new Geo(), ground = new Geo(), solid = new Geo();
      for (let i = c0; i < Math.min(n, c0 + chunk); i++) {
        const j = (i + 1) % n, N0 = this.normal(i), N1 = this.normal(j), v0 = (i * T.ds) / 9, v1 = v0 + T.ds / 9;
        // the road: five columns so that the racing line can be darker (rubber) than the rest
        const cols = (k) => { const l = clamp(T.line[k], -hw + 2.2, hw - 2.2); return [-hw, l - 1.9, l, l + 1.9, hw]; };
        const A = cols(i), B = cols(j), cc = [cEdge, cAsph, cRub, cAsph, cEdge];
        for (let q = 0; q < 4; q++) {
          road.quadN(this.P(i, A[q + 1]), this.P(i, A[q]), this.P(j, B[q]), this.P(j, B[q + 1]), N0, cc[q + 1], cc[q], cc[q], cc[q + 1], [A[q + 1] / 9, v0], [A[q] / 9, v0], [B[q] / 9, v1], [B[q + 1] / 9, v1]);
        }
        for (const sd of [-1, 1]) {
          const lim0 = sd > 0 ? T.limR[i] : T.limL[i], lim1 = sd > 0 ? T.limR[j] : T.limL[j];
          const pitSide = sd === pit.side && inSpan(i) && inSpan(j);
          const band = (d0, d1, e0, e1, c, geo = ground, dy = 0) => {
            if (d1 - d0 < 0.02 && e1 - e0 < 0.02) return;
            const a = this.P(i, sd * d0, dy), b = this.P(i, sd * d1, dy), c2 = this.P(j, sd * e1, dy), d = this.P(j, sd * e0, dy);
            const ua = [a[0] / 6, a[2] / 6], ub = [b[0] / 6, b[2] / 6], uc = [c2[0] / 6, c2[2] / 6], ud = [d[0] / 6, d[2] / 6];
            if (sd > 0) geo.quadN(b, a, d, c2, N0, c, c, c, c, ub, ua, ud, uc); else geo.quadN(a, b, c2, d, N0, c, c, c, c, ua, ub, uc, ud);
          };
          // white line at the edge of the track
          band(hw - 0.32, hw - 0.14, hw - 0.32, hw - 0.14, white, paint, 0.012);
          if (pitSide) {
            const w0 = pit.wallD - 0.3, w1 = pit.wallD + 0.3, g1 = pit.garageD + 0.6;
            band(hw, w0, hw, w0, cRun);
            band(w0, w1, w0, w1, cRun);
            band(w1, g1, w1, g1, cPit, road);
            const far0 = Math.max(lim0, g1), far1 = Math.max(lim1, g1);
            if (inBuilding(i)) band(g1, g1 + 13, g1, g1 + 13, [0.62, 0.63, 0.65]); else band(g1, far0, g1, far1, cRun);
            if (walled(i) && walled(j)) { this.wall(solid, i, j, sd, pit.wallD, pit.wallD, 0.6, 1.0, cWall); if (i % 2 === 0) this.fenceQuad(fence, i, j + 1, sd * pit.wallD, 1.0, 2.6); }
            if (!inBuilding(i)) { this.wall(solid, i, j, sd, far0 + 0.3, far1 + 0.3, 0.5, 1.1, cWall); if (i % 2 === 0) this.fenceQuad(fence, i, j + 1, sd * (far0 + 0.3), 1.1, 2.6); this.skirt(ground, i, j, sd, far0 + 0.6, far1 + 0.6, cFar); }
            // lines: the fast lane's edges
            band(pit.laneD - 2.1, pit.laneD - 1.95, pit.laneD - 2.1, pit.laneD - 1.95, white, paint, 0.012);
            band(pit.laneD + 1.95, pit.laneD + 2.1, pit.laneD + 1.95, pit.laneD + 2.1, [0.85, 0.7, 0.1], paint, 0.012);
            continue;
          }
          // the way into the pit lane and the way out of it: asphalt that widens from the track's edge to the lane's width
          if (sd === pit.side) { const w0 = T.pitTaper(i * T.ds), w1 = T.pitTaper(j * T.ds); if (w0 > 0 || w1 > 0) { const edge = (w) => (w > 0 ? pit.wallD + 0.6 + (pit.garageD - pit.wallD - 0.6) * w : hw); band(hw - 0.1, edge(w0), hw - 0.1, edge(w1), cPit, road, 0.008); band(edge(w0) - 0.16, edge(w0), edge(w1) - 0.16, edge(w1), white, paint, 0.014); } }
          const k0 = T.kerb[i] ? 1 : 0;
          const e1 = Math.min(hw + 1.5, lim0), f1 = Math.min(hw + 1.5, lim1);
          if (k0) {
            const kc = kerbCols[i % kerbCols.length];
            // a kerb: raised a little towards the outside
            const a = this.P(i, sd * hw, 0.005), b = this.P(i, sd * e1, 0.07), c2 = this.P(j, sd * f1, 0.07), d = this.P(j, sd * hw, 0.005);
            if (sd > 0) ground.quadN(b, a, d, c2, N0, kc, kc, kc, kc, [0, 0], [0, 0], [0, 0], [0, 0]); else ground.quadN(a, b, c2, d, N0, kc, kc, kc, kc, [0, 0], [0, 0], [0, 0], [0, 0]);
          } else band(hw, e1, hw, f1, surfCol(T.surface(i, sd * (hw + 0.7))));
          const e2 = Math.min(hw + 4.5, lim0), f2 = Math.min(hw + 4.5, lim1);
          band(e1, e2, f1, f2, surfCol(T.surface(i, sd * (hw + 3))));
          band(e2, lim0, f2, lim1, surfCol(T.surface(i, sd * (hw + 6))));
          // the barrier: concrete and fence in town, tyres in the run-off of the corners, steel elsewhere
          const deep = (sd > 0 ? T.deepR[i] : T.deepL[i]) === 1;
          const wc = T.street ? cWall : deep ? (Math.floor(i / 6) % 2 ? tyre : mix(tyre, kerbCols[0], 0.5)) : armco;
          this.wall(solid, i, j, sd, lim0 + 0.3, lim1 + 0.3, T.street ? 0.6 : deep ? 1.4 : 0.35, T.street ? 1.1 : deep ? 1.05 : 0.9, wc);
          if ((T.street || this.fenced?.(i, sd)) && i % 2 === 0) this.fenceQuad(fence, i, j + 1, sd * (lim0 + 0.3), T.street ? 1.1 : 0.9, T.street ? 2.9 : 2.4);
          // (on the bridge there is no earth beside the road; the tunnel's own walls stand where the skirt would)
          if (this.crossGap(i, "over") > this.spanOver && !T.tun[i]) this.skirt(ground, i, j, sd, lim0 + 0.6, lim1 + 0.6, T.street ? cRun : cFar);
        }
      }
      for (const [g, m, cast] of [[road, M.road, false], [ground, M.ground, false], [solid, M.solid, !this.night]]) { const mesh = g.mesh(m, { cast }); if (mesh) this.group.add(mesh); }
    }
    this.paintGeo = paint; this.fenceGeo = fence;
  }
  wall(g, i, j, sd, d0, d1, thick, h, c) {
    const a0 = this.P(i, sd * (d0 - thick / 2)), a1 = this.P(j, sd * (d1 - thick / 2)), b0 = this.P(i, sd * (d0 + thick / 2)), b1 = this.P(j, sd * (d1 + thick / 2));
    const up = (p) => [p[0], p[1] + h, p[2]], top = mix(c, [1, 1, 1], 0.12);
    const U = [0, 0], Y = [0, 1, 0];
    g.quadN(up(a0), up(a1), up(b1), up(b0), Y, top, top, top, top, U, U, U, U);
    if (sd > 0) { g.quad(a1, a0, up(a0), up(a1), c); g.quad(b0, b1, up(b1), up(b0), c); }
    else { g.quad(a0, a1, up(a1), up(a0), c); g.quad(b1, b0, up(b0), up(b1), c); }
  }
  fenceQuad(g, i, j, d, y0, h) {
    const a = this.P(i, d, y0), b = this.P(j, d, y0), len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    g.quad(a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]], [1, 1, 1], [0, 0, len / 4.5, 1]);
  }
  skirtY(i, sd, p) { // the ground's height at a skirt's outer edge (worked out once per sample and side)
    const k = (((i % this.T.n) + this.T.n) % this.T.n) * 2 + (sd > 0 ? 1 : 0);
    this.skirtCache ??= new Float32Array(this.T.n * 2).fill(NaN);
    if (Number.isNaN(this.skirtCache[k])) this.skirtCache[k] = this.ground(p[0], p[2]);
    return this.skirtCache[k];
  }
  /** Ground from behind the wall out to where the terrain takes over. */
  skirt(g, i, j, sd, d0, d1, c) {
    // beside the bridge's approaches the bank must not spill onto the road below: it is cut short there, and
    // where there is no room at all a retaining wall stands in its place
    let out = 22;
    if (this.T.bridge && this.crossGap(i, "over") < 140) {
      out = 0;
      for (const o of [22, 14, 8, 3.5]) { const t0 = this.P(i, sd * (d0 + o)), t1 = this.P(j, sd * (d1 + o)), c0 = this.cutting(t0[0], t0[2]), c1 = this.cutting(t1[0], t1[2]); if ((!c0 || c0.dist > c0.lim + 3) && (!c1 || c1.dist > c1.lim + 3)) { out = o; break; } }
      if (!out) {
        const p = this.P(i, sd * d0), q = this.P(j, sd * d1), cu = this.cutting(p[0], p[2]), y = cu ? this.T.y[cu.i] - 1.6 : p[1] - 12, wall = [0.6, 0.61, 0.63];
        const lo = (v) => [v[0], y, v[2]];
        g.quad(p, q, lo(q), lo(p), wall); g.quad(q, p, lo(p), lo(q), wall);
        return;
      }
    }
    const a = this.P(i, sd * d0), d = this.P(j, sd * d1), b = this.P(i, sd * (d0 + out)), e = this.P(j, sd * (d1 + out));
    const gb = this.skirtY(i, sd, b), ge = this.skirtY(j, sd, e);
    b[1] = gb - 1.1; e[1] = ge - 1.1;
    const N = [0, 1, 0], u = (p) => [p[0] / 6, p[2] / 6], cb = this.groundColor(b[0], b[2], gb), ce = this.groundColor(e[0], e[2], ge);
    if (sd > 0) g.quadN(b, a, d, e, N, cb, c, c, ce, u(b), u(a), u(d), u(e)); else g.quadN(a, b, e, d, N, c, cb, ce, c, u(a), u(b), u(e), u(d));
  }

  // ------------------------------------------------------------------ paint, grid, lights
  buildPaint() {
    const T = this.T, g = this.paintGeo, hw = T.hw, pit = T.pit, white = [0.92, 0.92, 0.92], black = [0.03, 0.03, 0.03];
    const N = [0, 1, 0], U = [0, 0];
    const rect = (s, d0, d1, len, c, dy = 0.014) => { const i0 = this.si(s), i1 = i0 + len / T.ds; const a = this.P(i0, d0, dy), b = this.P(i0, d1, dy), c2 = this.P(i1, d1, dy), d = this.P(i1, d0, dy); g.quadN(b, a, d, c2, N, c, c, c, c, U, U, U, U); };
    // the line: chequered
    const cw = (2 * hw) / 16;
    for (let r = 0; r < 2; r++) for (let k = 0; k < 16; k++) rect(-0.6 + r * 0.6, -hw + k * cw, -hw + (k + 1) * cw, 0.6, (k + r) % 2 ? white : black);
    // grid slots: a bar at the front wheels and two short sides
    T.grid.forEach((slot, n) => {
      const s = slot.s + 2.9;
      rect(s, slot.d - 1.25, slot.d + 1.25, 0.16, white);
      rect(s - 1.4, slot.d - 1.25, slot.d - 1.1, 1.4, white); rect(s - 1.4, slot.d + 1.1, slot.d + 1.25, 1.4, white);
      if (n === 0) rect(s + 0.5, slot.d - 0.5, slot.d + 0.5, 0.16, [0.9, 0.8, 0.1]);
    });
    // pit boxes in the team's colour, and the speed-limit lines across the lane
    T.pit.boxes.forEach((bs, b) => {
      const tc = col(TEAMS[b].livery[0]), d = pit.side * pit.boxD;
      for (const off of [0, -6.5]) {
        const s = bs + off;
        rect(s - 2.9, d - 1.6, d + 1.6, 0.14, tc); rect(s + 2.76, d - 1.6, d + 1.6, 0.14, tc);
        rect(s - 2.9, d - 1.6, d - 1.46, 5.8, tc); rect(s - 2.9, d + 1.46, d + 1.6, 5.8, tc);
        rect(s + 1.2, d - 1.1, d + 1.1, 0.2, [0.9, 0.9, 0.2]); // where the front wheels stop
      }
    });
    const lane = (s) => rect(s, Math.min(pit.side * (pit.wallD + 0.4), pit.side * (pit.garageD + 0.4)), Math.max(pit.side * (pit.wallD + 0.4), pit.side * (pit.garageD + 0.4)), 0.3, white);
    lane(pit.sIn + pit.open); lane(pit.sOut - pit.open);
    const m = g.mesh(this.mat.paint); if (m) this.group.add(m);
    const f = this.fenceGeo.mesh(this.mat.fence); if (f) { f.receiveShadow = false; this.group.add(f); }
  }
  buildStartLights() {
    const T = this.T, hw = T.hw, solid = new Geo(), dark = col("#15171a");
    const s = 13, i = this.si(s), a = this.P(i, -(hw + 2.4)), b = this.P(i, hw + 2.4), H = 7.2;
    solid.cyl(a[0], a[1], a[2], 0.28, 0.24, H, 8, dark); solid.cyl(b[0], b[1], b[2], 0.28, 0.24, H, 8, dark);
    solid.beam([a[0], a[1] + H, a[2]], [b[0], b[1] + H, b[2]], 0.5, dark);
    solid.beam([a[0], a[1] + H - 1.3, a[2]], [b[0], b[1] + H - 1.3, b[2]], 0.25, dark);
    this.group.add(solid.mesh(this.mat.metal, { cast: true }));
    // five pods of red lights, facing the grid
    this.lights = [];
    const h = this.hAt(i), fx = -Math.cos(h), fz = -Math.sin(h), mid = this.P(i, 0, H - 0.65);
    const podG = new THREE.BoxGeometry(0.5, 1.0, 0.75), lampG = new THREE.CircleGeometry(0.17, 12);
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 1.15, x = mid[0] - Math.sin(h) * off, z = mid[2] + Math.cos(h) * off;
      const pod = new THREE.Mesh(podG, new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6 }));
      pod.position.set(x, mid[1], z); pod.rotation.y = -h; this.group.add(pod);
      const mat = new THREE.MeshBasicMaterial({ color: 0x220000 });
      for (const dy of [0.22, -0.22]) { const l = new THREE.Mesh(lampG, mat); l.position.set(x + fx * 0.26, mid[1] + dy, z + fz * 0.26); l.lookAt(x + fx * 5, mid[1] + dy, z + fz * 5); this.group.add(l); }
      this.lights.push(mat);
    }
    this.lightsOn = -1;
  }
  setLights(n) {
    if (n === this.lightsOn || !this.lights) return;
    this.lightsOn = n;
    this.lights.forEach((m, k) => { m.color.setRGB(k < n ? 6 : 0.12, 0, 0); m.toneMapped = false; });
  }

  // ------------------------------------------------------------------ the pit building
  buildPits() {
    const T = this.T, pit = T.pit, sd = pit.side, solid = new Geo(), glass = new Geo(), boards = new Geo(), metal = new Geo();
    const atlas = textAtlas(TEAMS.map((t) => ({ text: t.name.toUpperCase(), bg: t.livery[0], fg: lum(t.livery[0]) > 0.45 ? "#101010" : "#ffffff", stripe: t.livery[1] })), { w: 1024, rh: 64 });
    this.teamAtlas = atlas;
    const white = col("#e9eaec"), grey = col("#9a9da2"), dark = col("#2a2c30"), g0 = pit.garageD + 0.6, depth = 12.5, seg = (T.gap(pit.boxes[0], pit.boxes[10])) / 10;
    const part = (s, len, fn) => { const i = this.si(s), h = this.hAt(i); fn(i, h, len); };
    for (let b = 0; b < 11; b++) {
      const tc = col(TEAMS[b].livery[0]), ac = col(TEAMS[b].livery[1]);
      part(pit.boxes[b] - 3.25, seg, (i, h, len) => {
        const mid = this.P(i, sd * (g0 + depth / 2)), y = this.P(i, sd * pit.laneD)[1] - 0.02, back = this.P(i, sd * (g0 + depth - 0.2));
        // back wall, two side walls, the floor above, the upper storey and its roof
        solid.box(back[0], y, back[2], len, 4.2, 0.4, h, white);
        for (const e of [-1, 1]) { const p = this.P(i + (e * (len / 2 - 0.15)) / T.ds, sd * (g0 + depth / 2)); solid.box(p[0], y, p[2], 0.3, 4.2, depth, h, white); }
        const mid2 = this.P(i + (0) / T.ds, sd * (g0 + depth / 2));
        solid.box(mid2[0], y, mid2[2], 0.25, 4.2, depth * 0.6, h, mix(white, tc, 0.25)); // between the two cars
        solid.box(mid[0], y + 4.2, mid[2], len, 0.35, depth + 1.2, h, grey);
        glass.box(mid[0], y + 4.55, mid[2], len, 4.2, depth - 1.5, h, mix([0.75, 0.85, 0.95], tc, 0.12), { uv: 19.2, uvy: 12.8, top: grey });
        solid.box(mid[0], y + 8.75, mid[2], len + 0.2, 0.3, depth + 3, h, white);
        // the fascia with the team's name, facing the lane
        const f = this.P(i, sd * (g0 - 0.25)), [v0, v1] = atlas.row(b), c = Math.cos(h), s = Math.sin(h), hl = len / 2 - 0.2;
        const A = [f[0] - c * hl, y + 3.35, f[2] - s * hl], B = [f[0] + c * hl, y + 3.35, f[2] + s * hl];
        const up = (p) => [p[0], y + 4.25, p[2]];
        if (sd > 0) boards.quad(B, A, up(A), up(B), [1, 1, 1], [0, v0, 1, v1]); else boards.quad(A, B, up(B), up(A), [1, 1, 1], [0, v0, 1, v1]);
        // the timing stand on the pit wall
        const w = this.P(i + 3.25 / T.ds, sd * pit.wallD);
        metal.box(w[0], w[1] + 1.0, w[2], 5, 0.12, 1.5, h, dark); metal.box(w[0], w[1] + 3.0, w[2], 5.4, 0.12, 1.9, h, tc);
        for (const e of [-2.4, 2.4]) { const p = this.P(i + (3.25 + e) / T.ds, sd * pit.wallD); metal.cyl(p[0], p[1] + 1, p[2], 0.06, 0.06, 2, 6, dark); }
        // an overhead boom for the air lines and the stop light
        const bm = this.P(i + 3.25 / T.ds, sd * (pit.boxD + 0.2));
        metal.beam([this.P(i + 3.25 / T.ds, sd * g0)[0], y + 3.3, this.P(i + 3.25 / T.ds, sd * g0)[2]], [bm[0], y + 3.3, bm[2]], 0.14, ac);
      });
    }
    // race control at the first corner end, a medical and scrutineering block at the other
    part(pit.boxes[10] + 3.25 + seg / 2 + 7, 14, (i, h) => { const p = this.P(i, sd * (g0 + depth / 2)); glass.box(p[0], p[1], p[2], 14, 17, depth, h, [0.8, 0.86, 0.92], { uv: 19.2, uvy: 12.8, top: grey }); solid.box(p[0], p[1] + 17, p[2], 15, 0.5, depth + 2, h, white); this.keepOut.push([p[0], p[2], 14]); this.raceControl = [p[0], p[1], p[2], i, depth]; });
    part(pit.boxes[0] - 3.25 - seg / 2 - 6, 12, (i, h) => { const p = this.P(i, sd * (g0 + depth / 2)); glass.box(p[0], p[1], p[2], 12, 8.8, depth, h, [0.85, 0.85, 0.82], { uv: 19.2, uvy: 12.8, top: grey }); });
    for (let b = 0; b < 11; b++) { const p = this.P(this.si(pit.boxes[b] - 3.25), sd * (g0 + depth / 2)); this.keepOut.push([p[0], p[2], seg * 0.7 + 8]); }
    this.group.add(solid.mesh(this.mat.solid, { cast: !this.night }), glass.mesh(this.mat.build, { cast: !this.night }), metal.mesh(this.mat.metal, { cast: !this.night }));
    this.mat.board = this.sky.lit(new THREE.MeshStandardMaterial({ map: atlas.map, emissiveMap: atlas.map, emissive: 0xffffff, roughness: 0.6 }), 0.5, 0.0);
    this.group.add(boards.mesh(this.mat.board));
  }

  // ------------------------------------------------------------------ terrain and water
  // ------------------------------------------------------------------ the bridge where the track crosses itself
  buildCrossing() {
    const T = this.T, b = T.bridge; if (!b) return;
    const g = new Geo(), conc = col("#9a9c9f"), dark = col("#5d5f63"), half = this.spanOver, m = Math.round(half / T.ds);
    const yU = T.y[b.under] - 1.6;
    for (let k = -m; k < m; k++) {
      const i = T.idx(b.over + k), j = T.idx(i + 1), wl0 = T.limL[i] + 0.7, wr0 = T.limR[i] + 0.7, wl1 = T.limL[j] + 0.7, wr1 = T.limR[j] + 0.7;
      const a = this.P(i, -wl0, -1.0), bq = this.P(i, wr0, -1.0), c = this.P(j, wr1, -1.0), d = this.P(j, -wl1, -1.0), up = (p, h) => [p[0], p[1] + h, p[2]];
      g.quad(a, d, c, bq, dark); g.quad(a, bq, c, d, dark);                     // the deck's underside (seen from below)
      g.quad(d, a, up(a, 1.15), up(d, 1.15), conc); g.quad(a, d, up(d, 1.15), up(a, 1.15), conc); // its edges
      g.quad(bq, c, up(c, 1.15), up(bq, 1.15), conc); g.quad(c, bq, up(bq, 1.15), up(c, 1.15), conc);
    }
    // the abutments: a wall under each end of the deck, down to the floor of the cutting, and a pier each side of the lower road
    for (const e of [-1, 1]) {
      const i = T.idx(b.over + e * m), p = this.P(i, (T.limR[i] - T.limL[i]) / 2, 0), w = T.limL[i] + T.limR[i] + 1.4;
      g.box(p[0], yU, p[2], w, p[1] - 1.0 - yU, 2.2, this.hAt(i) + Math.PI / 2, conc);
      this.keepOut.push([p[0], p[2], w / 2 + 2]);
    }
    const mesh = g.mesh(this.mat.solid, { cast: !this.night }); if (mesh) this.group.add(mesh);
  }

  // ------------------------------------------------------------------ tunnels
  buildTunnels() {
    const T = this.T, spans = this.c.tunnels ?? []; if (!spans.length) return;
    const g = new Geo(), glow = new Geo(), conc = col("#8e9093"), dark = col("#3c3d40"), lamp = [3.2, 2.9, 2.2], H = 6.4;
    const w = this.c.water;
    spans.forEach(([f0, f1, o = {}]) => {
      const i0 = Math.round(f0 * T.n), i1 = Math.round(f1 * T.n);
      for (let k = i0; k < i1; k++) {
        const i = T.idx(k), j = T.idx(k + 1), up = (p, h) => [p[0], p[1] + h, p[2]];
        const L0 = T.limL[i] + 1.0, R0 = T.limR[i] + 1.0, L1 = T.limL[j] + 1.0, R1 = T.limR[j] + 1.0;
        const a = this.P(i, -L0), bq = this.P(i, R0), c = this.P(j, R1), d = this.P(j, -L1);
        // the roof: its underside, and its top (a slab a metre thick)
        g.quad(up(a, H), up(d, H), up(c, H), up(bq, H), dark); g.quad(up(a, H + 1), up(bq, H + 1), up(c, H + 1), up(d, H + 1), conc);
        for (const [p, q, sd] of [[a, d, -1], [bq, c, 1]]) {
          // one side can be open to the water between pillars (o.open: 1 right, -1 left)
          const open = o.open === sd;
          if (!open) { if (sd < 0) g.quad(q, p, up(p, H), up(q, H), conc); else g.quad(p, q, up(q, H), up(p, H), conc); if (sd < 0) g.quad(p, q, up(q, H + 1), up(p, H + 1), conc); else g.quad(q, p, up(p, H + 1), up(q, H + 1), conc); }
          else { g.box((p[0] + q[0]) / 2, p[1] + H - 0.9, (p[2] + q[2]) / 2, T.ds + 0.05, 1.9, 0.9, this.hAt(i), conc); if (k % 4 === 0) g.box(p[0], p[1], p[2], 0.9, H, 0.9, this.hAt(i), conc); }
        }
        // lamps along the roof
        if (k % 3 === 0) for (const e of [-0.45, 0.45]) { const p = this.P(i, e * T.hw, H - 0.12); glow.box(p[0], p[1], p[2], 1.6, 0.1, 0.28, this.hAt(i), lamp); }
      }
      // the portals: a deep lintel over each mouth
      for (const k of [i0, i1]) { const i = T.idx(k), p = this.P(i, (T.limR[i] - T.limL[i]) / 2, H); g.box(p[0], p[1], p[2], T.limL[i] + T.limR[i] + 3.6, 3.2, 1.6, this.hAt(i) + Math.PI / 2, conc); }
      // what stands on top (a building over a street tunnel)
      if (o.over) { const im = T.idx(Math.round((i0 + i1) / 2)), p = this.P(im, (T.limR[im] - T.limL[im]) / 2, H + 1), len = (i1 - i0) * T.ds * 0.7; const bg = new Geo(); bg.box(p[0], p[1], p[2], len, o.over, T.limL[im] + T.limR[im] + 26, this.hAt(im), col("#e6dcc8"), { uv: 19.2, uvy: 25.6, top: col("#b5553a") }); const bm = bg.mesh(this.mat.build, { cast: !this.night }); if (bm) this.group.add(bm); this.keepOut.push([p[0], p[2], len * 0.5]); }
    });
    void w;
    const mesh = g.mesh(this.mat.solid, { cast: !this.night }); if (mesh) this.group.add(mesh);
    this.mat.tunnelLamp = new THREE.MeshBasicMaterial({ color: 0xfff0cc }); // on by day as well
    const gm = glow.mesh(this.mat.tunnelLamp, { cast: false }); if (gm) this.group.add(gm);
  }

  buildTerrain() {
    const T = this.T, th = this.theme, bb = this.bb, margin = this.quality >= 2 ? 620 : 420, cell = this.quality >= 2 ? 14 : 20;
    const x0 = bb.x0 - margin, z0 = bb.z0 - margin, nx = Math.ceil((bb.x1 - bb.x0 + 2 * margin) / cell), nz = Math.ceil((bb.z1 - bb.z0 + 2 * margin) / cell);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), colr = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2);
    const cFar = col(th.far), cDark = mix(cFar, [0.05, 0.12, 0.04], th.dry ? 0.05 : 0.35), cSand = col("#c9b78c"), cCity = col("#55585d");
    for (let a = 0; a <= nz; a++) for (let b = 0; b <= nx; b++) {
      const x = x0 + b * cell, z = z0 + a * cell, k = a * (nx + 1) + b, q = this.near(x, z, 400);
      let y = this.ground(x, z, q);
      if (q) { const lim = q.d > 0 ? T.limR[q.i] : T.limL[q.i], low = 1 - smooth(lim + 9, lim + 32, q.dist); if (low > 0) y = Math.min(y, (q.dist < lim + 9 ? T.y[q.i] : y) - (1.5 + Math.abs(Math.tan(T.bank[q.i])) * Math.min(q.dist, lim + 3)) * low); }
      { const cut = this.cutting(x, z); if (cut) y = Math.min(y, T.y[cut.i] - 1.5 + smooth(cut.lim + 26, cut.lim + 66, cut.dist) * 60); }
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      const v = this.noise(x / 60, z / 60), under = y < this.waterY + 0.6;
      const c = this.groundColor(x, z, y);
      void v; void under; void cSand; void cCity;
      colr.set(c, k * 3); uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
    }
    const idx = new Uint32Array(nx * nz * 6);
    for (let a = 0, p = 0; a < nz; a++) for (let b = 0; b < nx; b++) { const i = a * (nx + 1) + b; idx[p++] = i; idx[p++] = i + nx + 1; idx[p++] = i + 1; idx[p++] = i + 1; idx[p++] = i + nx + 1; idx[p++] = i + nx + 2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(colr, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, this.mat.ground); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    // the land beyond: one big sheet, or the sea
    const w = this.c.water, yFar = bb.y0 - 2;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), new THREE.MeshStandardMaterial({ color: new THREE.Color(...mix(cFar, cDark, 0.4)), roughness: 1 }));
    far.rotation.x = -Math.PI / 2; far.position.set(bb.cx, Math.min(yFar, w ? this.waterY - 6 : yFar) - th.hills * 0.9, bb.cz); this.group.add(far);
    if (w) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), this.mat.water);
      water.rotation.x = -Math.PI / 2; water.position.set(bb.cx, this.waterY, bb.cz); water.receiveShadow = true; this.group.add(water);
    }
    // distant hills and peaks round the horizon
    if (th.hills >= 14 || th.peaks) {
      const seg = 96, R = 5200, p = [], cc = [], ix = [], base = mix(col(th.far), [0.5, 0.6, 0.75], 0.55), snow = [0.95, 0.96, 1];
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2, hgt = (th.peaks ? 520 : 150 + th.hills * 5) * (0.35 + this.noise(k * 0.37 + 3, 1.5) * 0.9 + this.noise(k * 1.3, 9) * 0.3);
        const x = bb.cx + Math.cos(a) * R, z = bb.cz + Math.sin(a) * R;
        p.push(x, yFar - 60, z, x, yFar + hgt, z);
        const top = th.peaks && hgt > 420 ? snow : mix(base, [0.6, 0.68, 0.8], 0.25);
        cc.push(...base, ...top);
        if (k < seg) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      }
      const hg = new THREE.BufferGeometry();
      hg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); hg.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3)); hg.setIndex(ix);
      const hm = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
      hm.frustumCulled = false; this.group.add(hm); this.hillsMesh = hm;
    }
  }

  update(dt, S, t) {
    if (S) this.setLights(S.state === "grid" ? S.lights : 0);
    for (const d of this.dynamic) d.update(dt, S, t);
    // a wet track shines
    const wet = S?.wet ?? 0;
    this.mat.road.roughness = 0.93 - 0.72 * smooth(0.05, 0.6, wet);
    this.mat.road.color.setScalar(1 - 0.35 * smooth(0.05, 0.5, wet));
    this.mat.road.envMapIntensity = 1 + 2.5 * wet;
  }
  dispose() {
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of Object.values(this.mat)) { const k = this.sky.glow.indexOf(m); if (k >= 0) this.sky.glow.splice(k, 1); m.dispose(); }
    this.teamAtlas?.map.dispose(); this.brandAtlas?.map.dispose();
    for (const a of [this.adAtlas, this.billAtlas]) if (a) ads.release(a);
    this.mat.ads?.map.dispose(); this.mat.bills?.map.dispose();
    this.group.parent?.remove(this.group);
  }
}
function lum(hex) { const c = col(hex); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
export { lum, clamp, smooth };
