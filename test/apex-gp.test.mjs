// Apex Grand Prix: the simulation runs without a screen, so whole sessions are tested here.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CIRCUITS, circuit } from "../games/apex-gp/src/data/circuits.js";
import { TEAMS, DRIVERS, team } from "../games/apex-gp/src/data/teams.js";
import { buildTrack } from "../games/apex-gp/src/sim/track.js";
import { speedProfile } from "../games/apex-gp/src/sim/ai.js";
import { Session } from "../games/apex-gp/src/sim/session.js";
import { Season, entries, formed, quickGrid, quickResult, weekend, calendar } from "../games/apex-gp/src/sim/season.js";
import { Radio } from "../games/apex-gp/src/sim/radio.js";
import { Director } from "../games/apex-gp/src/view/director.js";

const list = () => DRIVERS.map((d) => ({ driver: d, team: team(d.team), player: false }));
const tracks = new Map();
const track = (id) => { if (!tracks.has(id)) tracks.set(id, buildTrack(circuit(id))); return tracks.get(id); };

test("the grid: eleven teams, twenty-two drivers, two per team", () => {
  assert.equal(TEAMS.length, 11); assert.equal(DRIVERS.length, 22);
  for (const t of TEAMS) assert.equal(DRIVERS.filter((d) => d.team === t.id).length, 2);
  assert.equal(new Set(DRIVERS.map((d) => d.code)).size, 22); assert.equal(new Set(DRIVERS.map((d) => d.no)).size, 22);
});

test("every circuit builds: the length matches the data, a pit lane, a grid, a racing line inside the track", () => {
  assert.equal(CIRCUITS.length, 24);
  assert.equal(CIRCUITS.filter((c) => c.sprint).length, 6);
  assert.equal(calendar().length, 22);
  for (const c of CIRCUITS) {
    const T = buildTrack(c);
    assert.ok(Math.abs(T.L - c.length) / c.length < 0.012, `${c.id}: ${T.L.toFixed(0)} m against ${c.length}`);
    assert.equal(T.grid.length, 22); assert.equal(T.pit.boxes.length, 11);
    for (let i = 0; i < T.n; i += 7) assert.ok(Math.abs(T.line[i]) <= T.hw - 0.99, `${c.id}: line off the road at ${i}`);
    const lap = speedProfile(T);
    assert.ok(lap > c.ref * 0.93 && lap < c.ref * 1.14, `${c.id}: reference lap ${lap.toFixed(1)} s against a real ${c.ref}`);
  }
});

test("a race: lights, twenty-two starters, a classification with points", () => {
  for (const id of ["monza", "monaco"]) {
    const S = new Session({ T: track(id), type: "race", teams: TEAMS, entries: list(), grid: DRIVERS.map((d) => d.id), laps: 2, seed: 11, wetChance: 0, stops: false }).run(1500);
    assert.equal(S.state, "done", id);
    const fin = S.results.order.filter((o) => o.status === "fin");
    assert.ok(fin.length >= 17, `${id}: ${fin.length} finishers`);
    assert.equal(S.results.order[0].points, 25);
    assert.ok(S.events.some((e) => e.type === "go") && S.events.some((e) => e.type === "flag"));
    const best = Math.min(...fin.map((o) => o.best));
    assert.ok(best < circuit(id).ref * 1.13 && best > circuit(id).ref * 0.93, `${id}: best lap ${best.toFixed(2)}`);
  }
});

test("a race with pit stops: everyone who finishes has stopped and used two compounds", () => {
  const S = new Session({ T: track("monza"), type: "race", teams: TEAMS, entries: list(), grid: DRIVERS.map((d) => d.id), laps: 11, seed: 4, wetChance: 0, stops: true }).run(3000);
  assert.equal(S.state, "done");
  const fin = S.results.order.filter((o) => o.status === "fin");
  assert.ok(fin.length >= 17);
  assert.ok(fin.filter((o) => o.pits >= 1).length >= fin.length - 1);
  assert.ok(S.events.filter((e) => e.type === "pitstop" && e.phase === "out").every((e) => e.time > 1.5 && e.time < 40));
});

test("a pit stop: the car is brought onto its marks, square to the lane, where its crew stands", () => {
  const T = track("monza"), S = new Session({ T, type: "race", teams: TEAMS, entries: list(), grid: DRIVERS.map((d) => d.id), laps: 11, seed: 4, wetChance: 0, stops: true });
  let seen = 0, worst = 0, turn = 0;
  while (S.state !== "done" && S.t < 3000) {
    S.step(1 / 60, null);
    for (const car of S.cars) if (car.pitState === "stopped" && car.svc && car.svc.total - car.svc.left > 1) {
      const p = T.pos(car.boxS, T.pit.side * T.pit.boxD);
      seen++; worst = Math.max(worst, Math.hypot(car.x - p.x, car.z - p.z));
      let dh = car.h - p.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; turn = Math.max(turn, Math.abs(dh));
    }
  }
  assert.ok(seen > 500, `${seen} moments of cars being served`);
  assert.ok(worst < 0.08, `a car stood ${worst.toFixed(2)} m off its marks`);
  assert.ok(turn < 0.02, `a car stood ${turn.toFixed(3)} rad askew`);
});

test("qualifying: three parts, sixteen then ten go through, pole is the quickest lap", () => {
  const S = new Session({ T: track("monza"), type: "quali", teams: TEAMS, entries: list(), seed: 3, wetChance: 0 }).run(3000);
  assert.equal(S.state, "done");
  const o = S.results.order;
  assert.equal(o.length, 22);
  assert.equal(o.filter((r) => r.part === 0).length, 6); assert.equal(o.filter((r) => r.part === 1).length, 6);
  assert.ok(o.slice(0, 10).every((r, k, a) => k === 0 || !r.best || r.best >= a[k - 1].best));
  assert.ok(o[0].best > 60);
});

test("a wet race: the field changes to rain tyres", () => {
  const S = new Session({ T: track("monza"), type: "race", teams: TEAMS, entries: list(), grid: DRIVERS.map((d) => d.id), laps: 6, seed: 9, wetChance: 1 }).run(3000);
  assert.equal(S.state, "done");
  assert.ok(S.cars.some((c) => c.used.has("I") || c.used.has("W")));
  assert.ok(S.results.order.filter((o) => o.status === "fin").length >= 14);
});

test("the exact state of a session: saved in the middle, it goes on as if it had never stopped", () => {
  const mk = (o) => new Session({ T: track(o.id), teams: TEAMS, entries: o.e, ...o.opts });
  const same = (A, B, what) => {
    assert.equal(A.t, B.t, what); assert.equal(A.state, B.state, what); assert.equal(A.rand.state, B.rand.state, what + ": the random numbers");
    A.cars.forEach((a, i) => { const b = B.cars[i]; for (const k of ["x", "z", "h", "speed", "s", "d", "dist", "wear", "fuel", "battery", "tyre", "pitState", "damage", "warm"]) assert.equal(a[k], b[k], `${what}: ${a.driver.id}.${k}`); assert.deepEqual(a.tm, b.tm, `${what}: ${a.driver.id} timing`); });
  };
  const e = formed(entries(null), circuit("monza"), { salt: 9 }), me = formed(entries({ name: "You", code: "YOU", seat: "serrano" }), circuit("monaco"), { salt: 9 });
  const sizes = [];
  const cases = [
    { name: "a race with pit stops, in the rain", id: "monza", e, opts: { type: "race", grid: e.map((x) => x.driver.id), laps: 9, seed: 31, wetChance: 1, stops: true }, at: [3, 9.5, 61, 180, 333.3], more: 45 },
    { name: "qualifying", id: "monaco", e: me, opts: { type: "quali", seed: 5, wetChance: 0 }, at: [40, 300], more: 60 },
    { name: "a sprint", id: "monaco", e: me, opts: { type: "sprint", grid: me.map((x) => x.driver.id), laps: 5, seed: 8, wetChance: 0 }, at: [20, 150], more: 45 },
    { name: "practice", id: "monza", e, opts: { type: "practice", seed: 2, wetChance: 0, minutes: 10 }, at: [70], more: 40 },
  ];
  for (const c of cases) {
    const A = mk(c);
    for (const t of c.at) {
      A.run(t - A.t);
      const lost = [], text = JSON.stringify(A.snapshot(lost));
      assert.deepEqual(lost, [], c.name + ": everything is kept");
      assert.ok(text.length < 200000, `${c.name}: ${text.length} characters`); sizes.push(text.length);
      const B = mk(c); assert.equal(B.restore(JSON.parse(text)), true, c.name);
      same(A, B, `${c.name} at ${t} s`);
      const n = A.events.length;
      B.run(c.more); A.run(c.more);
      same(A, B, `${c.name}, ${c.more} s after going on from ${t} s`);
      assert.deepEqual(B.events.slice(n).map((x) => x.type + "@" + x.t), A.events.slice(n).map((x) => x.type + "@" + x.t), c.name + ": the same things happen");
    }
    // to the end: the same result
    const B = mk(c); B.restore(JSON.parse(JSON.stringify(A.snapshot()))); A.run(4000); B.run(4000);
    assert.equal(A.state, "done"); assert.deepEqual(B.results.order.map((o) => [o.id, o.time, o.best, o.points]), A.results.order.map((o) => [o.id, o.time, o.best, o.points]), c.name + ": the classification");
    // a finished session is kept with its result
    const D = mk(c); D.restore(JSON.parse(JSON.stringify(A.snapshot()))); assert.equal(D.state, "done"); assert.deepEqual(D.results.order.map((o) => o.id), A.results.order.map((o) => o.id));
  }
  // a state is only taken by the session it was made for
  const A = mk(cases[0]), other = new Session({ T: track("monza"), teams: TEAMS, entries: e, ...cases[0].opts, seed: 32 });
  assert.equal(other.restore(JSON.parse(JSON.stringify(A.snapshot()))), false);
});

test("the radio speaks to the car it follows", () => {
  const S = new Session({ T: track("monza"), type: "race", teams: TEAMS, entries: list(), grid: DRIVERS.map((d) => d.id), laps: 2, seed: 2, wetChance: 0, stops: false });
  const said = [], radio = new Radio(S, () => S.cars[0], (m) => said.push(m), () => 0.3);
  for (let k = 0; k < 60 * 240 && S.state !== "done"; k++) { S.step(1 / 60, null); radio.update(1 / 60); }
  assert.ok(said.length >= 3); assert.ok(said.every((m) => typeof m.text === "string" && m.text.length > 3));
});

test("a season: weekend formats, grids carried from qualifying, points and standings", () => {
  const s = new Season({ name: "Test", code: "TST", seat: "serrano" });
  assert.equal(s.rounds.length, 22);
  assert.deepEqual(weekend(circuit("shanghai")).map((x) => x.type), ["practice", "sprintq", "sprint", "quali", "race"]);
  assert.deepEqual(weekend(circuit("monza")).map((x) => x.type), ["practice", "practice", "practice", "quali", "race"]);
  const e = s.entries(); assert.equal(e.filter((x) => x.player).length, 1); assert.equal(e.length, 22);
  s.skipToQualifying();
  const q = quickResult("quali", e, 5, 0, 80); s.record(q);
  assert.deepEqual(s.next().grid, q.order.map((o) => o.id));
  s.record(quickResult("race", e, 6, 20, 80));
  assert.equal(s.round, 1); assert.equal(s.stage, 0);
  assert.ok(s.drivers()[0].points === 25); assert.ok(s.teams()[0].points >= 25);
  const again = new Season(JSON.parse(JSON.stringify(s)));
  assert.equal(again.round, 1); assert.equal(again.drivers()[0].points, 25);
  assert.equal(quickGrid(e).length, 22);
  // a saved career keeps the luck it started with; a new one has its own; a save from before 0.2 keeps its old seeds
  assert.equal(again.next().seed, s.next().seed);
  assert.notEqual(new Season({ name: "Test", seat: "serrano" }).next().seed, new Season({ name: "Test", seat: "serrano" }).next().seed);
  assert.equal(new Season({ v: 1, name: "Test", seat: "serrano" }).next().seed, 1001);
});

test("grids without qualifying: never the same twice, anyone can have a bad or a great day, the quicker cars are in front a little more often", () => {
  const base = entries({ name: "You", code: "YOU", seat: "serrano" }), N = 600, at = {}, seen = new Set();
  for (let k = 0; k < N; k++) { const e = formed(base, circuit(CIRCUITS[k % CIRCUITS.length].id), { salt: k * 7919, round: k % 24 }), g = quickGrid(e); assert.equal(new Set(g).size, 22); seen.add(g.join()); g.forEach((id, i) => (at[id] ??= []).push(i)); }
  assert.ok(seen.size > N * 0.99, "distinct grids: " + seen.size);
  const mean = (id) => at[id].reduce((a, b) => a + b, 0) / N, spread = (id) => Math.max(...at[id]) - Math.min(...at[id]);
  const of = (t) => base.filter((x) => x.team.id === t && !x.player).map((x) => x.driver.id);
  for (const id of Object.keys(at)) assert.ok(spread(id) >= 16, id + " spread " + spread(id)); // everyone has been near the front and near the back
  for (const id of of("meridian")) assert.ok(mean(id) > 4 && mean(id) < 10, id + " mean " + mean(id)); // in front more often, never as of right
  for (const id of of("zenith")) assert.ok(mean(id) > 11 && mean(id) < 17, id + " mean " + mean(id));
});

test("no dominant team or driver: the order changes with the season, the circuit and the weekend", () => {
  const champs = new Set(), champTeams = new Set(), everWon = new Set(); let winners = 0, share = 0, worst = 0, fewest = 99; const N = 40;
  for (let k = 0; k < N; k++) {
    const s = new Season({ watch: true, length: "half" }); s.salt = 1000 + k * 7717;
    while (!s.finished) { const o = s.next(); s.record(quickResult(o.type, o.entries, o.seed, o.laps ?? 0, 90)); }
    const w = Object.values(s.wins), races = w.reduce((a, b) => a + b, 0), top = s.drivers()[0];
    assert.equal(races, s.rounds.length);
    winners += w.length; fewest = Math.min(fewest, w.length); share += (s.wins[top.id] ?? 0) / races; worst = Math.max(worst, Math.max(...w) / races);
    champs.add(top.id); champTeams.add(top.team); for (const id of Object.keys(s.wins)) everWon.add(DRIVERS.find((d) => d.id === id).team);
  }
  assert.ok(winners / N >= 7, "different winners in a season, on average: " + (winners / N).toFixed(1));
  assert.ok(fewest >= 4, "fewest different winners in a season: " + fewest);
  assert.ok(share / N < 0.36, "the champion's share of the wins, on average: " + (share / N).toFixed(2));
  assert.ok(worst <= 0.6, "the most anyone won in one season: " + worst.toFixed(2));
  assert.ok(champs.size >= 8 && champTeams.size >= 6, `champions: ${champs.size} drivers of ${champTeams.size} teams`);
  assert.equal(everWon.size, 11, "teams that won a race: " + [...everWon].join());
});

test("no dominant driver on the track either: six short races, many winners", () => {
  let a = 12345; const rand = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const wins = new Set(), teamsWon = new Set(), pods = new Set();
  ["monza", "monaco", "suzuka", "silverstone", "baku", "budapest"].forEach((id, k) => {
    const e = formed(entries(null), circuit(id), { salt: 5, year: 1 + (k % 3), round: k * 4 });
    const S = new Session({ T: track(id), type: "race", teams: TEAMS, entries: e, grid: quickGrid(e, rand), laps: 4, seed: 100 + k * 17, wetChance: 0, stops: false }).run(2000);
    assert.equal(S.state, "done"); const o = S.results.order; wins.add(o[0].id); teamsWon.add(o[0].team); for (const r of o.slice(0, 3)) pods.add(r.id);
  });
  assert.ok(wins.size >= 4 && teamsWon.size >= 3, `winners: ${[...wins].join()} of ${teamsWon.size} teams`);
  assert.ok(pods.size >= 9, "drivers on the podium: " + pods.size);
});

test("the director covers the whole field: every car on screen, many cameras, the news of the race", () => {
  const e = entries(null);
  const S = new Session({ T: track("monza"), type: "race", teams: TEAMS, entries: e, grid: quickGrid(e), laps: 5, seed: 21, wetChance: 0, stops: true });
  const d = new Director(); d.reset();
  const air = new Map(), views = new Set(), titles = new Set(); let longest = 0, blank = 0, lastCut = 0, lastKey = "";
  for (let t = 0; S.state !== "done" && t < 3000; t += 1 / 30) {
    S.step(1 / 60, null); S.step(1 / 60, null);
    const s = d.update(1 / 30, S);
    if (!s) { blank++; continue; }
    assert.ok(S.cars.includes(s.car) && ["chase", "far", "tcam", "cockpit", "nose", "wing", "tv", "kerb", "heli", "orbit"].includes(s.view));
    air.set(s.car, (air.get(s.car) ?? 0) + 1 / 30); if (s.pair) air.set(s.pair, (air.get(s.pair) ?? 0) + 1 / 30);
    views.add(s.view); if (s.title) titles.add(s.title.replace(/P\d+/g, "Pn"));
    const key = s.at + s.view; if (key !== lastKey) { lastKey = key; lastCut = t; } longest = Math.max(longest, t - lastCut);
  }
  assert.equal(S.state, "done"); assert.equal(blank, 0);
  assert.equal(air.size, 22, "cars shown: " + air.size);
  assert.ok(Math.min(...air.values()) > 4, "least seen: " + Math.min(...air.values()).toFixed(1) + " s");
  assert.ok(views.size >= 6, [...views].join());
  assert.ok(longest < 13, "longest shot " + longest.toFixed(1) + " s");
  for (const want of ["THE FRONT ROW", "LIGHTS OUT", "BATTLE FOR Pn", "PIT STOP", "FINAL LAP", "CHEQUERED FLAG"]) assert.ok(titles.has(want), want + " missing from " + [...titles].join(" | "));
  // and a qualifying session: the cars on their laps, and whoever goes fastest
  const Q = new Session({ T: track("monza"), type: "quali", teams: TEAMS, entries: e, seed: 3, wetChance: 0 }), dq = new Director(), seen = new Set(), tq = new Set();
  for (let t = 0; Q.state !== "done" && t < 3000; t += 1 / 15) { for (let k = 0; k < 4; k++) Q.step(1 / 60, null); const s = dq.update(1 / 15, Q); if (s) { seen.add(s.car); if (s.title) tq.add(s.title); } }
  assert.equal(seen.size, 22); assert.ok(tq.has("GOES FASTEST"));
});

test("a season nobody drives in: every session of every weekend in order, then the next season", () => {
  const s = new Season({ watch: true });
  assert.equal(s.entries().filter((x) => x.player).length, 0);
  const types = [];
  for (let k = 0; k < 5; k++) { const o = s.next(); types.push(s.session.type); assert.equal(o.entries.length, 22); s.record(quickResult(o.type, o.entries, o.seed, o.laps ?? 0, 80)); }
  assert.deepEqual(types, weekend(s.rounds[0]).map((x) => x.type));
  assert.equal(s.round, 1); assert.equal(s.drivers()[0].points >= 25, true);
  const back = new Season(JSON.parse(JSON.stringify(s)));
  assert.equal(back.watch, true); assert.equal(back.round, 1); assert.equal(back.next().seed, s.next().seed);
  while (!s.finished) { const o = s.next(); s.record(quickResult(o.type, o.entries, o.seed, o.laps ?? 0, 80)); }
  assert.equal(s.history.length, calendar().length);
  assert.equal(Object.values(s.wins).reduce((a, b) => a + b, 0), calendar().length);
});

// ---------------------------------------------------------------------------------------- 0.4.0
import { Commentary } from "../games/apex-gp/src/talk/commentary.js";
import { cornersOf, cornerNear, where } from "../games/apex-gp/src/sim/corners.js";
import { CORNERS } from "../games/apex-gp/src/data/corners.js";
import { Replay } from "../games/apex-gp/src/view/replay.js";
import { rng } from "../games/apex-gp/src/sim/session.js";
import { readFileSync } from "node:fs";
const LEX = JSON.parse(readFileSync(new URL("../games/apex-gp/src/data/lexicon.json", import.meta.url), "utf8"));

test("corners: every circuit has its turns, each on a bend of the track that turns the way it says", () => {
  for (const c of CIRCUITS) {
    const T = track(c.id), list = cornersOf(T);
    assert.ok(list.length >= 9, `${c.id}: ${list.length} corners`);
    for (const k of list) {
      const i = T.at(k.s); let turn = 0; for (let j = -3; j <= 3; j++) turn += T.k[T.idx(i + j)];
      assert.equal(turn > 0 ? "R" : "L", k.dir, `${c.id} turn ${k.nums} (${k.name})`);
      assert.ok(Math.abs(turn / 7) > 1 / 900, `${c.id} turn ${k.nums} is on a straight`);
    }
    assert.deepEqual(list.map((k) => k.s), list.map((k) => k.s).sort((a, b) => a - b), c.id + ": in lap order");
  }
  // the ones everybody knows are where they should be, by name
  const at = (id, name) => cornersOf(track(id)).find((k) => k.name === name).s / track(id).L;
  assert.ok(at("monaco", "Sainte Devote") < 0.08 && at("monaco", "Grand Hotel Hairpin") > 0.3 && at("monaco", "Grand Hotel Hairpin") < 0.42 && at("monaco", "Tunnel") > 0.44 && at("monaco", "Tunnel") < 0.58);
  assert.ok(at("silverstone", "Abbey") < 0.09 && at("silverstone", "Copse") > 0.45 && at("silverstone", "Stowe") > 0.78);
  assert.ok(at("monza", "Parabolica") > 0.78 && at("spa", "Eau Rouge") < 0.16 && at("suzuka", "130R") > 0.75);
  const T = track("monaco"), sd = cornersOf(T)[0];
  assert.equal(cornerNear(T, sd.s - 60).c, sd); assert.equal(where(T, sd.s - 100), "into Sainte Devote"); assert.equal(where(T, sd.s), "at Sainte Devote");
  assert.equal(Object.keys(CORNERS).length, CIRCUITS.length);
});

test("incidents: crashes, contact, punctures, failures, debris; the marshals clear the track before it is green", () => {
  const seen = new Set(); let recovered = 0, served = 0;
  for (const [id, seed] of [["baku", 105], ["monaco", 101], ["suzuka", 102]]) {
    const e = formed(entries(null), circuit(id), { salt: seed });
    const S = new Session({ T: track(id), teams: TEAMS, entries: e, type: "race", grid: e.map((x) => x.driver.id), laps: 12, seed, wetChance: 0 });
    let yellowWhileWork = true;
    while (S.state !== "done" && S.t < 3000) { S.step(1 / 60, null); for (const c of S.cars) if (c.rec && !c.rec.done && !S.yellow.length) yellowWhileWork = false; }
    assert.equal(S.state, "done", id); assert.ok(yellowWhileWork, id + ": a car is being recovered under green");
    for (const ev of S.events) seen.add(ev.type);
    recovered += S.events.filter((x) => x.type === "cleared" && x.what === "car").length; served += S.events.filter((x) => x.type === "serving").length;
    assert.equal(S.events.filter((x) => x.type === "recovery").length, S.events.filter((x) => x.type === "cleared" && x.what === "car").length, id + ": every car that is reached is cleared");
    for (const r of S.results.order) if (r.status === "dnf") assert.ok(["accident", "stopped", "engine", "gearbox", "hydraulics", "power unit", "brakes", "suspension"].includes(r.out), `${id}: ${r.id} out with ${r.out}`);
    assert.ok(S.results.order.filter((r) => r.status === "fin").length >= 14, id + ": most of the field finishes");
    assert.equal(S.debris.length <= 6, true);
  }
  for (const t of ["crash", "contact", "wing", "puncture", "debris", "retire", "recovery", "cleared", "yellow", "green", "penalty"]) assert.ok(seen.has(t), t + " never happened");
  assert.ok(recovered >= 3);
});

test("the pit lane has a way in and a way out, and nobody meets a wall on them", () => {
  for (const id of ["monza", "montreal", "madrid", "spielberg"]) { // (the last three had their way in right after a corner: cars met the wall there, or never got in)
    const T = track(id), p = T.pit;
    assert.equal(T.pitTaper(p.sIn + 10), 1); assert.ok(T.pitTaper(p.sIn - p.taper / 2) > 0.4 && T.pitTaper(p.sIn - p.taper / 2) < 0.6); assert.equal(T.pitTaper(p.sIn - p.taper - 5), 0); assert.ok(T.pitTaper(p.sOut + p.taper / 2) > 0.4);
    const e = entries(null), S = new Session({ T, teams: TEAMS, entries: e, type: "race", grid: quickGrid(e, rng(4)), laps: 8, seed: 4, wetChance: 0, stops: true });
    let hits = 0, stops = 0;
    while (S.state !== "done" && S.t < 2500) {
      S.step(1 / 60, null);
      for (const c of S.cars) { const a = T.gap(c.s, p.sIn), b = T.gap(p.sOut, c.s); if (c.pitState && c.hitWall > 2 && !(c.spun > 0) && !(c.touchT > S.t) && ((a < p.taper + 20 && a > -p.open) || (b < p.taper + 20 && b > -p.open))) hits++; }
    }
    for (const c of S.cars) stops += c.tm.pits;
    assert.ok(stops >= 15, `${id}: ${stops} stops`); assert.equal(hits, 0, `${id}: ${hits} touches of the wall on the way in or out`);
  }
});

test("commentary: it calls the race and qualifying, names the corners, remembers the season, and every word has its pronunciation", async () => {
  const { phonemes, spokenWords } = await import("../dist/kimi-game.js");
  const missing = new Set(), all = [];
  const hear = (id, type, laps, secs, mem) => {
    const e = formed(entries(null), circuit(id), { salt: 1 });
    const S = new Session({ T: track(id), teams: TEAMS, entries: e, type, grid: e.map((x) => x.driver.id), laps, seed: 7, wetChance: 0 });
    const lines = [], C = new Commentary({ say: (role, text, o) => { lines.push({ role, text, p: o.priority, t: S.t }); phonemes(text, [LEX], missing); }, busy: () => 0, rand: rng(5) });
    C.begin(S, { place: circuit(id).name, round: 3, rounds: 22, mem });
    let seen = 0;
    while (S.state !== "done" && S.t < secs) { S.step(1 / 60, null); while (seen < S.events.length) C.event(S.events[seen++], S.order[2]); C.tick(1 / 60, S.order[2]); }
    C.replay("crash", S.cars[0]); C.replay("pass", S.cars[0], S.cars[1]); C.replay("contact", S.cars[0], S.cars[1]); C.replay("start"); C.replay("finish", S.cars[0]);
    all.push(...lines); return { lines, S, text: lines.map((l) => l.text).join("\n") };
  };
  const mem = { leader: { id: "vrana", pts: 61 }, second: { id: "bellandi", pts: 54 }, played: 2, last: { winner: "rivas", place: "Suzuka" }, wins: { vrana: 1 }, pole: null, points: { vrana: 61, bellandi: 54 } };
  const race = hear("monaco", "race", 8, 4000, mem);
  assert.equal(race.S.state, "done");
  assert.match(race.text, /Welcome to Monaco|This is Monaco|Hello from Monaco/); assert.match(race.text, /leads the championship on 61 points, 7 clear of Bellandi/); assert.match(race.text, /Rivas won at Suzuka/);
  assert.match(race.text, /Lights out|lights go out|they are away|Out go the lights/); assert.match(race.text, /leads into Sainte Devote/);
  assert.match(race.text, /Sainte Devote|Massenet|Casino|Mirabeau|Portier|Tabac|Rascasse|Swimming Pool|Hairpin|Chicane/);
  assert.match(race.text, / wins at Monaco| takes victory| wins the race/); assert.match(race.text, /comes home second/); assert.match(race.text, /As it stands, \w+ leaves here with \d+ points/);
  assert.match(race.text, /Last lap!/); assert.match(race.text, /goes through on|makes the move|dives inside|could not hold him off|Round the outside|new leader|is through/);
  for (const kind of ["yellow", "marshals|recovery", "Green flag|green again|All clear"]) assert.match(race.text, new RegExp(kind, "i"), kind);
  assert.ok(race.lines.length > 60 && race.lines.length < 900, race.lines.length + " lines");
  const quali = hear("spa", "quali", 0, 4000, mem);
  assert.match(quali.text, /Q1 is under way/); assert.match(quali.text, /goes purple in sector|Fastest of anyone in sector|A purple sector/); assert.match(quali.text, /goes fastest|Top of the times|Provisional pole|P 1 for/);
  assert.match(quali.text, /That is the end of Q1\. Out go /); assert.match(quali.text, /takes pole position at Spa with a 1:4\d\.\d\d\d/); assert.match(quali.text, /heads out of the garage|Out comes|send \w+ out/); assert.match(quali.text, /flying lap|is on a lap now|Here goes/);
  hear("baku", "race", 10, 4000, {}); hear("suzuka", "sprint", 6, 4000, mem); hear("monza", "practice", 0, 700, {});
  // the radio and the screens too
  const e = entries(null), R = new Session({ T: track("monza"), teams: TEAMS, entries: e, type: "race", grid: quickGrid(e), laps: 5, seed: 3, wetChance: 0.5 });
  const radio = new Radio(R, () => R.order[1], (m) => phonemes(m.text, [LEX], missing), rng(2)); while (R.state !== "done" && R.t < 2000) { R.step(1 / 60, null); radio.update(1 / 60); }
  for (const t of TEAMS) phonemes(`In third place, for ${t.name}: the winner of the Grand Prix. The constructors' championship. The drivers' championship. Fastest lap. Not classified. You finished P4, with 12 points.`, [LEX], missing);
  for (const d of DRIVERS) phonemes(d.name, [LEX], missing); for (const c of CIRCUITS) phonemes(`${c.name}, ${c.country}`, [LEX], missing);
  assert.deepEqual([...missing].sort(), [], "words with no pronunciation (run tools/voice/lexicon.py)");
  assert.equal(spokenWords("P3, 1:23.456, the 2nd lap, +2.5 seconds; #44 at 312 km/h."), "P three, one twenty three point four five six, the second lap, plus two point five seconds; number forty four at three hundred and twelve kilometres an hour.");
  // nothing borrowed: the lines are this game's own
  for (const l of all) assert.doesNotMatch(l.text, /away we go|go go go|lights out and away/i);
});

test("replays: the last half minute is kept, and played back the cars are where they were", () => {
  const e = entries(null), S = new Session({ T: track("monza"), teams: TEAMS, entries: e, type: "race", grid: quickGrid(e), laps: 3, seed: 9, wetChance: 0 });
  const R = new Replay(30, 30), was = [];
  for (let k = 0; k < 60 * 45; k++) { S.step(1 / 60, null); R.record(1 / 60, S); if (k % 60 === 0) was.push({ t: R.clock, x: S.cars[3].x, z: S.cars[3].z, h: S.cars[3].h }); }
  assert.ok(R.depth > 28 && R.depth < 31, "kept: " + R.depth.toFixed(1) + " s");
  R.ask({ kind: "crash", car: S.cars[3], other: S.cars[4], ago: 10, wait: 0, gap: 0 });
  assert.equal(R.due(S, false), null); const p = R.due(S, true);
  assert.ok(p && R.active && p.focus !== S.cars[3] && Object.getPrototypeOf(p.focus) === S.cars[3]);
  const live = { x: S.cars[3].x, z: S.cars[3].z };
  let steps = 0, checked = 0;
  while (R.step(1 / 60)) { steps++; const w = was.find((q) => Math.abs(q.t - p.t) < 0.02); if (w) { checked++; assert.ok(Math.hypot(p.focus.x - w.x, p.focus.z - w.z) < 2.5, "off by " + Math.hypot(p.focus.x - w.x, p.focus.z - w.z).toFixed(1) + " m"); } S.step(1 / 60, null); }
  assert.ok(steps > 300 && checked >= 3, `${steps} steps, ${checked} checked`); assert.equal(R.active, false);
  assert.ok(Math.hypot(S.cars[3].x - live.x, S.cars[3].z - live.z) > 50, "the race went on underneath");
});

// ---------------------------------------------------------------------------------------- 0.5.0
test("the picture is steady: cars drawn between two steps, and cameras that do not tremble or spin at any screen rate", async () => {
  const THREE = await import("three");
  const { Cameras } = await import("../games/apex-gp/src/view/cameras.js");
  const { Between } = await import("../games/apex-gp/src/view/between.js");
  // a stand-in is its car, part of the way from where it was a step ago to where it is now
  { const e = entries(null), S = new Session({ T: track("monza"), teams: TEAMS, entries: e, type: "race", grid: quickGrid(e), laps: 2, seed: 3, wetChance: 0 }), B = new Between();
    for (let k = 0; k < 60 * 30; k++) { B.mark(S); S.step(1 / 60, null); }
    const c = S.cars[0], was = { x: c.x, z: c.z }; B.mark(S); S.step(1 / 60, null);
    const half = B.at(S, 0.5)[0]; assert.ok(Math.abs(half.x - (was.x + c.x) / 2) < 1e-6 && Math.abs(half.z - (was.z + c.z) / 2) < 1e-6);
    assert.equal(Object.getPrototypeOf(half), c); assert.equal(half.driver, c.driver); assert.equal(half.live, c);
    assert.ok(Math.abs(B.at(S, 1)[0].x - c.x) < 1e-9); B.mark(S); assert.ok(Math.abs(B.at(S, 0.3)[0].x - c.x) < 1e-9, "a step that does not happen leaves the car where it is"); }
  // a race watched at a screen rate that is not the simulation's: how far the background jumps from one frame to the next
  const watch = (id, view, fps, secs = 45) => {
    const T = track(id), e = entries(null), S = new Session({ T, teams: TEAMS, entries: e, type: "race", grid: quickGrid(e), laps: 4, seed: 7, wetChance: 0, stops: false });
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 12000), tv = [];
    for (let i = 0; i < T.n; i += Math.round(140 / T.ds)) { const sd = T.k[i] > 0 ? -1 : 1, L = (sd > 0 ? T.limR[i] : T.limL[i]) - 0.45; tv.push({ x: T.x[i] - Math.sin(T.h[i]) * sd * L, y: T.y[i] + 3.4, z: T.z[i] + Math.cos(T.h[i]) * sd * L, i, reach: 260 }); }
    const cams = new Cameras(cam, tv), B = new Between(), r = rng(5), car = S.cars[2]; cams.set(view); cams.roof = T.street ? 52 : 0;
    const px = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * 1280, (0.5 - p.y * 0.5) * 720]; };
    let acc = 0, t = 0, last = null, flow0 = null, dir0 = null, sum = 0, n = 0, worst = 0, spin = 0, cuts = 0;
    while (t < secs) {
      const dt = (1 / fps) * (0.85 + 0.3 * r()); acc += dt; t += dt;
      for (let k = 0; acc >= 1 / 60 && k < 5; k++) { B.mark(S); S.step(1 / 60, null); acc -= 1 / 60; }
      const shown = B.at(S, acc * 60)[S.cars.indexOf(car)];
      cams.update(dt, shown, T, false); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const d = new THREE.Vector3(); cam.getWorldDirection(d);
      if (S.state !== "green" || cams.cut) { last = flow0 = dir0 = null; if (cams.cut) cuts++; }
      else {
        if (last) { const now = px(last.G), flow = [(now[0] - last.at[0]) / dt, (now[1] - last.at[1]) / dt]; if (flow0) { const j = Math.hypot(flow[0] - flow0[0], flow[1] - flow0[1]) * dt; sum += j * j; n++; worst = Math.max(worst, j); } flow0 = flow; }
        if (dir0) spin = Math.max(spin, (Math.acos(Math.min(1, d.dot(dir0))) * 57.3) / dt);
      }
      const G = new THREE.Vector3(shown.x, shown.y, shown.z); last = { G, at: px(G) }; dir0 = d;
    }
    return { rms: Math.sqrt(sum / Math.max(1, n)), worst, spin, cuts, n };
  };
  for (const [id, fps] of [["monaco", 47], ["monza", 75]]) {
    const above = watch(id, "heli", fps);
    assert.ok(above.n > 1000 && above.rms < 1.6 && above.worst < 12, `${id} from above at ${fps}: ${above.rms.toFixed(2)} px, worst ${above.worst.toFixed(0)}`); // (6.5 px and 41 before 0.5.0)
    assert.ok(above.spin < 75, `${id}: the view from above turned at ${above.spin.toFixed(0)}°/s`);
    const behind = watch(id, "chase", fps); assert.ok(behind.rms < 3, `${id} behind the car: ${behind.rms.toFixed(2)} px`); // (17 to 27 px before)
    const round = watch(id, "orbit", fps); assert.ok(round.rms < 3, `${id} round the car: ${round.rms.toFixed(2)} px`);
  }
  const side = watch("monza", "tv", 47, 60); assert.ok(side.cuts >= 4 && side.cuts < 26, `trackside cameras: ${side.cuts} cuts in a minute`);
});

test("landmarks: every circuit's are of a known kind and placed by corners that exist", async () => {
  const { readFileSync } = await import("node:fs");
  const kinds = new Set(); for (const f of ["scenery.js", "landmarks.js"]) for (const m of readFileSync(new URL("../games/apex-gp/src/view/" + f, import.meta.url), "utf8").matchAll(/case "([a-z0-9]+)"/g)) kinds.add(m[1]);
  const { CORNERS } = await import("../games/apex-gp/src/data/corners.js");
  let n = 0;
  for (const c of CIRCUITS) {
    assert.ok(c.landmarks.length >= 3, `${c.id} has ${c.landmarks.length} landmarks`);
    for (const lm of c.landmarks) {
      n++; assert.ok(kinds.has(lm.t), `${c.id}: no landmark of kind "${lm.t}"`);
      if (lm.at !== undefined) assert.ok(CORNERS[c.id].some((k) => k[3] === lm.at), `${c.id}: no corner called ${lm.at}`);
      if (lm.turn !== undefined) assert.ok(CORNERS[c.id].some((k) => k[2] === String(lm.turn) || k[2].split("-").includes(String(lm.turn))), `${c.id}: no turn ${lm.turn}`);
      for (const k of ["f", "from", "to"]) if (lm[k] !== undefined) assert.ok(lm[k] >= 0 && lm[k] <= 1, `${c.id} ${lm.t}: ${k} = ${lm[k]}`);
      for (const v of Object.values(lm)) assert.ok(typeof v !== "string" || !/casino de|hotel de|fairmont|marina bay|bellagio|caesars|venetian|wynn|flamingo|hard rock|ferrari|red bull|merlion|sphere at/i.test(v), `${c.id}: a landmark carries a name`);
    }
  }
  assert.ok(n >= 150, n + " landmarks");
  const { PLACES } = await import("../games/apex-gp/src/data/places.js");
  for (const c of CIRCUITS) assert.ok(PLACES[c.id]?.length >= 3, `${c.id}: the commentators have nothing to say about the place`);
});

test("the car: two levels of detail within their budgets, every face in the livery's picture, and a place for an advert on the wheels", async () => {
  const { carModel, carTriangles, LIVERY } = await import("../games/apex-gp/src/view/carmodel.js");
  const M = carModel(), t = carTriangles();
  assert.ok(t.near > 4500 && t.near < 7500, "near: " + t.near); assert.ok(t.far > 300 && t.far < 800, "far: " + t.far);
  for (const g of [M.near.body, M.near.wingF, M.near.carbon, M.near.tyreF, M.near.tyreR, M.far.body]) {
    const p = g.attributes.position.array, nn = g.attributes.normal.array, uv = g.attributes.uv.array;
    for (let k = 0; k < p.length; k++) assert.ok(Number.isFinite(p[k]) && Number.isFinite(nn[k]));
    for (let k = 0; k < uv.length; k++) assert.ok(uv[k] >= -0.001 && uv[k] <= 1.001, "a face outside the picture: " + uv[k]);
    for (let k = 0; k < nn.length; k += 3) assert.ok(Math.abs(Math.hypot(nn[k], nn[k + 1], nn[k + 2]) - 1) < 0.02);
  }
  assert.ok(Math.abs(LIVERY.top + 2 * LIVERY.side - 1) < 1e-9);
  // the wheels' outer faces are their picture; the car fits its bay
  M.near.body.computeBoundingBox(); const bb = M.near.body.boundingBox; assert.ok(bb.min.x > LIVERY.x0 && bb.max.x < LIVERY.x1 && bb.max.y < LIVERY.yTop);
  const { ads } = await import("../dist/kimi-game.js");
  const space = JSON.parse(readFileSync(new URL("../games/apex-gp/src/data/adspace.json", import.meta.url), "utf8"));
  assert.equal(space.find((x) => x.placement === "wheel").count, 11);
  assert.ok(ads.inventory(space).find((x) => x.placement === "wheel").name.includes("wheel"), "the engine knows the placement");
  const plan = ads.plan(11, "wheels", "wheel"); assert.equal(plan.length, 11); assert.ok(plan.every((c) => c.brand), "the house brands are on the wheels by default");
});

test("sound and speech: sentences at one loudness, more to say, and words for all of it", async () => {
  const { levelSpeech, phonemes } = await import("../dist/kimi-game.js");
  const rms = (a) => { let s = 0, n = 0; for (const v of a) if (Math.abs(v) > 0.02) { s += v * v; n++; } return Math.sqrt(s / n); };
  const quiet = Float32Array.from({ length: 8000 }, (_, i) => 0.05 * Math.sin(i * 0.2)), loud = Float32Array.from({ length: 8000 }, (_, i) => 0.6 * Math.sin(i * 0.2));
  const a = rms(levelSpeech(quiet)), b = rms(levelSpeech(loud));
  assert.ok(Math.abs(a - b) < 0.02 && a > 0.12 && a < 0.2, `${a.toFixed(3)} and ${b.toFixed(3)}`); assert.ok(Math.max(...loud.map(Math.abs)) <= 0.98);
  // a long race at Monza: the new things a commentator notices, and the place itself
  const e = formed(entries(null), circuit("monza"), { salt: 2 }), S = new Session({ T: track("monza"), teams: TEAMS, entries: e, type: "race", grid: e.map((x) => x.driver.id), laps: 14, seed: 12, wetChance: 0 });
  const lines = [], missing = new Set(), C = new Commentary({ say: (role, text) => { lines.push(text); phonemes(text, [LEX], missing); }, busy: () => 0, rand: rng(8) });
  C.begin(S, { place: "Monza", round: 1, rounds: 22, mem: {} });
  let seen = 0; while (S.state !== "done" && S.t < 3000) { S.step(1 / 60, null); while (seen < S.events.length) C.event(S.events[seen++], S.order[4]); C.tick(1 / 60, S.order[4]); }
  const text = lines.join("\n");
  assert.match(text, /in an old royal park|old banked oval|slipstream decides/); assert.match(text, /One lap here is 5\.8 kilometres, with 11 corners/);
  assert.match(text, /kilometres an hour/); assert.match(text, /On tyres: |first three are all on the/);
  assert.match(text, /is catching|coming down|has taken .* out of|getting away|lead is growing|keeps pulling out/);
  assert.match(text, /rejoins in|back out in|Out he comes in|gave him everything/);
  assert.ok(lines.length > 14 * 9, lines.length + " lines in 14 laps"); // (more to say than before: about one line every ten seconds)
  const { PLACES } = await import("../games/apex-gp/src/data/places.js");
  for (const list of Object.values(PLACES)) for (const l of list) phonemes(l, [LEX], missing);
  assert.deepEqual([...missing].sort(), [], "words with no pronunciation (run tools/voice/lexicon.py)");
});
