// What stands around the circuit: grandstands and their crowds, advertising boards and bridges, marshal
// posts and light panels, floodlight masts, trees, the buildings of the street circuits, and each place's
// landmarks. Everything is original and generic: the shapes say "this kind of place", brands are invented.
import * as THREE from "three";
import { Geo, col, mix, textAtlas } from "./geo.js";
import { clamp, smooth } from "./trackview.js";
import { TEAMS } from "../data/teams.js";
import { ads, crowd as crowds } from "kimi/game";
import { CORNERS } from "../data/corners.js";
import { extraLandmark } from "./landmarks.js";

const CITY = {
  monaco: { h: [16, 52], step: 9, gap: 4, tints: ["#e8d9b8", "#e6c3a0", "#d9b08c", "#f0e6d2", "#d8a48f"], rows: 3, roof: "#b5553a" },
  baku: { h: [10, 30], step: 11, gap: 5, tints: ["#d9c7a0", "#c9b48a", "#e0d2b4", "#b8a078"], rows: 2, roof: "#8a7a62" },
  singapore: { h: [24, 120], step: 14, gap: 8, tints: ["#9fb6c9", "#b8c6d2", "#7f99b0", "#d0d6dc"], rows: 2, roof: "#70777f" },
  lasvegas: { h: [26, 130], step: 15, gap: 9, tints: ["#3a3f52", "#56506a", "#2c3444", "#6a5a48"], rows: 2, roof: "#33363c", neon: true },
  jeddah: { h: [8, 26], step: 26, gap: 14, tints: ["#e6dcc6", "#d6c8a8", "#f0ebe0"], rows: 1, roof: "#b8ae98", side: -1 },
  miami: { h: [5, 12], step: 34, gap: 16, tints: ["#e8e8e8", "#cfe3e6", "#f1e3d0"], rows: 1, roof: "#9aa0a6" },
  madrid: { h: [9, 22], step: 22, gap: 10, tints: ["#c9ccd0", "#b0b6bd", "#d9d4c8"], rows: 1, roof: "#7f858c" },
  melbourne: { h: [5, 9], step: 60, gap: 22, tints: ["#e8e8e8", "#d8d2c4"], rows: 1, roof: "#8f959c" },
  montreal: { h: [5, 9], step: 70, gap: 18, tints: ["#e8e8e8", "#d8d2c4"], rows: 1, roof: "#8f959c" },
};

/** Before the ribbon is built: where the stands go (fences run in front of them), and extra hills. */
export function plan(B) {
  const T = B.T, n = T.n, pit = T.pit;
  // corners: peaks of curvature, a few hundred metres apart
  const corners = [];
  for (let i = 0; i < n; i++) {
    const k = Math.abs(T.k[i]);
    if (k < 0.011) continue;
    let peak = true;
    for (let j = -40; j <= 40 && peak; j++) if (Math.abs(T.k[T.idx(i + j)]) > k) peak = false;
    if (peak) corners.push({ i, dir: Math.sign(T.k[i]) });
  }
  B.corners = corners;
  // braking zones: where the reference speed falls a long way in a short distance
  B.braking = [];
  if (T.vref?.[0]) for (let i = 0; i < n; i++) { const a = T.vref[i], b = T.vref[T.idx(i + 44)]; if (a - b > 28 && T.vref[T.idx(i - 1)] - T.vref[T.idx(i + 43)] <= 28) B.braking.push(T.idx(i + 6)); }
  // stands: the main one opposite the pits, then the outside of the biggest stops
  const stands = (B.stands = []);
  const sideMain = -pit.side;
  for (let s = -300; s < 130; s += 26) stands.push({ i: B.si(s), sd: sideMain, len: 25, rows: 3, roof: true, main: true });
  const picks = corners.filter((c) => { const g = T.gap(0, c.i * T.ds); return Math.abs(g) > 420; }).sort((a, b) => Math.abs(T.k[b.i]) - Math.abs(T.k[a.i])).slice(0, T.street ? 4 : 7);
  for (const c of picks) for (let m = -4; m <= 1; m++) stands.push({ i: T.idx(c.i + Math.round((m * 24) / T.ds)), sd: -c.dir, len: 23, rows: 2, roof: false });
  const fenced = new Uint8Array(n * 2);
  for (const st of stands) for (let j = -8; j <= 8; j++) fenced[T.idx(Math.round(st.i) + j) * 2 + (st.sd > 0 ? 1 : 0)] = 1;
  B.fenced = (i, sd) => fenced[i * 2 + (sd > 0 ? 1 : 0)] === 1;
  // a hillside (the town above a harbour circuit)
  B.hillsExtra = [];
  for (const lm of B.c.landmarks) if (lm.hill) { const i = Math.round((lm.f ?? 0) * n), p = B.P(i, (lm.side ?? 1) * ((lm.d ?? 100) + 260)); B.hillsExtra.push([p[0], p[2], 520, lm.hill]); }
}

/** A matrix that puts local +x along the track at sample i and local +z away from the track on side sd. */
function frame(B, i, sd, d, dy = 0, useGround = false) {
  const p = B.P(i, sd * d), h = B.hAt(i) + (sd < 0 ? Math.PI : 0), c = Math.cos(h), s = Math.sin(h);
  const y = useGround ? B.ground(p[0], p[2]) : p[1];
  return new THREE.Matrix4().set(c, 0, -s, p[0], 0, 1, 0, y + dy, s, 0, c, p[2], 0, 0, 0, 1);
}
const lim = (B, i, sd) => { const T = B.T, k = T.idx(Math.round(i)); return sd > 0 ? T.limR[k] : T.limL[k]; };

export function buildScenery(B) {
  const T = B.T, n = T.n, th = B.theme, M = B.mat, rand = B.rand, pit = T.pit;
  const solid = new Geo(), crowd = new Geo(), boards = new Geo(), metal = new Geo(), build = new Geo(), glow = new Geo(), fence = new Geo();
  // adverts: 20 board strips and 8 billboards, shared out by the ads engine (the house brands, unless the
  // operator's manifest gives advertisers a share); both canvases are redrawn when the adverts change
  const adTex = (a) => { const t = new THREE.CanvasTexture(a.canvas); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; a.onRedraw = () => { t.needsUpdate = true; }; return t; };
  // the rows are divided between the kinds of place an advertiser can choose: boards beside the track (on the walls,
  // at a street circuit), the fronts of the grandstand roofs, the bridges over the straights; billboards and buildings
  const edge = T.street ? "wall" : "board";
  const atlas = (B.adAtlas = ads.atlas(20, { w: 512, rh: 64, group: "boards", parts: [[edge, 12], ["stand", 4], ["bridge", 4]] })), bills = (B.billAtlas = ads.atlas(8, { w: 512, rh: 256, group: "billboards", parts: [["billboard", 5], ["building", 3]] }));
  const boardTex = adTex(atlas), billTex = adTex(bills), bill = new Geo(), dist = new Geo(), flagSpots = [];
  const mBoard = (B.mat.ads = B.sky.lit(new THREE.MeshStandardMaterial({ map: boardTex, emissiveMap: boardTex, emissive: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }), 0.55, 0));
  const mBill = (B.mat.bills = B.sky.lit(new THREE.MeshStandardMaterial({ map: billTex, emissiveMap: billTex, emissive: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }), 0.7, 0));
  const distAtlas = (B.brandAtlas = textAtlas(["150", "100", "50"].map((t) => ({ text: t, bg: "#f2f2f2", fg: "#101010" })), { w: 128, rh: 64 }));
  B.adSlots = [];
  // directions on the ground, from the track itself: from a point beside it towards it, and back along it (towards the cars arriving)
  const unit = (a, b) => { const x = a[0] - b[0], z = a[2] - b[2], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const toTrack = (i, sd) => unit(B.P(i, 0), B.P(i, sd * 10)), back = (i) => unit(B.P(i - 3, 0), B.P(i, 0));
  const slot = (p, nx, nz, w, h, a, row) => B.adSlots.push({ x: p[0], y: p[1], z: p[2], nx, ny: 0, nz, w, h, placement: a.placement(row), get creative() { return a.creatives[row % a.rows]; } });
  /** A billboard w wide facing (nx, nz), its lower edge `posts` above p; it stands on two posts when posts > 0. */
  const billboard = (p, nx, nz, w, posts = 0) => {
    const h = w / 2, row = bills.next(posts ? "billboard" : "building"), [v0, v1] = bills.row(row), rx = -nz, rz = nx, y0 = p[1] + posts;
    const A = [p[0] - rx * w / 2, y0, p[2] - rz * w / 2], Bq = [p[0] + rx * w / 2, y0, p[2] + rz * w / 2], up = (q) => [q[0], q[1] + h, q[2]];
    bill.quad(Bq, A, up(A), up(Bq), [1, 1, 1], [0, v0, 1, v1]);
    if (posts) { for (const e of [-0.36, 0.36]) metal.cyl(p[0] + rx * w * e - nx * 0.25, p[1] - 1, p[2] + rz * w * e - nz * 0.25, 0.16, 0.16, posts + h + 1, 6, dark); solid.box(p[0] - nx * 0.14, y0 - 0.15, p[2] - nz * 0.14, w + 0.3, h + 0.3, 0.16, Math.atan2(rz, rx), dark); }
    slot([p[0], y0 + h / 2, p[2]], nx, nz, w, h, bills, row);
  };
  const inPit = (i, sd) => sd === pit.side && T.inPitSpan(T.idx(Math.round(i)) * T.ds);
  const openSide = (i) => { const f = T.idx(Math.round(i)) / n; for (const [f0, f1, o] of B.c.tunnels ?? []) if (f >= f0 - 0.012 && f <= f1 + 0.012) return o?.open ?? 0; return 0; };
  // in a tunnel, on the bridge or in the cutting below it: nothing of the usual trackside furniture
  const special = (i, pad = 12) => { const k = T.idx(Math.round(i)); return T.tun[k] === 1 || T.tun[T.idx(k + 6)] === 1 || T.tun[T.idx(k - 6)] === 1 || B.crossGap(k, "over") < B.spanOver + pad || B.crossGap(k, "under") < B.spanUnder + pad; };
  const grey = col("#8d9299"), concrete = col("#b9bcc0"), dark = col("#2a2c30"), white = col("#eceef0");

  // ---- each place's own landmarks, before anything else is built: they stand where they belong, and the grandstands
  // and the rows of ordinary buildings fit round them (the skylines, which only fill the background, come last)
  B.placed = []; B.left = []; // where each landmark went, and the ones there was no room for (for the tools and the tests)
  landmarks(B, { solid, build, metal, glow, crowd }, false);

  // ---- grandstands
  const standGeo = (len, rows, roof, tint) => {
    const s = new Geo(), c = new Geo(), depth = 6 + rows * 4.5, h0 = 2.4, h1 = h0 + rows * 3.6;
    s.box(0, 0, 0.3, len, h0, 0.5, 0, concrete);                                  // the front wall
    s.box(0, 0, depth, len, h1 + (roof ? 3.6 : 1), 0.5, 0, mix(concrete, tint, 0.35)); // the back
    for (const e of [-1, 1]) s.quad([e * len / 2, 0, 0.3], [e * len / 2, 0, depth], [e * len / 2, h1, depth], [e * len / 2, h0, 0.3], concrete); // the ends
    s.quad([len / 2, 0, 0.3], [-len / 2, 0, 0.3], [-len / 2, h0, 0.3], [len / 2, h0, 0.3], concrete);
    // one person about half a metre wide; each stand starts at its own place in the crowd's picture, drawn afresh
    // every session, so no two stands hold the same people and no two visits look alike
    const u0 = Math.floor(Math.random() * 64) / 64, v0 = Math.floor(Math.random() * 16) / 16;
    c.quad([len / 2, h0, 0.55], [-len / 2, h0, 0.55], [-len / 2, h1, depth - 0.3], [len / 2, h1, depth - 0.3], [1, 1, 1], [u0, v0, u0 + len / 32, v0 + rows * 0.34]);
    if (roof) { s.quad([-len / 2, h1 + 3.6, depth], [len / 2, h1 + 3.6, depth], [len / 2, h1 + 5.2, 1.5], [-len / 2, h1 + 5.2, 1.5], white); s.quad([len / 2, h1 + 3.4, depth], [-len / 2, h1 + 3.4, depth], [-len / 2, h1 + 5.0, 1.5], [len / 2, h1 + 5.0, 1.5], grey);
      for (const e of [-len / 2 + 0.4, len / 2 - 0.4]) s.beam([e, h1, depth - 0.4], [e, h1 + 3.5, depth - 0.4], 0.35, grey); }
    return [s, c, depth];
  };
  for (const st of B.stands) {
    const L = lim(B, st.i, st.sd), d = L + 4.5, [s, c, depth] = standGeo(st.len, st.rows, st.roof, col(["#0b3d91", "#b3121d", "#f2f2f2"][(Math.round(st.i) >> 3) % 3]));
    const p = B.P(st.i, st.sd * (d + depth / 2));
    if (inPit(st.i, st.sd) || special(st.i, 40) || !B.clearBox(p[0], p[2], st.len, depth, B.hAt(st.i), 0.8)) continue;
    const m = frame(B, st.i, st.sd, d);
    solid.add(s, m); crowd.add(c, m);
    const at = (lx, y, lz) => { const v = new THREE.Vector3(lx, y, lz).applyMatrix4(m); return [v.x, v.y, v.z]; };
    // an advert along the front of the roof, and flags held up in the crowd
    if (st.roof) { const y = 2.4 + st.rows * 3.6 + 4.1, row = atlas.next("stand"), [v0, v1] = atlas.row(row); boards.quad(at(st.len / 2, y, 1.4), at(-st.len / 2, y, 1.4), at(-st.len / 2, y + 1.2, 1.4), at(st.len / 2, y + 1.2, 1.4), [1, 1, 1], [0, v0, 2, v1]); { const nn = toTrack(st.i, st.sd), cc = at(0, y + 0.6, 1.4); slot(cc, nn[0], nn[1], st.len, 1.2, atlas, row); } }
    // (who brought a flag, and where they sit, changes from session to session)
    for (let k = Math.floor(Math.random() * (st.main ? 5 : 4)); k > 0; k--) { const t = 0.12 + Math.random() * 0.75, f = at((Math.random() - 0.5) * (st.len - 3), 2.4 + t * st.rows * 3.6, 0.55 + t * (depth - 0.85)); flagSpots.push([f[0], f[1], f[2], Math.random() * 6.283]); }
    B.keepOut.push([p[0], p[2], Math.max(st.len, depth) * 0.62]);
    if (st.main && Math.abs(T.gap(0, T.idx(Math.round(st.i)) * T.ds)) < 14) B.tv.push({ x: p[0], y: p[1] + 16, z: p[2], i: Math.round(st.i), reach: 520, main: true });
  }

  // ---- advertising: boards on the barriers, bridges over the straights, distance boards
  const boardOn = (i, sd, len, row, y0, y1, d, geo = boards, from = atlas) => {
    const j = i + len / T.ds, a = B.P(j, sd * d, y0), b = B.P(i, sd * d, y0), [v0, v1] = from.row(row);
    const up = (p) => [p[0], p[1] + (y1 - y0), p[2]];
    if (sd > 0) geo.quad(a, b, up(b), up(a), [1, 1, 1], [0, v0, 1, v1]); else geo.quad(b, a, up(a), up(b), [1, 1, 1], [0, v0, 1, v1]);
    if (from === atlas) { const n = toTrack(i + len / T.ds / 2, sd); slot([(a[0] + b[0]) / 2, a[1] + (y1 - y0) / 2, (a[2] + b[2]) / 2], n[0], n[1], len, y1 - y0, atlas, row); }
  };
  for (let i = 0, k = 0; i < n; i += 14, k++) for (const sd of [-1, 1]) {
    if (inPit(i, sd) || rand() < 0.3) continue;
    const L = lim(B, i, sd), row = atlas.next(edge);
    if (T.street) boardOn(i, sd, 7.5, row, 0.12, 1.0, L - 0.03);
    else { boardOn(i, sd, 9, row, 1.0, 2.1, L + 1.4); for (const e of [0.2, 8.8]) { const p = B.P(i + e / T.ds, sd * (L + 1.5)); metal.cyl(p[0], p[1], p[2], 0.06, 0.06, 2.1, 5, dark); } }
  }
  const bridges = [];
  for (let i = 0, last = -999; i < n; i++) { if (T.straight[i] && i - last > 420 / T.ds && Math.abs(T.gap(0, i * T.ds)) > 180 && !T.inPitSpan(i * T.ds) && !special(i, 60) && T.straight[T.idx(i + 30)] && T.straight[T.idx(i - 30)]) { bridges.push(i); last = i; } }
  for (const i of bridges.slice(0, 5)) {
    const wl = T.limL[i] + 1.2, wr = T.limR[i] + 1.2, a = B.P(i, -wl), b = B.P(i, wr), H = 7.4, row = atlas.next("bridge"), [v0, v1] = atlas.row(row);
    metal.cyl(a[0], a[1], a[2], 0.3, 0.3, H + 2, 8, dark); metal.cyl(b[0], b[1], b[2], 0.3, 0.3, H + 2, 8, dark);
    const y = Math.max(a[1], b[1]) + H, A = [a[0], y, a[2]], Bq = [b[0], y, b[2]], up = (p) => [p[0], p[1] + 2, p[2]];
    boards.quad(A, Bq, up(Bq), up(A), [1, 1, 1], [0, v0, Math.round((wl + wr) / 16), v1]);
    metal.beam([a[0], y - 0.1, a[2]], [b[0], y - 0.1, b[2]], 0.3, dark); metal.beam([a[0], y + 2.1, a[2]], [b[0], y + 2.1, b[2]], 0.3, dark);
    { const n = back(i); slot([(a[0] + b[0]) / 2, y + 1, (a[2] + b[2]) / 2], n[0], n[1], wl + wr, 2, atlas, row); }
  }
  // billboards on posts, turned to face the cars as they arrive: at the big stops and along the straights
  const billAt = (i, sd) => {
    const p = B.P(i, sd * (lim(B, i, sd) + 9)), f = back(i), s = toTrack(i, sd), n = unit([f[0] + s[0] * 0.6, 0, f[1] + s[1] * 0.6], [0, 0, 0]);
    if (inPit(i, sd) || !B.clear(p[0], p[2], 6, Math.round(i), 1)) return;
    p[1] = B.ground(p[0], p[2]); billboard(p, n[0], n[1], 12, 3.2); B.keepOut.push([p[0], p[2], 6]);
  };
  for (const bi of B.braking.slice(0, 8)) billAt(T.idx(bi + Math.round(60 / T.ds)), T.k[T.idx(bi + 40)] > 0 ? -1 : 1);
  for (const i of bridges.slice(0, 5)) billAt(T.idx(i + Math.round(140 / T.ds)), -pit.side);
  // and one on race control, over the pit lane
  if (B.raceControl) { const [x, y, z, i, depth] = B.raceControl, n = toTrack(i, pit.side), o = depth / 2 + 0.3; billboard([x + n[0] * o, y + 8.5, z + n[1] * o], n[0], n[1], 12); }
  for (const bi of B.braking) [150, 100, 50].forEach((m, k) => {
    const i = T.idx(bi - Math.round(m / T.ds)), sd = T.k[T.idx(bi + 40)] > 0 ? -1 : 1, L = lim(B, i, sd);
    if (inPit(i, sd)) return;
    boardOn(i, sd, 1.6, k, 1.2, 2.2, L - 0.4 - (T.street ? 0 : 1.2), dist, distAtlas);
  });

  // ---- marshal posts with a light panel, every few hundred metres
  B.panels = [];
  const panelG = new THREE.BoxGeometry(0.2, 1.1, 1.5);
  for (let i = Math.round(150 / T.ds); i < n; i += Math.round(330 / T.ds)) {
    const sd = T.k[T.idx(i + 30)] > 0 ? 1 : -1; // on the inside of what comes next: in the driver's eye line
    if (inPit(i, sd) || special(i)) continue;
    const L = lim(B, i, sd), p = B.P(i, sd * (L + 1.2)), h = B.hAt(i);
    if (!B.free(p[0], p[2], 1.6, undefined, 0, -0.9)) continue; // not where another part of the track runs
    solid.box(p[0], p[1], p[2], 2.6, 2.6, 2.2, h, col("#e86a1c"), { top: white });
    metal.cyl(p[0], p[1], p[2], 0.08, 0.08, 4.6, 5, dark);
    const mat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    const pm = new THREE.Mesh(panelG, mat); pm.position.set(p[0] - Math.sin(h) * sd * -1.2, p[1] + 3.9, p[2] + Math.cos(h) * sd * -1.2); pm.rotation.y = -h; B.group.add(pm);
    B.panels.push({ s: i * T.ds, mat });
  }
  B.dynamic.push({ update(dt, S, t) {
    for (const p of B.panels) { const y = S && S.yellowAt(p.s); const on = y && Math.floor(t * 3) % 2 === 0; if (y) p.mat.color.setRGB(on ? 5 : 0.3, on ? 4 : 0.25, 0); else if (S && S.state === "green" && S.t < 12) p.mat.color.setRGB(0, 3, 0.3); else p.mat.color.setRGB(0.02, 0.02, 0.02); }
  } });

  // ---- floodlights for the races after dark
  if (B.night) {
    const poles = [];
    for (let i = 0; i < n; i += Math.round(55 / T.ds)) for (const sd of [-1, 1]) {
      if ((inPit(i, sd) && T.inPitSpan(i * T.ds, 30)) || special(i)) continue;
      const p = B.P(i, sd * (lim(B, i, sd) + 2.2));
      if (!B.free(p[0], p[2], 0.4, undefined, 0, 0)) continue;
      poles.push([p, B.hAt(i), sd]);
    }
    const pg = new THREE.CylinderGeometry(0.16, 0.24, 15, 6); pg.translate(0, 7.5, 0);
    const hg = new THREE.BoxGeometry(2.2, 0.5, 1.2); hg.translate(0, 15, 0);
    const pm = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, metalness: 0.5 }), poles.length);
    const hm = new THREE.InstancedMesh(hg, M.lamp, poles.length), o = new THREE.Object3D();
    poles.forEach(([p, h, sd], k) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, -h + Math.PI / 2, sd * 0.25); o.updateMatrix(); pm.setMatrixAt(k, o.matrix); hm.setMatrixAt(k, o.matrix); });
    B.group.add(pm, hm);
  }

  // ---- the buildings of the street circuits (rows behind the fences), and a paddock behind the pits
  const city = CITY[T.id];
  B.roof = city ? city.h[1] : 0; // (the helicopter's camera flies above the buildings beside the track)
  const tower = (x, y, z, w, d, h, yaw, tint, roof, neon, face) => {
    build.box(x, y - 3, z, w, h + 3, d, yaw, tint, { uv: 19.2, uvy: 25.6, top: roof });
    // some of the buildings that face the track carry a billboard
    if (face && h > 13 && rand() < 0.3) billboard([x + face[0] * (d / 2 + 0.25), y + Math.min(h * 0.5, 15), z + face[1] * (d / 2 + 0.25)], face[0], face[1], Math.min(w * 0.85, 16));
    if (neon && h > 40) { const nc = [[4, 0.3, 2.2], [0.3, 3, 4], [4, 2.4, 0.2], [2.6, 0.4, 4]][Math.floor(rand() * 4)]; glow.box(x, y + h * (0.5 + rand() * 0.4), z, w + 0.5, 1.6, d + 0.5, yaw, nc); glow.box(x, y + h + 0.2, z, w * 0.6, 3, 1, yaw, nc); }
  };
  if (city) {
    for (let row = 0; row < city.rows; row++) for (let i = Math.floor(rand() * 6); i < n; i += Math.round((city.step + rand() * city.step * 0.5) / T.ds) + 1) for (const sd of [-1, 1]) {
      if ((city.side && sd !== city.side) || inPit(i, sd) || rand() < 0.12) continue;
      const w = city.step * (0.8 + rand() * 0.5), d = 12 + rand() * 12, h = city.h[0] + (city.h[1] - city.h[0]) * Math.pow(rand(), 1.8 - row * 0.5) * (1 + row * 0.5);
      const off = lim(B, i, sd) + city.gap + d / 2 + row * (26 + rand() * 10), p = B.P(i, sd * off);
      if (special(i, 30) || openSide(i) === sd || !B.clearBox(p[0], p[2], w, d, B.hAt(i), 2)) continue; // (nothing stands before a tunnel's open side)
      const y = B.ground(p[0], p[2]);
      tower(p[0], y, p[2], w, d, h, B.hAt(i), col(city.tints[Math.floor(rand() * city.tints.length)]), col(city.roof), city.neon, row === 0 ? toTrack(i, sd) : null);
      B.keepOut.push([p[0], p[2], Math.hypot(w, d) / 2 - 1]);
    }
  }
  for (let k = 0; k < 16; k++) { // trucks and hospitality behind the garages
    const s = pit.boxes[0] + (k / 16) * T.gap(pit.boxes[0], pit.boxes[10]), i = B.si(s), p = B.P(i, pit.side * (pit.garageD + 22 + (k % 2) * 13));
    if (!B.clear(p[0], p[2], 8, Math.round(i), 0)) continue;
    const y = B.ground(p[0], p[2]);
    if (k % 2) solid.box(p[0], y, p[2], 15, 3.9, 2.6, B.hAt(i) + Math.PI / 2, white, { top: grey }); else build.box(p[0], y, p[2], 12, 7, 9, B.hAt(i), [0.85, 0.88, 0.9], { uv: 19.2, uvy: 12.8, top: grey });
    B.keepOut.push([p[0], p[2], 9]);
  }

  landmarks(B, { solid, build, metal, glow, crowd }, true);

  // ---- trackside cameras: outside each corner and along the long straights
  // (every camera stands on the track's side of the wall and the fence, above the cars, so that nothing is ever
  // between it and them; view/cameras.js also checks the line of sight before it cuts to one)
  for (const c of B.corners) { const sd = -c.dir, i = T.idx(c.i + Math.round(30 / T.ds)), inside = T.tun[i] === 1, p = B.P(i, sd * (lim(B, i, sd) - 0.45)); B.tv.push({ x: p[0], y: p[1] + (inside ? 2.8 : 3.4), z: p[2], i: c.i, reach: 260 }); }
  for (const [f0, f1] of B.c.tunnels ?? []) for (const f of [f0 + (f1 - f0) * 0.3, f0 + (f1 - f0) * 0.8]) { const i = T.idx(Math.round(f * n)), p = B.P(i, -(T.limL[i] - 0.45)); B.tv.push({ x: p[0], y: p[1] + 2.8, z: p[2], i, reach: 200 }); }
  for (let i = 0; i < n; i += Math.round(380 / T.ds)) if (T.straight[i] && !special(i, 20)) { const sd = -pit.side, inside = T.tun[i] === 1, p = B.P(i, sd * (lim(B, i, sd) - 0.45)); B.tv.push({ x: p[0], y: p[1] + (inside ? 2.8 : 4.2), z: p[2], i, reach: 330 }); }

  for (const [g, m, cast] of [[solid, M.solid, !B.night], [crowd, M.crowd, false], [metal, M.metal, !B.night], [build, M.build, !B.night], [glow, M.glow, false], [fence, M.fence, false]]) { const mesh = g.mesh(m, { cast }); if (mesh) B.group.add(mesh); }
  const bm = boards.mesh(mBoard); if (bm) B.group.add(bm);
  const blm = bill.mesh(mBill); if (blm) B.group.add(blm);
  B.mat.dist = new THREE.MeshStandardMaterial({ map: distAtlas.map, roughness: 0.7, side: THREE.DoubleSide });
  const dm = dist.mesh(B.mat.dist); if (dm) B.group.add(dm);
  // the crowd moves: the stands' material is the engine's, with flags among the people
  if (flagSpots.length) {
    const fl = (B.flags = crowds.flags(flagSpots.length)), o = new THREE.Object3D(), c = new THREE.Color(), cols = TEAMS.flatMap((t) => [t.livery[0], t.livery[1]]);
    flagSpots.forEach((f, k) => { o.position.set(f[0], f[1], f[2]); o.rotation.set(0, f[3], 0); o.updateMatrix(); fl.setMatrixAt(k, o.matrix); fl.setColorAt(k, c.set(cols[Math.floor(Math.random() * cols.length)])); });
    B.mat.flags = fl.material; B.group.add(fl);
  }
  B.dynamic.push({ update(dt) { crowds.update(M.crowd, dt, B.excite ?? 0.2, B.night ? 1 : 0); if (B.flags) crowds.update(B.flags.material, dt, B.excite ?? 0.2); } });
  trees(B);
}

// ---------------------------------------------------------------------------------------- trees
function treeGeos() {
  const I = new THREE.Matrix4(), ico = new THREE.IcosahedronGeometry(1, 1), leaf = new Geo(), con = new Geo(), palm = new Geo();
  const trunk = col("#5a4630"), g1 = col("#2f6a2a"), g2 = col("#5c9a3c");
  leaf.cyl(0, 0, 0, 0.32, 0.2, 3.4, 6, trunk);
  leaf.three(ico, new THREE.Matrix4().compose(new THREE.Vector3(0, 5.2, 0), new THREE.Quaternion(), new THREE.Vector3(2.9, 2.5, 2.9)), g1, g2);
  leaf.three(ico, new THREE.Matrix4().compose(new THREE.Vector3(0.7, 7.3, 0.3), new THREE.Quaternion(), new THREE.Vector3(2.0, 1.8, 2.0)), g1, g2);
  con.cyl(0, 0, 0, 0.3, 0.2, 2.2, 6, trunk);
  for (const [y, r, h] of [[1.6, 2.6, 4.2], [4.2, 2.0, 3.8], [6.8, 1.3, 3.6]]) con.cyl(0, y, 0, r, 0, h, 8, col("#1f4f2a"), { top: col("#3d7a3a") });
  palm.cyl(0, 0, 0, 0.26, 0.17, 8.4, 6, col("#7a6548"));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, c = Math.cos(a), s = Math.sin(a), w = 0.55; palm.quad([c * 0.2 - s * w, 8.5, s * 0.2 + c * w], [c * 0.2 + s * w, 8.5, s * 0.2 - c * w], [c * 3.6 + s * w * 0.3, 7.1, s * 3.6 - c * w * 0.3], [c * 3.6 - s * w * 0.3, 7.1, s * 3.6 + c * w * 0.3], col("#3f7f35"), undefined, col("#2c5f28")); }
  void I;
  return { leaf: leaf.geometry(), conifer: con.geometry(), palm: palm.geometry() };
}
function trees(B) {
  const T = B.T, th = B.theme, rand = B.rand, bb = B.bb, [kind, density] = th.trees;
  const area = (bb.x1 - bb.x0 + 500) * (bb.z1 - bb.z0 + 500), want = Math.min([900, 1800, 3200, 5200][B.quality], Math.round((area / 5200) * density));
  if (want < 4 && !B.extraTrees?.length) return;
  const geos = treeGeos(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  B.mat.tree = mat;
  const kinds = kind === "mixed" ? ["leaf", "leaf", "conifer"] : [kind], lists = { leaf: [], conifer: [], palm: [] };
  for (let k = 0, tries = 0; k < want && tries < want * 6; tries++) {
    // most trees stand in belts near the track (that is where they are seen from), the rest fill the land
    let x, z;
    if (rand() < 0.6) { const i = Math.floor(rand() * T.n), sd = rand() < 0.5 ? -1 : 1, L = sd > 0 ? T.limR[i] : T.limL[i], p = B.P(i, sd * (L + 9 + rand() * rand() * 130)); x = p[0]; z = p[2]; }
    else { x = bb.x0 - 250 + rand() * (bb.x1 - bb.x0 + 500); z = bb.z0 - 250 + rand() * (bb.z1 - bb.z0 + 500); }
    const q = B.near(x, z, 60);
    if (q && q.dist < (q.d > 0 ? T.limR[q.i] : T.limL[q.i]) + 7) continue;
    if (!B.clear(x, z, 2.5, -1, 0)) continue;
    lists[kinds[k % kinds.length]].push([x, B.ground(x, z) - 0.2, z, 0.75 + rand() * 0.9, rand() * 6.283, 0.8 + rand() * 0.4]);
    k++;
  }
  for (const [x, z, k] of B.extraTrees ?? []) lists[k].push([x, B.ground(x, z) - 0.2, z, 0.95 + rand() * 0.35, rand() * 6.283, 0.9 + rand() * 0.2]); // (rows planted by a landmark)
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const key of Object.keys(lists)) {
    const L = lists[key]; if (!L.length) continue;
    const im = new THREE.InstancedMesh(geos[key], mat, L.length);
    L.forEach((t, k) => { o.position.set(t[0], t[1], t[2]); o.scale.setScalar(t[3]); o.rotation.set(0, t[4], 0); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, c.setRGB(t[5], t[5] * (0.9 + (k % 5) * 0.04), t[5] * 0.9)); });
    im.castShadow = B.quality >= 2 && !B.night; im.receiveShadow = false; im.frustumCulled = false;
    B.group.add(im);
  }
}

// ---------------------------------------------------------------------------------------- landmarks
function landmarks(B, G, skylines) {
  const T = B.T, n = T.n, rand = B.rand, { solid, build, metal, glow, crowd } = G;
  const glass = [0.72, 0.8, 0.9], steel = col("#9aa0a8"), white = col("#eceef0"), dark = col("#2a2c30");
  // side: 1 right of the track, -1 left; or out: true (outside the lap) / in: true (inside it)
  const sideOf = (lm) => (lm.out ? -T.dir : lm.in ? T.dir : lm.side ?? 1);
  const spot = (lm, extra = 0, turn = 0, along = 0) => {
    if (lm.inside) { const x = B.bb.cx + Math.cos(turn) * extra, z = B.bb.cz + Math.sin(turn) * extra; return { x, z, y: B.ground(x, z), h: 0, i: -1, sd: 1 }; }
    const i = T.idx(Math.round((lm.f ?? 0) * n + along / T.ds)), sd = sideOf(lm), L = sd > 0 ? T.limR[i] : T.limL[i], p = B.P(i, sd * (L + (lm.d ?? 60) + extra));
    return { x: p[0], z: p[2], y: B.ground(p[0], p[2]), h: B.hAt(i), i, sd };
  };
  /**
   * Where a landmark with a w × d footprint can stand: the place asked for, or the nearest one further out that is
   * clear of every part of the track and of what is already built; failing that, the same a little way along the
   * track in either direction. null: there is no room anywhere near, and it is left out.
   * water: true lets it stand in the water (on its own base, at the water's level).
   */
  const place = (lm, w, d, o = {}) => {
    for (const along of lm.inside ? [0] : [0, 50, -50, 110, -110, 190, -190]) for (let k = 0; k <= (along ? 12 : 30); k++) {
      const s = spot(lm, k * 14, k * 2.4, along);
      const wet = B.underwater(s.x, s.z);
      if (wet && !o.water) continue;
      if (!B.free(s.x, s.z, w, d, s.h + (o.yaw ?? 0), 3)) continue;
      const r = Math.hypot(w, d) / 2 * 0.8;
      if (B.keepOut.some((q) => (q[0] - s.x) ** 2 + (q[1] - s.z) ** 2 < (q[2] + r) ** 2)) continue;
      if (wet) s.y = B.waterY + 0.4;
      B.keepOut.push([s.x, s.z, r]);
      B.placed.push({ t: lm.t, x: s.x, y: s.y, z: s.z, moved: k * 14 + Math.abs(along) });
      return s;
    }
    B.left.push(lm.t); // (no room for it here)
    return null;
  };
  const cone = (g, x, y, z, r, h, c, seg = 12) => g.cyl(x, y, z, r, 0, h, seg, c);
  const stone = col("#b59f7a"), cream = col("#e8dcc0"), copper = col("#5f9a86"), red = col("#b3121d"), wood = col("#7a5a3c");
  // a landmark can be placed by a corner instead of a lap fraction: at: its name, or turn: its number; outer / inner:
  // on the outside or the inside of that corner; df: a little further round the lap; from / to follow from len (metres)
  for (const lm of B.c.landmarks) {
    if (lm.at === undefined && lm.turn === undefined) continue;
    const c = (CORNERS[T.id] ?? []).find(([, , nums, name]) => (lm.at !== undefined ? name === lm.at : nums === String(lm.turn) || nums.split("-").includes(String(lm.turn))));
    if (!c) { lm.skip = true; continue; }
    lm.f = (((c[0] / 1000 + (lm.df ?? 0)) % 1) + 1) % 1;
    if (lm.outer) lm.side = c[1] === "R" ? -1 : 1; else if (lm.inner) lm.side = c[1] === "R" ? 1 : -1;
    if (lm.len) { lm.from = lm.f - lm.len / 2 / T.L; lm.to = lm.f + lm.len / 2 / T.L; }
  }
  for (const lm of B.c.landmarks) {
    if (lm.skip || (lm.t === "skyline") !== skylines) continue;
    let s = spot(lm);
    switch (lm.t) {
      case "skyline": {
        const base = B.hAt(s.i < 0 ? 0 : s.i);
        for (let k = 0; k < lm.n; k++) {
          const a = base + (k / lm.n - 0.5) * 1.6 * (lm.d > 800 ? 0.5 : 1.2), r = rand() * (lm.n * 14), x = s.x + Math.cos(a) * (k - lm.n / 2) * 34 + (rand() - 0.5) * 60 - Math.sin(base) * r * (s.sd ?? 1), z = s.z + Math.sin(a) * (k - lm.n / 2) * 34 + (rand() - 0.5) * 60 + Math.cos(base) * r * (s.sd ?? 1);
          const w = 18 + rand() * 22, h = lm.h * (0.3 + 0.7 * Math.pow(rand(), 1.6));
          const dep = w * (0.7 + rand() * 0.5), yaw = base + rand() * 0.5;
          if (!B.clearBox(x, z, w, dep, yaw, 4)) continue;
          const y = B.ground(x, z);
          const tint = lm.neon ? col(["#3a3f52", "#56506a", "#2c3444"][k % 3]) : mix(glass, [0.9, 0.86, 0.78], rand() * 0.6);
          build.box(x, y - 4, z, w, h + 4, dep, yaw, tint, { uv: 19.2, uvy: 25.6, top: col("#70777f") });
          if (lm.neon && h > 50) glow.box(x, y + h * 0.7, z, w + 0.6, 2, w + 0.6, base, [[4, 0.3, 2.2], [0.3, 3, 4], [4, 2.4, 0.2]][k % 3]);
          B.keepOut.push([x, z, w * 0.7]);
        }
        break;
      }
      case "bridge": { // a building that spans the track
        const i = T.idx(Math.round((lm.f ?? 0) * n)), reach = Math.ceil((lm.w / 2 + 4) / T.ds);
        let wl = 0, wr = 0; for (let k = -reach; k <= reach; k++) { const j = T.idx(i + k); wl = Math.max(wl, T.limL[j]); wr = Math.max(wr, T.limR[j]); } // (its legs stand clear of the widest part they pass)
        wl += 9.5; wr += 9.5;
        // each leg moves out, and is shortened, until it stands clear of every part of the track
        const h = B.hAt(i), fit = (sd, d0) => { for (const w of [lm.w, lm.w * 0.7, lm.w * 0.5, 22]) for (let t = 0; t < 8; t++) { const d = d0 + t * 6, p = B.P(i, sd * d); if (B.free(p[0], p[2], w, 14, h, 2.5)) return { d, w, p }; } return { d: d0, w: 22, p: B.P(i, sd * d0) }; };
        const L = fit(-1, wl), R = fit(1, wr); wl = L.d; wr = R.d;
        const a = L.p, b = R.p, y = Math.max(a[1], b[1]);
        for (const q of [L, R]) { const p = q.p; build.box(p[0], y - 2, p[2], q.w, lm.h + 12, 14, h, glass, { uv: 19.2, uvy: 25.6, top: steel }); B.keepOut.push([p[0], p[2], q.w * 0.6]); }
        const mid = B.P(i, (wr - wl) / 2);
        build.box(mid[0], y + lm.h - 9, mid[2], lm.w * 0.8, 9, wl + wr, h, glass, { uv: 19.2, uvy: 25.6, top: steel, bottom: true });
        if (lm.glow) glow.box(mid[0], y + lm.h - 9.6, mid[2], lm.w * 0.8 + 1, 0.6, wl + wr + 1, h, [0.6, 1.4, 4]);
        break;
      }
      case "tower": {
        s = place(lm, lm.flat ? 120 : 18, lm.flat ? 60 : 18); if (!s) break;
        if (lm.lattice) { // an observation tower: a lattice with a deck at the top
          const c = col(lm.color ?? "#b3121d");
          for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { metal.beam([s.x + ex * 7, s.y, s.z + ez * 7], [s.x + ex * 2.5, s.y + lm.h, s.z + ez * 2.5], 0.6, c); for (let k = 1; k < 7; k++) { const t0 = k / 7, t1 = (k + 1) / 7, r0 = 7 - 4.5 * t0, r1 = 7 - 4.5 * t1; metal.beam([s.x + ex * r0, s.y + lm.h * t0, s.z + ez * r0], [s.x - ez * r1, s.y + lm.h * t1, s.z + ex * r1], 0.22, c); } }
          solid.box(s.x, s.y + lm.h, s.z, 12, 1, 12, s.h, white); solid.box(s.x, s.y + lm.h + 4, s.z, 13, 0.5, 13, s.h, c);
        } else if (lm.round) { solid.cyl(s.x, s.y, s.z, 5, 4, lm.h * 0.8, 16, white); build.box(s.x, s.y + lm.h * 0.8, s.z, 16, lm.h * 0.2, 16, s.h, glass, { uv: 19.2, uvy: 12.8, top: white, bottom: true }); }
        else if (lm.flat) build.box(s.x, s.y, s.z, 120, lm.h * 0.3, 60, s.h, glass, { uv: 19.2, uvy: 12.8, top: white });
        else build.box(s.x, s.y, s.z, 14, lm.h, 14, s.h, glass, { uv: 19.2, uvy: 25.6, top: white });
        break;
      }
      case "wheel": { // an observation wheel: the rim, the spokes and the cabins are one mesh that turns
        s = place(lm, lm.h * 0.9, 8); if (!s) break;
        const R = lm.h / 2, mat = B.sky.lit(new THREE.MeshStandardMaterial({ color: 0xe8eaee, emissive: 0x9fd0ff, roughness: 0.5, metalness: 0.3 }), 1.2, 0), w = new Geo(), c = [1, 1, 1];
        B.mat["wheel" + s.i] = mat;
        const pod = new THREE.IcosahedronGeometry(1.5, 0), N = 24;
        for (let k = 0; k < 48; k++) { const a0 = (k / 48) * 6.283, a1 = ((k + 1) / 48) * 6.283; for (const e of [-1.3, 1.3]) w.beam([Math.cos(a0) * R, Math.sin(a0) * R, e], [Math.cos(a1) * R, Math.sin(a1) * R, e], 0.5, c); }
        for (let k = 0; k < N; k++) { const a = (k / N) * 6.283, x = Math.cos(a) * R, y = Math.sin(a) * R; if (k % 2 === 0) for (const e of [-1.3, 1.3]) w.beam([0, 0, e * 2.4], [x, y, e], 0.16, c); w.beam([x, y, -1.3], [x, y, 1.3], 0.3, c);
          w.three(pod, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * (R + 1.9), Math.sin(a) * (R + 1.9), 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1.2)), c); } // (round cabins: they look the same whichever way up the wheel has carried them)
        pod.dispose();
        const wm = w.mesh(mat, { cast: false }); wm.matrixAutoUpdate = true; wm.position.set(s.x, s.y + R + 6, s.z); wm.rotation.y = -s.h; B.group.add(wm);
        for (const e of [-1, 1]) for (const z of [-3.2, 3.2]) metal.beam([s.x + Math.cos(s.h) * e * R * 0.45 - Math.sin(s.h) * z, s.y, s.z + Math.sin(s.h) * e * R * 0.45 + Math.cos(s.h) * z], [s.x - Math.sin(s.h) * z, s.y + R + 6, s.z + Math.cos(s.h) * z], 1, white);
        B.dynamic.push({ update(dt) { wm.rotation.z += dt * 0.02; } });
        break;
      }
      case "stadium": { // a bowl of stands (the track runs past it, or through it)
        const R = lm.r, segs = 36, cx = lm.inside ? s.x : s.x - Math.sin(s.h) * (s.sd ?? 1) * R * (lm.open ? 0.15 : 1), cz = lm.inside ? s.z : s.z + Math.cos(s.h) * (s.sd ?? 1) * R * (lm.open ? 0.15 : 1);
        const y = lm.open ? s.y : B.ground(cx, cz);
        for (let k = 0; k < segs; k++) {
          const a0 = (k / segs) * 6.283, a1 = ((k + 1) / segs) * 6.283, am = (a0 + a1) / 2, r0 = R * 0.62, r1 = R;
          const mx = cx + Math.cos(am) * (r0 + r1) / 2, mz = cz + Math.sin(am) * (r0 + r1) / 2;
          if (!B.clear(mx, mz, (r1 - r0) / 2 + 3, -1, 2)) continue;
          const P = (r, a, h) => [cx + Math.cos(a) * r, y + h, cz + Math.sin(a) * r];
          crowd.quad(P(r0, a1, 3), P(r0, a0, 3), P(r1, a0, lm.h), P(r1, a1, lm.h), [1, 1, 1], [k / 64, 0, k / 64 + (6.283 * R * 0.8) / segs / 32, Math.max(1, (R * 0.38) / 14)]);
          solid.quad(P(r1, a0, 0), P(r1, a1, 0), P(r1, a1, lm.h + 2), P(r1, a0, lm.h + 2), white);
          solid.quad(P(r0, a1, 0), P(r0, a0, 0), P(r0, a0, 3), P(r0, a1, 3), white);
          B.keepOut.push([mx, mz, (r1 - r0) / 2 + 2]);
        }
        break;
      }
      case "sphere": {
        s = place(lm, lm.r * 2, lm.r * 2); if (!s) break;
        const mat = lm.frame ? new THREE.MeshStandardMaterial({ color: 0xc9ced6, wireframe: true, roughness: 0.4, metalness: 0.6 }) : new THREE.MeshStandardMaterial({ color: 0x111318, emissive: 0x3366ff, emissiveIntensity: 1.2, roughness: 0.35 });
        B.mat["sphere" + s.i] = mat;
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(lm.r, lm.frame ? 2 : 4), mat); m.position.set(s.x, s.y + lm.r * (lm.frame ? 0.9 : 0.72), s.z); B.group.add(m);
        if (lm.glow) B.dynamic.push({ update(dt, S, t) { mat.emissive.setHSL((t * 0.03) % 1, 0.85, 0.5); mat.emissiveIntensity = 1.1 + 0.5 * Math.sin(t * 0.7); } });
        break;
      }
      case "yachts": {
        const sd = lm.side ?? 1, i0 = Math.round(lm.from * n), i1 = Math.round(lm.to * n), w = B.c.water;
        for (let i = i0; i < i1; i += Math.round(11 / T.ds)) for (let row = 0; row < 3; row++) {
          if (rand() < 0.35) continue;
          const L = sd > 0 ? T.limR[T.idx(i)] : T.limL[T.idx(i)], p = B.P(i, sd * (Math.max(L, w?.d ?? 30) + 16 + row * 26 + rand() * 6));
          if (!B.underwater(p[0], p[2])) continue;
          const len = 12 + rand() * 26, h = B.hAt(i) + Math.PI / 2 + (rand() - 0.5) * 0.2, y = B.waterY;
          solid.box(p[0], y - 0.4, p[2], len, 2.2, len * 0.24, h, white); solid.box(p[0] - Math.cos(h) * len * 0.08, y + 1.8, p[2] - Math.sin(h) * len * 0.08, len * 0.55, 1.7, len * 0.19, h, white, { side: col("#26303c") });
          if (len > 24) solid.box(p[0] - Math.cos(h) * len * 0.12, y + 3.5, p[2] - Math.sin(h) * len * 0.12, len * 0.32, 1.5, len * 0.15, h, white, { side: col("#26303c") });
        }
        break;
      }
      case "arch": { s = place(lm, lm.h * 2 + 4, 10); if (!s) break; const c = col("#8a8f96"); for (let k = 0; k < 12; k++) { const a0 = (k / 12) * Math.PI, a1 = ((k + 1) / 12) * Math.PI, R = lm.h; for (const e of [-3, 3]) metal.beam([s.x + Math.cos(a0) * R, s.y + Math.sin(a0) * R, s.z + e], [s.x + Math.cos(a1) * R, s.y + Math.sin(a1) * R, s.z + e * (1 - Math.sin(a1) * 0.6)], 0.8, c); } break; }
      case "wing": { // a long roof sweeping over the pit building
        const pit = T.pit, a = B.si(pit.boxes[0] - 30), bq = B.si(pit.boxes[10] + 26), len = T.gap(pit.boxes[0] - 30, pit.boxes[10] + 26), steps = 20;
        for (let k = 0; k < steps; k++) { const i0 = a + (k / steps) * (len / T.ds), i1 = a + ((k + 1) / steps) * (len / T.ds), u0 = k / steps, u1 = (k + 1) / steps, hgt = (u) => 12 + 9 * Math.sin(u * Math.PI) * (0.4 + 0.6 * u);
          const d0 = pit.side * (pit.garageD - 2), d1 = pit.side * (pit.garageD + 17), A = B.P(i0, d0), Bq = B.P(i0, d1), C = B.P(i1, d1), D = B.P(i1, d0);
          A[1] += hgt(u0) + 1.5; Bq[1] += hgt(u0) - 1; C[1] += hgt(u1) - 1; D[1] += hgt(u1) + 1.5;
          if (pit.side > 0) { solid.quad(A, Bq, C, D, white); solid.quad(D, C, Bq, A, steel); } else { solid.quad(D, C, Bq, A, white); solid.quad(A, Bq, C, D, steel); } }
        void bq; break;
      }
      case "oldbank": { // what is left of an old banked oval, in the trees
        const c = col("#8f8a80");
        for (let k = 0; k < 22; k++) { const a0 = -0.9 + (k / 22) * 1.8, a1 = -0.9 + ((k + 1) / 22) * 1.8, R = 160, cx = s.x - Math.sin(s.h) * (s.sd ?? 1) * R, cz = s.z + Math.cos(s.h) * (s.sd ?? 1) * R, ang = s.h - Math.PI / 2 * (s.sd ?? 1);
          const P = (a, r, h) => [cx + Math.cos(ang + a) * r, s.y + h, cz + Math.sin(ang + a) * r];
          if (!B.clear(...[P(a0, R + 6, 0)[0], P(a0, R + 6, 0)[2]], 8, -1, 2)) continue;
          solid.quad(P(a0, R, 0.2), P(a1, R, 0.2), P(a1, R + 12, 6.5), P(a0, R + 12, 6.5), c); solid.quad(P(a1, R + 12, 0), P(a0, R + 12, 0), P(a0, R + 12, 6.5), P(a1, R + 12, 6.5), c); }
        break;
      }
      case "hall": for (let k = 0; k < (lm.n ?? 4); k++) { const x = s.x + Math.cos(s.h) * k * 95 - Math.sin(s.h) * s.sd * 34, z = s.z + Math.sin(s.h) * k * 95 + Math.cos(s.h) * s.sd * 34; if (!B.clearBox(x, z, 82, 62, s.h, 3)) continue; solid.box(x, B.ground(x, z) - 1, z, 82, 17, 62, s.h, white, { top: steel }); if (lm.curved) for (let m = 0; m < 6; m++) solid.box(x, B.ground(x, z) + 16 + Math.sin(((m + 0.5) / 6) * Math.PI) * 7, z + (Math.cos(s.h) * (m - 2.5) * 10.3), 82, 1, 10.6, s.h, steel); B.keepOut.push([x, z, 50]); } break;
      case "castle": { // an old town wall with towers, right beside the road
        const stone = col("#b59f7a"), len = 150;
        for (let k = 0; k < 10; k++) { const i = s.i + Math.round(((k - 5) * (len / 10)) / T.ds), L = (s.sd > 0 ? T.limR : T.limL)[T.idx(i)], p = B.P(i, s.sd * (L + lm.d));
          if (!B.clear(p[0], p[2], 6, i, 0)) continue;
          solid.box(p[0], p[1] - 1, p[2], len / 10 + 0.5, 11, 3, B.hAt(i), stone);
          for (let m = 0; m < 4; m++) { const q = B.P(i + ((m - 1.5) * 3.6) / T.ds, s.sd * (L + lm.d)); solid.box(q[0], q[1] + 10, q[2], 1.8, 1.4, 3, B.hAt(i), stone); }
          if (k % 3 === 0) { solid.cyl(p[0], p[1] - 1, p[2], 5.5, 5.2, 17, 12, stone, { cap: true }); for (let m = 0; m < 8; m++) { const a = (m / 8) * 6.283; solid.box(p[0] + Math.cos(a) * 4.8, p[1] + 16, p[2] + Math.sin(a) * 4.8, 1.6, 1.5, 1.2, a + Math.PI / 2, stone); } }
          B.keepOut.push([p[0], p[2], 8]);
        }
        break;
      }
      case "flames": // three tall towers that taper and lean like flames
        s = place(lm, 130, 130); if (!s) break;
        for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283, bx = s.x + Math.cos(a) * 46, bz = s.z + Math.sin(a) * 46, y = B.ground(bx, bz);
          for (let m = 0; m < 12; m++) { const t = m / 12, w = 34 * (1 - t * t * 0.85) * (0.75 + 0.25 * Math.sin(t * 3)), lean = Math.sin(t * 2.2) * 14; build.box(bx - Math.cos(a) * lean, y + t * lm.h, bz - Math.sin(a) * lean, w, lm.h / 12 + 0.2, w * 0.8, a, [0.55, 0.7, 0.95], { uv: 19.2, uvy: 25.6, noTop: m < 11 }); }
          glow.box(bx, y + lm.h * 0.5, bz, 2, lm.h * 0.9, 2, a, [3, 0.9, 0.2]); B.keepOut.push([bx, bz, 24]); }
        break;
      case "trihotel": { // three towers carrying one long deck
        s = place(lm, 240, 40, { water: true }); if (!s) break;
        const y = s.y, H = 190;
        for (let k = -1; k <= 1; k++) { const x = s.x + Math.cos(s.h) * k * 75, z = s.z + Math.sin(s.h) * k * 75; build.box(x, y - 3, z, 46, H, 26, s.h, glass, { uv: 19.2, uvy: 25.6 }); B.keepOut.push([x, z, 30]); }
        solid.box(s.x + Math.cos(s.h) * 12, y + H, s.z + Math.sin(s.h) * 12, 250, 7, 36, s.h, white, { bottom: true });
        break;
      }
      case "casino": { // a grand building: two towers with pointed roofs and a dome between them (plain: a long palace)
        s = place(lm, 52, 26); if (!s) break;
        const c = Math.cos(s.h), q = Math.sin(s.h);
        build.box(s.x, s.y - 2, s.z, 50, 18, 24, s.h, cream, { uv: 19.2, uvy: 12.8, top: copper });
        if (lm.plain) { for (const e of [-22, 22]) solid.cyl(s.x + c * e, s.y - 2, s.z + q * e, 5, 4.6, 24, 10, cream, { cap: true }); break; }
        for (const e of [-17, 17]) { solid.box(s.x + c * e, s.y + 16, s.z + q * e, 8, 12, 8, s.h, cream); cone(solid, s.x + c * e, s.y + 28, s.z + q * e, 5.4, 8, copper, 4); }
        solid.cyl(s.x, s.y + 16, s.z, 8, 8, 4, 16, cream); cone(solid, s.x, s.y + 20, s.z, 8.4, 9, copper, 16);
        break;
      }
      case "pool": { // an open-air swimming pool beside the road
        s = place(lm, 46, 22); if (!s) break;
        solid.box(s.x, s.y - 0.6, s.z, 46, 1.0, 22, s.h, white); solid.box(s.x, s.y + 0.42, s.z, 40, 0.06, 16, s.h, [0.12, 0.55, 0.8]);
        solid.box(s.x - Math.sin(s.h) * s.sd * 14, s.y, s.z + Math.cos(s.h) * s.sd * 14, 30, 4, 5, s.h, white, { top: steel });
        break;
      }
      case "coaster": { // a roller coaster: a rail that climbs and dives on a lattice of supports
        s = place(lm, 170, 40); if (!s) break;
        const c = Math.cos(s.h), q = Math.sin(s.h), pt = (k) => { const u = k / 40, x = (u - 0.5) * 160, hgt = 9 + 14 * Math.abs(Math.sin(u * 9.4)) * (0.5 + 0.5 * Math.sin(u * 3.1)), off = Math.sin(u * 6.283) * 14; return [s.x + c * x - q * off, s.y + hgt, s.z + q * x + c * off]; };
        for (let k = 0; k < 40; k++) { const a = pt(k), b = pt(k + 1); metal.beam(a, b, 0.5, red); if (k % 2 === 0) metal.beam([a[0], s.y - 1, a[2]], a, 0.3, white); }
        break;
      }
      case "flyover": { // a road on pillars that crosses over the track
        const i = T.idx(Math.round((lm.f ?? 0) * n)), h = B.hAt(i) + (lm.skew ?? 0.25), across = T.limL[i] + T.limR[i] + 90, mid = B.P(i, (T.limR[i] - T.limL[i]) / 2), y = mid[1] + (lm.h ?? 9);
        const conc = col("#a7a9ac"), cx = Math.cos(h + Math.PI / 2), cz = Math.sin(h + Math.PI / 2);
        solid.box(mid[0], y, mid[2], across, 1.5, 15, h + Math.PI / 2, conc, { bottom: true });
        for (const e of [-1, 1]) solid.box(mid[0] - Math.sin(h + Math.PI / 2) * e * 7.2, y + 1.5, mid[2] + Math.cos(h + Math.PI / 2) * e * 7.2, across, 1.0, 0.4, h + Math.PI / 2, conc);
        for (const e of [-1, 1]) for (const m of [0, 1]) { const dd = (e > 0 ? T.limR[i] : T.limL[i]) + 5 + m * 26, px = mid[0] + cx * e * dd, pz = mid[2] + cz * e * dd; if (B.free(px, pz, 1.6, undefined, 0, 0.6)) solid.cyl(px, B.ground(px, pz) - 1, pz, 1.4, 1.4, y - B.ground(px, pz) + 1, 10, conc); }
        break;
      }
      case "leafroofs": { // a row of round canopies on single stalks
        for (let k = 0; k < (lm.n ?? 8); k++) { const q = place({ ...lm, f: (lm.f ?? 0) + (k * 30) / T.L }, 26, 26); if (!q) continue; solid.cyl(q.x, q.y - 1, q.z, 1.3, 0.9, 24, 8, white); solid.cyl(q.x, q.y + 23, q.z, 2, 13.5, 2.2, 18, white, { cap: true }); }
        break;
      }
      case "chalets": case "huts": { // a cluster of houses with pitched roofs (huts: a row of small bright ones)
        const huts = lm.t === "huts", tints = huts ? ["#d9483b", "#3f7fbf", "#f0c23c", "#3fa36b", "#eceef0"] : ["#e8dcc0", "#d9c7a0", "#f0ebe0"];
        for (let k = 0; k < (lm.n ?? 8); k++) {
          const w = huts ? 3.2 : 9 + rand() * 4, d = huts ? 3 : 7 + rand() * 3, h = huts ? 2.6 : 4.5 + rand() * 2;
          const q = place({ ...lm, f: (lm.f ?? 0) + ((huts ? k * 4.4 : (k % 4) * 22) + rand() * (huts ? 0 : 8)) / T.L, d: (lm.d ?? 80) + (huts ? 0 : Math.floor(k / 4) * 24 + rand() * 10) }, w + 2, d + 2); if (!q) continue;
          const c = Math.cos(q.h), z = Math.sin(q.h), t = col(tints[k % tints.length]);
          solid.box(q.x, q.y - 1, q.z, w, h + 1, d, q.h, t);
          const P = (lx, y, lz) => [q.x + lx * c - lz * z, q.y + y, q.z + lx * z + lz * c], rc = huts ? white : wood;
          solid.quad(P(-w / 2 - 0.3, h, -d / 2 - 0.3), P(w / 2 + 0.3, h, -d / 2 - 0.3), P(w / 2 + 0.3, h + d * 0.4, 0), P(-w / 2 - 0.3, h + d * 0.4, 0), rc); solid.quad(P(w / 2 + 0.3, h, d / 2 + 0.3), P(-w / 2 - 0.3, h, d / 2 + 0.3), P(-w / 2 - 0.3, h + d * 0.4, 0), P(w / 2 + 0.3, h + d * 0.4, 0), rc);
        }
        break;
      }
      case "watertower": { s = place(lm, 18, 18); if (!s) break; solid.cyl(s.x, s.y - 1, s.z, 2.6, 2.2, 27, 10, white); solid.cyl(s.x, s.y + 26, s.z, 3, 8.5, 6, 14, white); solid.cyl(s.x, s.y + 32, s.z, 8.5, 7, 3, 14, white, { cap: true }); break; }
      case "deck": { // a podium that reaches out over the pit lane, above the garages
        const pit = T.pit, i = Math.round(B.si(pit.boxes[5])), a = B.P(i, pit.side * (pit.wallD + 0.5)), b = B.P(i, pit.side * (pit.garageD + 1)), y = a[1] + 6.2;
        solid.box((a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, 15, 0.5, pit.garageD - pit.wallD + 1, B.hAt(i), white, { bottom: true });
        for (const e of [-7.4, 7.4]) solid.box((a[0] + b[0]) / 2 + Math.cos(B.hAt(i)) * e, y + 0.5, (a[2] + b[2]) / 2 + Math.sin(B.hAt(i)) * e, 0.15, 1.1, pit.garageD - pit.wallD + 1, B.hAt(i), steel);
        solid.box(a[0], y + 0.5, a[2], 15, 1.1, 0.15, B.hAt(i), steel);
        break;
      }
      case "keep": { // one great round stone tower
        s = place(lm, 22, 22); if (!s) break;
        solid.cyl(s.x, s.y - 1, s.z, 9.5, 8.6, lm.h ?? 29, 16, stone, { cap: true });
        for (let m = 0; m < 12; m++) { const a = (m / 12) * 6.283; solid.box(s.x + Math.cos(a) * 8.2, s.y + (lm.h ?? 29) - 1, s.z + Math.sin(a) * 8.2, 2.2, 1.6, 1.3, a + Math.PI / 2, stone); }
        break;
      }
      case "mast": { // a tall broadcasting tower with a pod part of the way up
        s = place(lm, 24, 24); if (!s) break;
        solid.cyl(s.x, s.y - 2, s.z, 4, 1.4, lm.h * 0.7, 12, white); solid.cyl(s.x, s.y + lm.h * 0.56, s.z, 3, 8, 3, 16, steel); solid.cyl(s.x, s.y + lm.h * 0.56 + 3, s.z, 8, 6, 5, 16, glass, { cap: true });
        metal.beam([s.x, s.y + lm.h * 0.68, s.z], [s.x, s.y + lm.h, s.z], 0.7, red); glow.box(s.x, s.y + lm.h, s.z, 0.9, 1.6, 0.9, 0, [5, 0.4, 0.3]);
        break;
      }
      case "supertrees": { // tall towers shaped like trees, lit from within after dark
        for (let k = 0; k < (lm.n ?? 6); k++) { const q = place({ ...lm, f: (lm.f ?? 0) + (k * 34) / T.L, d: (lm.d ?? 200) + (k % 2) * 30 }, 20, 20, { water: true }); if (!q) continue; const h = 28 + (k % 3) * 9;
          solid.cyl(q.x, q.y - 1, q.z, 2.6, 1.7, h, 8, col("#5a4a66")); solid.cyl(q.x, q.y + h - 1, q.z, 1.8, 9.5, 5.5, 14, col("#7a4f8a")); glow.box(q.x, q.y + h + 4.6, q.z, 13, 0.3, 13, k, [1.6, 0.5, 2.6]); }
        break;
      }
      case "domes": { // great glass shells
        for (let k = 0; k < 2; k++) { const q = place({ ...lm, f: (lm.f ?? 0) + (k * 130) / T.L }, 90, 60, { water: true }); if (!q) continue;
          const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), (B.mat.domes ??= new THREE.MeshStandardMaterial({ color: 0xbfd8e6, roughness: 0.18, metalness: 0.55 })));
          m.scale.set(46 - k * 8, 24 + k * 10, 30); m.position.set(q.x, q.y - 0.5, q.z); m.rotation.y = -q.h; B.group.add(m); }
        break;
      }
      case "truss": { // an old steel arch bridge: the road runs through it
        const i = T.idx(Math.round((lm.f ?? 0) * n)), len = lm.len ?? 60, steps = 10, c = col("#c9ccd0");
        for (const sd of [-1, 1]) for (let k = 0; k < steps; k++) {
          const u0 = k / steps, u1 = (k + 1) / steps, i0 = i + (u0 * len) / T.ds, i1 = i + (u1 * len) / T.ds, L = (sd > 0 ? T.limR : T.limL)[T.idx(Math.round(i0))] + 1.2;
          const a = B.P(i0, sd * L, 1 + 9 * Math.sin(u0 * Math.PI)), b = B.P(i1, sd * L, 1 + 9 * Math.sin(u1 * Math.PI)), f0 = B.P(i0, sd * L, 0.6), f1 = B.P(i1, sd * L, 0.6);
          metal.beam(a, b, 0.7, c); metal.beam(f0, f1, 0.6, c); metal.beam(f0, a, 0.35, c); metal.beam(a, f1, 0.3, c);
          if (sd > 0 && k > 1 && k < steps - 1) { const o = B.P(i0, -(T.limL[T.idx(Math.round(i0))] + 1.2), 1 + 9 * Math.sin(u0 * Math.PI)); if (a[1] - f0[1] > 6.4) metal.beam(a, o, 0.35, c); }
        }
        break;
      }
      case "stage": { // an open-air stage under a great tilted roof, with a lawn before it
        s = place(lm, 70, 46); if (!s) break;
        const c = Math.cos(s.h), q = Math.sin(s.h), P = (lx, y, lz) => [s.x + lx * c - lz * q, s.y + y, s.z + lx * q + lz * c];
        solid.box(s.x, s.y - 1, s.z, 44, 2.6, 22, s.h, dark); solid.quad(P(-30, 13, -14), P(30, 13, -14), P(34, 24, 16), P(-34, 24, 16), white); solid.quad(P(30, 12.6, -14), P(-30, 12.6, -14), P(-34, 23.6, 16), P(34, 23.6, 16), steel);
        for (const [lx, lz, hh] of [[-30, -14, 13], [30, -14, 13], [-34, 16, 24], [34, 16, 24]]) metal.beam(P(lx, -1, lz), P(lx, hh, lz), 0.9, steel);
        break;
      }
      case "dome": { // an arena: a drum with a low, ribbed dome
        const R = lm.r ?? 50; s = place(lm, R * 2, R * 2); if (!s) break;
        const c = col(lm.color ?? "#b87333");
        solid.cyl(s.x, s.y - 2, s.z, R, R, 12, 28, cream); solid.cyl(s.x, s.y + 10, s.z, R + 1, R * 0.35, R * 0.34, 28, c); cone(solid, s.x, s.y + 10 + R * 0.34, s.z, R * 0.35, R * 0.12, c, 28);
        break;
      }
      case "pyramid": { // a dark glass pyramid with a light at its tip
        const R = lm.r ?? 60; s = place(lm, R * 1.5, R * 1.5); if (!s) break;
        build.cyl ? build.cyl(s.x, s.y - 1, s.z, R, 0, lm.h ?? 80, 4, [0.1, 0.11, 0.14]) : solid.cyl(s.x, s.y - 1, s.z, R, 0, lm.h ?? 80, 4, [0.1, 0.11, 0.14]);
        glow.box(s.x, s.y + (lm.h ?? 80) + 60, s.z, 1.2, 120, 1.2, 0, [2.4, 2.4, 3]);
        break;
      }
      case "fountain": { // a wide basin with rows of jets (jet: one very tall jet, out in the water)
        s = place(lm, lm.jet ? 12 : 90, lm.jet ? 12 : 40, { water: true }); if (!s) break;
        if (lm.jet) { solid.cyl(s.x, s.y, s.z, 1.6, 0.2, lm.jet, 8, [0.95, 0.97, 1]); glow.box(s.x, s.y + lm.jet * 0.5, s.z, 0.8, lm.jet, 0.8, 0, [1.2, 1.3, 1.5]); break; }
        solid.box(s.x, s.y - 0.6, s.z, 90, 0.9, 40, s.h, white); solid.box(s.x, s.y + 0.32, s.z, 86, 0.06, 36, s.h, [0.12, 0.45, 0.7]);
        for (let k = 0; k < 14; k++) { const x = s.x + Math.cos(s.h) * (k - 6.5) * 5.6, z = s.z + Math.sin(s.h) * (k - 6.5) * 5.6, hh = 6 + 12 * Math.abs(Math.sin(k * 0.9)); solid.cyl(x, s.y, z, 0.5, 0.1, hh, 6, [0.92, 0.96, 1]); glow.box(x, s.y + hh * 0.5, z, 0.3, hh, 0.3, 0, [0.9, 1.1, 1.6]); }
        break;
      }
      case "crescent": { // two tall curved towers that lean towards each other
        s = place(lm, 150, 60, { water: true }); if (!s) break;
        const H = lm.h ?? 200, c = Math.cos(s.h), q = Math.sin(s.h);
        for (const e of [-1, 1]) for (let m = 0; m < 14; m++) { const t = m / 14, off = e * (58 - 40 * Math.sin(t * 1.5)), w = 30 * (1 - t * 0.55); build.box(s.x + c * off, s.y - 2 + t * H, s.z + q * off, w, H / 14 + 0.3, 22, s.h, glass, { uv: 19.2, uvy: 25.6, noTop: m < 13 }); }
        break;
      }
      case "canopy": { // a vast red roof of three lobes over a low building
        s = place(lm, 230, 230, { water: true }); if (!s) break;
        const c = [0.72, 0.07, 0.07];
        for (let k = 0; k < 3; k++) { const a = s.h + (k / 3) * 6.283, x = s.x + Math.cos(a) * 62, z = s.z + Math.sin(a) * 62; solid.cyl(x, s.y + 6, z, 70, 16, 12, 22, c); solid.cyl(x, s.y - 1, z, 56, 56, 7, 18, white); }
        cone(solid, s.x, s.y + 12, s.z, 46, 22, c, 22);
        break;
      }
      case "tents": { // white tents with pointed tops
        for (let k = 0; k < (lm.n ?? 8); k++) { const q = place({ ...lm, f: (lm.f ?? 0) + ((k % 4) * 19) / T.L, d: (lm.d ?? 90) + Math.floor(k / 4) * 20 }, 15, 15); if (!q) continue; solid.cyl(q.x, q.y - 0.5, q.z, 7, 7, 3, 8, white); cone(solid, q.x, q.y + 2.5, q.z, 8, 6.5, white, 8); }
        break;
      }
      case "mosque": { // a white prayer hall with a dome and a minaret, at the water's edge
        s = place(lm, 44, 34, { water: true }); if (!s) break;
        solid.box(s.x, s.y - 1, s.z, 40, 11, 30, s.h, white); solid.cyl(s.x, s.y + 10, s.z, 10, 10, 3, 18, white); cone(solid, s.x, s.y + 13, s.z, 10.5, 9, white, 18);
        const mx = s.x + Math.cos(s.h) * 26, mz = s.z + Math.sin(s.h) * 26; solid.cyl(mx, s.y - 1, mz, 2.3, 1.7, 46, 10, white); solid.cyl(mx, s.y + 36, mz, 3.2, 3.2, 1.2, 10, white); cone(solid, mx, s.y + 45, mz, 2.2, 7, copper, 10);
        break;
      }
      default: extraLandmark(B, G, lm, { place, spot, rand }); // the rest of the kinds: view/landmarks.js
    }
  }
  void dark; void clamp; void smooth;
}
