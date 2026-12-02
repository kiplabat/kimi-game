// The cars as they are drawn. The simulation moves in steps of 1/60 s; the screen draws when it can (45, 75, 144
// times a second, never evenly). Drawn straight from the simulation a car moves one step in some frames and two
// in others, and every camera that does not ride on the car shows it as a tremor of the whole picture. So the
// picture is made from stand-ins: each one is its car, placed between where the car was one step ago and where it
// is now, by the fraction of a step that has passed (the engine's g.alpha).
//
//   const between = new Between();
//   between.mark(S);                 // at the start of every step, before the session moves
//   const cars = between.at(S, g.alpha);   // for the frame: stand-ins, in the order of S.cars
//
// A stand-in reads everything else (speed, tyres, driver, team …) from its car, which is its .live.
const LERP = ["x", "y", "z", "pitch", "bank", "roll", "steer", "jack", "along", "lat"];
const N = LERP.length + 1, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Between {
  constructor() { this.S = null; this.was = null; this.cars = null; }
  reset() { this.S = null; this.was = null; this.cars = null; }
  /** Remember where every car is now. A step that does not happen (a menu, a pause) leaves the cars where they are. */
  mark(S) {
    if (S !== this.S || this.was.length !== S.cars.length * N) { this.S = S; this.was = new Float64Array(S.cars.length * N); this.cars = S.cars.map((c) => { const p = Object.create(c); p.live = c; return p; }); }
    const w = this.was;
    for (let k = 0, o = 0; k < S.cars.length; k++) { const c = S.cars[k]; for (let f = 0; f < LERP.length; f++) w[o++] = c[LERP[f]] ?? 0; w[o++] = c.h; }
  }
  /** The stand-ins, u of the way (0..1) from the remembered step to the present one. */
  at(S, u = 1) {
    if (S !== this.S) this.mark(S);
    const w = this.was, out = this.cars;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    for (let k = 0, o = 0; k < S.cars.length; k++, o += N) {
      const c = S.cars[k], p = out[k];
      // put somewhere else in one step (into its garage, back onto the track): it is simply there
      const far = (c.x - w[o]) ** 2 + (c.z - w[o + 2]) ** 2 > 900, v = far ? 1 : u;
      for (let f = 0; f < LERP.length; f++) { const b = c[LERP[f]] ?? 0; p[LERP[f]] = w[o + f] + (b - w[o + f]) * v; }
      p.h = w[o + N - 1] + turn(c.h - w[o + N - 1]) * v;
    }
    return out;
  }
}
