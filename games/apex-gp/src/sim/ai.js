// The computer's drivers. A speed profile for the racing line (cornering speed from the line's curvature
// and the downforce, then a braking pass backwards and an acceleration pass forwards), and a driver that
// follows it with the same car model the player has: it looks ahead along the line to steer, races the
// cars around it (picks a side, leaves room, defends a little), obeys blue flags and drives its pit stops.
import { BASE, gripAt, powerAt, STEER_MAX, WHEELBASE } from "./car.js";

const G = 9.81, RHO = 1.2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Fill T.vref: the speed a reference car (fresh softs, light fuel) can hold at every sample. */
export function speedProfile(T) {
  const n = T.n, ds = T.ds, v = T.vref, m = BASE.mass + 15, mu = BASE.mu * 0.98, air = T.c.air ?? 1;
  const c = (0.5 * RHO * air * BASE.ClA) / m;
  for (let i = 0; i < n; i++) {
    const kap = Math.abs(T.lk[i]), gb = G * Math.sin(T.bank[i]);
    v[i] = kap > mu * c + 2e-4 ? Math.min(118, Math.sqrt((mu * G + gb) / (kap - mu * c))) : 118;
  }
  const lat = (i, s) => Math.max(0, s * s * Math.abs(T.lk[i]) - G * Math.sin(T.bank[i]));
  for (let pass = 0; pass < 2; pass++) {
    for (let q = 2 * n; q >= 0; q--) { // braking
      const i = q % n, j = (i + 1) % n, s = v[j], a = gripAt(s, mu, m, BASE.ClA, air), l = Math.min(lat(j, s), a * 0.98);
      const dec = Math.sqrt(a * a - l * l) * 0.9 + (0.5 * RHO * air * BASE.CdA * s * s) / m + G * T.slope[i];
      v[i] = Math.min(v[i], Math.sqrt(s * s + 2 * Math.max(dec, 2) * ds));
    }
    for (let q = 0; q <= 2 * n; q++) { // accelerating
      const i = q % n, p = (i + n - 1) % n, s = Math.max(v[p], 5), a = gripAt(s, mu, m, BASE.ClA, air), l = Math.min(lat(p, s), a * 0.98);
      const CdA = T.straight[p] ? BASE.CdAStraight : BASE.CdA;
      const acc = Math.min(powerAt(s, false, false) / (s * m), 0.62 * a, Math.sqrt(a * a - l * l)) - (0.5 * RHO * air * CdA * s * s) / m - G * T.slope[p];
      v[i] = Math.min(v[i], Math.sqrt(Math.max(s * s + 2 * acc * ds, 25)));
    }
  }
  let t = 0; for (let i = 0; i < n; i++) t += ds / v[i];
  T.refLap = t;
  // braking points for the HUD line and the radio: where the profile drops fastest
  return t;
}

export class Driver {
  constructor(car, info, rand) {
    this.car = car; this.info = info; this.rand = rand;
    this.dT = 0;            // lateral target (absolute offset from the centre line)
    this.off = 0;           // offset from the racing line (passing, defending, leaving room)
    this.wasPit = false;
    this.pass = 0;          // side chosen to pass the car ahead (-1, 0, 1)
    this.passFor = null;
    this.mode = "race";     // race | out | push | in | cool | formation
    this.pace = 1;          // extra factor (saving tyres, lift for blue flags…)
    this.late = 0;          // seconds left of a late-braking mistake
    this.react = 0;         // start reaction time left
    this.lapPace = 1;
    this.yield = 0; this.yieldSide = 0; this.yieldT = 0;
  }
  /** A new lap: a little variation in pace, less for the steady. */
  newLap() { this.lapPace = 1 - (1 - this.info.steady) * 0.02 * this.rand(); }

  control(dt, T, S, out) {
    const car = this.car, info = this.info, pit = T.pit, v = Math.abs(car.speed), n = T.n;
    out.throttle = 0; out.brake = 0; out.steer = 0; out.boost = false; out.reverse = false;
    if (car.pitState === "stopped" || car.pitState === "garage" || S.frozen(car)) { out.brake = 1; return out; }
    if (this.react > 0) { this.react -= dt; out.brake = 1; return out; }
    const iL = T.idx(car.i + Math.round((6 + v * 0.22) / T.ds));
    const iV = T.idx(car.i + Math.round((v * 0.07) / T.ds));
    // pace: this car's grip against the reference car's, the driver, the mode
    const wet = S.wet, grip = (0.82 + 0.18 * car.perf) * car.tyreFactor(wet) * (1 - car.wing * 0.12) * (770 + 15) / (770 + car.fuel * 0.55 + 8);
    let f = Math.sqrt(clamp(grip, 0.3, 1.1)) * (0.966 + 0.03 * info.skill) * this.lapPace * this.pace;
    if (this.mode === "out" || this.mode === "formation") f *= 0.9; else if (this.mode === "in" || this.mode === "cool") f *= 0.84; else if (this.mode === "push") f *= 1.006;
    if (this.late > 0) { this.late -= dt; f *= 1.05; }
    let vt = T.vref[iV] * f;
    let want = T.line[iL];
    const A = car.ahead, gapA = car.gapAhead, B = car.behind, gapB = car.gapBehind;
    let kNext = 0;
    for (let j = 0; j < 70; j += 4) { const kk = T.lk[T.idx(car.i + j)]; if (Math.abs(kk) > Math.abs(kNext)) kNext = kk; }
    const room = T.hw - 1.15;
    // being lapped, or on a slow lap with a push lap coming: move off the line and lift
    this.yield = 0;
    if (B && gapB < (S.isRace ? 35 : 110) && S.mustYield(car, B)) {
      if (!this.yieldSide) this.yieldSide = -Math.sign(T.line[iL] || kNext || 1); // off the racing line, and stay there
      this.yield = 1; this.yieldT = 1.5; want = this.yieldSide * (room - 0.3);
      // a lapped car lifts a little; a car on a slow lap gets right out of the way of a flying one
      vt = T.vref[iV] * f * (S.isRace ? (T.straight[car.i] ? 0.85 : 0.94) : gapB < 60 ? (T.straight[car.i] ? 0.55 : 0.8) : 0.9);
    }
    if (!this.yield && this.yieldSide) { this.yieldT -= dt; if (this.yieldT <= 0) this.yieldSide = 0; }
    // racing the car ahead
    if (car.retired) { want = (car.d > 0 ? 1 : -1) * (T.hw + 2.5); vt = Math.min(vt, 14); } // pull off to the side
    const first = S.isRace && S.t < 14 ? 1 : 0; // the first corners: more care
    if (A && gapA < 70 && !this.yield && !car.inPit && !A.inPit && S.racing && !car.retired) {
      const closing = v - Math.abs(A.speed), lat = A.d - car.d, slow = A.retired || Math.abs(A.speed) < 12;
      if (this.passFor !== A) { this.pass = 0; this.passFor = A; }
      const worth = slow || S.mustYield(A, car) || closing > 0.4 || gapA < 14;
      if (worth && !this.pass && gapA < 9 + closing * 3.5 + (slow ? 40 : 0) && (!S.noPassing(car) || slow)) {
        const inside = Math.sign(kNext) || (this.rand() < 0.5 ? 1 : -1);
        const space = (sd) => room - A.d * sd;
        this.pass = A.ai.yieldSide ? -A.ai.yieldSide : space(inside) >= 2.25 ? inside : space(-inside) >= 2.25 ? -inside : 0;
        if (this.pass && Math.abs(kNext) > 0.006 && this.pass !== inside && info.craft < this.rand() * 1.2) this.pass = 0; // round the outside: only the brave
      }
      if (this.pass) want = clamp(A.d + this.pass * 2.35, -room, room);
      // do not drive into the back of it
      if (Math.abs(lat) < 2.0) {
        const cl = Math.max(0, closing);
        const need = 1.5 + v * 0.035 + cl * 0.3 + (cl * cl) / 45 + (S.noPassing(car) ? 4 : 0) + first * 3;
        if (gapA < need) vt = Math.min(vt, Math.max(0, Math.abs(A.speed) - (need - gapA) * 1.5 + (this.pass ? 0.8 : 0)));
      }
    } else if (!A || gapA > 60) { this.pass = 0; this.passFor = null; }
    // a car alongside: leave it room
    for (const O of car.beside) {
      const lat = O.d - car.d;
      if (Math.abs(lat) < 2.5) want = clamp(want - Math.sign(lat || 1) * (2.5 - Math.abs(lat)) * 1.2, -room, room);
      if (Math.abs(T.lk[iL]) > 0.004) vt *= 0.985;
    }
    // defend the inside into a braking zone, once
    if (B && gapB < 9 && S.racing && !this.yield && !this.pass && T.vref[T.idx(car.i + 40)] < v * 0.8 && info.craft > 0.87 && Math.abs(B.speed) > v) want = clamp(Math.sign(kNext || 1) * Math.min(room, Math.abs(T.line[iL]) + 1.6), -room, room);
    // yellow flags
    if (S.yellowAt(car.s)) vt = Math.min(vt, T.vref[iV] * 0.8);

    // the pit lane
    const toIn = T.gap(car.s, pit.sIn);
    // coming in: on the racing line through whatever corners are left (a car that leaves it for the pit side in the
    // middle of a chicane meets the wall), across to the pit side once the road is straight, and onto the way in
    if (car.wantPit && car.pitState === "" && !car.inPit && toIn > 5 && toIn < 280) {
      const bends = Math.abs(T.k[car.i]) > 1 / 160 || Math.abs(T.k[T.idx(car.i + Math.round(25 / T.ds))]) > 1 / 160;
      const across = T.hw - pit.side * car.d; // how far it still is from the pit side's edge
      if (toIn < pit.taper - 10 ? across < 4 + toIn * 0.12 || v < 40 : toIn < pit.taper + 90 && !bends) car.pitState = "entry"; // (too far across and too late: round again, rather than dive at the wall)
      else if (!bends && !this.yield) want = pit.side * room;
    }
    if (car.pitState === "entry") {
      // along the way in: off the track's edge and across to the lane, a little at a time, so as to arrive in it straight
      const u = clamp(1 - toIn / pit.taper, 0, 1), ease = u * u * (3 - 2 * u);
      const wallAt = (pit.side > 0 ? T.limR[car.i] : T.limL[car.i]) - 1.3; // never asked to be where the wall is
      want = pit.side * (toIn > pit.taper + 40 ? room : Math.min(T.hw + 0.5 + (pit.laneD - T.hw - 0.5) * ease, wallAt));
      vt = Math.min(vt, Math.sqrt(pit.limit ** 2 + 2 * 7.5 * Math.max(0, toIn + pit.open - 6)));
      if (car.inPit && toIn + pit.open <= 0) car.pitState = "lane";
      if (!car.inPit && toIn < -pit.open) car.pitState = ""; // missed it
    } else if (car.inPit && car.pitState === "") car.pitState = car.wantPit || S.pitOnEntry ? "lane" : "through";
    if (car.pitState === "lane" || car.pitState === "box" || car.pitState === "through") {
      const gapBox = T.gap(car.s, car.boxS);
      want = pit.side * pit.laneD;
      vt = pit.limit - 0.4;
      if (car.pitState === "lane" && gapBox < 30 && gapBox > -3) car.pitState = "box";
      if (car.pitState === "box") {
        const busy = S.boxBusy(car) ? 8 : 0; // the team-mate is being served: wait behind
        want = pit.side * (gapBox < 20 + busy ? pit.boxD : pit.laneD);
        vt = Math.min(vt, Math.sqrt(2 * 4.5 * Math.max(gapBox - busy - 0.4, 0)) + (gapBox - busy > 1 ? 0.5 : 0));
        if (gapBox - busy < 0.5 || (gapBox - busy < 3 && v < 0.4)) { vt = 0; if (v < 0.3 && !busy) { car.pitState = "stopped"; S.arrivedInBox(car); } }
        if (gapBox < -6) car.pitState = "through"; // overshot: carry on, come round again
      }
      if (T.gap(pit.sOut, car.s) > -pit.open && T.gap(pit.sOut, car.s) < 100 && car.pitState === "through") car.pitState = "exit";
    }
    if (car.pitState === "exit") {
      const toOut = T.gap(car.s, pit.sOut); // metres to the end of the lane
      // along the way out: in the lane to the end of the wall, then across to the track's edge by the end of the taper
      const u = clamp((pit.open * 0.5 - toOut) / (pit.open * 0.5 + pit.taper - 12), 0, 1), ease = u * u * (3 - 2 * u);
      want = pit.side * Math.min(pit.laneD - (pit.laneD - T.hw - 0.4) * ease, (pit.side > 0 ? T.limR[car.i] : T.limL[car.i]) - 1.3);
      vt = toOut > pit.open ? pit.limit - 0.4 : vt;
      if (toOut < -(pit.taper + 20) || (!car.inPit && toOut < -(pit.taper - 8))) car.pitState = "";
    }

    // steer: the path's own curvature a little ahead, plus corrections for heading and for the offset.
    // On track the path is the racing line moved sideways by this.off; in the pit lane it is an offset
    // from the centre line (this.dT).
    const iS = T.idx(car.i + Math.round((1 + v * 0.09) / T.ds)), iH = T.idx(car.i + Math.round((v * 0.045) / T.ds));
    const pitting = !!car.pitState || car.inPit;
    let e, href, ff;
    if (pitting) {
      if (!this.wasPit) this.dT = car.d;
      this.dT += clamp(want - this.dT, -5 * dt, 5 * dt);
      e = this.dT - car.d; href = T.h[iH]; ff = Math.atan(WHEELBASE * T.k[iS]);
    } else {
      if (this.wasPit) this.off = car.d - T.line[car.i];
      const rate = (T.street ? 1.6 : 2.3) + info.craft;
      this.off += clamp(want - T.line[iL] - this.off, -rate * dt, rate * dt);
      this.dT = T.line[car.i] + this.off;
      e = this.dT - car.d; href = T.lh[iH]; ff = Math.atan(WHEELBASE * T.lk[iS]);
    }
    this.wasPit = pitting;
    const a = Math.atan2(Math.sin(href - car.h), Math.cos(href - car.h));
    out.steer = clamp((ff + 1.7 * a + Math.atan((1.6 * e) / (5 + v))) / STEER_MAX, -1, 1);
    // running wide of the path with the steering already asking for everything: lift, as a driver would
    const wide = Math.abs(e) > 0.8 && Math.sign(e) === Math.sign(out.steer) && !pitting ? Math.min(Math.abs(e) - 0.8, 3) : 0;
    if (wide) vt *= 1 - 0.07 * wide;
    // off the line in a corner: a little slower
    if (Math.abs(this.dT - T.line[iL]) > 1.5 && Math.abs(T.lk[iL]) > 0.004 && !car.pitState) vt *= 0.975;
    if (car.surf >= 2 && car.surf <= 4) vt = Math.min(vt, Math.max(18, v * 0.98)); // on the grass: ease back on
    if (Math.abs(a) > 1.2 && v < 8) { out.reverse = Math.cos(a) < -0.2; } // pointing the wrong way
    // speed
    if (vt < 0.4) { out.brake = 1; }
    else if (v < vt - 0.4) { out.throttle = clamp((vt - v) * 0.6, 0.25, 1); if (v < 30 && Math.abs(out.steer) > 0.5) out.throttle *= 0.75; }
    else if (v > vt + 1.2) out.brake = clamp((v - vt) * 0.16, 0.12, 1);
    else out.throttle = 0.25;
    if (out.reverse) { out.throttle = 0; out.brake = 0; out.steer = -out.steer; }
    // battery: attack or defend on the straights, more when the overtake mode is granted
    out.boost = !car.inPit && T.straight[car.i] === 1 && out.throttle > 0.9 && (car.overtake > 0 || (car.battery > 1.2e6 && ((A && gapA < 30) || (B && gapB < 20) || this.mode === "push" || car.battery > 3.4e6)));
    // a late-braking mistake now and then, when racing
    if (S.racing && !first && this.late <= 0 && out.brake > 0.5 && v > 50 && this.rand() < (1 - info.steady) * 0.012) this.late = 0.35 + this.rand() * 0.3;
    return out;
  }
}
