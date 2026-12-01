// The cars: one shared shape (an original, generic open-wheel single-seater made in code: lofted body,
// sidepods, wings, floor, halo, suspension), painted per car from a livery drawn on a canvas — the team's
// colours and pattern, the driver's number and code, and its sponsor (an advert from the ads engine). Wheels turn and steer, the tyre
// walls carry the compound's colour, the rain light blinks in the wet.
import * as THREE from "three";
import { canvas, tex, col } from "./geo.js";
import { ads } from "kimi/game";
import { teamLogo } from "./logos.js";
import { TYRES } from "../sim/car.js";

const U = (x) => (x + 2.7) / 5.4, V = (z) => 0.25 + 0.75 * ((z + 1.0) / 2.0);

/** Collects triangles; lofts share vertices (smooth), boxes do not (flat). */
class Shell {
  constructor() { this.p = []; this.u = []; this.i = []; }
  v(x, y, z, uu, vv) { this.p.push(x, y, z); this.u.push(uu ?? U(x), vv ?? V(z)); return this.p.length / 3 - 1; }
  /** sections: [x, halfWidth, y0, y1, squareness?] along the car; zc: sideways offset of the whole loft. */
  loft(sections, zc = 0, K = 14) {
    const rings = [];
    for (const [x, w, y0, y1, e = 0.55] of sections) {
      const ring = [], yc = (y0 + y1) / 2, hh = (y1 - y0) / 2;
      for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); ring.push(this.v(x, yc + Math.sign(s) * Math.pow(Math.abs(s), e) * hh, zc + Math.sign(c) * Math.pow(Math.abs(c), e) * w)); }
      rings.push(ring);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < K; k++) { const a = rings[r][k], b = rings[r][(k + 1) % K], c = rings[r + 1][(k + 1) % K], d = rings[r + 1][k]; this.i.push(a, c, b, a, d, c); }
    for (const [ring, flip] of [[rings[0], false], [rings[rings.length - 1], true]]) { // caps
      const s = sections[flip ? sections.length - 1 : 0], c = this.v(s[0], (s[2] + s[3]) / 2, zc);
      for (let k = 0; k < K; k++) { const a = ring[k], b = ring[(k + 1) % K]; if (flip) this.i.push(c, b, a); else this.i.push(c, a, b); }
    }
    return this;
  }
  box(x0, x1, y0, y1, z0, z1, uv) {
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) {
      const base = this.p.length / 3;
      f.forEach((k, q) => { const p = P[k]; if (uv) this.v(p[0], p[1], p[2], uv(p, q)[0], uv(p, q)[1]); else this.v(p[0], p[1], p[2]); });
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }
  /** A bar between two points (suspension arms, halo tubes). */
  bar(a, b, r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), g = new THREE.CylinderGeometry(r, r, len, 5, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const P = g.attributes.position, base = this.p.length / 3;
    for (let k = 0; k < P.count; k++) this.v(P.getX(k), P.getY(k), P.getZ(k));
    for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const body = new Shell(), wingF = new Shell(), carbon = new Shell();
  // the monocoque, nose and engine cover: one loft from the gearbox to the tip of the nose
  body.loft([[-2.3, 0.14, 0.14, 0.34], [-1.95, 0.24, 0.1, 0.5], [-1.4, 0.3, 0.08, 0.74], [-0.85, 0.34, 0.07, 0.92, 0.7], [-0.45, 0.36, 0.07, 0.98, 0.7], [-0.2, 0.38, 0.07, 0.78], [0.05, 0.4, 0.07, 0.6],
    [0.75, 0.38, 0.08, 0.6], [1.25, 0.3, 0.12, 0.55], [1.75, 0.23, 0.17, 0.47], [2.2, 0.16, 0.19, 0.37], [2.6, 0.08, 0.2, 0.28]]);
  // sidepods: full at the inlet, tucked in and falling away to the rear
  for (const s of [-1, 1]) body.loft([[-1.7, 0.1, 0.07, 0.2], [-1.2, 0.22, 0.07, 0.34], [-0.6, 0.3, 0.07, 0.5], [-0.05, 0.31, 0.09, 0.56], [0.38, 0.29, 0.2, 0.55], [0.5, 0.26, 0.26, 0.52]], s * 0.62, 12);
  // the fin on the engine cover (carries the number), mirrors, the rear wing and its endplates
  // (the bottom strip of the livery: a number tile for the rear wing's endplates, a name tile for the fin)
  const fin = (p) => { const u = (p[0] + 1.75) / 1.25, v = (p[1] - 0.8) / 0.3; return [0.125 + (p[2] > 0 ? u : 1 - u) * 0.375, 0.02 + v * 0.21]; };
  body.box(-1.75, -0.5, 0.8, 1.1, -0.012, 0.012, fin);
  for (const s of [-1, 1]) { body.box(0.44, 0.5, 0.63, 0.69, s * 0.52 - 0.07, s * 0.52 + 0.07); carbon.bar([0.47, 0.6, s * 0.36], [0.47, 0.66, s * 0.5], 0.012); }
  body.box(-2.55, -2.12, 0.86, 0.885, -0.52, 0.52); body.box(-2.5, -2.2, 0.72, 0.74, -0.52, 0.52);
  for (const s of [-1, 1]) body.box(-2.6, -2.05, 0.38, 0.92, s * 0.53 - 0.012, s * 0.53 + 0.012, (p) => { const u = (p[0] + 2.6) / 0.55, v = (p[1] - 0.38) / 0.54, outer = Math.abs(p[2]) > 0.53; return outer ? [(s > 0 ? u : 1 - u) * 0.125, 0.02 + v * 0.21] : [0.6, 0.24]; });
  carbon.box(-2.42, -2.3, 0.3, 0.74, -0.05, 0.05); carbon.box(-2.5, -2.15, 0.36, 0.385, -0.45, 0.45);
  // the front wing: main plane, two flaps a side, endplates
  wingF.box(2.18, 2.66, 0.075, 0.1, -0.92, 0.92);
  for (const s of [-1, 1]) { wingF.box(2.12, 2.42, 0.13, 0.15, s * 0.22, s * 0.9); wingF.box(2.06, 2.3, 0.19, 0.205, s * 0.26, s * 0.9); wingF.box(2.02, 2.68, 0.06, 0.27, s * 0.91 - 0.01, s * 0.91 + 0.01); }
  // carbon: the floor and its edges, the diffuser, the halo, suspension, the cockpit opening, the driver's shoulders
  carbon.box(-1.95, 1.35, 0.04, 0.075, -0.78, 0.78); carbon.box(-2.3, -1.95, 0.05, 0.22, -0.5, 0.5); carbon.box(1.35, 1.9, 0.05, 0.08, -0.3, 0.3);
  carbon.box(-0.1, 0.72, 0.585, 0.605, -0.25, 0.25);
  carbon.bar([1.02, 0.58, 0], [0.8, 0.84, 0], 0.03);
  for (const s of [-1, 1]) { let prev = [0.8, 0.84, 0]; for (let k = 1; k <= 6; k++) { const t = k / 6, p = [0.8 - t * 0.95, 0.84 - t * t * 0.06, s * Math.sin(t * 1.45) * 0.34]; carbon.bar(prev, p, 0.032); prev = p; } }
  for (const s of [-1, 1]) {
    for (const [x, y0, y1] of [[1.7, 0.2, 0.42], [-1.7, 0.2, 0.46]]) { carbon.bar([x + 0.28, y1, s * 0.22], [x, 0.44, s * 0.72], 0.016); carbon.bar([x - 0.3, y1, s * 0.22], [x, 0.44, s * 0.72], 0.016); carbon.bar([x + 0.25, y0, s * 0.2], [x, 0.26, s * 0.72], 0.016); carbon.bar([x - 0.28, y0, s * 0.2], [x, 0.26, s * 0.72], 0.016); }
    carbon.bar([1.7, 0.36, s * 0.72], [1.45, 0.4, s * 0.22], 0.014);
    carbon.box(0.3, 0.95, 0.07, 0.3, s * 0.72, s * 0.735); // the board ahead of the sidepod
  }
  const tyre = (w) => { const g = new THREE.CylinderGeometry(0.36, 0.36, w, 22, 1); g.rotateX(Math.PI / 2); return g; };
  const hub = new THREE.CylinderGeometry(0.23, 0.23, 0.02, 16); hub.rotateX(Math.PI / 2);
  const band = new THREE.RingGeometry(0.265, 0.315, 24);
  // the maker's name round the sidewall: a ring whose picture runs round it (u) from the inside edge to the outside (v)
  const brand = new THREE.RingGeometry(0.318, 0.352, 48, 1);
  { const uv = brand.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 1 - (k % 49) / 48, Math.floor(k / 49)); } // (clockwise seen from outside, so the words read the right way with their tops to the tread)
  const helmet = new THREE.SphereGeometry(0.135, 14, 10), visor = new THREE.SphereGeometry(0.139, 12, 6, -0.9, 1.8, 1.15, 0.5), stripe = new THREE.SphereGeometry(0.139, 12, 4, 0, Math.PI * 2, 0, 0.5);
  SHARED = {
    body: body.geometry(), wingF: wingF.geometry(), carbon: carbon.geometry(), tyreF: tyre(0.31), tyreR: tyre(0.38), hub, band, brand, helmet, visor, stripe,
    blob: new THREE.PlaneGeometry(6.6, 3.1).rotateX(-Math.PI / 2), light: new THREE.BoxGeometry(0.04, 0.12, 0.07),
    mCarbon: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.3 }),
    mTyre: new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.92 }),
    mHub: new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.35, metalness: 0.8 }),
    mVisor: new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.08, metalness: 0.9 }),
    mBlob: new THREE.MeshBasicMaterial({ map: tex(canvas(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.6, "rgba(0,0,0,0.8)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), { clamp: true }), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }),
    mBand: Object.fromEntries(Object.entries(TYRES).map(([k, t]) => [k, new THREE.MeshBasicMaterial({ color: t.color, side: THREE.DoubleSide })])),
  };
  return SHARED;
}

/** The livery for one car: a top view (nose to the right) and, along the bottom, the panel for the fin. */
/**
 * The paint of a car. sponsor: one advert for the whole car, or one for each part an advertiser can take:
 * { wing (across the rear wing), sidepod (both sidepods), nose (the front wing) }.
 */
/**
 * The tyre supplier: whoever has taken the tyres has its name round every sidewall (one at a time, as in the
 * sport). setTyreBrand(creative) before the cars are made; null leaves the tyres plain.
 */
const tyreBrand = { mat: null, tex: null, key: "" };
export function setTyreBrand(cr) {
  const key = cr ? (cr.short ?? cr.brand) + "|" + (cr.campaign ?? "") : "";
  if (key === tyreBrand.key) return;
  tyreBrand.tex?.dispose(); tyreBrand.mat?.dispose(); tyreBrand.mat = tyreBrand.tex = null; tyreBrand.key = key;
  if (!cr) return;
  const name = (cr.short ?? cr.brand).toUpperCase();
  tyreBrand.tex = tex(canvas(1024, 32, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.fillStyle = "#f4f4f4"; g.textAlign = "center"; g.textBaseline = "middle";
    let size = 26; g.font = `900 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; const m = g.measureText(name).width; if (m > W / 3 - 40) { size *= (W / 3 - 40) / m; g.font = `900 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; }
    for (const u of [1 / 6, 0.5, 5 / 6]) g.fillText(name, W * u, H / 2 + 1); // three times round the wheel
  }), { aniso: 4 });
  tyreBrand.mat = new THREE.MeshBasicMaterial({ map: tyreBrand.tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
}

export function liveryCanvas(team, driver, sponsor) {
  const part = sponsor && !sponsor.brand ? sponsor : { wing: sponsor, sidepod: sponsor, nose: sponsor };
  const label = (cr) => (cr ? cr.short ?? cr.brand : team.short.toUpperCase());
  sponsor = part.wing;
  const name = label(part.wing);
  const [base, accent, detail] = team.livery;
  return canvas(1024, 512, (g, W, H) => {
    const top = H * 0.75, X = (x) => U(x) * W, Z = (z) => (1 - (z + 1) / 2) * top;
    g.fillStyle = base; g.fillRect(0, 0, W, top);
    g.fillStyle = accent; g.strokeStyle = accent;
    switch (team.pattern) {
      case "sweep": g.beginPath(); g.moveTo(0, top * 0.1); g.bezierCurveTo(W * 0.35, top * 0.15, W * 0.55, top * 0.8, W, top * 0.72); g.lineTo(W, top); g.lineTo(0, top); g.closePath(); g.fill(); break;
      case "split": g.fillRect(0, top / 2, W, top / 2); g.fillStyle = detail; g.fillRect(0, top / 2 - 5, W, 10); break;
      case "chevron": for (let k = 0; k < 5; k++) { const x = W * (0.12 + k * 0.11); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + W * 0.09, top / 2); g.lineTo(x, top); g.lineTo(x + W * 0.045, top); g.lineTo(x + W * 0.135, top / 2); g.lineTo(x + W * 0.045, 0); g.closePath(); g.fill(); } break;
      case "band": g.fillRect(0, top * 0.41, W, top * 0.18); g.fillStyle = detail; g.fillRect(0, top * 0.39, W, top * 0.02); g.fillRect(0, top * 0.59, W, top * 0.02); break;
      case "fade": { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, accent); gr.addColorStop(0.55, base); g.fillStyle = gr; g.fillRect(0, 0, W, top); break; }
      case "wave": g.beginPath(); g.moveTo(0, top); for (let x = 0; x <= W; x += 8) g.lineTo(x, top * (0.55 + 0.22 * Math.sin(x / W * 9))); g.lineTo(W, top); g.closePath(); g.fill(); break;
      case "bolt": g.beginPath(); g.moveTo(W * 0.05, top * 0.2); g.lineTo(W * 0.45, top * 0.38); g.lineTo(W * 0.38, top * 0.52); g.lineTo(W * 0.95, top * 0.5); g.lineTo(W * 0.5, top * 0.68); g.lineTo(W * 0.58, top * 0.52); g.lineTo(W * 0.05, top * 0.42); g.closePath(); g.fill(); break;
    }
    // the wings and the nose tip in the detail colour, with the sponsor on both wings
    g.fillStyle = detail; g.fillRect(X(-2.62), 0, X(-2.1) - X(-2.62), top); g.fillRect(X(2.0), 0, X(2.7) - X(2.0), top);
    // the top view is mirrored on the car (canvas down is the car's left), so text is drawn flipped to read true:
    // "rear" reads from behind the car, "front" from ahead of it, "right" and "left" from that side
    const FACE = { rear: [-Math.PI / 2, 1, -1], front: [Math.PI / 2, 1, -1], right: [0, 1, -1], left: [0, -1, 1] };
    const text = (t, x, z, size, face, colr) => { const [rot, fx, fy] = FACE[face]; g.save(); g.translate(X(x), Z(z)); g.rotate(rot); g.scale(fx, fy); g.fillStyle = colr; g.font = `900 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 0, 0); g.restore(); };
    const ink = bright(detail) ? "#101010" : "#ffffff", ink2 = bright(base) ? "#101010" : "#ffffff";
    // the sponsor: its advert across the rear wing (read from behind), its name on the front wing and the sidepods
    if (sponsor) { g.save(); g.translate(X(-2.36), Z(0)); g.rotate(-Math.PI / 2); g.scale(1, -1); ads.draw(g, sponsor, -top * 0.28, -(X(-2.1) - X(-2.62)) / 2, top * 0.56, X(-2.1) - X(-2.62)); g.restore(); }
    else text(name, -2.34, 0, 30, "rear", ink);
    text(label(part.nose), 2.33, 0, 24, "front", ink);
    text(String(driver.no), 1.55, 0, 54, "front", ink2);
    for (const s of [-1, 1]) text(label(part.sidepod), -0.55, s * 0.62, 30, s > 0 ? "right" : "left", ink2); // on the sidepods
    // the team's logo on the engine cover, read from ahead (as the number is), and on the nose behind the number
    for (const [x, r] of [[-1.3, 0.34], [0.95, 0.2]]) { const L = teamLogo(team, 128), px = (X(r) - X(0)); g.save(); g.translate(X(x), Z(0)); g.rotate(Math.PI / 2); g.scale(1, -1); g.drawImage(L, -px, -px, px * 2, px * 2); g.restore(); }
    // the fin panel: number and code, once (the fin maps it for each side)
    g.fillStyle = base; g.fillRect(0, top, W, H - top);
    g.fillStyle = accent; g.fillRect(0, H - 14, W, 14);
    g.fillStyle = detail; g.fillRect(0, top, W * 0.125, H - top);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = ink; g.font = `900 ${String(driver.no).length > 1 ? 84 : 100}px system-ui, "Segoe UI", Arial, sans-serif`; g.fillText(String(driver.no), W * 0.0625, top + (H - top) / 2 - 6);
    g.fillStyle = ink2; g.font = `900 78px system-ui, "Segoe UI", Arial, sans-serif`; g.fillText(driver.code, W * 0.3125, top + (H - top) / 2 - 6);
  });
}
const bright = (hex) => { const c = col(hex); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.4; };

export class CarView {
  constructor(car, scene, quality = 2) {
    const S = shared(), d = car.driver, t = car.team;
    this.car = car;
    this.root = new THREE.Group(); this.root.name = "car-" + d.code;
    this.tex = tex(liveryCanvas(t, d, car.sponsor), { clamp: true, aniso: 8 });
    this.paint = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.32, metalness: 0.25, envMapIntensity: 1.3 });
    const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = false; this.body.add(o); return o; };
    this.body = new THREE.Group(); this.root.add(this.body);
    add(S.body, this.paint); this.wingF = add(S.wingF, this.paint); add(S.carbon, S.mCarbon);
    // the helmet in the driver's colours, with the name of whoever has taken the helmets on both sides
    const hs = car.sponsor?.helmet;
    this.helmetTex = hs ? tex(canvas(256, 128, (g, W, H) => {
      g.fillStyle = d.helmet[0]; g.fillRect(0, 0, W, H);
      const t = hs.short ?? hs.brand; g.fillStyle = bright(d.helmet[0]) ? "#101010" : "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
      let size = 30; g.font = `900 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; const m = g.measureText(t).width; if (m > 84) { size *= 84 / m; g.font = `900 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; }
      for (const u of [0.25, 0.75]) g.fillText(t, W * u, H * 0.56); // the sides of the head (the sphere's seam is at the back)
    }), { aniso: 4 }) : null;
    this.mHelmet = new THREE.MeshStandardMaterial({ color: hs ? 0xffffff : d.helmet[0], map: this.helmetTex, roughness: 0.25, metalness: 0.2 });
    this.mStripe = new THREE.MeshStandardMaterial({ color: d.helmet[1], roughness: 0.25, metalness: 0.2 });
    this.head = new THREE.Group(); this.head.position.set(0.3, 0.72, 0); this.body.add(this.head);
    for (const [g, m] of [[S.helmet, this.mHelmet], [S.stripe, this.mStripe], [S.visor, S.mVisor]]) this.head.add(new THREE.Mesh(g, m));
    this.head.children[2].rotation.y = Math.PI; // the visor faces forward (+x)
    // wheels: [x, z, front?]
    this.wheels = [];
    for (const [x, z, front] of [[1.7, -0.79, 1], [1.7, 0.79, 1], [-1.7, -0.76, 0], [-1.7, 0.76, 0]]) {
      const steer = new THREE.Group(); steer.position.set(x, 0.36, z); this.root.add(steer);
      const spin = new THREE.Group(); steer.add(spin);
      const w = front ? 0.31 : 0.38, ty = new THREE.Mesh(front ? S.tyreF : S.tyreR, S.mTyre); ty.castShadow = true; spin.add(ty);
      const side = Math.sign(z);
      const hub = new THREE.Mesh(S.hub, S.mHub); hub.position.z = side * (w / 2 + 0.004); spin.add(hub);
      const band = new THREE.Mesh(S.band, S.mBand[car.tyre]); band.position.z = side * (w / 2 + 0.006); spin.add(band);
      if (tyreBrand.mat) { const b = new THREE.Mesh(S.brand, tyreBrand.mat); b.position.z = side * (w / 2 + 0.005); if (side < 0) b.rotation.y = Math.PI; spin.add(b); }
      this.wheels.push({ steer, spin, band, front });
    }
    this.blob = new THREE.Mesh(S.blob, S.mBlob); this.blob.position.y = 0.02; this.blob.renderOrder = 2; this.root.add(this.blob);
    this.mLight = new THREE.MeshBasicMaterial({ color: 0x220000 });
    const rl = new THREE.Mesh(S.light, this.mLight); rl.position.set(-2.42, 0.34, 0); this.body.add(rl);
    this.tyre = car.tyre; this.spin = 0; this.shake = 0;
    this.root.matrixAutoUpdate = true;
    scene.add(this.root);
    this.quality = quality;
  }
  /** Follow the simulated car. t: time for blinking, wet: 0..1. */
  update(dt, t, wet = 0) {
    const c = this.car, r = this.root;
    r.visible = !c.cleared;
    if (!r.visible) return;
    r.position.set(c.x, c.y, c.z);
    // heading, then the road's pitch and bank, then the car's own roll
    r.rotation.set(0, 0, 0); r.rotation.order = "YZX";
    r.rotation.y = -c.h; r.rotation.z = c.pitch ?? 0; r.rotation.x = c.bank ?? 0;
    this.body.rotation.x = (c.roll ?? 0) * 0.6;
    this.body.rotation.z = -clamp((c.along ?? 0) / 55, -1, 1) * 0.012;
    this.body.position.y = -0.012 * Math.min(1, Math.abs(c.speed) / 80) + (c.surf >= 1 && c.surf <= 3 ? Math.sin(t * 60 + c.id) * 0.008 * Math.min(1, Math.abs(c.speed) / 20) : 0);
    this.body.position.y += c.jack ?? 0;
    this.spin += (c.speed / 0.36) * dt;
    for (const w of this.wheels) { w.spin.rotation.z = -this.spin * (c.lock && w.front ? 0.1 : 1); w.spin.visible = !c.wheelsOff; if (w.front) w.steer.rotation.y = -c.steer; }
    if (c.tyre !== this.tyre) { this.tyre = c.tyre; const m = shared().mBand[c.tyre]; for (const w of this.wheels) w.band.material = m; }
    this.wingF.visible = c.wing < 0.55;
    // the rain light: on in the wet, blinking when harvesting or in the pit lane under the limiter
    const blink = wet > 0.2 || c.inPit || (c.throttle < 0.2 && c.brake < 0.1 && Math.abs(c.speed) > 30 && !c.retired);
    const on = blink && Math.floor(t * 8) % 2 === 0;
    this.mLight.color.setRGB(on ? 8 : 0.15, 0, 0);
    this.head.rotation.y = -c.steer * 0.5;
    this.head.rotation.x = clamp((c.lat ?? 0) / 40, -1, 1) * 0.12;
  }
  dispose(scene) { scene.remove(this.root); this.tex.dispose(); this.paint.dispose(); this.mHelmet.dispose(); this.helmetTex?.dispose(); this.mStripe.dispose(); this.mLight.dispose(); }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
