// Camera views: behind the car (near and far), on board (above the driver, in the cockpit, on the nose,
// on the front wing), looking back, the trackside television cameras (the nearest one with a clear view follows
// the car and zooms), the cameras set into the track that the cars pass over, a helicopter, and a slow orbit. One key steps through them; another looks behind.
import * as THREE from "three";

export const VIEWS = [
  { id: "chase", name: "Chase" }, { id: "far", name: "Chase (far)" }, { id: "tcam", name: "On board" }, { id: "cockpit", name: "Cockpit" },
  { id: "nose", name: "Nose" }, { id: "wing", name: "Front wing" }, { id: "tv", name: "Trackside TV" }, { id: "kerb", name: "Track camera" }, { id: "heli", name: "Helicopter" }, { id: "orbit", name: "Orbit" },
];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Cameras {
  constructor(camera, tv) {
    this.cam = camera; this.tv = tv ?? []; this.view = "chase"; this.h = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.spot = null; this.spotT = 0; this.orbit = 0; this.fov = 60; this.car = null; this.snap = true; this.shake = 0;
    /** A second car to keep in the picture with the first (the television director sets it for fights and groups). */
    this.also = null;
    this.ground = null; // the camera in the track the picture is on: { x, y, z, i }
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
    let fov = 60, view = this.view;
    const inTunnel = T.tun?.[car.i] === 1;
    if (inTunnel && (view === "heli" || view === "orbit")) view = "far"; // nothing can be seen through a tunnel's roof
    const at = (f, u, r) => new THREE.Vector3(car.x + ch * f - sh * r, car.y + u, car.z + sh * f + ch * r);
    if (view === "chase" || view === "far") {
      // follow where the car is going, a little behind its turning, so that slides can be seen
      const vh = v > 6 ? Math.atan2(car.vz, car.vx) : car.h, target = car.h + wrap(vh - car.h) * 0.35;
      this.h = this.snap ? target : this.h + wrap(target - this.h) * Math.min(1, dt * 5.5);
      const dist = (view === "far" ? 10.5 : 6.4) + v * 0.012, hgt = view === "far" ? 3.6 : 2.05, c = Math.cos(this.h), s = Math.sin(this.h), dir = back ? -1 : 1;
      const want = new THREE.Vector3(car.x - c * dist * dir, car.y + hgt, car.z - s * dist * dir);
      if (this.snap) this.pos.copy(want); else { this.pos.x = want.x; this.pos.z = want.z; this.pos.y += (want.y - this.pos.y) * Math.min(1, dt * 6); }
      this.look.set(car.x + c * 5 * dir, car.y + 1.0, car.z + s * 5 * dir);
      fov = 62 + Math.min(14, v * 0.13);
    } else if (this.onboard) {
      const P = { tcam: [-0.35, 1.18, 0], cockpit: [0.28, 0.83, 0], nose: [1.95, 0.52, 0], wing: [2.35, 0.34, -0.55] }[view];
      const pitch = car.pitch ?? 0, bank = car.bank ?? 0;
      const p = at(P[0], P[1] + P[0] * Math.sin(pitch) + (car.jack ?? 0), P[2]);
      this.pos.copy(p);
      const dir = back ? -1 : 1, steerLook = view === "cockpit" ? car.steer * 0.9 : 0;
      this.look.set(p.x + (ch * 20 - sh * steerLook * 20) * dir, p.y + 20 * Math.sin(pitch) * dir - (view === "tcam" ? 1.6 : 0.4), p.z + (sh * 20 + ch * steerLook * 20) * dir);
      up.set(-sh * Math.sin(bank), Math.cos(bank), ch * Math.sin(bank)); // roll with the banking
      fov = (view === "cockpit" ? 68 : view === "tcam" ? 66 : 74) + Math.min(10, v * 0.09);
      if (back) this.pos.copy(at(-2.3, 1.0, 0));
    } else if (view === "tv") {
      // the nearest camera the car is coming towards; hold a shot for a moment before cutting
      this.spotT -= dt;
      const score = (sp) => { const g = T.gap(car.s, sp.i * T.ds); return g > -sp.reach * 0.45 && g < sp.reach ? Math.abs(g - sp.reach * 0.25) + ((T.tun?.[sp.i] === 1) !== inTunnel ? 1e6 : 0) : 1e9; }; // (a camera in a tunnel for a car in it, and only then)
      if (!this.spot || this.spotT <= 0 || score(this.spot) > 1e8 || (this.spot.crane && this.spotT < 1.2)) {
        // the nearest camera the car is coming towards that can see it; none: a crane over the track behind the car
        let best = null, bs = 1e9; for (const sp of this.tv) { const sc = score(sp); if (sc < bs && sc < 1e5 && this.sees(sp, car, T)) { bs = sc; best = sp; } }
        if (!best && !(this.spot && !this.spot.crane && score(this.spot) < 1e5 && this.sees(this.spot, car, T))) { const b = T.idx(car.i - Math.round((inTunnel ? 26 : 60) / T.ds)); best = { x: T.x[b], y: T.y[b] + (inTunnel ? 2.7 : 8.5), z: T.z[b], i: b, reach: 200, crane: true }; }
        if (best && best !== this.spot) { this.spot = best; this.spotT = best.crane ? 1.6 : 2.5; this.snap = true; }
      }
      const sp = this.spot; this.pos.set(sp.x, sp.y, sp.z);
      const lead = clamp(v * 0.12, 0, 9);
      let tx = car.x + ch * lead, tz = car.z + sh * lead, half = 11;
      // two cars: aim between them and open the lens until both are in the picture
      const o = this.also, apart = o ? Math.hypot(o.x - car.x, o.z - car.z) : 1e9;
      if (o && apart < 170) { tx = (car.x + o.x) / 2; tz = (car.z + o.z) / 2; half = 9 + apart * 0.62; }
      if (this.snap) this.look.set(tx, car.y + 0.6, tz); else this.look.lerp(new THREE.Vector3(tx, car.y + 0.6, tz), Math.min(1, dt * 9));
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
      if (far > 9 && T.gap(car.s, gs.i * T.ds) > 0) this.look.set(car.x, car.y + 0.45, car.z);
      else this.look.set(gs.x - Math.cos(gs.h) * 10, gs.y + 2.2, gs.z - Math.sin(gs.h) * 10);
      fov = clamp(2 * Math.atan(3.4 / Math.max(far, 4)) * 180 / Math.PI * 2.2, 26, 82);
    } else if (view === "heli") {
      // with a second car (a group), the helicopter climbs until the whole group is below it
      const o = this.also, apart = o ? Math.min(260, Math.hypot(o.x - car.x, o.z - car.z)) : 0, up2 = apart * 0.45;
      const want = T.street ? at(-20 - apart * 0.2, 78 + up2, 6) : at(-38 - apart * 0.3, 46 + up2, 18);
      if (this.snap) this.pos.copy(want); else this.pos.lerp(want, Math.min(1, dt * 1.2));
      if (o && apart > 1) this.look.set((car.x + o.x) / 2, car.y, (car.z + o.z) / 2); else this.look.set(car.x + ch * 10, car.y, car.z + sh * 10);
      fov = 34 + Math.min(14, apart * 0.05);
    } else {
      this.orbit += dt * 0.22;
      const r = 9.5, a = car.h + this.orbit;
      this.pos.set(car.x + Math.cos(a) * r, car.y + 2.3 + Math.sin(this.orbit * 0.7) * 0.9, car.z + Math.sin(a) * r);
      this.look.set(car.x, car.y + 0.6, car.z); fov = 42;
    }
    // kerbs, grass and sheer speed shake the picture a little
    const rough = (car.surf >= 1 && car.surf <= 3 ? 0.035 : 0) + (this.onboard ? v * 0.00018 : v * 0.00006) + Math.min(0.06, (car.hitWall ?? 0) * 0.01);
    this.shake += dt * 55;
    cam.position.set(this.pos.x + Math.sin(this.shake * 1.3) * rough, this.pos.y + Math.sin(this.shake * 1.9) * rough, this.pos.z + Math.cos(this.shake * 1.1) * rough);
    cam.up.copy(up);
    cam.lookAt(this.look);
    this.fov += (fov - this.fov) * (this.snap ? 1 : Math.min(1, dt * 6));
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.snap = false;
  }
}
