// A session on track: practice, qualifying (three knock-out parts), sprint qualifying, the sprint and the
// race. It owns the cars and their drivers, the clock, the lights, timing and gaps, pit stops, tyres rules,
// weather, yellow flags, penalties and the classification. No drawing: step(dt) advances everything, and
// events (for the radio and the HUD) pile up in this.events.
import { Car, collide, TYRES, BASE } from "./car.js";
import { Driver, speedProfile } from "./ai.js";
import { POINTS } from "../data/teams.js";
import { take, give } from "./state.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Random numbers from a seed. `state` reads or sets the place it has reached (see sim/state.js). */
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Object.defineProperty(f, "state", { get: () => a, set: (v) => { a = v >>> 0; } });
  return f;
}

export const KIND = {
  practice: { name: "Practice", timed: true },
  quali: { name: "Qualifying", timed: true, parts: ["Q1", "Q2", "Q3"], cut: [16, 10], real: [18, 15, 12], tyres: ["S", "S", "S"] },
  sprintq: { name: "Sprint Qualifying", timed: true, parts: ["SQ1", "SQ2", "SQ3"], cut: [16, 10], real: [12, 10, 8], tyres: ["M", "M", "S"] },
  sprint: { name: "Sprint", race: true },
  race: { name: "Race", race: true },
};

export class Session {
  /**
   * o: { T, type, entries: [{ driver, team, player }], grid: [driver ids] (races), laps (races), fullLaps,
   *      minutes (practice) or partMinutes: [a, b, c] (qualifying), seed, wetChance, assists, stops: true|false }
   */
  constructor(o) {
    Object.assign(this, { type: "race", seed: 1, assists: {}, events: [], t: 0, wet: 0, rain: 0, state: "pre", lights: 0, part: 0, flag: false, yellow: [], finishedAt: 0 }, o);
    const T = this.T, K = (this.K = KIND[this.type]);
    this.rand = rng(this.seed * 7919 + 13);
    this.inc = rng(this.seed * 104729 + 71); // incidents draw from their own numbers, so that everything else runs as it did
    this.debris = []; this.incidents = [];
    if (!T.refLap) speedProfile(T);
    this.isRace = !!K.race;
    this.racing = true;
    this.laps = this.isRace ? Math.max(1, this.laps ?? 5) : 0;
    this.fullLaps = this.fullLaps ?? T.c.laps;
    this.raceDist = this.fullLaps * T.L * (this.type === "sprint" ? 1 / 3 : 1);
    const stopsOn = this.stops ?? (this.type === "race" && this.laps / this.fullLaps >= 0.2);
    // short races wear the tyres faster so that strategy survives; without stops, only a little faster
    const scale = this.isRace ? clamp(this.raceDist / (this.laps * T.L), 1, stopsOn ? 30 : 2.2) : 3; // short races wear tyres faster, so strategy survives
    this.env = { wet: 0, air: T.c.air ?? 1, assists: this.assists, raceDist: T.c.laps * T.L };
    this.cars = []; this.drivers = new Map();
    const order = this.grid ?? this.entries.map((e) => e.driver.id);
    for (const e of this.entries) {
      const teamIdx = this.teams.findIndex((t) => t.id === e.team.id), mate = this.cars.some((c) => c.team === e.team);
      const car = new Car({ driver: e.driver, team: e.team, player: !!e.player, perf: e.pace ?? e.team.pace, wearScale: scale, boxS: T.pit.boxes[teamIdx], mate });
      car.tm = { laps: 0, lapStart: 0, last: 0, best: 0, sec: 0, secStart: 0, cur: [0, 0, 0], bestSec: [0, 0, 0], valid: false, finish: 0, pen: 0, pits: 0, status: "run", strikes: 0, pitTime: 0, bestLapNo: 0, lastSec: [0, 0, 0], grid: 0, timeLaps: 0, col: [-1, -1, -1], lastCol: [-1, -1, -1] }; // col: this lap's sectors (2 the best of anyone, 1 a personal best, 0 slower, -1 not set)
      car.marks = new Float32Array(this.isRace ? Math.ceil(((this.laps + 2) * T.L) / 50) + 8 : 4);
      car.mk = -1;
      this.cars.push(car);
      const d = new Driver(car, e.driver, this.rand);
      this.drivers.set(car, d);
      car.ai = d;
      d.pace = e.player ? 1 : (this.aiPace ?? 1);
    }
    this.player = this.cars.find((c) => c.player) ?? null;
    this.bestLap = { t: 0, car: null }; this.bestSec = [0, 0, 0];
    // weather: most sessions are dry; some get a shower
    const wc = this.wetChance ?? T.c.wet ?? 0.12;
    this.weather = this.rand() < wc ? { from: 0.15 + this.rand() * 0.5, len: 0.2 + this.rand() * 0.4, peak: 0.45 + this.rand() * 0.55 } : null;
    if (this.weather && this.rand() < 0.3) { this.weather.from = -0.2; this.wet = this.weather.peak * 0.8; }
    if (this.isRace) this.setupRace(order); else this.setupTimed();
  }
  emit(type, data = {}) { this.events.push({ type, t: this.t, ...data }); }
  /** The exact state, as plain data (it survives JSON), to go on from later: see sim/state.js. */
  snapshot(lost) { return take(this, lost); }
  /** Go on from a saved state. The session must have been made with the same options. False when it does not fit. */
  restore(state) { return give(this, state); }
  car(id) { return this.cars.find((c) => c.driver.id === id); }

  // ------------------------------------------------------------------ set-up
  setupRace(order) {
    const T = this.T, stops = this.stops ?? (this.type === "race" && this.laps / this.fullLaps >= 0.2);
    this.mandatory = stops && this.type === "race";
    this.duration = this.laps * T.refLap * 1.06;
    order.forEach((id, g) => {
      const car = this.car(id), slot = T.grid[g];
      car.place(T, slot.s, slot.d);
      car.dist = -T.gap(slot.s, T.L) - 0; car.dist = slot.s - T.L;
      car.tm.grid = g + 1;
      car.fuel = clamp((105 * (this.laps * T.L)) / (T.c.laps * T.L), 3, 105) * (this.type === "sprint" ? 1 : 1);
      car.fuelPerM = (car.fuel * 0.985) / (this.laps * T.L);
      car.ai.mode = "race"; car.ai.dT = slot.d; car.ai.off = slot.d - T.line[car.i];
      // strategy: tyres to start on and the laps to stop on
      const r = this.rand, wet = this.wet;
      let plan;
      if (wet > 0.6) plan = { start: "W", stops: [] };
      else if (wet > 0.15) plan = { start: "I", stops: [] };
      else if (!stops) plan = { start: this.laps * T.L < 60e3 || r() < 0.5 ? "S" : "M", stops: [] };
      else {
        const k = r(), late = g > 11;
        if (k < 0.5) plan = late && r() < 0.5 ? { start: "H", stops: [[0.52 + r() * 0.12, "M"]] } : { start: "M", stops: [[0.38 + r() * 0.12, "H"]] };
        else if (k < 0.8) plan = { start: "S", stops: [[0.2 + r() * 0.07, "M"], [0.58 + r() * 0.1, "M"]] };
        else if (k < 0.92) plan = { start: "S", stops: [[0.24 + r() * 0.08, "H"]] };
        else plan = { start: "M", stops: [[0.3 + r() * 0.06, "M"], [0.64 + r() * 0.08, "S"]] };
      }
      car.plan = plan.stops.map(([f, t]) => ({ lap: clamp(Math.round(f * this.laps), 1, this.laps - 1), tyre: t }));
      car.fit(plan.start); car.warm = 0.75;
      car.nextTyre = car.plan[0]?.tyre ?? (plan.start === "M" ? "H" : "M");
      car.ai.react = 0;
      car.fail = r() < 0.035 ? (0.15 + r() * 0.8) * this.laps * T.L : 0; // a rare mechanical failure, at this distance
      car.failKind = car.fail ? FAILURES[Math.floor(car.fail) % FAILURES.length] : "";
      car.punct = this.inc() < 0.03 ? (0.1 + this.inc() * 0.85) * this.laps * T.L : 0; // rarer still: a tyre lets go
    });
    if (this.player) { this.player.fail = 0; this.player.punct = 0; this.suggest = this.player.plan.map((p) => ({ ...p })); }
    this.state = "grid"; this.gridT = 0; this.hold = 0.7 + this.rand() * 2;
    this.sortOrder();
  }
  setupTimed() {
    const T = this.T, K = this.K;
    const lapMin = T.refLap / 60;
    this.partMin = K.parts ? (this.partMinutes ?? (this.runs === 2 ? [5.4, 5.1, 4.9] : [3.4, 3.3, 3.2]).map((x) => x * lapMin)) : [this.minutes ?? lapMin * 5];
    this.inPart = this.cars.slice();
    for (const car of this.cars) { car.fuel = 12; car.fuelPerM = 2 / T.L; this.park(car); }
    this.state = "green";
    this.startPart(0);
  }
  startPart(p) {
    const T = this.T;
    this.part = p; this.partStart = this.t; this.partEnd = this.t + this.partMin[p] * 60; this.flag = false;
    for (const car of this.cars) { car.tm.best = 0; car.tm.bestSec = [0, 0, 0]; car.tm.last = 0; car.tm.valid = false; car.tm.col = [-1, -1, -1]; car.tm.lastCol = [-1, -1, -1]; this.park(car); car.q = null; }
    this.bestLap = { t: 0, car: null }; this.bestSec = [0, 0, 0];
    // the quicker cars go out first, a few seconds apart, so that nobody's lap is spent in traffic
    const lap = T.refLap * 1.12, len = this.partEnd - this.t, n = this.inPart.length;
    for (const car of this.inPart) car.qr = (this.rand() - 0.5) * 0.02;
    const queue = this.inPart.slice().sort((a, b) => b.perf + b.driver.skill * 0.05 + b.qr - (a.perf + a.driver.skill * 0.05 + a.qr));
    const lastOut = len - lap * 1.14 - 22, sp = clamp(Math.min((lastOut - 3) / n, (lap * 0.7) / n), 1.5, 6);
    queue.forEach((car, k) => {
      const runs = len > lap * 4.6 ? 2 : 1, final = this.t + Math.max(3 + k * sp * 0.5, lastOut - (n - 1 - k) * sp);
      car.q = { runs, final, next: runs === 1 && this.K.parts ? final : this.t + 3 + k * sp, tyre: this.K.tyres?.[p] ?? (this.rand() < 0.5 ? "S" : "M"), pushes: this.K.parts ? 1 : 2 + Math.floor(this.rand() * 3), done: 0, again: false };
      if (!this.K.parts) car.q.next = this.t + 3 + this.rand() * Math.min(60, len * 0.2);
    });
    this.emit("part", { part: p, name: this.K.parts?.[p] ?? this.K.name });
  }
  park(car) {
    const T = this.T, p = T.pit;
    car.place(T, car.boxS - (car.mate ? 6.5 : 0), p.side * (p.garageD + 4.2));
    car.pitState = "garage"; car.parked = true; car.inPit = true; car.wantPit = false; car.dist = car.s > T.L / 2 ? car.s - T.L : car.s;
    car.tm.valid = false; car.damage = 0; car.wing = 0;
  }
  /** Send a parked car out of its garage on a set of tyres. */
  leaveGarage(car, tyre) {
    const T = this.T, p = T.pit;
    if (car.pitState !== "garage" || this.blocked(car)) return false;
    car.place(T, car.boxS, p.side * p.boxD);
    car.parked = false; car.inPit = true; car.pitState = "exit"; car.fit(tyre ?? car.q?.tyre ?? "S"); car.warm = 0.6;
    car.fuel = 12; car.battery = BASE.battery * 0.9; car.ai.mode = "out"; car.ai.dT = car.d; car.tm.valid = false;
    car.dist = car.s > T.L / 2 ? car.s - T.L : car.s;
    return true;
  }
  blocked(car) { // someone in the fast lane right at this box
    const T = this.T;
    for (const o of this.cars) if (o !== car && o.inPit && !o.parked && o.pitState !== "stopped" && Math.abs(o.d * T.pit.side - T.pit.laneD) < 2.4 && Math.abs(o.speed) > 1) { const g = T.gap(car.boxS, o.s); if (g < 7 && g > -18) return true; }
    return false;
  }
  /** In qualifying: nobody is sent out into the path of a car on a flying lap. */
  clearToGo(car) {
    const T = this.T, p = T.pit, tExit = Math.max(0, T.gap(car.boxS, p.sOut)) / p.limit + 4, vAvg = T.L / T.refLap;
    for (const o of this.cars) {
      if (o === car || o.parked || o.inPit || !(o.ai.mode === "push" || (o.player && !o.auto))) continue;
      const g = T.gap(p.sOut, o.s + vAvg * tExit); // where it will be, measured from the pit exit
      if (g > -vAvg * 7 && g < vAvg * 2.5) return false;
    }
    return true;
  }
  boxBusy(car) { return this.cars.some((o) => o !== car && o.team === car.team && o.pitState === "stopped" && !o.parked); }
  toGarage(car) { if (!this.isRace) { this.park(car); return true; } return false; }

  // ------------------------------------------------------------------ rules the drivers ask about
  frozen(car) { return this.isRace && this.state !== "green"; }
  mustYield(car, behind) {
    if (this.isRace) return behind.dist - car.dist > this.T.L * 0.5 && !behind.retired;
    return behind.ai.mode === "push" && car.ai.mode !== "push";
  }
  noPassing(car) { return this.yellowAt(car.s); }
  yellowAt(s) { for (const y of this.yellow) { const g = this.T.gap(s, y.s); if (g > -60 && g < 320) return true; } return false; }
  arrivedInBox(car) {
    if (!this.isRace) { this.park(car); return; }
    if (car.tm.finish) { this.parkAfterRace(car); return; }
    const slow = this.rand() < 0.06 ? 2 + this.rand() * 4 : 0;
    const wing = car.wing > 0.25 ? 6 : 0;
    if (car.tm.serve > 0) this.emit("serving", { car, sec: car.tm.serve });
    car.svc = { left: 1.9 + this.rand() * 1.1 + slow + wing + (car.tm.serve ?? 0), total: 0, wing: !!wing, tyre: car.nextTyre, t0: this.t };
    car.svc.total = car.svc.left;
    car.tm.serve = 0;
    car.docked = false;
    this.emit("pitstop", { car, phase: "in", time: car.svc.left });
  }
  parkAfterRace(car) { car.pitState = "garage"; car.parked = true; const T = this.T; car.place(T, car.boxS - (car.mate ? 6.5 : 0), T.pit.side * (T.pit.garageD + 4.2)); }

  // ------------------------------------------------------------------ one step
  step(dt, playerCtl) {
    const T = this.T, cars = this.cars;
    this.t += dt;
    this.neighbours();
    this.env.wet = this.wet;
    for (const car of cars) {
      if (car.parked || car.cleared) continue;
      const pitHelp = car.player && !car.auto && (this.assists.pit ?? true);
      // with the pit assistant, asking for a stop hands the car over from the pit entry to the pit exit
      if (pitHelp && car.wantPit && car.pitState === "" && !car.inPit) { const toIn = T.gap(car.s, T.pit.sIn); if (toIn > 5 && toIn < 200) car.pitState = "entry"; }
      const assist = pitHelp && (car.inPit || car.pitState === "entry");
      if (assist && car.pitState === "") car.wantPit = true; // driving into the pit lane is asking for the stop
      const ctl = car.player && !car.auto && !assist && playerCtl ? playerCtl : car.ai.control(dt, T, this, CTL);
      if (car.player && !car.auto && !assist && playerCtl) this.playerPit(car, playerCtl);
      if (this.frozen(car) && !(car.player && !car.auto)) { ctl.throttle = 0; ctl.brake = 1; }
      const before = car.dist;
      car.step(dt, ctl, T, this.env);
      this.timing(car, before);
    }
    collide(cars.filter((c) => !c.parked && !c.cleared));
    this.trouble(dt);
    if (this.isRace) this.raceStep(dt); else this.timedStep(dt);
    this.weatherStep(dt);
    this.flags(dt);
  }
  /** Run without drawing (skipping a session, tests): seconds of session time, or until it ends. */
  run(seconds = 1e9, dt = 1 / 60) {
    const end = this.t + seconds;
    for (const c of this.cars) if (c.player) c.auto = true;
    while (this.t < end && this.state !== "done") this.step(dt, null);
    return this;
  }

  neighbours() {
    const T = this.T, cars = this.cars;
    for (const a of cars) { a.ahead = a.behind = null; a.gapAhead = a.gapBehind = 1e9; a.beside = a.beside ?? []; a.beside.length = 0; let tow = 0;
      if (a.parked || a.cleared) continue;
      for (const b of cars) {
        if (b === a || b.parked || b.cleared || b.inPit !== a.inPit) continue;
        const g = T.gap(a.s, b.s);
        if (Math.abs(g) < 5.6 && Math.abs(a.d - b.d) < 3.4) a.beside.push(b);
        if (g > 0 && g < a.gapAhead) { a.ahead = b; a.gapAhead = g; }
        if (g < 0 && -g < a.gapBehind) { a.behind = b; a.gapBehind = -g; }
        if (g > 3 && g < 45 && Math.abs(a.d - b.d) < 1.7 && Math.abs(b.speed) > 35) tow = Math.max(tow, 1 - g / 45);
      }
      a.gapAhead -= 5.3; a.gapBehind -= 5.3;
      a.tow += clamp(tow - a.tow, -0.03, 0.03);
    }
  }

  timing(car, before) {
    const T = this.T, L = T.L, tm = car.tm, t = this.t;
    if (this.isRace && car.dist >= 0) { const mk = Math.floor(car.dist / 50); while (car.mk < mk && car.mk < car.marks.length - 1) car.marks[++car.mk] = t; }
    if (car.inPit) { if (!this.isRace) tm.valid = false; tm.inPitNow = true; } else if (tm.inPitNow) { tm.inPitNow = false; if (this.isRace) this.emit("pitexit", { car }); }
    // sectors
    const sec = car.s < T.sectors[0] ? 0 : car.s < T.sectors[1] ? 1 : 2;
    if (sec !== tm.sec && Math.abs(car.dist - before) < 50) {
      if (sec === (tm.sec + 1) % 3 && sec !== 0) { tm.cur[tm.sec] = t - tm.secStart; this.sectorDone(car, tm.sec); }
      tm.sec = sec; if (sec !== 0) tm.secStart = t;
    }
    // the line
    if (Math.floor(car.dist / L) > Math.floor(before / L) && car.dist >= 0) {
      const lapNo = Math.floor(car.dist / L); // laps completed
      if (lapNo >= 1 || this.isRace) {
        if (lapNo >= 1 && (tm.valid || this.isRace)) {
          const lt = t - tm.lapStart;
          tm.cur[2] = t - tm.secStart; this.sectorDone(car, 2);
          tm.last = lt; tm.lastSec = tm.cur.slice();
          const pb = !tm.best || lt < tm.best;
          if (pb && !(tm.cut && !this.isRace)) { tm.best = lt; tm.bestLapNo = lapNo; }
          const fl = pb && (!this.bestLap.t || lt < this.bestLap.t) && !(tm.cut && !this.isRace);
          if (fl) this.bestLap = { t: lt, car };
          this.emit("lap", { car, time: lt, pb, fastest: fl, lap: lapNo, cut: !!tm.cut });
          if (!this.isRace) this.lapDoneTimed(car);
        }
      }
      if (!(this.isRace && lapNo === 0)) { tm.lapStart = t; tm.secStart = t; }
      tm.lastCol = tm.col; tm.col = [-1, -1, -1];
      tm.laps = lapNo; tm.sec = 0; tm.valid = !car.inPit; tm.cut = false; tm.timeLaps = t;
      car.ai.newLap();
      if (this.isRace) this.lineRace(car, lapNo); else if (car.ai.mode === "out" && !car.inPit) { car.ai.mode = "push"; }
    }
    // track limits (the player): all the way off for a moment
    if (car.player && !car.auto && car.off > 0.7 && !tm.offNow) {
      tm.offNow = true;
      if (!this.isRace) { if (tm.valid && !tm.cut) { tm.cut = true; this.emit("limits", { car, deleted: true }); } }
      else if (this.state === "green") { tm.strikes++; if (tm.strikes >= 4) { tm.strikes = 1; this.penalty(car, 5, "track limits"); } else this.emit("limits", { car, strikes: tm.strikes }); }
    } else if (car.off === 0) tm.offNow = false;
    // retirements
    if (!car.retired && (car.damage >= 0.9 || (car.fail && car.dist > car.fail))) {
      const broke = !(car.damage >= 0.9);
      car.retired = true; tm.status = "dnf"; tm.out = broke ? car.failKind || "engine" : "accident"; if (broke) car.blown = this.t; // blown: when the smoke began
      this.emit("retire", { car, why: broke ? "mechanical" : "damage", kind: tm.out, lap: tm.laps + 1 });
    }
  }
  sectorDone(car, k) {
    const tm = car.tm, v = tm.cur[k];
    if (!tm.valid && !this.isRace) return;
    const pb = !tm.bestSec[k] || v < tm.bestSec[k], best = !this.bestSec[k] || v < this.bestSec[k];
    tm.secMark = { k, v, pb, best, t: this.t }; tm.col[k] = best ? 2 : pb ? 1 : 0;
    if (pb) tm.bestSec[k] = v;
    if (best) this.bestSec[k] = v;
    if (!this.isRace) this.emit("sector", { car, k, time: v, pb, best });
  }
  /** What goes wrong: crashes and spins, cars that touch, broken wings, punctures, the pieces left on the track. */
  trouble(dt) {
    const T = this.T, live = this.isRace ? this.state === "green" : true, inc = this.inc;
    for (const car of this.cars) {
      if (car.parked || car.cleared) { car.bump = 0; continue; }
      const sector = car.s < T.sectors[0] ? 1 : car.s < T.sectors[1] ? 2 : 3, mine = car.player && !car.auto;
      // into the wall
      const hit = car.hitWall;
      if (hit > 11 && !(car.crashT > this.t) && !car.inPit) {
        car.crashT = this.t + 4;
        const heavy = hit > 17 && !car.retired && live;
        if (heavy) { car.damage = 1; car.wing = 1; car.spin(0, 2.6, (car.wallSide || 1) * -(3 + hit * 0.12)); }
        else if (hit > 11) car.spin(car.wallSide || 1, 1.5 + hit * 0.03);
        this.emit("crash", { car, hit, heavy, sector, s: car.s, lap: car.tm.laps + 1 });
        if (hit > 11) this.litter(car, heavy ? 3 : 1);
        if (!heavy && !mine && hit > 13 && !car.flat && live && inc() < 0.2) this.puncture(car, "the wall");
      }
      // into each other
      if (car.bump > 0) {
        const o = car.bumpWith, v = car.bump; car.bump = 0;
        if (o && v > 6.5 && !(car.touchT > this.t) && !car.inPit && live && this.t > 2) {
          car.touchT = o.touchT = this.t + 6; o.bump = 0;
          const behind = T.gap(car.s, o.s) > 0 ? car : o, ahead = behind === car ? o : car, hard = v > 14, early = this.isRace && this.t < 45; // the first corners of a race: the stewards let most of it go
          const spun = hard && !(ahead.player && !ahead.auto) && !early && !(ahead.spun > 0);
          this.emit("contact", { car: behind, other: ahead, hard, spun, v, sector, s: car.s, lap: car.tm.laps + 1 });
          if (hard) {
            // the car that is hit goes round; the one that did the hitting may have to answer for it
            if (spun) ahead.spin(inc() < 0.5 ? 1 : -1, 1.6); else inc();
            this.litter(behind, 1);
            if (!(behind.player && !behind.auto) && !behind.flat && !early && inc() < 0.15) this.puncture(inc() < 0.5 ? behind : ahead, "contact");
            if (this.isRace && !early && !behind.retired && !behind.tm.finish && !behind.tm.hitPen && inc() < 0.4) { behind.tm.hitPen = true; this.penalty(behind, 5, "causing a collision"); }
          }
        }
      }
      // the front wing gives up
      if (car.wing > 0.3 && !car.wingOut) { car.wingOut = true; if (live) { this.emit("wing", { car, sector, lap: car.tm.laps + 1 }); this.litter(car, 1); } }
      else if (car.wingOut && car.wing < 0.05) car.wingOut = false;
      // a tyre lets go: its own bad luck, or the pieces somebody left
      if (car.punct && car.dist > car.punct && !car.flat && !car.retired && !car.tm.finish && !car.inPit) { car.punct = 0; this.puncture(car, "a failure"); }
      if (this.debris.length && !car.flat && !car.retired && !mine && !car.inPit && live) for (const d of this.debris) if (d.from !== car && this.t - d.t > 1.5 && Math.abs(T.gap(car.s, d.s)) < 3 && Math.abs(car.d - d.d) < 1.3 && !(car.debT > this.t)) { car.debT = this.t + 5; if (inc() < 0.04) this.puncture(car, "debris"); }
    }
    // the marshals sweep the pieces up when they have been lying for a while
    for (const d of this.debris.slice()) if (this.t > d.until) {
      this.debris.splice(this.debris.indexOf(d), 1);
      if (d.yel) { this.yellow = this.yellow.filter((y) => y.id !== d.yel.id); this.emit("cleared", { what: "debris", sector: d.sector }); if (!this.yellow.length) this.emit("green", {}); }
    }
  }
  puncture(car, why) {
    if (car.flat || car.retired) return;
    car.flat = 1 + Math.floor(this.inc() * 4);
    if (this.isRace && !car.tm.finish && !(car.player && !car.auto)) { car.wantPit = true; if (!car.nextTyre) car.nextTyre = "M"; }
    this.emit("puncture", { car, why, wheel: car.flat, lap: car.tm.laps + 1 });
  }
  /** Pieces of a car left on the track where it is now: a yellow flag there until the marshals have swept them up. */
  litter(car, n) {
    const T = this.T, sector = car.s < T.sectors[0] ? 1 : car.s < T.sectors[1] ? 2 : 3;
    if (car.inPit || this.debris.length > 5) return;
    const near = this.debris.find((d) => Math.abs(T.gap(d.s, car.s)) < 40);
    if (near) { near.until = Math.max(near.until, this.t + 9); near.n += n; return; }
    const d = { s: car.s, d: clamp(car.d, -T.hw + 1, T.hw - 1), x: car.x, z: car.z, t: this.t, until: this.t + 11 + this.inc() * 6, n, from: car, sector, yel: null };
    if (this.isRace ? this.state === "green" : true) { d.yel = { id: (this.yid = (this.yid ?? 0) + 1), s: car.s, t: this.t, debris: true }; this.yellow.push(d.yel); this.emit("debris", { car, sector, s: car.s }); }
    this.debris.push(d);
  }

  penalty(car, sec, why) { car.tm.pen += sec; car.tm.serve = (car.tm.serve ?? 0) + sec; this.emit("penalty", { car, sec, why }); }

  /** The player's own pit lane work when the pit assistant is off. */
  playerPit(car, ctl) {
    const T = this.T, p = T.pit;
    if (!car.inPit) { if (car.pitState && car.pitState !== "entry") car.pitState = ""; return; }
    const lim = T.inPitSpan(car.s, p.open);
    if (lim && Math.abs(car.speed) > p.limit + 1.5 && !car.tm.sped) { car.tm.sped = true; this.penalty(car, 5, "speeding in the pit lane"); }
    if (!lim) car.tm.sped = false;
    if (car.pitState === "stopped" || car.pitState === "garage") { ctl.throttle = 0; ctl.brake = 1; return; }
    const g = T.gap(car.s, car.boxS);
    if (Math.abs(g) < 2.6 && Math.abs(car.d * p.side - p.boxD) < 2.2 && Math.abs(car.speed) < 0.6 && car.pitState !== "exit") { car.pitState = "stopped"; this.arrivedInBox(car); if (car.svc && Math.abs(g) > 1.2) car.svc.left += 1.5; }
    else if (car.pitState === "exit" && g < -8) car.pitState = "";
  }

  // ------------------------------------------------------------------ races
  raceStep(dt) {
    const T = this.T;
    if (this.state === "grid") {
      this.gridT += dt;
      const on = clamp(Math.floor(this.gridT - 2.5), 0, 5);
      if (on !== this.lights) { this.lights = on; this.emit("light", { n: on }); }
      if (this.player && !this.player.auto && Math.abs(this.player.speed) > 1.2 && !this.player.tm.jump) { this.player.tm.jump = true; this.penalty(this.player, 5, "a jump start"); }
      if (this.gridT > 7.5 + this.hold) {
        this.state = "green"; this.lights = 0; this.t = 0; this.startT = 0;
        for (const car of this.cars) { car.tm.lapStart = 0; car.tm.secStart = 0; car.ai.react = car.player ? 0.22 + this.rand() * 0.12 : 0.16 + this.rand() * 0.22 + (1 - car.driver.steady) * 0.4 * this.rand(); }
        this.emit("go");
      }
      return;
    }
    // pit stops
    for (const car of this.cars) {
      if (car.pitState === "stopped" && car.svc) {
        // onto the marks: the last half metre or so is taken up as the car stops, so that it stands exactly where
        // its crew is waiting, square to the lane
        if (!car.docked) {
          const p = T.pit, to = T.pos(car.boxS, p.side * p.boxD), ex = to.x - car.x, ez = to.z - car.z, k = Math.min(1, dt * 9);
          let dh = to.h - car.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
          if (Math.hypot(ex, ez) < 0.02 && Math.abs(dh) < 0.01) { car.place(T, car.boxS, p.side * p.boxD, 0); car.docked = true; }
          else { car.x += ex * k; car.z += ez * k; car.h += dh * k; car.vx = car.vz = 0; car.speed = 0; car.yaw = 0; }
        }
        car.svc.left -= dt;
        if (car.svc.left <= 0 && !car.svc.done) {
          car.svc.done = true;
          car.fit(car.svc.tyre); car.wing = 0; car.damage *= 0.4; car.tm.pits++; car.wantPit = false;
          if (car.plan[0] && car.plan[0].lap <= car.tm.laps + 1) car.plan.shift();
          car.nextTyre = car.plan[0]?.tyre ?? car.nextTyre;
        }
        if (car.svc.done && !this.blocked(car)) { const time = this.t - car.svc.t0; car.pitState = "exit"; car.ai.dT = car.d; this.emit("pitstop", { car, phase: "out", time, tyre: car.tyre }); car.svc = null; }
      }
      if (car.retired || car.tm.finish || car.player && !car.auto) continue;
      // when to stop: the plan, worn tyres, damage, the weather
      if (!car.wantPit && car.pitState === "" && this.state === "green") {
        const lapsLeft = this.laps - car.tm.laps, due = car.plan[0] && car.tm.laps + 1 >= car.plan[0].lap;
        const slick = TYRES[car.tyre].wet === undefined;
        let why = "";
        if (due && lapsLeft > 1) why = "plan";
        else if (car.wear > 0.86 && lapsLeft > 2) { why = "wear"; car.nextTyre = lapsLeft * T.L < 0.3 * this.raceDist * 0 + 0.33 * this.laps * T.L ? "S" : car.used.has("M") ? "H" : "M"; }
        else if (car.wing > 0.3 && lapsLeft > 2) why = "damage";
        if (slick && this.wet > 0.22 + car.driver.steady * 0.1) { why = "rain"; car.nextTyre = this.wet > 0.62 ? "W" : "I"; }
        else if (!slick && this.wet < 0.1 && lapsLeft > 1) { why = "dry"; car.nextTyre = lapsLeft < this.laps * 0.3 ? "S" : "M"; }
        else if (car.tyre === "I" && this.wet > 0.72) { why = "rain"; car.nextTyre = "W"; }
        if (why) { const mate = this.cars.find((c) => c.team === car.team && c !== car); if (!(mate && (mate.wantPit || mate.inPit) && why === "plan")) { car.wantPit = true; if (why !== "plan" && why !== "wear") car.plan = []; } }
      }
    }
    this.sortOrder();
    if (this.flag && this.cars.every((c) => c.tm.finish || c.retired) && !this.finishedAt) this.finishedAt = this.t;
    if (this.flag && !this.finishedAt && this.t - this.flagT > 150) { for (const c of this.cars) if (!c.tm.finish && !c.retired) { c.tm.finish = this.t; } this.finishedAt = this.t; }
    if (this.finishedAt && this.state !== "done" && this.t - this.finishedAt > (this.linger ?? 0)) { this.state = "done"; this.results = this.classify(); this.emit("done"); }
  }
  lineRace(car, lapNo) {
    const tm = car.tm;
    if (lapNo === 0) return;
    if (this.flag || lapNo >= this.laps) {
      if (!this.flag) { this.flag = true; this.flagT = this.t; this.emit("flag", { car }); }
      if (!tm.finish) { tm.finish = this.t; car.ai.mode = "cool"; car.wantPit = true; car.pitState = car.pitState === "" ? "" : car.pitState; this.emit("finish", { car, pos: 1 + this.cars.filter((o) => o !== car && !o.retired && (o.tm.finish ? o.tm.laps >= tm.laps : o.dist > car.dist)).length }); } // (its place among those classified: the running order is a step old here)
      return;
    }
    // overtake mode: within a second of the car ahead at the line
    const pos = this.order.indexOf(car);
    if (pos > 0 && lapNo >= 1) { const g = this.gapTo(car, this.order[pos - 1]); if (g > 0 && g < 1 && !car.inPit) { car.overtake = 6; car.battery = Math.min(BASE.battery, car.battery + 0.5e6); if (car.player) this.emit("overtake", { car }); } else car.overtake = 0; }
    if (lapNo === this.laps - 1) this.emit("lastlap", { car });
  }
  /** Seconds from car b (ahead) back to car a, from when b passed where a is now. */
  gapTo(a, b) {
    if (a.dist < 0 || b.dist <= a.dist) return 0;
    const k = Math.floor(a.dist / 50);
    return k <= b.mk ? this.t - b.marks[k] : 0;
  }
  sortOrder() {
    const rank = (c) => (c.tm.finish && !c.retired ? 0 : c.retired ? 2 : 1);
    this.order = this.cars.slice().sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (b.tm.laps - a.tm.laps) || (a.tm.finish - b.tm.finish) : b.dist - a.dist));
    this.order.forEach((c, i) => { if (c.pos !== undefined && c.pos !== i + 1 && c.player && this.state === "green" && this.t > 8 && !c.inPit && !c.tm.finish) this.emit("position", { car: c, from: c.pos, to: i + 1 }); c.pos = i + 1; });
  }

  // ------------------------------------------------------------------ practice and qualifying
  lapDoneTimed(car) {
    const q = car.q;
    if (!q || (car.player && !car.auto)) return;
    q.done++;
    // a lap spoiled by traffic or a mistake: go again at once if the clock allows
    const spoiled = this.K.parts && car.tm.last > Math.min(this.bestLap.t || 1e9, this.T.refLap * 1.01) * 1.022 && !q.again && !this.flag;
    if (spoiled) { q.again = true; return; }
    if (q.done >= q.pushes || this.flag) { car.ai.mode = "in"; car.wantPit = true; q.done = 0; q.runs--; q.next = this.K.parts ? Math.max(this.t + 20, q.final) : this.t + 25 + this.rand() * 30; }
  }
  timedStep(dt) {
    const T = this.T, K = this.K;
    this.order = this.inPart.slice().sort((a, b) => (a.tm.best || 1e9) - (b.tm.best || 1e9)).concat(this.out ?? []);
    this.order.forEach((c, i) => (c.pos = i + 1));
    const left = this.partEnd - this.t;
    for (const car of this.inPart) {
      const q = car.q;
      if (car.player && !car.auto) continue;
      if (car.pitState === "garage" && q && q.runs > 0 && this.t >= q.next && left > T.refLap * 1.16 && !this.flag && (!K.parts || this.clearToGo(car) || left < T.refLap * 1.3)) this.leaveGarage(car, q.tyre);
      if (this.flag && car.ai.mode === "out") { car.ai.mode = "in"; car.wantPit = true; }
    }
    if (!this.flag && left <= 0) { this.flag = true; this.flagT = this.t; this.emit("flag", {}); }
    if (this.flag) {
      const running = this.inPart.some((c) => !c.parked && c.tm.valid && (c.ai.mode === "push" || (c.player && !c.auto)) && !c.inPit);
      if (!running || this.t - this.flagT > T.refLap * 1.6) this.endPart();
    }
  }
  endPart() {
    const K = this.K, p = this.part;
    const order = this.inPart.slice().sort((a, b) => (a.tm.best || 1e9) - (b.tm.best || 1e9));
    this.partResults = this.partResults ?? [];
    this.partResults[p] = order.map((c) => ({ id: c.driver.id, best: c.tm.best }));
    if (K.parts && p < K.parts.length - 1) {
      const keep = K.cut[p], gone = order.slice(keep);
      this.out = gone.concat(this.out ?? []);
      for (const c of gone) { c.tm.qBest = c.tm.best; c.tm.outIn = p; this.park(c); c.q = null; }
      for (const c of order.slice(0, keep)) c.tm.qBest = c.tm.best;
      this.inPart = order.slice(0, keep);
      this.emit("partend", { part: p, name: K.parts[p], through: this.inPart.includes(this.player), pos: order.indexOf(this.player) + 1, out: gone.map((c) => c.driver.id) });
      this.startPart(p + 1);
    } else {
      for (const c of order) c.tm.qBest = c.tm.best;
      this.finalOrder = order.concat(this.out ?? []);
      for (const c of this.cars) this.park(c);
      this.state = "done"; this.results = this.classify();
      this.emit("partend", { part: p, name: K.parts?.[p] ?? K.name, final: true, pos: this.finalOrder.indexOf(this.player) + 1 });
      this.emit("done");
    }
  }

  // ------------------------------------------------------------------ weather and flags
  weatherStep(dt) {
    const w = this.weather;
    const len = this.isRace ? this.duration : (this.partMin.reduce((a, b) => a + b, 0) * 60);
    const f = (this.isRace && this.state !== "green" ? 0 : this.t) / len;
    let rain = 0;
    if (w) { const u = (f - w.from) / w.len; rain = u > 0 && u < 1 ? w.peak * Math.min(1, u * 5, (1 - u) * 5) : 0; }
    if (rain > 0.05 && this.rain <= 0.05) this.emit("rain", { start: true }); else if (rain <= 0.05 && this.rain > 0.05) this.emit("rain", { start: false });
    this.rain = rain;
    if (this.wet > 0.2) this.wetEver = true;
    const k = 600 / len; // the whole story fits the session, however short
    this.wet = clamp(this.wet + (rain > this.wet ? (rain - this.wet) * 0.012 * k : -0.0035 * k * (rain > 0.02 ? 0 : 1)) * dt * 60 / 60, 0, 1);
  }
  flags(dt) {
    const T = this.T;
    for (const car of this.cars) {
      if (car.parked || car.cleared || car.inPit || (car.tm.finish && !car.retired)) continue;
      if (this.isRace && (this.state !== "green" || this.t < 6)) { car.stopped = 0; continue; }
      if ((car.stopped > 4 || (car.retired && Math.abs(car.speed) < 2)) && !car.yel) { car.yel = { id: (this.yid = (this.yid ?? 0) + 1), s: car.s, car, t: this.t }; this.yellow.push(car.yel); this.emit("yellow", { car, sector: (car.s < T.sectors[0] ? 1 : car.s < T.sectors[1] ? 2 : 3) }); }
      if (car.yel && Math.abs(car.speed) > 8 && !car.retired) { this.yellow = this.yellow.filter((y) => y.id !== car.yel.id); car.yel = null; if (!this.yellow.length) this.emit("green", {}); }
      // the marshals: a car that cannot go on is reached, hooked up and lifted away, and only then is the track green again
      if (car.yel && !car.rec && ((car.retired && car.stopped > 2) || (this.t - car.yel.t > 14 && car.stopped > 14 && !(car.player && !car.auto)))) {
        if (!car.retired) { car.retired = true; car.tm.status = "dnf"; car.tm.out = "stopped"; this.emit("retire", { car, why: "stopped", kind: "stopped", lap: car.tm.laps + 1 }); }
        car.rec = { t0: this.t, len: 13 + this.inc() * 5, side: car.d >= 0 ? 1 : -1 };
        this.emit("recovery", { car, sector: car.s < T.sectors[0] ? 1 : car.s < T.sectors[1] ? 2 : 3 });
      }
      if (car.rec && this.t - car.rec.t0 >= car.rec.len) {
        car.cleared = true; const y = car.yel; car.yel = null; car.rec.done = true;
        this.yellow = this.yellow.filter((q) => q.id !== y.id); this.emit("cleared", { what: "car", car }); if (!this.yellow.length) this.emit("green", {});
      }
    }
  }

  // ------------------------------------------------------------------ results
  classify() {
    const T = this.T;
    if (!this.isRace) {
      const order = this.finalOrder ?? this.cars.slice().sort((a, b) => (a.tm.best || 1e9) - (b.tm.best || 1e9));
      const pole = order[0]?.tm.qBest ?? order[0]?.tm.best;
      return { type: this.type, order: order.map((c, i) => ({ id: c.driver.id, team: c.team.id, pos: i + 1, best: c.tm.qBest ?? c.tm.best, gap: (c.tm.qBest ?? c.tm.best) ? (c.tm.qBest ?? c.tm.best) - pole : 0, part: c.tm.outIn })) };
    }
    const pts = POINTS[this.type];
    for (const c of this.cars) if (this.mandatory && c.tm.finish && this.wetEver !== true && [...c.used].filter((t) => TYRES[t].wet === undefined).length < 2 && ![...c.used].some((t) => TYRES[t].wet !== undefined)) { c.tm.pen += 30; c.tm.note = "one dry compound only"; }
    const fin = this.cars.filter((c) => c.tm.finish && !c.retired).sort((a, b) => (b.tm.laps - a.tm.laps) || (a.tm.finish + a.tm.pen - (b.tm.finish + b.tm.pen)));
    const dnf = this.cars.filter((c) => !(c.tm.finish && !c.retired)).sort((a, b) => b.dist - a.dist);
    const win = fin[0];
    return { type: this.type, laps: this.laps, fastest: this.bestLap.car?.driver.id ?? null, fastestTime: this.bestLap.t,
      order: [...fin, ...dnf].map((c, i) => ({ id: c.driver.id, team: c.team.id, pos: i + 1, grid: c.tm.grid, laps: c.tm.laps, status: c.tm.finish && !c.retired ? "fin" : "dnf",
        time: c.tm.finish ? c.tm.finish + c.tm.pen : 0, gap: win && c.tm.finish && c.tm.laps === win.tm.laps ? c.tm.finish + c.tm.pen - (win.tm.finish + win.tm.pen) : 0, lapsDown: win ? win.tm.laps - c.tm.laps : 0,
        best: c.tm.best, pits: c.tm.pits, pen: c.tm.pen, note: c.tm.note, out: c.tm.out, points: c.tm.finish && !c.retired ? (pts[i] ?? 0) : 0 })) };
  }
}
const CTL = {};
export const FAILURES = ["engine", "gearbox", "hydraulics", "power unit", "brakes", "suspension"];
