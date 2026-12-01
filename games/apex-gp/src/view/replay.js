// Replays. The last half minute of every car is kept as it happens (thirty times a second: where it was, which way
// it pointed, what it was doing). A replay shows a stretch of that again, slowed down, from a trackside camera,
// while the session itself goes on underneath: the cars on the screen are stand-ins fed from the recording, and
// the real ones carry on racing. The timing on the screen stays live, as on television.
const F = ["x", "y", "z", "h", "pitch", "roll", "bank", "speed", "vx", "vz", "steer", "wing", "damage", "slide", "throttle", "brake", "rpm", "s", "d", "i", "hitWall", "surf", "along", "lat", "jack"];
const B = ["retired", "cleared", "parked", "inPit", "lock", "wheelsOff"]; // (kept as 0 or 1)
const N = F.length + B.length + 2; // + flat (which tyre) and blown (when the smoke began; -1: not)
const H = F.indexOf("h"), I = F.indexOf("i");

export class Replay {
  constructor(seconds = 30, hz = 30) { this.hz = hz; this.max = Math.round(seconds * hz); this.reset(0); }
  reset(cars) { this.n = cars; this.frames = []; this.times = []; this.acc = 0; this.clock = 0; this.play = null; this.proxies = null; this.pending = []; this.lastEnd = -99; }
  get active() { return !!this.play; }
  /** Keep this instant. Call every frame the session moves. */
  record(dt, S) {
    if (S.cars.length !== this.n) this.reset(S.cars.length);
    this.clock += dt; this.acc += dt;
    if (this.acc < 1 / this.hz) return;
    this.acc = 0;
    const a = this.frames.length >= this.max ? this.frames.shift() : new Float32Array(this.n * N);
    if (this.times.length >= this.max) this.times.shift();
    S.cars.forEach((c, k) => { let o = k * N; for (const f of F) a[o++] = c[f] ?? 0; for (const b of B) a[o++] = c[b] ? 1 : 0; a[o++] = c.flat ?? 0; a[o++] = c.blown ?? -1; });
    this.frames.push(a); this.times.push(this.clock);
  }
  /** How far back the recording goes, in seconds. */
  get depth() { return this.times.length ? this.clock - this.times[0] : 0; }
  /**
   * Ask for a replay of what happened `ago` seconds ago: from `before` seconds ahead of it to `after` seconds past it.
   * It starts once the moment itself is `wait` seconds old (the live picture has it first). o: { kind, car, other, rate, label }
   */
  ask(o) { this.pending.push({ at: this.clock - (o.ago ?? 0), before: 4, after: 2.6, wait: 3.2, rate: 0.55, ...o }); if (this.pending.length > 3) this.pending.shift(); }
  /** The next replay that is due, if now is a good time (may: nothing more important is on). Returns it once it starts. */
  due(S, may = true) {
    if (this.play || !this.pending.length) return null;
    const p = this.pending[0];
    if (this.clock - p.at > (p.expire ?? 14) || this.clock - this.lastEnd < (p.gap ?? 16)) { if (this.clock - p.at > (p.expire ?? 14)) this.pending.shift(); return null; }
    if (this.clock - p.at < Math.max(p.wait, p.after + 0.3) || !may) return null;
    this.pending.shift();
    return this.start(S, p);
  }
  start(S, p) {
    const t0 = Math.max(this.times[0] ?? 0, p.at - p.before), t1 = Math.min(this.clock - 0.05, p.at + p.after);
    if (!(t1 - t0 > 1.2)) return null;
    this.proxies = S.cars.map((c) => Object.create(c));
    this.play = { ...p, t0, t1, t: t0, focus: this.proxies[S.cars.indexOf(p.car)] ?? this.proxies[0], also: p.other ? this.proxies[S.cars.indexOf(p.other)] : null };
    return this.play;
  }
  stop() { if (this.play) this.lastEnd = this.clock; this.play = null; this.proxies = null; }
  /** Move the replay on and set the stand-in cars to that instant. Returns the replay, or null when it has ended. */
  step(dt) {
    const p = this.play; if (!p) return null;
    // slower through the moment itself, a little quicker on the way to it
    const near = Math.abs(p.t - p.at) < 1.1 ? 0.75 : 1.25;
    p.t += dt * p.rate * near;
    if (p.t >= p.t1 || p.t < (this.times[0] ?? 0)) { this.stop(); return null; }
    let k = 0; while (k < this.times.length - 2 && this.times[k + 1] < p.t) k++;
    const a = this.frames[k], b = this.frames[k + 1] ?? a, span = (this.times[k + 1] ?? this.times[k]) - this.times[k], u = span > 0 ? Math.min(1, Math.max(0, (p.t - this.times[k]) / span)) : 0;
    this.proxies.forEach((c, q) => {
      let o = q * N;
      for (let f = 0; f < F.length; f++, o++) {
        if (f === H) { let d = b[o] - a[o]; d = Math.atan2(Math.sin(d), Math.cos(d)); c.h = a[o] + d * u; }
        else if (f === I) c.i = a[o];
        else c[F[f]] = a[o] + (b[o] - a[o]) * u;
      }
      for (const name of B) c[name] = a[o++] > 0.5;
      c.flat = a[o++]; const bl = a[o++]; c.blown = bl < 0 ? null : bl;
      c.contact = 0;
    });
    return p;
  }
}
