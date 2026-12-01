// The car: an arcade-simulation model that keeps what matters for racing — downforce that grows with
// speed, a friction circle shared by braking and cornering, power-limited acceleration, tyres that wear
// and warm, fuel weight, a battery to deploy and harvest, active aero on the straights, slipstream.
// The velocity is a world vector; the tyres pull it back in line with the car within their grip, so
// asking for more than the grip makes the car run wide or slide instead of turning on rails.

const G = 9.81, RHO = 1.2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const WHEELBASE = 3.4, CAR_LEN = 5.3, CAR_W = 1.9, STEER_MAX = 0.36;

export const TYRES = {
  S: { name: "Soft", color: "#ff3b30", grip: 1.0, life: 0.3 },
  M: { name: "Medium", color: "#ffd60a", grip: 0.989, life: 0.47 },
  H: { name: "Hard", color: "#f2f2f2", grip: 0.978, life: 0.68 },
  I: { name: "Intermediate", color: "#34c759", grip: 0.88, life: 0.5, wet: 0.4 },
  W: { name: "Wet", color: "#0a84ff", grip: 0.8, life: 0.6, wet: 0.85 },
};
/** Grip of a compound on a track that is `wet` (0 dry .. 1 soaked). */
export function tyreGrip(c, wet) {
  const t = TYRES[c];
  if (t.wet === undefined) return t.grip * (1 - 0.55 * Math.pow(wet, 0.7));
  return t.grip - 0.28 * Math.abs(wet - t.wet) - (wet < 0.08 ? 0.03 : 0);
}
export const BASE = { mass: 770, power: 665e3, boost: 110e3, CdA: 1.45, CdAStraight: 1.22, ClA: 5.1, ClAStraight: 3.5, mu: 1.88, battery: 4e6 };

/** Grip-limited acceleration available at speed v (m/s²). */
export function gripAt(v, mu, mass, ClA, air = 1) { return mu * (G + (0.5 * RHO * air * ClA * v * v) / mass); }
/** Power available at speed v: the electric part tapers above 290 km/h unless overtake mode holds it. */
export function powerAt(v, boost, overtake) {
  let taper = clamp(1 - (v - 80.5) / 15.5, 0, 1);
  if (overtake) taper = Math.max(taper, 0.6);
  return BASE.power - 130e3 * (1 - taper) + (boost ? BASE.boost * (0.35 + 0.65 * taper) : 0);
}

let nextId = 0;
export class Car {
  constructor(o) {
    Object.assign(this, { id: nextId++, driver: null, team: null, player: false, perf: 1, x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, yaw: 0, speed: 0,
      i: 0, s: 0, d: 0, dist: 0, inPit: false, pitState: "", surf: 0, steer: 0, throttle: 0, brake: 0, gear: 1, rpm: 4000,
      tyre: "M", wear: 0, warm: 1, fuel: 10, battery: BASE.battery * 0.8, overtake: 0, straightMode: 0, tow: 0, damage: 0, wing: 0,
      along: 0, lat: 0, slide: 0, lock: 0, off: 0, pitch: 0, roll: 0, bank: 0, retired: false, stopped: 0, used: new Set(), wearScale: 1, fuelPerM: 0, hitWall: 0, flat: 0, spun: 0, spinRate: 0, spinLeft: 0, bump: 0, bumpWith: null }, o);
  }
  place(T, s, d, speed = 0) {
    const p = T.pos(s, d);
    this.x = p.x; this.z = p.z; this.y = p.y; this.h = p.h; this.i = p.i; this.s = ((s % T.L) + T.L) % T.L; this.d = d;
    this.vx = Math.cos(p.h) * speed; this.vz = Math.sin(p.h) * speed; this.speed = speed; this.yaw = 0; this.steer = 0;
  }
  fit(tyre) { this.tyre = tyre; this.wear = 0; this.warm = 0.55; this.flat = 0; this.used.add(tyre); }
  /** Grip multiplier from the tyres now. */
  tyreFactor(wet) {
    const w = this.wear, worn = w < 0.7 ? 1 - 0.03 * (w / 0.7) : 0.97 - (w - 0.7) * 0.4;
    return tyreGrip(this.tyre, wet) * Math.max(0.6, worn) * (0.93 + 0.07 * this.warm) * (this.flat ? 0.56 : 1); // flat: a punctured tyre (1-4: which)
  }
  get mass() { return BASE.mass + this.fuel; }

  /**
   * Send the car round: turns (whole ones, so that it ends pointing the way it was), over about `time` seconds.
   * The tyres let go while it lasts. A wreck (turns 0) is thrown round by `rate` and lies where it stops.
   */
  spin(turns, time, rate = 0) {
    if (this.spun > 0) return;
    this.spun = time; this.spinLeft = turns * 2 * Math.PI; this.spinRate = turns ? 0 : rate;
  }

  /** One step. ctl: { throttle, brake, steer (-1..1), boost }. env: { wet, air, assists } */
  step(dt, ctl, T, env) {
    const L = T.L;
    if (this.retired && Math.abs(this.speed) < 0.5) { this.vx = this.vz = 0; this.speed = 0; this.stopped += dt; return; }
    const loc = T.locate(this.x, this.z, this.i, LOC);
    const ds = T.gap(this.s, loc.s);
    this.dist += ds; this.i = loc.i; this.s = loc.s; this.d = loc.d;
    const i = this.i, pit = T.pit;
    // pit lane membership: through the entry opening on the pit side
    const pd = this.d * pit.side;
    if (!this.inPit) { if (pd > pit.wallD && T.inPitSpan(this.s)) this.inPit = true; }
    else if (!T.inPitSpan(this.s) || (pd < pit.wallD - 0.5 && !T.inPitSpan(this.s, pit.open))) this.inPit = false;
    const surf = (this.surf = T.surface(i, this.d, this.s));
    const sg = SURF_GRIP[surf] * (surf === 2 || surf === 3 ? 1 : 1), wet = env.wet ?? 0;
    const ch = Math.cos(this.h), sh = Math.sin(this.h);
    let vl = this.vx * ch + this.vz * sh, vt = -this.vx * sh + this.vz * ch;
    const v = Math.hypot(vl, vt);
    // aero
    const wantStraight = T.straight[i] && ctl.throttle > 0.85 && ctl.brake < 0.05 && surf === 0 && !this.inPit ? 1 : 0;
    this.straightMode += clamp(wantStraight - this.straightMode, -dt * 5, dt * 3);
    const sm = this.straightMode, tow = this.tow;
    const CdA = (BASE.CdA + (BASE.CdAStraight - BASE.CdA) * sm) * (1 - 0.24 * tow) * (1 + this.wing * 0.1);
    const ClA = (BASE.ClA + (BASE.ClAStraight - BASE.ClA) * sm) * (1 - 0.12 * tow) * (1 - this.wing * 0.35) * (0.95 + 0.05 * this.perf);
    const m = this.mass, air = env.air ?? 1;
    const mu = BASE.mu * (0.82 + 0.18 * this.perf) * this.tyreFactor(surf === 5 ? 0 : wet) * sg;
    const amax = gripAt(v, mu, m, ClA, air);
    const bankG = G * Math.sin(T.bank[i]) * Math.sign(T.k[i] || 1); // towards the inside
    // longitudinal
    let throttle = clamp(ctl.throttle, 0, 1), brake = clamp(ctl.brake, 0, 1);
    if (this.retired) { throttle = 0; brake = Math.max(brake, 0.3); }
    if (this.spun > 0) { throttle = 0; brake = Math.max(brake, 0.5); }
    const boost = !!ctl.boost && this.battery > 0 && throttle > 0.5;
    const P = powerAt(v, boost, this.overtake > 0) * (0.9 + 0.1 * this.perf) * (0.8 + 0.2 * air) * (1 - this.damage * 0.3);
    let drive = throttle * Math.min(P / Math.max(v, 12), 0.62 * amax * m);
    const want = throttle * P / Math.max(v, 12);
    let spin = 0;
    if (want > 0.62 * amax * m * 1.02 && !(env.assists?.tc ?? true) && this.player) { spin = clamp(want / (0.62 * amax * m) - 1, 0, 1) * throttle; drive *= 1 - 0.25 * spin; }
    let brk = brake * amax * 0.97 * m;
    this.lock = 0;
    if (brake > 0.92 && this.player && !(env.assists?.abs ?? true) && v > 15 && v < 60) { brk *= 0.8; this.lock = 1; }
    const drag = 0.5 * RHO * air * CdA * v * v + (this.flat ? 0.13 : 0.013) * m * G + SURF_DRAG[surf] * m * Math.min(1, v / 8);
    let along = (drive - (vl > 0 ? brk + drag : -(brk + drag))) / m - G * T.slope[i] * Math.sign(vl || 1);
    if (vl < 0.5 && throttle < 0.01 && brake > 0) along = Math.min(0, -vl / dt); // held on the brakes
    if (ctl.reverse && vl < 2) along = -3.5;
    // steering: the front tyres give up to the grip left by braking or accelerating
    const used = Math.min(Math.abs(along) * 0.82, amax * 0.98);
    const alat = Math.sqrt(Math.max(amax * amax - used * used, (amax * 0.2) ** 2));
    const steerNow = clamp(ctl.steer, -1, 1) * STEER_MAX;
    this.steer += clamp(steerNow - this.steer, -dt * 2.6, dt * 2.6);
    let yawWant = (vl * Math.tan(this.steer)) / WHEELBASE;
    const inside = Math.sign(yawWant) === Math.sign(T.k[i]) ? bankG : -bankG * 0.5;
    const yawLim = ((alat + Math.max(-2, inside)) * 1.04) / Math.max(Math.abs(vl), 4);
    yawWant = clamp(yawWant, -yawLim, yawLim);
    this.yaw += (yawWant - this.yaw) * Math.min(1, dt * 14);
    if (this.spun > 0) { // going round: the heading is no longer the tyres' doing
      if (this.spinLeft) { const step = (this.spinLeft / this.spun) * dt * (this.spun > dt ? 1.35 : 1), go = Math.abs(step) > Math.abs(this.spinLeft) || this.spun <= dt ? this.spinLeft : step; this.yaw = go / dt; this.spinLeft -= go; }
      else { this.yaw = this.spinRate; this.spinRate *= Math.max(0, 1 - dt * 1.6); }
      this.spun = Math.max(0, this.spun - dt); if (this.spun === 0 && this.spinLeft) { this.h += this.spinLeft; this.spinLeft = 0; }
      if (this.spun === 0) this.yaw = 0;
    }
    this.h += this.yaw * dt;
    // the tyres bring the velocity in line with the car, within the rear grip
    const c2 = Math.cos(this.h), s2 = Math.sin(this.h);
    vl = this.vx * c2 + this.vz * s2; vt = -this.vx * s2 + this.vz * c2;
    const rear = (alat * (1 - 0.6 * spin) * (this.lock ? 0.7 : 1) + Math.max(0, inside)) * (this.spun > 0 ? 0.3 : 1);
    const fix = clamp(-vt / dt, -rear, rear);
    vt += fix * dt;
    vl += along * dt;
    if (Math.abs(vt) > 1.5) vl -= Math.sign(vl) * Math.min(Math.abs(vl), Math.abs(vt) * 0.9 * dt * 3); // sliding scrubs speed
    if (!ctl.reverse && vl < 0 && throttle >= 0 && !this.spun) vl = Math.max(vl, -8);
    this.vx = vl * c2 - vt * s2; this.vz = vl * s2 + vt * c2;
    this.along = along; this.lat = fix; this.slide = Math.abs(vt); this.speed = Math.hypot(vl, vt) * Math.sign(vl || 1);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.walls(T, dt);
    // height, pitch and roll from the track
    const p = T.pos(this.s, this.d, POS);
    this.y = p.y; this.bank = p.bank; this.pitch += (Math.atan(T.slope[i]) * (Math.cos(this.h - p.h)) - this.pitch) * Math.min(1, dt * 10);
    this.roll += ((-fix / 60) * 0.035 - this.roll) * Math.min(1, dt * 8);
    // tyres, fuel, battery, gears
    const v2 = Math.abs(this.speed), load = clamp((Math.abs(fix) + Math.abs(along) * 0.5) / Math.max(amax, 1), 0, 1.5);
    const life = TYRES[this.tyre].life * (env.raceDist ?? 300e3);
    this.wear = Math.min(1.3, this.wear + ((v2 * dt) / life) * (0.45 + 1.1 * load * load + this.slide * 0.25 + this.lock * 3) * this.wearScale * (wet < 0.1 && TYRES[this.tyre].wet !== undefined ? 3.5 : 1));
    this.warm = clamp(this.warm + dt * (load * 0.09 - 0.012), 0.35, 1);
    this.fuel = Math.max(0, this.fuel - v2 * dt * this.fuelPerM * (0.5 + 0.5 * throttle));
    if (boost) this.battery -= BASE.boost * dt;
    this.battery = clamp(this.battery + (brake * 240e3 + (throttle < 0.3 ? 60e3 : 25e3)) * dt * (v2 > 20 ? 1 : 0.2), 0, BASE.battery);
    if (this.overtake > 0 && boost) this.overtake = Math.max(0, this.overtake - dt);
    let g = 1; while (g < 8 && v2 > GEAR_TOP[g - 1] * 0.93) g++;
    this.gear = v2 < 0.5 && throttle < 0.05 ? 0 : g;
    const lo = g > 1 ? GEAR_TOP[g - 2] * 0.93 : 0;
    this.rpm = 4200 + 7600 * clamp((v2 - lo) / (GEAR_TOP[g - 1] - lo), 0, 1) + spin * 1500;
    this.throttle = throttle; this.brake = brake; this.boosting = boost;
    this.stopped = v2 < 1.5 ? this.stopped + dt : 0;
    if (this.touch > 0) this.touch -= dt;
    this.off = surf >= 2 && surf <= 4 && Math.abs(this.d) > T.hw + 1.2 ? this.off + dt : 0;
  }

  /** Keep the car between the walls (and on the right side of the pit wall). */
  walls(T, dt) {
    const loc = T.locate(this.x, this.z, this.i, LOC), i = loc.i, pit = T.pit, half = CAR_W / 2;
    let lo = -(T.limL[i] - half), hi = T.limR[i] - half;
    if (T.inPitSpan(loc.s, pit.open)) { // the pit wall
      const w = pit.wallD * pit.side;
      if (this.inPit) { if (pit.side > 0) lo = w + half + 0.2; else hi = w - half - 0.2; }
      else if (pit.side > 0) hi = Math.min(hi, w - half - 0.2); else lo = Math.max(lo, w + half + 0.2);
    }
    this.hitWall = 0;
    if (loc.d >= lo && loc.d <= hi) return;
    const to = clamp(loc.d, lo, hi), push = to - loc.d, h = T.h[i], rx = -Math.sin(h), rz = Math.cos(h);
    this.x += rx * push; this.z += rz * push;
    const vn = this.vx * rx + this.vz * rz;
    if (vn * push < 0) { // moving into the wall
      const hit = Math.abs(vn);
      this.vx -= rx * vn * 1.25; this.vz -= rz * vn * 1.25;
      const scrub = clamp(1 - hit * 0.035, 0.55, 0.995);
      this.vx *= scrub; this.vz *= scrub;
      this.hitWall = hit;
      if (hit > 9 && !(this.touch > 0)) { this.wing = Math.min(1, this.wing + (hit - 9) * 0.06); if (hit > 12) this.damage = Math.min(1, this.damage + (hit - 12) * 0.04); this.touch = 0.4; }
      // straighten along the wall
      const along = Math.atan2(Math.sin(h), Math.cos(h)), dh = Math.atan2(Math.sin(along - this.h), Math.cos(along - this.h));
      if (Math.abs(dh) < 1.2 && !(this.spun > 0)) this.h += dh * Math.min(1, hit * 0.04 + 0.03);
      this.wallSide = push > 0 ? -1 : 1; // which side the wall was on (-1: the left)
    }
  }
}
const LOC = {}, POS = {};
const SURF_GRIP = [1, 0.95, 0.55, 0.42, 0.9, 1];
const SURF_DRAG = [0, 0.1, 1.1, 2.6, 0.05, 0];
export const GEAR_TOP = [27, 38, 48, 58, 68, 78, 88, 110];

/** Push overlapping cars apart (three circles along each car), with damage for hard hits. */
export function collide(cars) {
  const R = 0.98, O = [-1.75, 0, 1.75];
  for (let a = 0; a < cars.length; a++) {
    const A = cars[a];
    for (let b = a + 1; b < cars.length; b++) {
      const B = cars[b];
      const dx = B.x - A.x, dz = B.z - A.z;
      if (dx * dx + dz * dz > 49 || Math.abs(A.y - B.y) > 3) continue;
      if (A.retired && A.speed === 0 && A.cleared) continue;
      if (B.retired && B.speed === 0 && B.cleared) continue;
      const ca = Math.cos(A.h), sa = Math.sin(A.h), cb = Math.cos(B.h), sb = Math.sin(B.h);
      let best = 0, nx = 0, nz = 0;
      for (const oa of O) for (const ob of O) {
        const ex = B.x + cb * ob - (A.x + ca * oa), ez = B.z + sb * ob - (A.z + sa * oa), dd = Math.hypot(ex, ez);
        const pen = 2 * R - dd;
        if (pen > best && dd > 1e-4) { best = pen; nx = ex / dd; nz = ez / dd; }
      }
      if (best <= 0) continue;
      A.x -= nx * best * 0.5; A.z -= nz * best * 0.5; B.x += nx * best * 0.5; B.z += nz * best * 0.5;
      const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rv < 0) {
        const j = -rv * 0.6;
        A.vx -= nx * j; A.vz -= nz * j; B.vx += nx * j; B.vz += nz * j;
        // damage only for real impacts, once per touch (the cars stay in contact for several steps)
        if (-rv > 9 && !(A.touch > 0) && !(B.touch > 0)) { const dmg = Math.min(0.5, (-rv - 9) * 0.02); A.damage = Math.min(1, A.damage + dmg); B.damage = Math.min(1, B.damage + dmg); A.wing = Math.min(1, A.wing + dmg * 1.5); B.wing = Math.min(1, B.wing + dmg * 1.5); }
        else if (-rv > 5 && !(A.touch > 0)) { const behind = (B.x - A.x) * Math.cos(A.h) + (B.z - A.z) * Math.sin(A.h) > 0 ? A : B; behind.wing = Math.min(1, behind.wing + 0.04); }
        A.touch = B.touch = 0.5;
        A.contact = B.contact = Math.max(-rv, 0.5);
        if (-rv > Math.max(A.bump, B.bump)) { A.bump = B.bump = -rv; A.bumpWith = B; B.bumpWith = A; } // for the session: who met whom, and how hard
      }
    }
  }
}
