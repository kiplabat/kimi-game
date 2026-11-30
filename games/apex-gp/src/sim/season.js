// A season: the calendar, the weekend formats (standard and sprint), the player's seat in a team, the grids
// handed from one session to the next, points and both championships. Plain data in, plain data out, so
// it saves as JSON and runs in node.
import { CIRCUITS, circuit } from "../data/circuits.js";
import { TEAMS, DRIVERS, team, POINTS } from "../data/teams.js";

export const FORMATS = {
  standard: [["practice", "Practice 1"], ["practice", "Practice 2"], ["practice", "Practice 3"], ["quali", "Qualifying"], ["race", "Race"]],
  sprint: [["practice", "Practice"], ["sprintq", "Sprint Qualifying"], ["sprint", "Sprint"], ["quali", "Qualifying"], ["race", "Race"]],
};
export const weekend = (c) => FORMATS[c.sprint ? "sprint" : "standard"].map(([type, name], i) => ({ type, name, i }));
/** The rounds of a championship season (venues marked `off` are still there for single events). */
export const calendar = () => CIRCUITS.filter((c) => !c.off);

export const LENGTHS = [
  { id: "short", name: "5 laps", laps: (c) => 5 },
  { id: "quarter", name: "25%", laps: (c) => Math.round(c.laps * 0.25) },
  { id: "half", name: "50%", laps: (c) => Math.round(c.laps * 0.5) },
  { id: "full", name: "Full distance", laps: (c) => c.laps },
];
export function raceLaps(c, lengthId, type = "race") {
  const full = (LENGTHS.find((l) => l.id === lengthId) ?? LENGTHS[0]).laps(c);
  return type === "sprint" ? Math.max(3, Math.round(full / 3)) : Math.max(3, full);
}
export const DIFFICULTY = [
  { id: "easy", name: "Easy", ai: 0.93 }, { id: "medium", name: "Medium", ai: 0.96 }, { id: "hard", name: "Hard", ai: 0.985 }, { id: "pro", name: "Pro", ai: 1 },
];

/** The entry list: every driver, with the player (if any) in the seat they took. */
export function entries(player) {
  return DRIVERS.map((d) => {
    if (player && d.id === player.seat) {
      const me = { ...d, id: "player", name: player.name || "You", code: (player.code || "YOU").toUpperCase().slice(0, 3), no: player.no ?? d.no, cc: player.cc ?? "", helmet: player.helmet ?? d.helmet, skill: 0.97, craft: 0.92, steady: 0.92, seat: d.id };
      return { driver: me, team: team(d.team), player: true };
    }
    return { driver: d, team: team(d.team), player: false };
  });
}
/**
 * A plausible grid without running qualifying. Each driver gets a lap from car and driver plus the luck of the
 * session: everyone varies a little, about one in eight has a bad one (traffic, a mistake, a problem with the
 * car) and starts well down, and about one in ten finds a lap nobody expected. No two grids come out alike,
 * and the fast cars are still more often at the front.
 */
export function quickGrid(list, rand = Math.random) {
  const bell = () => (rand() + rand() + rand() - 1.5) / 1.5; // -1..1, mostly near 0
  return list.map((e) => {
    let k = e.team.pace * 0.7 + e.driver.skill * 0.3 + bell() * 0.022;
    const luck = rand();
    if (luck < 0.125) k -= 0.025 + rand() * 0.05; else if (luck > 0.9) k += 0.012 + rand() * 0.02;
    return { id: e.driver.id, k };
  }).sort((a, b) => b.k - a.k).map((x) => x.id);
}

export class Season {
  /** o: a saved state, or { name, code, no, seat (driver id whose car you take), helmet, length, difficulty } */
  constructor(o = {}) {
    Object.assign(this, { v: 1, year: 1, name: "You", code: "YOU", no: 1, seat: DRIVERS[DRIVERS.length - 1].id, helmet: null, length: "short", difficulty: "medium",
      only: null, round: 0, stage: 0, grids: {}, done: [], points: {}, teamPoints: {}, wins: {}, podiums: {}, poles: {}, history: [], finished: false,
      // a season the computer plays alone (watch), with what the broadcast was asked for
      watch: false, practice: true, wet: "random", speed: 1, loop: false,
      // every new career has its own luck (grids, incidents, weather); a saved one keeps the luck it started with
      salt: o.v ? 0 : (Math.random() * 1e6) | 0 }, o);
  }
  get player() { return { name: this.name, code: this.code, no: this.no, seat: this.seat, helmet: this.helmet }; }
  get team() { return team(DRIVERS.find((d) => d.id === this.seat).team); }
  get rounds() { return this.only ? [circuit(this.only)] : calendar(); }
  get circuit() { return this.rounds[this.round]; }
  get sessions() { return weekend(this.circuit); }
  get session() { return this.sessions[this.stage]; }
  entries() { return entries(this.watch ? null : this.player); }
  /** Options for the next session (pass to new Session with the track). */
  next() {
    const c = this.circuit, s = this.session, list = this.entries();
    const o = { type: s.type, name: s.name, circuit: c.id, entries: list, seed: this.year * 1000 + this.round * 10 + this.stage + 1 + (this.salt | 0) * 100003 };
    if (s.type === "race" || s.type === "sprint") {
      o.laps = raceLaps(c, this.length, s.type);
      o.grid = this.grids[s.type] ?? quickGrid(list, seeded(o.seed));
    }
    return o;
  }
  /** Take a finished session's results: grids for later, points for races. Returns what changed. */
  record(results) {
    const s = this.session, ids = results.order.map((o) => o.id);
    if (s.type === "quali") { this.grids.race = ids; this.poles[ids[0]] = (this.poles[ids[0]] ?? 0) + 1; }
    if (s.type === "sprintq") this.grids.sprint = ids;
    if (s.type === "race" || s.type === "sprint") {
      for (const o of results.order) {
        if (!o.points) continue;
        this.points[o.id] = (this.points[o.id] ?? 0) + o.points;
        this.teamPoints[o.team] = (this.teamPoints[o.team] ?? 0) + o.points;
      }
      if (s.type === "race") {
        const w = results.order[0];
        this.wins[w.id] = (this.wins[w.id] ?? 0) + 1;
        for (const o of results.order.slice(0, 3)) this.podiums[o.id] = (this.podiums[o.id] ?? 0) + 1;
        const me = results.order.find((o) => o.id === "player");
        this.history.push({ round: this.round, circuit: this.circuit.id, winner: w.id, me: me ? { pos: me.pos, status: me.status, points: me.points } : null });
      }
    }
    this.done.push({ round: this.round, stage: this.stage, type: s.type, top: ids.slice(0, 3) });
    this.stage++;
    if (this.stage >= this.sessions.length) { this.stage = 0; this.round++; this.grids = {}; if (this.round >= this.rounds.length) { this.finished = true; this.round = this.rounds.length - 1; this.stage = this.sessions.length - 1; } }
    return this;
  }
  /** Leave out the rest of the practice sessions. */
  skipToQualifying() { while (this.session.type === "practice") { this.done.push({ round: this.round, stage: this.stage, type: "practice", skipped: true }); this.stage++; } }
  drivers() {
    const list = this.entries().map((e) => ({ id: e.driver.id, name: e.driver.name, code: e.driver.code, team: e.team.id, points: this.points[e.driver.id] ?? 0, wins: this.wins[e.driver.id] ?? 0, podiums: this.podiums[e.driver.id] ?? 0, player: e.player }));
    return list.sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums);
  }
  teams() { return TEAMS.map((t) => ({ id: t.id, name: t.name, points: this.teamPoints[t.id] ?? 0 })).sort((a, b) => b.points - a.points); }
  position() { return this.drivers().findIndex((d) => d.player) + 1; }
  toJSON() { const { v, year, only, name, code, no, seat, helmet, length, difficulty, round, stage, grids, done, points, teamPoints, wins, podiums, poles, history, finished, salt, watch, practice, wet, speed, loop } = this; return { v, year, only, name, code, no, seat, helmet, length, difficulty, round, stage, grids, done, points, teamPoints, wins, podiums, poles, history, finished, salt, watch, practice, wet, speed, loop }; }
}
/** A plausible classification without running the session (for simulating long races at once). */
export function quickResult(type, list, seed, laps, lapTime) {
  const rand = seeded(seed), race = type === "race" || type === "sprint", pts = POINTS[type] ?? [];
  const rows = list.map((e) => ({ e, k: e.team.pace * 0.7 + e.driver.skill * 0.3 + (rand() - 0.5) * (race ? 0.04 : 0.02), out: race && rand() < 0.06 })).sort((a, b) => a.out - b.out || b.k - a.k);
  const top = rows[0].k; let gap = 0;
  const res = { type, laps, quick: true, fastest: rows[Math.floor(rand() * 4)].e.driver.id, fastestTime: lapTime * 1.012,
    order: rows.map((r, i) => {
      if (i > 0) gap += race ? 0.8 + rand() * laps * 0.9 : 0;
      const best = lapTime * (1.0 + (top - r.k) * 0.25 + (race ? 0.015 : 0) + rand() * 0.002);
      return race ? { id: r.e.driver.id, team: r.e.team.id, pos: i + 1, grid: i + 1, laps: r.out ? Math.floor(rand() * laps) : laps, status: r.out ? "dnf" : "fin", time: r.out ? 0 : laps * lapTime * 1.03 + gap, gap: r.out ? 0 : gap, lapsDown: 0, best, pits: laps > 12 ? 1 + (rand() < 0.3 ? 1 : 0) : 0, pen: 0, points: r.out ? 0 : (pts[i] ?? 0) }
        : { id: r.e.driver.id, team: r.e.team.id, pos: i + 1, best, gap: 0, part: i >= 16 ? 0 : i >= 10 ? 1 : undefined };
    }) };
  if (!race) { res.order.sort((x, y) => (x.part ?? 9) < (y.part ?? 9) ? 1 : (x.part ?? 9) > (y.part ?? 9) ? -1 : x.best - y.best); res.order.forEach((o, i) => { o.pos = i + 1; o.gap = o.best - res.order[0].best; }); }
  return res;
}
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { circuit, POINTS };
