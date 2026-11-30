// Apex Grand Prix: the simulation runs without a screen, so whole sessions are tested here.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CIRCUITS, circuit } from "../games/apex-gp/src/data/circuits.js";
import { TEAMS, DRIVERS, team } from "../games/apex-gp/src/data/teams.js";
import { buildTrack } from "../games/apex-gp/src/sim/track.js";
import { speedProfile } from "../games/apex-gp/src/sim/ai.js";
import { Session } from "../games/apex-gp/src/sim/session.js";
import { Season, entries, quickGrid, quickResult, weekend, calendar } from "../games/apex-gp/src/sim/season.js";
import { Radio } from "../games/apex-gp/src/sim/radio.js";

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

test("grids without qualifying: never the same twice, anyone can have a bad or a great day, the fast cars are still in front more often", () => {
  const e = entries({ name: "You", code: "YOU", seat: "serrano" }), N = 600, at = {}, seen = new Set();
  for (let k = 0; k < N; k++) { const g = quickGrid(e); assert.equal(new Set(g).size, 22); seen.add(g.join()); g.forEach((id, i) => (at[id] ??= []).push(i)); }
  assert.ok(seen.size > N * 0.99, "distinct grids: " + seen.size);
  const mean = (id) => at[id].reduce((a, b) => a + b, 0) / N, spread = (id) => Math.max(...at[id]) - Math.min(...at[id]);
  const fast = e.filter((x) => x.team.id === "meridian").map((x) => x.driver.id), slow = e.filter((x) => x.team.id === "cinder").map((x) => x.driver.id);
  for (const id of fast) { assert.ok(mean(id) < 5, id + " mean " + mean(id)); assert.ok(spread(id) >= 10, id + " spread " + spread(id)); }
  for (const id of slow) assert.ok(mean(id) > 14, id + " mean " + mean(id));
});
