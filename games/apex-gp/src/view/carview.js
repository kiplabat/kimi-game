// The cars as they are drawn: the shape from view/carmodel.js, painted per car from a livery drawn on a canvas —
// the team's colours and pattern from above and from both sides, the driver's number and code, the team's logo and
// its sponsors (adverts from the ads engine: rear wing, sidepods, nose, helmet, wheel covers). The wheels turn and
// steer; each wheel's face is one picture (its cover with whoever has taken the wheels, the sidewall with the
// compound's colour and the tyre supplier's name), which gives way to a smeared one when the wheel spins fast, as a
// camera would see it. Cars that are small in the picture are drawn from the simple shape. The rain light blinks in the wet.
import * as THREE from "three";
import { canvas, tex, col } from "./geo.js";
import { ads } from "kimi/game";
import { teamLogo } from "./logos.js";
import { TYRES } from "../sim/car.js";
import { carModel, LIVERY, WHEEL, AXLES } from "./carmodel.js";

const FONT = `system-ui, "Segoe UI", Arial, sans-serif`;
const bright = (hex) => { const c = col(hex); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.4; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  SHARED = {
    blob: new THREE.PlaneGeometry(6.6, 3.1).rotateX(-Math.PI / 2), light: new THREE.BoxGeometry(0.05, 0.11, 0.09),
    mCarbon: new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.42, metalness: 0.35 }),
    mFar: new THREE.MeshStandardMaterial({ color: 0x151619, roughness: 0.8 }),
    mBlob: new THREE.MeshBasicMaterial({ map: tex(canvas(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.6, "rgba(0,0,0,0.8)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), { clamp: true }), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }),
  };
  return SHARED;
}

// ---------------------------------------------------------------------------------------- the wheels
/**
 * The tyre supplier: whoever has taken the tyres has its name round every sidewall (one at a time, as in the
 * sport). setTyreBrand(creative) before the cars are made; null: each sidewall carries the name on its wheel's cover.
 */
let tyreName = "";
export function setTyreBrand(cr) { tyreName = cr ? (cr.short ?? cr.brand).toUpperCase() : ""; }

/** Text set round a circle, tops outwards, centred on the angle `at` (radians, canvas sense: 0 to the right, clockwise). */
function arcText(g, str, cx, cy, r, at, size, colr, weight = 900) {
  g.save(); g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = colr; g.textAlign = "center"; g.textBaseline = "middle";
  const gap = size * 0.06, w = [...str].map((ch) => g.measureText(ch).width + gap), total = w.reduce((a, b) => a + b, 0);
  let a = at - total / r / 2;
  [...str].forEach((ch, k) => { a += w[k] / r / 2; g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a += w[k] / r / 2; });
  g.restore();
}
/**
 * A wheel's face: the cover in the advertiser's colours with its name round it, and the tyre's sidewall round that
 * with the compound's stripe and the supplier's name. blur: as it looks spinning (rings, nothing to read).
 */
function wheelFace(size, compound, cover, tyre, blur) {
  return canvas(size, size, (g, W) => {
    const c = W / 2, m = W / (WHEEL.face * 2), R = WHEEL.r * m, rim = WHEEL.rim * m, bg = cover?.bg ?? "#1a1c21", fg = cover?.fg ?? "#f2f2f2", acc = cover?.accent ?? fg, name = cover ? (cover.short ?? cover.brand) : "";
    const ring = (r0, r1, colr, alpha = 1) => { g.save(); g.globalAlpha = alpha; g.fillStyle = colr; g.beginPath(); g.arc(c, c, r1, 0, 6.2832); g.arc(c, c, r0, 0, 6.2832, true); g.fill("evenodd"); g.restore(); };
    g.fillStyle = "#131315"; g.fillRect(0, 0, W, W);
    ring(rim, R, "#19191c"); ring(R - 0.02 * m, R, "#101012");
    // the compound: a stripe round the sidewall, broken into two long arcs when the wheel is still
    const cc = "#" + new THREE.Color(TYRES[compound]?.color ?? 0xffffff).getHexString(), s0 = (WHEEL.r - 0.05) * m, s1 = (WHEEL.r - 0.034) * m;
    if (blur) ring(s0, s1, cc, 0.8);
    else { g.strokeStyle = cc; g.lineWidth = s1 - s0; for (const a of [0.35, Math.PI + 0.35]) { g.beginPath(); g.arc(c, c, (s0 + s1) / 2, a, a + Math.PI - 0.7); g.stroke(); } }
    const wall = tyre || name.toUpperCase(), rw = (WHEEL.rim + 0.05) * m, ws = 0.052 * m;
    if (wall) { if (blur) ring(rw - ws * 0.36, rw + ws * 0.36, "#e8e8e8", 0.3); else for (const a of [-Math.PI / 2, Math.PI / 2]) arcText(g, wall, c, c, rw, a, ws, "#ececec"); }
    // the cover
    g.fillStyle = bg; g.beginPath(); g.arc(c, c, rim - 0.006 * m, 0, 6.2832); g.fill();
    ring(rim - 0.03 * m, rim - 0.008 * m, acc, 0.95);
    const shade = g.createRadialGradient(c - rim * 0.3, c - rim * 0.35, rim * 0.1, c, c, rim); shade.addColorStop(0, "rgba(255,255,255,0.16)"); shade.addColorStop(1, "rgba(0,0,0,0.22)");
    g.fillStyle = shade; g.beginPath(); g.arc(c, c, rim - 0.006 * m, 0, 6.2832); g.fill();
    if (name) {
      const rt = rim * 0.62; let ts = rim * 0.3; g.font = `900 ${ts}px ${FONT}`; const tw = g.measureText(name).width * 1.08; if (tw > rt * 2.5) ts *= (rt * 2.5) / tw;
      if (blur) ring(rt - ts * 0.34, rt + ts * 0.34, fg, 0.42); else for (const a of [-Math.PI / 2, Math.PI / 2]) arcText(g, name, c, c, rt, a, ts, fg);
    }
    // the nut and the ring of the hub
    ring(rim * 0.2, rim * 0.235, acc, 0.9); g.fillStyle = "#0c0c0e"; g.beginPath(); g.arc(c, c, rim * 0.2, 0, 6.2832); g.fill();
    g.fillStyle = "#3a3d44"; g.beginPath(); g.arc(c, c, rim * 0.1, 0, 6.2832); g.fill();
  });
}
const wheelMats = new Map();
/** The two materials of a wheel (still, and spinning) for a cover, a compound and the tyre supplier of the day. Shared between cars. */
function wheelMaterials(cover, compound, quality) {
  const key = `${cover ? (cover.short ?? cover.brand) + (cover.bg ?? "") + (cover.fg ?? "") + (cover.campaign ?? "") : "-"}|${compound}|${tyreName}|${quality >= 3 ? 512 : 256}`;
  let m = wheelMats.get(key);
  if (!m) {
    if (wheelMats.size > 90) { for (const x of wheelMats.values()) { x.sharp.map.dispose(); x.sharp.dispose(); x.blur.map.dispose(); x.blur.dispose(); } wheelMats.clear(); } // (adverts changed many times: start again)
    const mk = (size, blur) => new THREE.MeshStandardMaterial({ map: tex(wheelFace(size, compound, cover, tyreName, blur), { clamp: true, aniso: blur ? 2 : 8 }), roughness: 0.72, metalness: 0.08 });
    m = { sharp: mk(quality >= 3 ? 512 : 256, false), blur: mk(64, true) }; wheelMats.set(key, m);
  }
  return m;
}

// ---------------------------------------------------------------------------------------- the paint
/**
 * The paint of a car, as one picture of three views: from above at the top (nose to the right), from the
 * right below it and from the left below that (each read the right way round from its side).
 * sponsor: one advert for the whole car, or one for each part an advertiser can take:
 * { wing (across the rear wing), sidepod (both sidepods), nose (the front wing) }. k: 1, or more for more detail (1.5 at High, 2 at Ultra).
 */
export function liveryCanvas(team, driver, sponsor, k = 1) {
  const part = sponsor && !sponsor.brand ? sponsor : { wing: sponsor, sidepod: sponsor, nose: sponsor };
  const label = (cr) => (cr ? cr.short ?? cr.brand : team.short.toUpperCase());
  const [base, accent, detail] = team.livery;
  return canvas(Math.round(1024 * k), Math.round(512 * k), (g, W, H) => {
    const top = H * LIVERY.top, ph = H * LIVERY.side, span = LIVERY.x1 - LIVERY.x0;
    const X = (x) => ((x - LIVERY.x0) / span) * W, Z = (z) => (1 - (z + 1) / 2) * top;
    const ink = bright(detail) ? "#101010" : "#ffffff", ink2 = bright(base) ? "#101010" : "#ffffff", ink3 = bright(accent) ? "#101010" : "#ffffff";
    // ---- from above
    g.fillStyle = base; g.fillRect(0, 0, W, top);
    g.fillStyle = accent; g.strokeStyle = accent;
    switch (team.pattern) {
      case "sweep": g.beginPath(); g.moveTo(0, top * 0.1); g.bezierCurveTo(W * 0.35, top * 0.15, W * 0.55, top * 0.8, W, top * 0.72); g.lineTo(W, top); g.lineTo(0, top); g.closePath(); g.fill(); break;
      case "split": g.fillRect(0, top / 2, W, top / 2); g.fillStyle = detail; g.fillRect(0, top / 2 - 2 * k, W, 4 * k); break;
      case "chevron": for (let q = 0; q < 5; q++) { const x = W * (0.12 + q * 0.11); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + W * 0.09, top / 2); g.lineTo(x, top); g.lineTo(x + W * 0.045, top); g.lineTo(x + W * 0.135, top / 2); g.lineTo(x + W * 0.045, 0); g.closePath(); g.fill(); } break;
      case "band": g.fillRect(0, top * 0.41, W, top * 0.18); g.fillStyle = detail; g.fillRect(0, top * 0.39, W, top * 0.02); g.fillRect(0, top * 0.59, W, top * 0.02); break;
      case "fade": { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, accent); gr.addColorStop(0.55, base); g.fillStyle = gr; g.fillRect(0, 0, W, top); break; }
      case "wave": g.beginPath(); g.moveTo(0, top); for (let x = 0; x <= W; x += 8) g.lineTo(x, top * (0.55 + 0.22 * Math.sin(x / W * 9))); g.lineTo(W, top); g.closePath(); g.fill(); break;
      case "bolt": g.beginPath(); g.moveTo(W * 0.05, top * 0.2); g.lineTo(W * 0.45, top * 0.38); g.lineTo(W * 0.38, top * 0.52); g.lineTo(W * 0.95, top * 0.5); g.lineTo(W * 0.5, top * 0.68); g.lineTo(W * 0.58, top * 0.52); g.lineTo(W * 0.05, top * 0.42); g.closePath(); g.fill(); break;
    }
    // the wings and the nose tip in the detail colour
    g.fillStyle = detail; g.fillRect(0, 0, X(-2.04), top); g.fillRect(X(1.96), 0, W - X(1.96), top);
    // Things are placed in metres and drawn in centimetres (the picture has more dots along the car than across it).
    // The view from above is mirrored on the car (down the canvas is the car's left), so text is drawn flipped to
    // read true: "rear" reads from behind the car, "front" from ahead of it, "right" and "left" from that side.
    const FACE = { rear: [-Math.PI / 2, 1, -1], front: [Math.PI / 2, 1, -1], right: [0, 1, -1], left: [0, -1, 1] };
    const onTop = (x, z, face, fn) => { const [rot, fx, fy] = FACE[face]; g.save(); g.translate(X(x), Z(z)); g.scale(W / span / 100, top / 2 / 100); g.rotate(rot); g.scale(fx, fy); fn(); g.restore(); };
    const write = (t, cm, colr, max) => { g.fillStyle = colr; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${cm}px ${FONT}`; const m = g.measureText(t).width; if (max && m > max) g.font = `900 ${(cm * max) / m}px ${FONT}`; g.fillText(t, 0, 0); };
    // the sponsors: an advert across the rear wing (read from behind), names on the front wing and on top of the sidepods
    if (part.wing) onTop(-2.4, 0, "rear", () => ads.draw(g, part.wing, -49, -17, 98, 34)); else onTop(-2.4, 0, "rear", () => write(label(null), 17, ink, 92));
    for (const s of [-1, 1]) onTop(2.5, s * 0.52, "front", () => write(label(part.nose), 10, ink, 62)); // (on the front wing, each side of the nose)
    onTop(1.5, 0, "front", () => write(String(driver.no), 27, ink2));
    for (const s of [-1, 1]) onTop(-0.5, s * 0.62, s > 0 ? "right" : "left", () => write(label(part.sidepod), 15, ink2, 120));
    // the team's logo on the engine cover and on the nose behind the number
    for (const [x, r] of [[-1.3, 13], [0.98, 13]]) onTop(x, 0, "front", () => g.drawImage(teamLogo(team, 128), -r, -r, r * 2, r * 2));
    // ---- from each side
    for (const side of [0, 1]) { // 0: the right-hand side, 1: the left
      const y0 = top + side * ph, PX = (x) => (side ? W - X(x) : X(x)), PY = (y) => y0 + ph * (1 - y / LIVERY.yTop);
      const poly = (pts, colr) => { g.fillStyle = colr; g.beginPath(); pts.forEach(([x, y], q) => (q ? g.lineTo(PX(x), PY(y)) : g.moveTo(PX(x), PY(y)))); g.closePath(); g.fill(); };
      const at = (x, y, fn) => { g.save(); g.translate(PX(x), PY(y)); g.scale(W / span / 100, ph / LIVERY.yTop / 100); fn(); g.restore(); };
      g.save(); g.beginPath(); g.rect(0, y0, W, ph); g.clip();
      g.fillStyle = base; g.fillRect(0, y0, W, ph);
      switch (team.pattern) {
        case "split": case "band": poly([[-2.75, 0], [2.75, 0], [2.75, 0.3], [-2.75, 0.34]], accent); poly([[-2.75, 0.34], [2.75, 0.3], [2.75, 0.325], [-2.75, 0.37]], detail); break;
        case "chevron": for (let q = 0; q < 4; q++) poly([[-1.9 + q * 0.62, 0], [-1.62 + q * 0.62, 0], [-1.22 + q * 0.62, 1.2], [-1.5 + q * 0.62, 1.2]], accent); break;
        case "fade": { const gr = g.createLinearGradient(PX(-2.75), 0, PX(0.6), 0); gr.addColorStop(0, accent); gr.addColorStop(1, base); g.fillStyle = gr; g.fillRect(0, y0, W, ph); break; }
        default: poly([[-2.75, 0], [-2.75, 1.2], [-1.7, 1.2], [-0.5, 0.42], [1.2, 0.2], [2.75, 0.12], [2.75, 0]], accent); poly([[-1.7, 1.2], [-1.58, 1.2], [-0.42, 0.45], [1.2, 0.225], [2.75, 0.145], [2.75, 0.12], [1.2, 0.2], [-0.5, 0.42]], detail);
      }
      // the endplates of both wings in the detail colour, the number on the rear one
      poly([[-2.75, 0.3], [-1.99, 0.3], [-1.99, 1.0], [-2.75, 1.0]], detail); poly([[1.96, 0], [2.75, 0], [2.75, 0.36], [1.96, 0.36]], detail);
      at(-2.37, 0.66, () => write(String(driver.no), 34, ink, 50));
      // on the fin: the driver's code; on the sidepod: its sponsor; on the nose: the number; by the cockpit: the team's logo
      at(-1.47, 0.83, () => write(driver.code, 19, team.pattern === "fade" || !["split", "band", "chevron"].includes(team.pattern) ? ink3 : ink2, 62));
      at(-0.42, 0.3, () => write(label(part.sidepod), 19, ["split", "band"].includes(team.pattern) ? ink3 : ["chevron", "fade"].includes(team.pattern) ? ink2 : ink3, 128));
      at(1.56, 0.36, () => write(String(driver.no), 15, ink2));
      at(0.4, 0.47, () => g.drawImage(teamLogo(team, 128), -9, -9, 18, 18));
      g.restore();
    }
  });
}
/** The helmet, unrolled: the driver's colours, a stripe over the top, the visor at the front, and whoever has taken the helmets on both sides. */
function helmetCanvas(d, hs) {
  return canvas(256, 128, (g, W, H) => {
    g.fillStyle = d.helmet[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = d.helmet[1]; g.fillRect(0, 0, W, H * 0.17); g.fillRect(0, H * 0.72, W, H * 0.06);
    g.fillStyle = "#07090c"; g.beginPath(); g.roundRect(W * 0.31, H * 0.36, W * 0.38, H * 0.19, H * 0.08); g.fill(); // the visor (the front of the helmet is the middle of the picture)
    g.fillStyle = "rgba(160,200,255,0.25)"; g.fillRect(W * 0.33, H * 0.385, W * 0.34, H * 0.03);
    g.fillStyle = "#0d0e11"; g.fillRect(0, H * 0.86, W, H * 0.14);
    if (hs) { const t = hs.short ?? hs.brand; g.fillStyle = bright(d.helmet[0]) ? "#101010" : "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle"; let size = 22; g.font = `900 ${size}px ${FONT}`; const m = g.measureText(t).width; if (m > 62) { size *= 62 / m; g.font = `900 ${size}px ${FONT}`; }
      for (const u of [0.16, 0.84]) g.fillText(t, W * u, H * 0.47); } // the sides of the head (the seam is at the back)
  });
}

export class CarView {
  /** quality: the level the picture is drawn at (0..3): from 2 the paint has a clear coat and more detail. */
  constructor(car, scene, quality = 2) {
    const S = shared(), M = carModel(), d = car.driver, t = car.team;
    this.car = car; this.quality = quality;
    this.root = new THREE.Group(); this.root.name = "car-" + d.code;
    this.tex = tex(liveryCanvas(t, d, car.sponsor, [1, 1, 1.5, 2][quality] ?? 1), { clamp: true, aniso: 8 });
    this.paint = quality >= 2
      ? new THREE.MeshPhysicalMaterial({ map: this.tex, roughness: 0.38, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.35 })
      : new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.3, metalness: 0.25, envMapIntensity: 1.3 });
    // ---- close up
    this.nearG = new THREE.Group(); this.root.add(this.nearG);
    this.body = new THREE.Group(); this.nearG.add(this.body);
    const add = (g, m, cast = true, to = this.body) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = false; to.add(o); return o; };
    add(M.near.body, this.paint); this.wingF = add(M.near.wingF, this.paint); add(M.near.carbon, S.mCarbon, false);
    // the helmet in the driver's colours, with the name of whoever has taken the helmets on both sides
    this.helmetTex = tex(helmetCanvas(d, car.sponsor?.helmet), { aniso: 4 });
    this.mHelmet = new THREE.MeshStandardMaterial({ map: this.helmetTex, roughness: 0.22, metalness: 0.15 });
    this.head = add(M.helmet, this.mHelmet, false); this.head.position.set(0.3, 0.74, 0);
    // the steering wheel: only for the view from the cockpit
    this.steering = add(M.steering, S.mCarbon, false); this.steering.position.set(0.7, 0.67, 0); this.steering.visible = false;
    // wheels: [x, z, front?]; each is one mesh whose outer face is its picture
    this.wheels = []; this.tyre = car.tyre; this.blurred = false;
    const wm = (this.wm = wheelMaterials(car.sponsor?.wheel ?? null, car.tyre, quality));
    for (const [x, z, front] of AXLES) {
      const steer = new THREE.Group(); steer.position.set(x, WHEEL.r, z); this.nearG.add(steer);
      const spin = new THREE.Group(); steer.add(spin);
      const mesh = new THREE.Mesh(front ? M.near.tyreF : M.near.tyreR, wm.sharp); mesh.castShadow = true; if (z < 0) mesh.rotation.y = Math.PI; spin.add(mesh);
      this.wheels.push({ steer, spin, mesh, front });
    }
    this.mLight = new THREE.MeshBasicMaterial({ color: 0x220000 });
    const rl = new THREE.Mesh(S.light, this.mLight); rl.position.set(-2.52, 0.25, 0); this.body.add(rl);
    // ---- from a distance
    this.farG = new THREE.Group(); this.farG.visible = false; this.root.add(this.farG);
    add(M.far.body, this.paint, true, this.farG); add(M.far.dark, S.mFar, true, this.farG);
    this.blob = new THREE.Mesh(S.blob, S.mBlob); this.blob.position.y = 0.02; this.blob.renderOrder = 2; this.root.add(this.blob);
    this.spin = 0; this.near = true; this.allow = true; this.size = 0;
    scene.add(this.root);
  }
  /**
   * Only so many cars are drawn in full at once: the ones that are biggest in the picture (4 at Low, 6 at Medium,
   * 8 at High, 12 at Ultra). Call once a frame, before the cars are updated. A full grid in one shot then costs
   * about what six cars used to.
   */
  static budget(views, cam, quality = 2) {
    const k = Math.tan((cam.fov * Math.PI) / 360) / 0.577, max = [4, 6, 8, 12][quality] ?? 8, P = cam.position;
    for (const v of views) { const c = v.car; v.size = Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z) * k - (v.near ? 4 : 0); } // (how big it is in the picture: its distance, as through a 60° lens; a car drawn in full keeps its place a little longer)
    const order = views.filter((v) => !v.car.cleared).sort((a, b) => a.size - b.size);
    order.forEach((v, i) => { v.allow = i < max; });
  }
  /** Follow the car. t: time for blinking, wet: 0..1, cam: the camera (cars that are small in its picture are drawn simply). */
  update(dt, t, wet = 0, cam = null) {
    const c = this.car, r = this.root;
    r.visible = !c.cleared;
    if (!r.visible) return;
    r.position.set(c.x, c.y, c.z);
    // heading, then the road's pitch and bank, then the car's own roll
    r.rotation.set(0, 0, 0); r.rotation.order = "YZX";
    r.rotation.y = -c.h; r.rotation.z = c.pitch ?? 0; r.rotation.x = c.bank ?? 0;
    if (cam) { // drawn in full when it is big enough in the picture and among the biggest (budget)
      const near = this.allow && this.size < 90;
      if (near !== this.near) { this.near = near; this.nearG.visible = near; this.farG.visible = !near; }
    }
    this.spin += (c.speed / WHEEL.r) * dt;
    if (!this.near) return;
    this.body.rotation.x = (c.roll ?? 0) * 0.6;
    this.body.rotation.z = -clamp((c.along ?? 0) / 55, -1, 1) * 0.012;
    this.body.position.y = -0.012 * Math.min(1, Math.abs(c.speed) / 80) + (c.surf >= 1 && c.surf <= 3 ? Math.sin(t * 60 + c.id) * 0.008 * Math.min(1, Math.abs(c.speed) / 20) : 0);
    this.body.position.y += c.jack ?? 0;
    if (c.tyre !== this.tyre) { this.tyre = c.tyre; this.wm = wheelMaterials(c.sponsor?.wheel ?? null, c.tyre, this.quality); this.blurred = null; }
    // a wheel turning fast is a blur to any camera: its picture changes to the smeared one
    const blur = Math.abs(c.speed) > (this.blurred ? 11 : 15);
    if (blur !== this.blurred) { this.blurred = blur; for (const w of this.wheels) w.mesh.material = blur && !(c.lock && w.front) ? this.wm.blur : this.wm.sharp; }
    for (const w of this.wheels) { w.spin.rotation.z = -this.spin * (c.lock && w.front ? 0.1 : 1); w.spin.visible = !c.wheelsOff; if (w.front) w.steer.rotation.y = -c.steer; }
    this.wingF.visible = c.wing < 0.55;
    // the rain light: on in the wet, blinking when harvesting or in the pit lane under the limiter
    const blink = wet > 0.2 || c.inPit || (c.throttle < 0.2 && c.brake < 0.1 && Math.abs(c.speed) > 30 && !c.retired);
    const on = blink && Math.floor(t * 8) % 2 === 0;
    this.mLight.color.setRGB(on ? 8 : 0.15, 0, 0);
    this.head.rotation.y = -c.steer * 0.5;
    this.head.rotation.x = clamp((c.lat ?? 0) / 40, -1, 1) * 0.12;
    if (this.steering.visible) this.steering.rotation.x = c.steer * 2.4;
  }
  dispose(scene) { scene.remove(this.root); this.tex.dispose(); this.paint.dispose(); this.mHelmet.dispose(); this.helmetTex.dispose(); this.mLight.dispose(); }
}
