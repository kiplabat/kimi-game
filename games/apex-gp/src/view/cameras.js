// Camera views: behind the car (near and far), on board (above the driver, in the cockpit, on the nose,
// on the front wing), looking back, the trackside television cameras (the nearest one with a clear view follows
// the car and zooms), the cameras set into the track that the cars pass over, a helicopter, and a slow orbit. One key steps through them; another looks behind.
//
// The cars given to update() are the ones that are drawn (view/between.js: placed between two steps of the
// simulation), and nothing here is tied to the screen's rate. A camera that is not fixed to the car turns with the
// road, not with the car's own heading, so a correction at the wheel or a spin does not swing the picture.
import * as THREE from "three";

export const VIEWS = [
  { id: "chase", name: "Chase" }, { id: "far", name: "Chase (far)" }, { id: "tcam", name: "On board" }, { id: "cockpit", name: "Cockpit" },
  { id: "nose", name: "Nose" }, { id: "wing", name: "Front wing" }, { id: "tv", name: "Trackside TV" }, { id: "kerb", name: "Track camera" }, { id: "heli", name: "Helicopter" }, { id: "orbit", name: "Orbit" },
];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// How much of the way to go in this frame, so that a camera settles at the same pace whatever the screen's rate is.
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const _v = new THREE.Vector3();

export class Cameras {
  constructor(camera, tv) {
    this.cam = camera; this.tv = tv ?? []; this.view = "chase"; this.h = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.spot = null; this.spotT = 0; this.orbit = 0; this.fov = 60; this.car = null; this.snap = true; this.shake = 0;
    /** A second car to keep in the picture with the first (the television director sets it for fights and groups). */
    this.also = null;
    this.ground = null; // the camera in the track the picture is on: { x, y, z, i }
    /** The height of the buildings that stand beside the track (a street circuit): the helicopter stays above them. */
    this.roof = 0;
    this.centre = new THREE.Vector3(); this.yaw = 0; this.apart = 0; this.oh = 0; this.blind = 0; this.lookT = 0; this.tunnel = false;
    /** True for the frame in which the picture changed to another camera (a cut, not a movement). */
    this.cut = false;
  }
  /**
   * Can a camera at sp see a car? Between the two there must be nothing but track: the line of sight is walked, and
   * every step of it has to lie between the walls (fences, buildings and stands all stand behind them). The last
   * few metres at the camera are its own mounting.
   */
  sees(sp, car, T) {
    const n = T.n, a = car.i, steps = 9;
    let span = sp.i - a; if (span > n / 2) span -= n; if (span < -n / 2) span += n;
    const dir = Math.sign(span) || 1, len = Math.abs(span);
    let j = 0;
    for (let k = 1; k < steps; k++) {
      const u = k / steps, x = car.x + (sp.x - car.x) * u, z = car.z + (sp.z - car.z) * u;
      // the nearest place on the track between the car and the camera (it only moves on, as the line does)
      let best = 1e18, bj = j;
      for (let q = j; q <= len; q++) { const i = T.idx(a + dir * q), d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < best) { best = d; bj = q; } else if (d > best + 900) break; }
      j = bj; const i = T.idx(a + dir * j), off = (x - T.x[i]) * -Math.sin(T.h[i]) + (z - T.z[i]) * Math.cos(T.h[i]);
      if (u < 0.86 && (off > T.limR[i] - 0.3 || off < -(T.limL[i] - 0.3))) return false;
    }
    return true;
  }
  set(view) { this.view = view; this.snap = true; }
  next(dir = 1) { const i = VIEWS.findIndex((v) => v.id === this.view); this.set(VIEWS[(i + dir + VIEWS.length) % VIEWS.length].id); return VIEWS.find((v) => v.id === this.view).name; }
  get onboard() { return ["tcam", "cockpit", "nose", "wing"].includes(this.view); }

  update(dt, car, T, back = false) {
    const cam = this.cam;
    if (car !== this.car) { this.car = car; this.snap = true; this.spot = null; }
    const ch = Math.cos(car.h), sh = Math.sin(car.h), v = Math.abs(car.speed);
    const up = new THREE.Vector3(0, 1, 0);
    let fov = 60, view = this.view, steady = true;
    const inTunnel = T.tun?.[car.i] === 1;
    if (view === "heli" || view === "orbit") { if (inTunnel !== this.tunnel) this.snap = true; if (inTunnel) view = "far"; } // nothing can be seen through a tunnel's roof: a cut to the camera behind the car, and a cut back
    this.tunnel = inTunnel;
    const at = (f, u, r) => new THREE.Vector3(car.x + ch * f - sh * r, car.y + u, car.z + sh * f + ch * r);
    // which way the road runs where the car is (the pictures from above and around the car turn with this)
    const road = T.h[car.i] ?? car.h;
    if (view === "chase" || view === "far") {
      // follow where the car is going, a little behind its turning, so that slides can be seen
      const vh = v > 6 ? Math.atan2(car.vz, car.vx) : car.h, target = car.h + wrap(vh - car.h) * 0.35;
      this.h = this.snap ? target : this.h + wrap(target - this.h) * ease(5.5, dt);
      const dist = (view === "far" ? 10.5 : 6.4) + v * 0.012, hgt = view === "far" ? 3.6 : 2.05, c = Math.cos(this.h), s = Math.sin(this.h), dir = back ? -1 : 1;
      const want = new THREE.Vector3(car.x - c * dist * dir, car.y + hgt, car.z - s * dist * dir);
      if (this.snap) this.pos.copy(want); else { this.pos.x = want.x; this.pos.z = want.z; this.pos.y += (want.y - this.pos.y) * ease(6, dt); }
      this.look.set(car.x + c * 5 * dir, car.y + 1.0, car.z + s * 5 * dir);
      fov = 62 + Math.min(14, v * 0.13); steady = false;
    } else if (this.onboard) {
      const P = { tcam: [-0.35, 1.18, 0], cockpit: [0.28, 0.83, 0], nose: [1.95, 0.52, 0], wing: [2.35, 0.34, -0.55] }[view];
      const pitch = car.pitch ?? 0, bank = car.bank ?? 0;
      const p = at(P[0], P[1] + P[0] * Math.sin(pitch) + (car.jack ?? 0), P[2]);
      this.pos.copy(p);
      const dir = back ? -1 : 1, steerLook = view === "cockpit" ? car.steer * 0.9 : 0;
      this.look.set(p.x + (ch * 20 - sh * steerLook * 20) * dir, p.y + 20 * Math.sin(pitch) * dir - (view === "tcam" ? 1.6 : 0.4), p.z + (sh * 20 + ch * steerLook * 20) * dir);
      up.set(-sh * Math.sin(bank), Math.cos(bank), ch * Math.sin(bank)); // roll with the banking
      fov = (view === "cockpit" ? 68 : view === "tcam" ? 66 : 74) + Math.min(10, v * 0.09); steady = false;
      if (back) this.pos.copy(at(-2.3, 1.0, 0));
    } else if (view === "tv") {
      // A camera the car is coming towards that can see it: the one furthest up the road, so that it has the car
      // for as long as possible (it comes, passes and goes). The picture stays with that camera for as long as it
      // has the car, and changes only when the car has gone by or something has come between them.
      this.lookT -= dt;
      const score = (sp) => { const g = T.gap(car.s, sp.i * T.ds); return g > -sp.reach * 0.3 && g < sp.reach ? Math.abs(g - sp.reach * 0.8) + ((T.tun?.[sp.i] === 1) !== inTunnel ? 1e6 : 0) : 1e9; }; // (a camera in a tunnel for a car in it, and only then)
      const good = (sp) => !!sp && !sp.crane && score(sp) < 1e5;
      let sp = this.spot;
      if (!sp || this.lookT <= 0) {
        this.lookT = 0.25;
        const seen = good(sp) && this.sees(sp, car, T);
        this.blind = seen ? 0 : this.blind + 0.25;
        if (!sp || !good(sp) || this.blind > 0.45) {
          let best = null, bs = 1e9;
          for (const q of this.tv) { const sc = score(q) - (q === sp ? 45 : 0); if (sc < bs && sc < 1e5 && this.sees(q, car, T)) { bs = sc; best = q; } }
          if (best && best !== sp) { sp = this.spot = best; this.blind = 0; this.snap = true; }
          else if (!sp || !sp.crane) { // no camera has it: a camera on a wire over the road, which follows the car until one does
            const s0 = car.s - (inTunnel ? 26 : 60), p = T.pos(s0, 0);
            sp = this.spot = { crane: true, s: s0, x: p.x, y: p.y + (inTunnel ? 2.7 : 8.5), z: p.z, i: T.idx(Math.round(s0 / T.ds)), reach: 200 }; this.snap = true;
          }
        }
      }
      if (sp.crane) { // it runs along over the road behind the car, without ever jumping
        const want = car.s - (inTunnel ? 26 : 60); let d = want - sp.s; if (d > T.L / 2) d -= T.L; if (d < -T.L / 2) d += T.L;
        sp.s += d * ease(2.2, dt);
        const p = T.pos(sp.s, 0), hy = p.y + (inTunnel ? 2.7 : 8.5);
        sp.x = p.x; sp.z = p.z; sp.y += (hy - sp.y) * ease(3, dt); sp.i = T.idx(Math.round(sp.s / T.ds));
      }
      this.pos.set(sp.x, sp.y, sp.z);
      const lead = clamp(v * 0.12, 0, 9);
      let tx = car.x + ch * lead, tz = car.z + sh * lead, half = 11;
      // two cars: aim between them and open the lens until both are in the picture
      const o = this.also, apart = o ? Math.hypot(o.x - car.x, o.z - car.z) : 1e9;
      if (o && apart < 170) { tx = (car.x + o.x) / 2; tz = (car.z + o.z) / 2; half = 9 + apart * 0.62; }
      if (this.snap) this.look.set(tx, car.y + 0.6, tz); else this.look.lerp(_v.set(tx, car.y + 0.6, tz), ease(9, dt));
      const d = Math.hypot(sp.x - tx, sp.z - tz, sp.y - car.y);
      fov = clamp((2 * Math.atan(half / Math.max(d, 8)) * 180) / Math.PI, 7, 58);
    } else if (view === "kerb") {
      // a camera set into the track, on the line the cars take: the car comes at it and goes over the top. It stays
      // where it is and looks up the road; when the car has gone it is the next one ahead.
      let gs = this.ground;
      const gapTo = gs ? T.gap(car.s, gs.i * T.ds) : -99;
      if (!gs || gapTo < -14 || gapTo > 190 || this.snap) {
        const i = T.idx(car.i + Math.round(clamp(55 + v * 1.1, 60, 150) / T.ds)), d = T.line?.[i] ?? 0, hh = T.h[i];
        gs = this.ground = { i, x: T.x[i] - Math.sin(hh) * d, z: T.z[i] + Math.cos(hh) * d, y: T.y[i] + 0.16, h: hh }; this.snap = true;
      }
      this.pos.set(gs.x, gs.y, gs.z);
      const far = Math.hypot(car.x - gs.x, car.z - gs.z);
      // it watches the car come, and holds its aim for the last metres so that the car passes over it
      const aim = far > 9 && T.gap(car.s, gs.i * T.ds) > 0 ? _v.set(car.x, car.y + 0.45, car.z) : _v.set(gs.x - Math.cos(gs.h) * 10, gs.y + 2.2, gs.z - Math.sin(gs.h) * 10);
      if (this.snap) this.look.copy(aim); else this.look.lerp(aim, ease(14, dt));
      fov = clamp(2 * Math.atan(3.4 / Math.max(far, 4)) * 180 / Math.PI * 2.2, 26, 82);
    } else if (view === "heli") {
      // The view from above. It is held by three things that each move smoothly: the point on the ground it is
      // centred on (the car, or the middle of a group), the way it faces (the way the road runs, taken up slowly),
      // and its height (more for a group). The camera's place follows from those, so it can never swing through
      // the point above the car, which is what used to spin the picture in slow corners.
      const o = this.also, apartNow = o ? Math.min(260, Math.hypot(o.x - car.x, o.z - car.z)) : 0;
      const cx = o && apartNow > 1 ? (car.x + o.x) / 2 : car.x, cz = o && apartNow > 1 ? (car.z + o.z) / 2 : car.z;
      // (a little ahead of the car along the road, so that what it is coming to is in the picture)
      const lead = o && apartNow > 1 ? 0 : 10, tx = cx + Math.cos(road) * lead, tz = cz + Math.sin(road) * lead;
      if (this.snap) { this.centre.set(tx, car.y, tz); this.yaw = road; this.apart = apartNow; }
      else {
        // (the car's own speed is fed forward, so the centre keeps up with it instead of trailing behind)
        const k = ease(7, dt);
        this.centre.x += (tx + (car.vx ?? 0) / 7 - this.centre.x) * k; this.centre.z += (tz + (car.vz ?? 0) / 7 - this.centre.z) * k; this.centre.y += (car.y - this.centre.y) * ease(3, dt);
        this.yaw += wrap(road - this.yaw) * ease(T.street ? 1.0 : 1.3, dt);
        this.apart += (apartNow - this.apart) * ease(2, dt);
      }
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), a = this.apart;
      if (T.street) {
        // in a town: nearly straight down from above the roofs, through a longer lens the higher it has to be
        const H = Math.max(78, this.roof + 28) + a * 0.45, b = H * 0.15;
        this.pos.set(this.centre.x - c * b, this.centre.y + H, this.centre.z - s * b);
        fov = clamp((2 * Math.atan(((23.8 + a * 0.5) / H)) * 180) / Math.PI, 9, 50);
      } else {
        const b = 38 + a * 0.3, r = 18, H = 46 + a * 0.45;
        this.pos.set(this.centre.x - c * b - s * r, this.centre.y + H, this.centre.z - s * b + c * r);
        fov = 34 + Math.min(14, a * 0.05);
      }
      this.look.copy(this.centre);
    } else {
      // round the car, slowly: the circle turns with the road, so a spinning car does not whip the camera round with it
      this.orbit += dt * 0.22;
      this.oh = this.snap ? road : this.oh + wrap(road - this.oh) * ease(2, dt);
      const r = 9.5, a = this.oh + this.orbit;
      this.pos.set(car.x + Math.cos(a) * r, car.y + 2.3 + Math.sin(this.orbit * 0.7) * 0.9, car.z + Math.sin(a) * r);
      this.look.set(car.x, car.y + 0.6, car.z); fov = 42;
    }
    // kerbs, grass and sheer speed shake the picture a little: for the cameras that ride with the car. A camera on
    // a stand or in the air stays still (through a long lens the same shake was a flicker).
    const rough = steady ? 0 : (car.surf >= 1 && car.surf <= 3 ? 0.035 : 0) + (this.onboard ? v * 0.00018 : v * 0.00006) + Math.min(0.06, (car.hitWall ?? 0) * 0.01);
    this.shake += dt * 55;
    cam.position.set(this.pos.x + Math.sin(this.shake * 1.3) * rough, this.pos.y + Math.sin(this.shake * 1.9) * rough, this.pos.z + Math.cos(this.shake * 1.1) * rough);
    cam.up.copy(up);
    cam.lookAt(this.look);
    this.fov += (fov - this.fov) * (this.snap ? 1 : ease(6, dt));
    if (Math.abs(cam.fov - this.fov) > 0.02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.cut = this.snap; this.snap = false;
  }
}
