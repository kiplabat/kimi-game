// More of each place's landmarks (view/scenery.js has the first set and calls this for the kinds it does not know).
// Everything is a simple original shape that says what the thing is — a chapel, a grand hotel with a colonnade, a
// bell tower, a bull leaping through an arch, a hillside full of people, an old airfield — with no names, signs or
// logos on it. They all go into the circuit's few big meshes, so a landmark costs triangles but no extra draw
// call, and each one is put where data/circuits.js says only if that place is clear of every part of the track.
import * as THREE from "three";
import { Geo, col, mix } from "./geo.js";

const TAU = Math.PI * 2;
const C = {
  white: col("#eceef0"), cream: col("#e8dcc0"), stone: col("#b59f7a"), sand: col("#d9c7a0"), brick: col("#a5523a"), terracotta: col("#b5553a"), copper: col("#5f9a86"), slate: col("#5d6470"),
  steel: col("#9aa0a8"), dark: col("#2a2c30"), grass: col("#4f9a45"), water: [0.13, 0.42, 0.62], glass: [0.72, 0.8, 0.9], bronze: [0.62, 0.42, 0.22], gold: col("#c9a23a"), corten: col("#6b4a2f"), red: col("#b3121d"), concrete: col("#a7a9ac"),
};
const tint = (v, d) => (v ? (typeof v === "string" ? col(v) : v) : d);

/**
 * Draws one landmark. G: the circuit's meshes being built { solid, build, metal, glow, crowd }.
 * K: scenery.js's own helpers { place(lm, w, d, o), spot(lm), rand }.
 */
export function extraLandmark(B, G, lm, K) {
  const T = B.T, n = T.n, { solid, build, metal, glow, crowd } = G, { place, rand } = K;
  /** Points in a landmark's own frame: along the track, up, and away from the track. */
  const frame = (s) => { const c = Math.cos(s.h), q = Math.sin(s.h), sd = s.sd ?? 1; return (a, y, out) => [s.x + a * c - out * sd * q, s.y + y, s.z + a * q + out * sd * c]; };
  const cone = (g, p, r, h, c, seg = 12) => g.cyl(p[0], p[1], p[2], r, 0, h, seg, c);
  /** A sheet seen from both sides (a roof, a flag): the same on whichever side of the track it stands. */
  const two = (g, a, b, c, d, colr) => { g.quad(a, b, c, d, colr); g.quad(d, c, b, a, colr); };
  const lim = (i, sd) => (sd > 0 ? T.limR : T.limL)[T.idx(Math.round(i))];
  const side = () => (lm.out ? -T.dir : lm.in ? T.dir : lm.side ?? 1);
  const iOf = (f) => Math.round((((f % 1) + 1) % 1) * n);
  /** A pitched roof over a w × d footprint (ridge along the length). */
  const gable = (P, w, d, y, rise, c, over = 0.4) => { two(solid, P(-w / 2 - over, y, -d / 2 - over), P(w / 2 + over, y, -d / 2 - over), P(w / 2 + over, y + rise, 0), P(-w / 2 - over, y + rise, 0), c); two(solid, P(w / 2 + over, y, d / 2 + over), P(-w / 2 - over, y, d / 2 + over), P(-w / 2 - over, y + rise, 0), P(w / 2 + over, y + rise, 0), c); for (const e of [-1, 1]) two(solid, P(e * w / 2, y, -d / 2), P(e * w / 2, y, d / 2), P(e * w / 2, y + rise, 0), P(e * w / 2, y + rise, 0), C.cream); };
  /** A dome: a drum and three rings closing to a point. */
  const dome = (p, r, c, drum = r * 0.35) => { solid.cyl(p[0], p[1], p[2], r, r, drum, 16, C.cream); solid.cyl(p[0], p[1] + drum, p[2], r * 1.04, r * 0.82, r * 0.4, 16, c); solid.cyl(p[0], p[1] + drum + r * 0.4, p[2], r * 0.82, r * 0.42, r * 0.32, 16, c); cone(solid, [p[0], p[1] + drum + r * 0.72, p[2]], r * 0.42, r * 0.22, c, 16); };
  const yacht = (x, y, z, len, h) => { solid.box(x, y - 0.4, z, len, 2.2, len * 0.24, h, C.white); solid.box(x - Math.cos(h) * len * 0.08, y + 1.8, z - Math.sin(h) * len * 0.08, len * 0.55, 1.7, len * 0.19, h, C.white, { side: col("#26303c") }); };

  switch (lm.t) {
    case "chapel": { // a small church: a nave under a pitched roof, and a bell tower with a pointed cap
      const s = place(lm, 16, 10); if (!s) break; const P = frame(s);
      solid.box(s.x, s.y - 1, s.z, 13, 8, 7.5, s.h, C.cream); gable(P, 13, 7.5, 7, 3.4, C.terracotta);
      const t = P(-8.5, 0, 0); solid.box(t[0], s.y - 1, t[2], 4.2, 17, 4.2, s.h, C.cream); solid.box(t[0], s.y + 12, t[2], 4.6, 0.5, 4.6, s.h, C.white); cone(solid, [t[0], s.y + 16, t[2]], 3.3, 5.5, C.terracotta, 4);
      break;
    }
    case "palace": { // a grand building: a long block under a mansard roof, with a colonnade, a dome or corner towers as asked
      const w = lm.w ?? 50, d = lm.dp ?? 24, h = lm.h ?? 20, body = tint(lm.tint, C.cream), roof = tint(lm.roof, C.slate);
      const s = place(lm, w + 4, d + 6, { water: lm.water }); if (!s) break; const P = frame(s);
      build.box(s.x, s.y - 2, s.z, w, h + 2, d, s.h, body, { uv: 19.2, uvy: 12.8, top: roof });
      solid.box(s.x, s.y + h, s.z, w - 2.4, 2.6, d - 2.4, s.h, roof); solid.box(s.x, s.y + h - 0.6, s.z, w + 1, 0.6, d + 1, s.h, mix(body, [1, 1, 1], 0.3));
      if (lm.colonnade) { // columns along the front, carrying a beam (and a pediment over the middle)
        const nCol = Math.max(4, Math.round(w / 6)), hc = Math.min(h * 0.72, 16);
        for (let k = 0; k < nCol; k++) { const p = P(-w / 2 + 1.5 + (k / (nCol - 1)) * (w - 3), -2, -d / 2 - 2.2); solid.cyl(p[0], p[1], p[2], 0.75, 0.62, hc + 2, 8, C.white); }
        const b = P(0, hc, -d / 2 - 1.4); solid.box(b[0], b[1], b[2], w, 1.5, 3.2, s.h, C.white);
        two(solid, P(-w * 0.22, hc + 1.5, -d / 2 - 2.9), P(w * 0.22, hc + 1.5, -d / 2 - 2.9), P(0, hc + 1.5 + w * 0.07, -d / 2 - 2.9), P(0, hc + 1.5 + w * 0.07, -d / 2 - 2.9), C.white);
      }
      if (lm.dome) dome(P(0, h + 2.6, 0), lm.dome, tint(lm.domeColor, C.copper));
      for (let k = 0; k < (lm.towers ?? 0); k++) { // towers at the corners, then along the front
        const cs = [[-1, -1], [1, -1], [-1, 1], [1, 1], [-0.34, -1], [0.34, -1]][k % 6], p = P(cs[0] * (w / 2 - 2.5), 0, cs[1] * (d / 2 - 2.5)), th = h + (lm.towerH ?? 9);
        solid.box(p[0], s.y - 2, p[2], 6, th + 2, 6, s.h, body); if (lm.domed) dome([p[0], s.y + th, p[2]], 3.6, tint(lm.domeColor, C.copper), 1.2); else cone(solid, [p[0], s.y + th, p[2]], 4.6, 6.5, roof, 4);
      }
      break;
    }
    case "arcblock": { // a building that curves (a hotel wrapped round a bend; tall and in glass: a curved tower)
      const R = lm.r ?? 42, arc = lm.arc ?? 2, h = lm.h ?? 22, d = lm.dp ?? 16, N = Math.max(5, Math.round((R * arc) / 9)), body = tint(lm.tint, C.cream);
      const s = place(lm, 2 * R * Math.sin(arc / 2), d + R * (1 - Math.cos(arc / 2)) + 4); if (!s) break; const P = frame(s);
      for (let k = 0; k < N; k++) {
        const a = (k / (N - 1) - 0.5) * arc, p = P(Math.sin(a) * R, 0, d / 2 - R * (1 - Math.cos(a))), yaw = s.h + a * -(s.sd ?? 1), w = ((R + d / 2) * arc) / N + 0.4;
        if (!B.free(p[0], p[2], w, d, yaw, 2)) continue;
        build.box(p[0], B.ground(p[0], p[2]) - 3, p[2], w, h + 3, d, yaw, body, { uv: 19.2, uvy: lm.glassy ? 25.6 : 12.8, top: lm.glassy ? C.steel : C.terracotta });
        if (lm.glow && k % 2 === 0) glow.box(p[0], s.y + h + 0.3, p[2], w, 0.7, d + 0.4, yaw, lm.glow);
      }
      break;
    }
    case "campanile": { // a tall square bell tower in brick, with a white belfry and a green spire
      const s = place(lm, 14, 14); if (!s) break; const h = lm.h ?? 90;
      solid.box(s.x, s.y - 2, s.z, 10, h * 0.7 + 2, 10, s.h, C.brick); solid.box(s.x, s.y + h * 0.7, s.z, 10.8, h * 0.1, 10.8, s.h, C.white);
      solid.box(s.x, s.y + h * 0.8, s.z, 8.6, h * 0.05, 8.6, s.h, C.brick); cone(solid, [s.x, s.y + h * 0.85, s.z], 6.6, h * 0.15, C.copper, 4);
      glow.box(s.x, s.y + h * 0.75, s.z, 11, h * 0.03, 11, s.h, [2.2, 1.7, 0.8]);
      break;
    }
    case "columns": { // tall white pillars standing close together (a memorial)
      const s = place(lm, 16, 16); if (!s) break; const h = lm.h ?? 60, k = lm.n ?? 4;
      solid.cyl(s.x, s.y - 1, s.z, 11, 11, 1.6, 20, C.white, { cap: true });
      for (let q = 0; q < k; q++) { const a = (q / k) * TAU + 0.4; solid.cyl(s.x + Math.cos(a) * 3.4, s.y, s.z + Math.sin(a) * 3.4, 1.9, 0.7, h, 6, C.white); }
      glow.box(s.x, s.y + 1.2, s.z, 9, 0.3, 9, 0.4, [1.6, 1.5, 1.3]);
      break;
    }
    case "statue": { // a white figure on a plinth at the water's edge, with a jet of water arching from it
      const s = place(lm, 10, 10, { water: true }); if (!s) break; const P = frame(s);
      solid.box(s.x, s.y - 2, s.z, 6, 4, 6, s.h, C.white); solid.cyl(s.x, s.y + 2, s.z, 1.7, 1.1, 5.2, 10, C.white); solid.cyl(s.x, s.y + 7.2, s.z, 1.5, 1.2, 1.9, 10, C.white, { cap: true });
      let a = P(0, 8, 1); for (let k = 1; k <= 6; k++) { const t = k / 6, b = P(0, 8 + 3.5 * t - 11 * t * t, 1 + 13 * t); glow.quad([a[0], a[1] + 0.35, a[2]], [b[0], b[1] + 0.35, b[2]], [b[0], b[1] - 0.35, b[2]], [a[0], a[1] - 0.35, a[2]], [1.1, 1.3, 1.6]); glow.quad([b[0], b[1] + 0.35, b[2]], [a[0], a[1] + 0.35, a[2]], [a[0], a[1] - 0.35, a[2]], [b[0], b[1] - 0.35, b[2]], [1.1, 1.3, 1.6]); a = b; }
      break;
    }
    case "lawn": { // a flat field (a playing field with its lines, a park lawn)
      const w = lm.w ?? 110, d = lm.dp ?? 70, s = place(lm, w, d); if (!s) break; const P = frame(s), g = tint(lm.color, C.grass), y = 0.5;
      solid.box(s.x, s.y - 2.5, s.z, w, 3, d, s.h, g);
      if (lm.lines) { const ln = (a0, o0, a1, o1) => { const p = P((a0 + a1) / 2, y, (o0 + o1) / 2); solid.box(p[0], p[1], p[2], Math.abs(a1 - a0) + 0.5, 0.06, Math.abs(o1 - o0) + 0.5, s.h, C.white); };
        const hw = w / 2 - 6, hd = d / 2 - 5; ln(-hw, -hd, hw, -hd); ln(-hw, hd, hw, hd); ln(-hw, -hd, -hw, hd); ln(hw, -hd, hw, hd); ln(0, -hd, 0, hd); }
      break;
    }
    case "runway": { // what is left of an airfield: a broad strip of old concrete with its centre line
      const len = lm.len ?? 260, s = place({ ...lm }, len, 24, { yaw: lm.yaw ?? 0.5 }); if (!s) break; const yaw = s.h + (lm.yaw ?? 0.5);
      solid.box(s.x, s.y - 2.4, s.z, len, 2.6, 22, yaw, col("#8c8f93"));
      for (let k = -4; k <= 4; k++) solid.box(s.x + Math.cos(yaw) * k * (len / 10), s.y + 0.2, s.z + Math.sin(yaw) * k * (len / 10), len / 22, 0.05, 0.8, yaw, C.white);
      break;
    }
    case "hangars": { // a row of old aircraft sheds with arched roofs
      for (let k = 0; k < (lm.n ?? 3); k++) {
        const s = place({ ...lm, f: (lm.f ?? 0) + (k * 46) / T.L }, 40, 30); if (!s) continue; const P = frame(s), c = col("#7d8a6a"), L = 36, R = 13;
        for (let q = 0; q < 6; q++) { const a0 = (q / 6) * Math.PI, a1 = ((q + 1) / 6) * Math.PI; two(solid, P(-L / 2, Math.sin(a0) * R * 0.75, Math.cos(a0) * R), P(L / 2, Math.sin(a0) * R * 0.75, Math.cos(a0) * R), P(L / 2, Math.sin(a1) * R * 0.75, Math.cos(a1) * R), P(-L / 2, Math.sin(a1) * R * 0.75, Math.cos(a1) * R), c); }
        for (const e of [-1, 1]) { const p = P(e * L / 2, 0, 0); solid.box(p[0], s.y - 1, p[2], 0.4, 6.5, R * 1.7, s.h, mix(c, [1, 1, 1], 0.25)); }
      }
      break;
    }
    case "ctrltower": { // a control tower: a plain stalk with a glazed cabin on top
      const s = place(lm, 12, 12); if (!s) break; const h = lm.h ?? 16;
      solid.box(s.x, s.y - 1, s.z, 5.5, h + 1, 5.5, s.h, C.white); build.box(s.x, s.y + h, s.z, 9, 3.8, 9, s.h, C.glass, { uv: 19.2, uvy: 12.8, top: C.white, bottom: true }); solid.box(s.x, s.y + h + 3.8, s.z, 10.2, 0.4, 10.2, s.h, C.white);
      metal.beam([s.x, s.y + h + 4, s.z], [s.x, s.y + h + 9, s.z], 0.25, C.dark);
      break;
    }
    case "bull": { // a great steel arch, and a bull leaping through it
      const H = lm.h ?? 18, s = place(lm, H * 2 + 6, 14); if (!s) break; const P = frame(s), c = col("#8a8f96"), b = C.corten;
      for (let k = 0; k < 14; k++) { const a0 = (k / 14) * Math.PI, a1 = ((k + 1) / 14) * Math.PI; for (const e of [-2.6, 2.6]) metal.beam(P(Math.cos(a0) * H, Math.sin(a0) * H, e * (1 - Math.sin(a0) * 0.55)), P(Math.cos(a1) * H, Math.sin(a1) * H, e * (1 - Math.sin(a1) * 0.55)), 1.0, c); }
      const m = H / 18, bm = (a, q, w) => solid.beam(P(a[0] * m, a[1] * m, a[2] * m), P(q[0] * m, q[1] * m, q[2] * m), w * m, b);
      bm([-5.2, 8.6, 0], [3.6, 11.6, 0], 4.4); bm([2.6, 11.4, 0], [6.6, 12.6, 0], 3.4); bm([6.2, 12.6, 0], [9.2, 10.6, 0], 2.3);            // the body, the shoulders and neck, the head (lowered to charge)
      for (const e of [-1, 1]) { bm([8.2, 11.6, e * 0.8], [9.8, 13.6, e * 2.1], 0.5); bm([9.8, 13.6, e * 2.1], [11.2, 13.4, e * 1.6], 0.36);       // horns
        bm([3.6, 10.2, e * 1.3], [7.6, 7.2, e * 1.3], 1.1); bm([7.6, 7.2, e * 1.3], [9.4, 4.6, e * 1.3], 0.8);                                      // forelegs, reaching
        bm([-4.6, 8.2, e * 1.4], [-7.6, 5.0, e * 1.4], 1.3); bm([-7.6, 5.0, e * 1.4], [-6.6, 1.2, e * 1.4], 0.9); }                                 // hind legs, pushing off
      bm([-5.4, 9.6, 0], [-8.6, 11.4, 0], 0.5); bm([-8.6, 11.4, 0], [-9.6, 9.4, 0], 0.4);                                                           // the tail
      solid.box(s.x, s.y - 1, s.z, 16 * m, 1.6, 6 * m, s.h, C.concrete);
      break;
    }
    case "terrace": { // people on a bank beside the track: a hillside of spectators, or (built) a long stand, with a roof if asked
      const sd = side(), i0 = iOf(lm.from), len = ((((lm.to - lm.from) % 1) + 1) % 1) * n, depth = lm.dp ?? 26, step = Math.max(1, Math.round(9 / T.ds)), gap = lm.gap ?? 11, rise = lm.rise ?? (lm.built ? 0.5 : 0.36);
      const back = tint(lm.tint, lm.built ? C.concrete : mix(col(B.theme.grass), [0, 0, 0], 0.15)), u0 = Math.floor(rand() * 64) / 64, own = [];
      for (let k = 0; k < len; k += step) {
        const a = i0 + k, b = a + step, L0 = lim(a, sd) + gap, L1 = lim(b, sd) + gap, mid = B.P(a + step / 2, sd * ((L0 + L1) / 2 + depth / 2));
        if ((sd === T.pit.side && T.inPitSpan(T.idx(a) * T.ds)) || !B.free(mid[0], mid[2], depth * 0.55, undefined, 0, 3) || B.keepOut.some((q) => (q[0] - mid[0]) ** 2 + (q[1] - mid[2]) ** 2 < (q[2] + depth * 0.4) ** 2) || B.underwater(mid[0], mid[2])) continue;
        const A = B.P(a, sd * L0), Bq = B.P(b, sd * L1), Cq = B.P(b, sd * (L1 + depth)), D = B.P(a, sd * (L0 + depth));
        const gy = (p) => B.ground(p[0], p[2]); A[1] = Math.max(gy(A), A[1] - 1) + 1.2; Bq[1] = Math.max(gy(Bq), Bq[1] - 1) + 1.2; Cq[1] = Math.max(gy(Cq) + 1, Bq[1] + depth * rise); D[1] = Math.max(gy(D) + 1, A[1] + depth * rise);
        const uv = [u0 + (k * T.ds) / 16, 0, u0 + ((k + step) * T.ds) / 16, depth / 12];
        if (sd > 0) crowd.quad(A, Bq, Cq, D, [1, 1, 1], uv); else crowd.quad(Bq, A, D, Cq, [1, 1, 1], uv); // (facing up)
        // the back of the bank (earth, or the wall of the stand), and its front edge
        const lo = (p) => [p[0], gy(p) - 1, p[2]]; solid.quad(D, Cq, lo(Cq), lo(D), back); solid.quad(Cq, D, lo(D), lo(Cq), back); solid.quad(A, Bq, lo(Bq), lo(A), back); solid.quad(Bq, A, lo(A), lo(Bq), back);
        if (lm.roof) { const up = (p, hh) => [p[0], p[1] + hh, p[2]], r0 = up(D, 4.2), r1 = up(Cq, 4.2), f0 = [A[0] + (D[0] - A[0]) * 0.25, D[1] + 5.4, A[2] + (D[2] - A[2]) * 0.25], f1 = [Bq[0] + (Cq[0] - Bq[0]) * 0.25, Cq[1] + 5.4, Bq[2] + (Cq[2] - Bq[2]) * 0.25]; two(solid, r0, r1, f1, f0, C.white); if ((k / step) % 3 === 0) metal.beam(D, r0, 0.4, C.steel); }
        own.push([mid[0], mid[2], depth * 0.6]);
      }
      B.keepOut.push(...own); // (kept clear for what comes after: its own pieces stand side by side)
      break;
    }
    case "stream": { // a stream that the track crosses: water in the valley on both sides, and stone parapets where the road goes over
      const i = iOf(lm.f), h = B.hAt(i);
      for (const sd of [-1, 1]) {
        let prev = null;
        for (let k = 0; k <= 18; k++) {
          const d = lim(i, sd) + 1 + k * 9, wob = Math.sin(k * 0.8) * 5 * Math.min(1, k / 3), p = B.P(i + wob / T.ds, sd * d), gy = (e) => B.ground(p[0] + Math.cos(h) * e, p[2] + Math.sin(h) * e);
          const cur = [p[0], (k < 2 ? Math.max(p[1] - 1.2, gy(0)) : Math.max(gy(0), gy(-4), gy(4))) + 0.7, p[2]]; // (a little above the land, which is only drawn every few metres)
          if (k > 0 && !B.free(cur[0], cur[2], 3, undefined, 0, 1)) break;
          if (prev) { const ax = Math.cos(h) * 3.6, az = Math.sin(h) * 3.6; solid.quad([prev[0] - ax, prev[1], prev[2] - az], [prev[0] + ax, prev[1], prev[2] + az], [cur[0] + ax, cur[1], cur[2] + az], [cur[0] - ax, cur[1], cur[2] - az], C.water); solid.quad([prev[0] + ax, prev[1], prev[2] + az], [prev[0] - ax, prev[1], prev[2] - az], [cur[0] - ax, cur[1], cur[2] - az], [cur[0] + ax, cur[1], cur[2] + az], C.water); }
          prev = cur;
        }
        const w = B.P(i, sd * (lim(i, sd) + 0.9)); solid.box(w[0], w[1], w[2], 9, 1.3, 0.6, h, C.stone);
      }
      break;
    }
    case "pitblock": { // a second, older pit building along a straight
      const sd = side(), i0 = iOf(lm.from), len = ((((lm.to - lm.from) % 1) + 1) % 1) * n, step = Math.round(18 / T.ds);
      for (let k = 0; k < len; k += step) { const a = i0 + k + step / 2, p = B.P(a, sd * (lim(a, sd) + (lm.d ?? 12) + 6)); if (!B.clearBox(p[0], p[2], 18, 12, B.hAt(a), 2)) continue; const y = B.ground(p[0], p[2]);
        build.box(p[0], y - 2, p[2], 18.2, 9, 12, B.hAt(a), [0.86, 0.87, 0.85], { uv: 19.2, uvy: 12.8, top: C.steel }); solid.box(p[0], y + 7, p[2], 18.6, 0.4, 14.5, B.hAt(a), C.white); B.keepOut.push([p[0], p[2], 10]); }
      break;
    }
    case "fort": { // old earthworks on a mound: low angular walls and a concrete bunker
      const s = place(lm, 56, 56); if (!s) break; const earth = mix(col(B.theme.grass), col("#6a5a3a"), 0.45);
      solid.cyl(s.x, s.y - 3, s.z, 28, 16, 8, 14, earth, { cap: true });
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.3; solid.box(s.x + Math.cos(a) * 13, s.y + 4.6, s.z + Math.sin(a) * 13, 12.5, 2.4, 1.6, a + Math.PI / 2, C.concrete); }
      solid.box(s.x, s.y + 4.6, s.z, 9, 3.2, 7, s.h + 0.4, col("#8f9093")); solid.box(s.x, s.y + 7.8, s.z, 10.5, 0.7, 8.5, s.h + 0.4, col("#77787b"));
      break;
    }
    case "palms": { // palms planted in a row along a stretch (they are added to the circuit's trees)
      const sd = side(), i0 = iOf(lm.from), len = ((((lm.to - lm.from) % 1) + 1) % 1) * n, step = Math.max(2, Math.round((lm.gap ?? 18) / T.ds));
      B.extraTrees ??= [];
      for (let k = 0; k < len; k += step) { const a = i0 + k, j = T.idx(a), p = B.P(a, sd * (lim(a, sd) + (lm.d ?? 12)));
        // (not on the outside of a bend, where the trackside cameras stand: a trunk would be in front of the lens)
        if (Math.abs(T.k[j]) > 0.003 && Math.sign(T.k[j]) !== sd) continue;
        if ((sd === T.pit.side && T.inPitSpan(j * T.ds)) || !B.clear(p[0], p[2], 2, -1, 1.2)) continue; B.extraTrees.push([p[0], p[2], "palm"]); B.keepOut.push([p[0], p[2], 1.5]); }
      break;
    }
    case "ponds": { // still water among lawns, with pavilions standing in it on stilts
      for (let k = 0; k < (lm.n ?? 3); k++) {
        const r = 30 + (k % 2) * 12, s = place({ ...lm, f: (lm.f ?? 0) + (k * 95) / T.L }, r * 2, r * 2); if (!s) continue; const P = frame(s);
        solid.cyl(s.x, s.y - 1.2, s.z, r, r, 1.5, 22, C.water, { cap: true });
        for (const e of [-1, 1]) { const p = P(e * r * 0.38, 0, e * r * 0.2); for (const [ex, ez] of [[-5, -3.5], [5, -3.5], [5, 3.5], [-5, 3.5]]) { const q = P(e * r * 0.38 + ex, 0, e * r * 0.2 + ez); solid.cyl(q[0], s.y, q[2], 0.3, 0.3, 2.4, 5, C.white); }
          build.box(p[0], s.y + 2.4, p[2], 12, 4.2, 9, s.h, C.glass, { uv: 19.2, uvy: 12.8, top: C.white, bottom: true }); solid.box(p[0], s.y + 6.6, p[2], 15, 0.35, 12, s.h, C.white); }
      }
      break;
    }
    case "marina": { // a marina that is not one: a hard standing painted like water, with yachts set on it, piers, and cabanas beside it
      const s = place(lm, 120, 64); if (!s) break; const P = frame(s);
      solid.box(s.x, s.y - 2.6, s.z, 116, 3, 60, s.h, [0.1, 0.5, 0.62]);
      for (let k = 0; k < 9; k++) { const p = P(-44 + (k % 5) * 22, 0.6, k < 5 ? -13 : 15); yacht(p[0], p[1] + 0.4, p[2], 15 + ((k * 7) % 11), s.h + Math.PI / 2); }
      for (const e of [-1, 0, 1]) { const p = P(e * 44, 0.45, 0); solid.box(p[0], p[1], p[2], 3, 0.25, 54, s.h, col("#c9b78c")); }
      for (let k = 0; k < 6; k++) { const p = P(-50 + k * 20, 0.4, 36); solid.cyl(p[0], p[1], p[2], 4.5, 4.5, 2.6, 8, C.white); cone(solid, [p[0], p[1] + 2.6, p[2]], 5.4, 3.4, [0.12, 0.62, 0.68], 8); }
      break;
    }
    case "beachclub": { // sand, a pool, sunshades
      const s = place(lm, 84, 44); if (!s) break; const P = frame(s);
      solid.box(s.x, s.y - 2.6, s.z, 80, 3, 40, s.h, col("#e6d3a3")); const p = P(-12, 0.42, 0); solid.box(p[0], p[1], p[2], 36, 0.08, 16, s.h, [0.12, 0.6, 0.8]);
      for (let k = 0; k < 8; k++) { const q = P(14 + (k % 4) * 8, 0.4, k < 4 ? -9 : 9); solid.cyl(q[0], q[1], q[2], 0.12, 0.12, 2.6, 5, C.white); cone(solid, [q[0], q[1] + 2.4, q[2]], 2.6, 0.9, k % 2 ? C.white : [0.9, 0.35, 0.3], 8); }
      const b = P(0, 0.4, -16); build.box(b[0], b[1], b[2], 40, 5, 6, s.h, C.white, { uv: 19.2, uvy: 12.8, top: C.steel });
      break;
    }
    case "stadiumroof": { // over a stadium's bowl: a white roof round its rim, hung from four masts
      const R = lm.r ?? 150, H = (lm.h ?? 45) + 5, cx = B.bb.cx, cz = B.bb.cz, y = B.ground(cx, cz), segs = 28;
      for (let k = 0; k < segs; k++) { const a0 = (k / segs) * TAU, a1 = ((k + 1) / segs) * TAU, Pq = (r, a, h) => [cx + Math.cos(a) * r, y + h, cz + Math.sin(a) * r], mx = cx + Math.cos((a0 + a1) / 2) * R * 0.9, mz = cz + Math.sin((a0 + a1) / 2) * R * 0.9;
        if (!B.free(mx, mz, R * 0.2, undefined, 0, 2)) continue;
        solid.quad(Pq(R * 0.74, a0, H + 5), Pq(R * 0.74, a1, H + 5), Pq(R * 1.04, a1, H), Pq(R * 1.04, a0, H), C.white); solid.quad(Pq(R * 0.74, a1, H + 4.6), Pq(R * 0.74, a0, H + 4.6), Pq(R * 1.04, a0, H - 0.4), Pq(R * 1.04, a1, H - 0.4), C.steel); }
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4, px = cx + Math.cos(a) * R * 1.12, pz = cz + Math.sin(a) * R * 1.12; if (!B.free(px, pz, 4, undefined, 0, 2)) continue; const base = [px, B.ground(px, pz), pz], top = [px, y + H + 52, pz];
        metal.beam(base, top, 2.4, C.white); for (const da of [-0.5, 0.5]) metal.beam(top, [cx + Math.cos(a + da) * R * 0.76, y + H + 5, cz + Math.sin(a + da) * R * 0.76], 0.5, C.white); glow.box(px, top[1], pz, 1.4, 2, 1.4, 0, [4, 0.5, 0.4]); }
      break;
    }
    case "bigbridge": { // a long steel bridge over the water in the distance: piers, a deck, and the humps of its trusses
      const len = lm.len ?? 640, s = place(lm, 40, 40, { water: true }); if (!s) break; const P = frame(s), c = col("#6f8a80"), H = 38, spans = 6, sp = len / spans;
      for (let k = 0; k <= spans; k++) { const p = P((k - spans / 2) * sp, 0, 0); solid.box(p[0], B.waterY > -1e8 ? Math.min(s.y, B.waterY) - 2 : s.y - 2, p[2], 7, H + 4 + Math.max(0, s.y - B.waterY), 12, s.h, C.concrete); }
      const m = P(0, H, 0); solid.box(m[0], m[1], m[2], len + 60, 2.2, 15, s.h, c);
      for (const e of [-7, 7]) for (let k = 0; k < spans; k++) { const big = k === 2 || k === 3 ? 1 : 0.35, pts = [0, 0.25, 0.5, 0.75, 1].map((t) => P((k - spans / 2 + t) * sp, H + 2 + Math.sin(t * Math.PI) * 46 * big, e)), base = [0, 0.25, 0.5, 0.75, 1].map((t) => P((k - spans / 2 + t) * sp, H + 2, e));
        for (let q = 0; q < 4; q++) { metal.beam(pts[q], pts[q + 1], 1.6, c); metal.beam(base[q], pts[q + 1], 0.9, c); if (q) metal.beam(base[q], pts[q], 0.9, c); } }
      break;
    }
    case "pavilion": { // a faceted building that narrows as it rises
      const R = lm.r ?? 34, H = lm.h ?? 30, s = place(lm, R * 2, R * 2, { water: lm.water }); if (!s) break; const c = tint(lm.color, C.gold);
      solid.cyl(s.x, s.y - 2, s.z, R * 1.05, R * 1.05, 5, 8, C.white, { cap: true }); solid.cyl(s.x, s.y + 3, s.z, R, R * 0.62, H, 8, c, { cap: true, top: mix(c, [1, 1, 1], 0.35) }); solid.cyl(s.x, s.y + 3 + H, s.z, R * 0.4, R * 0.3, H * 0.22, 8, C.glass, { cap: true });
      break;
    }
    case "flag": { // a very tall flagpole and its flag (bands: the flag's fields, each [u0, u1, v0, v1, colour] as fractions of it)
      const s = place(lm, 8, 8); if (!s) break; const P = frame(s), H = lm.h ?? 46, fw = H * 0.5, fh = H * 0.3;
      metal.cyl(s.x, s.y - 1, s.z, 0.7, 0.35, H + 1, 8, C.white); solid.cyl(s.x, s.y - 1, s.z, 3, 3, 1.4, 10, C.concrete, { cap: true });
      for (const [u0, u1, v0, v1, cc] of lm.bands ?? [[0, 1, 0, 1, "#b3121d"]]) { const c = col(cc), a = P(0.6 + u0 * fw, H - fh + v0 * fh, 0), b = P(0.6 + u1 * fw, H - fh + v0 * fh, 0), d = P(0.6 + u1 * fw, H - fh + v1 * fh, 0), e = P(0.6 + u0 * fw, H - fh + v1 * fh, 0); solid.quad(a, b, d, e, c); solid.quad(b, a, e, d, c); }
      break;
    }
    case "obstower": { // an observation tower: a slender lift shaft with a deck on top, and a veil of red tubes sweeping down one side to the ground
      const s = place(lm, 30, 22); if (!s) break; const P = frame(s), H = lm.h ?? 77, c = tint(lm.color, C.red);
      build.box(s.x, s.y - 2, s.z, 5, H + 2, 5, s.h, C.glass, { uv: 19.2, uvy: 25.6, top: C.white });
      for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = P(ex * 4, 0, ez * 4), b = P(ex * 4, H, ez * 4); metal.beam(a, b, 0.45, C.white); for (let k = 0; k < 8; k++) metal.beam(P(ex * 4, (k / 8) * H, ez * 4), P(-ez * 4, ((k + 1) / 8) * H, ex * 4), 0.22, C.white); }
      const dk = P(0, H, 0); solid.cyl(dk[0], dk[1], dk[2], 9, 10.5, 1.2, 16, C.white, { cap: true }); solid.cyl(dk[0], dk[1] + 4.2, dk[2], 11, 9, 0.6, 16, c, { cap: true });
      for (let t = -3; t <= 3; t++) { let a = P(t * 1.1, H + 4.6, 5.5); for (let k = 1; k <= 9; k++) { const u = k / 9, b = P(t * (1.1 + u * 1.9), (H + 4.6) * (1 - u) ** 1.7, 5.5 + 20 * Math.pow(u, 2.4)); metal.beam(a, b, 0.5, c); a = b; } }
      glow.box(dk[0], dk[1] + 5.4, dk[2], 1, 1.6, 1, 0, [4, 0.4, 0.3]);
      break;
    }
    case "glowtower": { // a hotel tower outlined in coloured light
      const s = place(lm, 44, 26); if (!s) break; const H = lm.h ?? 110, c = lm.color ?? [3.4, 0.5, 1.9], P = frame(s);
      build.box(s.x, s.y - 3, s.z, 40, H + 3, 22, s.h, [0.32, 0.3, 0.4], { uv: 19.2, uvy: 25.6, top: C.dark });
      for (const e of [-20.3, 20.3]) { const p = P(e, H / 2, 0); glow.box(p[0], s.y + 2, p[2], 0.7, H - 2, 22.6, s.h, c); } glow.box(s.x, s.y + H, s.z, 41, 1.6, 23, s.h, c);
      break;
    }
    case "houses": { // a hillside of small houses packed together, in many colours
      const s0 = K.spot(lm), R = lm.r ?? 120, tints = ["#d98c5f", "#e6d3a3", "#c96a4a", "#8fb3c9", "#e8e2d2", "#b8a078", "#d9b44a"].map((h) => col(h));
      for (let k = 0, tries = 0; k < (lm.n ?? 40) && tries < 400; tries++) {
        const a = rand() * TAU, r = Math.sqrt(rand()) * R, x = s0.x + Math.cos(a) * r, z = s0.z + Math.sin(a) * r, w = 5 + rand() * 4, d = 5 + rand() * 3, h = 3 + Math.floor(rand() * 3) * 2.8;
        if (!B.clear(x, z, 5, -1, 3)) continue;
        solid.box(x, B.ground(x, z) - 2, z, w, h + 2, d, rand() * 0.6, tints[k % tints.length], { top: col("#b9aa94") }); B.keepOut.push([x, z, 3.6]); k++;
      }
      break;
    }
    case "monument": { // an abstract sculpture: two ribbons of steel rising in an S from a plinth
      const s = place(lm, 16, 16); if (!s) break; const P = frame(s), H = lm.h ?? 13;
      solid.box(s.x, s.y - 1, s.z, 9, 1.8, 5, s.h, C.concrete);
      for (const e of [-1, 1]) { let a = P(e * 2.6, 0.8, 0); for (let k = 1; k <= 10; k++) { const u = k / 10, b = P(e * 2.6 * Math.cos(u * 3.6), 0.8 + u * H, Math.sin(u * 3.6) * 2.2 * e); metal.beam(a, b, 0.75 - u * 0.4, k % 2 ? tint(lm.color, col("#d9b44a")) : col("#1d8f4e")); a = b; } }
      break;
    }
    case "turbines": { // wind turbines standing in the sea
      for (let k = 0; k < (lm.n ?? 6); k++) {
        const s = place({ ...lm, f: (lm.f ?? 0) + (k * 150) / T.L, d: (lm.d ?? 1000) + (k % 2) * 160 }, 14, 14, { water: true }); if (!s) continue; const H = 92, P = frame(s);
        solid.cyl(s.x, s.y - 3, s.z, 2.4, 1.3, H + 3, 8, C.white); const hub = P(0, H, -2.4), a0 = rand() * TAU;
        for (let q = 0; q < 3; q++) { const a = a0 + (q / 3) * TAU; metal.beam(hub, P(Math.cos(a) * 44, H + Math.sin(a) * 44, -2.4), 1.5, C.white); }
      }
      break;
    }
    case "massif": { // a mountain of its own on the horizon: a wall of rock with a saw-toothed crest
      const s0 = K.spot({ ...lm, d: 0 }), sd = s0.sd ?? 1, dir = s0.h + (Math.PI / 2) * sd, far = lm.far ?? 4300, arc = lm.arc ?? 0.7, H = lm.h ?? 900, seg = 44, p = [], cc = [], ix = [];
      const base = mix(tint(lm.color, col("#8a8478")), [0.55, 0.62, 0.74], 0.5), top = mix(tint(lm.color, col("#a39a8a")), [0.6, 0.66, 0.78], 0.35), y0 = B.bb.y0 - 60;
      for (let k = 0; k <= seg; k++) { const u = k / seg, a = dir + (u - 0.5) * arc, env = Math.sin(u * Math.PI) ** 0.6, jag = 1 - (lm.jag ?? 1) * 0.42 * Math.abs(Math.sin(k * 1.9) * Math.cos(k * 0.77)), x = B.bb.cx + Math.cos(a) * far, z = B.bb.cz + Math.sin(a) * far;
        p.push(x, y0, z, x, y0 + H * env * jag, z); cc.push(...base, ...top); if (k < seg) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3)); g.setIndex(ix);
      const m = new THREE.Mesh(g, (B.mat.massif ??= new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }))); m.frustumCulled = false; B.group.add(m);
      break;
    }
    case "ringtower": { // a round tower ringed with bands of light, wider at the top
      const s = place(lm, 22, 22); if (!s) break; const H = lm.h ?? 50;
      solid.cyl(s.x, s.y - 2, s.z, 6.5, 5.5, H * 0.82 + 2, 18, C.white); solid.cyl(s.x, s.y + H * 0.82, s.z, 6, 11, H * 0.1, 18, C.white); solid.cyl(s.x, s.y + H * 0.92, s.z, 11, 10, H * 0.08, 18, C.glass, { cap: true, top: C.white });
      for (const t of [0.25, 0.45, 0.65]) glow.box(s.x, s.y + H * t, s.z, 9.6, 0.7, 9.6, 0.4, lm.glow ?? [2.6, 1.9, 0.9]); glow.box(s.x, s.y + H * 0.905, s.z, 19, 0.6, 19, 0.4, lm.glow ?? [2.6, 1.9, 0.9]);
      break;
    }
  }
  void Geo; void n;
}
