// APEX GRAND PRIX — a grand prix racing game made with kimi/game on three.js. Twenty-two cars on the real
// layouts of the calendar's circuits, with practice, qualifying, sprint weekends and races, pit stops,
// weather, team radio, a career with a team, and a mode to simply watch. Teams, drivers and brands are
// original; everything (circuits' scenery, cars, people, sound) is made in code and runs offline.

import * as THREE from "three";
import { game, load, save, ads, stream, voice } from "kimi/game";
import { CIRCUITS, circuit } from "./data/circuits.js";
import ADSPACE from "./data/adspace.json";
import { TEAMS, DRIVERS, team } from "./data/teams.js";
import { buildTrack } from "./sim/track.js";
import { speedProfile } from "./sim/ai.js";
import { BASE, STEER_MAX, WHEELBASE, TYRES } from "./sim/car.js";
import { Session, KIND } from "./sim/session.js";
import { STATE_VERSION } from "./sim/state.js";
import { Season, entries as entryList, formed, quickGrid, quickResult, raceLaps, LENGTHS, DIFFICULTY, weekend, calendar } from "./sim/season.js";
import { Radio } from "./sim/radio.js";
import { Sky } from "./view/sky.js";
import { Pipeline, VIEW } from "./view/render.js";
import { TrackBuilder } from "./view/trackview.js";
import { plan, buildScenery } from "./view/scenery.js";
import { CarView, setTyreBrand } from "./view/carview.js";
import { Cameras, VIEWS } from "./view/cameras.js";
import { Director } from "./view/director.js";
import { FX } from "./view/fx.js";
import { Crews, Podium } from "./view/people.js";
import { HUD, fmt } from "./view/hud.js";
import { Audio } from "./view/audio.js";
import { UI, KEYS } from "./view/ui.js";
import { Overlay } from "./view/overlay.js";
import { Replay } from "./view/replay.js";
import { Between } from "./view/between.js";
import { Marshals } from "./view/marshals.js";
import { cornerNear } from "./sim/corners.js";
import { Commentary } from "./talk/commentary.js";
import { Talk, BOOTHS } from "./talk/talk.js";
import LEXICON from "./data/lexicon.json";

const SET_KEY = "apex-gp:settings", CAREER_KEY = "apex-gp:career", TOUR_KEY = "apex-gp:broadcast", WEEKEND_KEY = "apex-gp:weekend";
// a session left in the middle, one for each way of playing: career | weekend | tour (a season broadcast) | single
const RESUME_KEY = (ctx) => "apex-gp:resume:" + ctx, CONTEXTS = ["career", "weekend", "tour", "single"];
const params = new URLSearchParams(location.search);
let settings = { quality: "auto", volume: 0.8, volCars: 0.8, volVoice: 1, voice: true, commentary: true, booth: "a", screens: true, captions: true, difficulty: "medium", length: "short", interval: false, camera: "chase", ads: true,
  assists: { steer: "light", brake: true, tc: true, abs: true, pit: true, line: true } };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const g = game({
  title: "APEX GRAND PRIX", mode: "3d", preset: "custom", bloom: false, floor: false, world: [9000, 9000], titleScreen: false,
  adaptive: { lowerAbove: 30, raiseBelow: 19 }, quality: "auto",
  howto: KEYS.slice(0, 7).map(([k, v]) => `${k.split(" ").filter((x) => x !== "/").map((x) => `[${x}]`).join(" ")} ${v}`),
});
const inp = g.input;
inp.bind("boost", ["ShiftLeft", "ShiftRight", "pad:0"], { replace: true });
inp.bind("pit", ["KeyQ", "pad:2"]); inp.bind("tyre", ["KeyT", "pad:3"]);
inp.bind("cam", ["KeyC", "pad:5"]); inp.bind("back", ["KeyB", "pad:4"]); inp.bind("reset", ["KeyR"]);
inp.bind("ok", ["Enter", "NumpadEnter", "pad:1"]); inp.bind("hud", ["KeyH"]);
inp.bind("director", ["KeyV"]);
inp.bind("nextcar", ["Tab", "BracketRight"]); inp.bind("prevcar", ["BracketLeft"]);
inp.bind("faster", ["Equal", "NumpadAdd"]); inp.bind("slower", ["Minus", "NumpadSubtract"]);
addEventListener("keydown", (e) => { if (e.code === "Tab") e.preventDefault(); });

const app = { saved: {}, g, T: null, B: null, S: null, views: [], radio: null, focus: null, inMenu: true, speedX: 1, tracks: new Map(), evSeen: 0, opts: null, steer: 0, revT: 0, attract: false, podium: null, hudOn: true, t: 0 };
window.__apex = app;

g.scene("play", (s) => {
  s.camera.manual();
  const t = g.three;
  app.hud = new HUD(g.root); app.hud.show(false);
  app.ui = new UI(g.root);
  app.audio = new Audio();
  // everything spoken: the commentary box, the radio, the announcer who reads the screens. One voice at a time, with
  // a caption; the cars are turned down a little while somebody speaks (view/audio.js)
  app.over = new Overlay(g.root);
  app.talk = new Talk({ caption: (c) => app.over.caption(c), chirp: () => app.audio.chirp() });
  app.comm = new Commentary({ say: (role, text, o) => app.talk.say(role, text, o), busy: () => app.talk.waiting });
  voice.lexicon(LEXICON);
  voice.load({ base: "../voice/" }); // (the voice pack beside the game, when there is one: it is ready by the time the first race starts)
  app.ui.onscreen = (o) => { if (app.ready) app.talk.screen(o); };
  const setProgress = app.ui.progress("APEX GRAND PRIX", "Building the first circuit…");
  s.after(0.05, async () => {
    app.sky = new Sky(t.scene, t.renderer);
    app.pipe = new Pipeline(g, app.sky);
    app.fx = new FX(t.scene);
    app.cams = new Cameras(t.camera, []);
    app.crews = new Crews(t.scene);
    app.marshals = new Marshals(t.scene); app.replay = new Replay(); app.between = new Between();
    app.pipe.onQuality((q) => { g.three.shadowEvery(0); app.q = q; });
    app.pipe.beforeRender = frame;
    const [st, career, tour, wk, ...kept] = await Promise.all([load(SET_KEY, {}), load(CAREER_KEY, null), load(TOUR_KEY, null), load(WEEKEND_KEY, null), ...CONTEXTS.map((c) => load(RESUME_KEY(c), null))]);
    app.tour = tour ? new Season(tour) : null;
    app.weekend = wk && !wk.finished ? new Season(wk) : null;
    CONTEXTS.forEach((c, k) => { if (kept[k]?.v === 1 && kept[k].state?.v === STATE_VERSION) app.saved[c] = kept[k]; /* (a session kept by a version whose circuits were laid out differently cannot be gone on with) */ });
    app.director = new Director();
    settings = { ...settings, ...(st ?? {}), assists: { ...settings.assists, ...(st?.assists ?? {}) } };
    app.career = career ? new Season(career) : null;
    applySettings();
    // adverts: the house brands at once; the operator's manifest when the computer is online
    ads.configure({ game: "apex-gp", online: settings.ads !== false, local: settings.adsLocal !== false });
    // what this game has for an advertiser to choose from
    ads.inventory(ADSPACE); // (data/adspace.json: the operator's tool reads the same list)
    await ads.start();
    teamAds(); ads.onChange(() => { app.teamsStale = true; });
    stream.badge(g.root);
    setProgress(0.3);
    const first = params.get("circuit") ?? CIRCUITS[Math.floor(Math.random() * CIRCUITS.length)].id;
    await loadCircuit(first);
    setProgress(1);
    app.ready = true;
    if (params.has("watch") || params.has("race") || params.has("quali")) {
      const list = formed(entryList(params.has("watch") ? null : { name: "You", code: "YOU", seat: params.get("seat") ?? "serrano" }), circuit(first));
      run({ ctx: "single", circuit: first, type: params.has("quali") ? "quali" : "race", entries: list, grid: quickGrid(list), laps: +(params.get("laps") ?? 3), watch: params.has("watch"), wet: params.get("wet") ?? "dry", onDone: mainMenu });
    } else { attract(); mainMenu(); }
  });
  s.on("tick", tick);
  // leaving the page, or the window being closed, keeps the session exactly where it is
  for (const ev of ["pagehide", "beforeunload"]) addEventListener(ev, () => keep());
  document.addEventListener("visibilitychange", () => { if (document.hidden) keep(); });
  // any press starts the sound (browsers want a gesture first)
  for (const ev of ["mousedown", "keydown", "touchstart"]) addEventListener(ev, () => app.audio.start(), { passive: true });
  g.on("pause", () => { if (app.inMenu || app.attract) { g.resume(); return; } g.ui.hideCard(); pauseMenu(); });
  g.on("resume", () => { if (!app.inMenu) app.ui.close(); });
});

function applySettings() {
  if (settings.quality === "auto") { g.opts.adaptive = { lowerAbove: 30, raiseBelow: 19 }; }
  else { g.opts.adaptive = false; g.three.setQuality(+settings.quality); }
  app.audio.setVolume(settings.volume, settings.volCars ?? 0.8, settings.volVoice ?? 1); app.audio.voice = settings.voice;
  app.talk?.set({ booth: settings.booth, commentary: settings.commentary !== false, radio: settings.voice !== false, screens: settings.screens !== false }); if (app.over) app.over.captions = settings.captions !== false;
  if (app.lineMesh) app.lineMesh.visible = settings.assists.line && !!app.S?.player && !app.attract;
  save(SET_KEY, settings);
}
const later = (ms = 30) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------ circuits
async function loadCircuit(id, cover = 0) {
  const c = circuit(id), scene = g.three.scene;
  ads.scene(id); // a campaign can ask for a circuit
  const repaint = app.teamsStale && teamAds(); // an advertiser has taken a team, or given one back: the garages are painted again
  if (app.B && app.T?.id === id && !repaint) { app.sky.set(c.hour, cover); return; }
  endSession();
  app.B?.dispose(); app.lineMesh?.geometry.dispose(); if (app.lineMesh) scene.remove(app.lineMesh);
  await later();
  let T = app.tracks.get(id);
  if (!T) { T = buildTrack(c); speedProfile(T); app.tracks.set(id, T); if (app.tracks.size > 3) app.tracks.delete(app.tracks.keys().next().value); }
  app.T = T;
  // the sun stands where it lights the main straight from the side
  app.sky.set(c.hour, cover, T.h[0] + 1.1);
  const q = g.three.quality ?? 2;
  const B = (app.B = new TrackBuilder(T, app.sky, q));
  plan(B);
  B.buildRibbon(); B.buildCrossing(); B.buildTunnels(); await later(0);
  B.buildPaint(); B.buildStartLights(); B.buildPits(); await later(0);
  B.buildTerrain(); await later(0);
  buildScenery(B);
  scene.add(B.group);
  app.cams.tv = B.tv; app.cams.roof = B.roof ?? 0;
  app.hud.setTrack(T);
  // the racing line as a help: green where you can go, red where to brake
  const p = [], col = [], idx = [];
  for (let i = 0; i < T.n; i++) {
    const a = B.P(i, T.line[i] - 0.13, 0.03), b = B.P(i, T.line[i] + 0.13, 0.03), dv = T.vref[T.idx(i + 6)] - T.vref[i];
    const r = dv < -1.2 ? 1 : dv < -0.3 ? 0.9 : 0.1, gg = dv < -1.2 ? 0.1 : 0.8;
    p.push(...a, ...b); col.push(r, gg, 0.1, r, gg, 0.1);
    const k = i * 2, n = ((i + 1) % T.n) * 2; idx.push(k, k + 1, n, k + 1, n + 1, n);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); lg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); lg.setIndex(idx);
  app.lineMesh = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  app.lineMesh.visible = false; app.lineMesh.frustumCulled = false; scene.add(app.lineMesh);
  g.three.refreshShadows();
}

// ------------------------------------------------------------------------------------------ sessions
function endSession() {
  for (const v of app.views) v.dispose(g.three.scene);
  app.views = []; app.S = null; app.radio = null; app.focus = null; app.crews?.dispose(); app.crews = app.crews ? new Crews(g.three.scene) : null;
  app.fx?.clear(); app.audio?.stop(); app.hud?.show(false); app.hud?.setHint(""); app.talk?.hush("tv"); app.talk?.hush("radio"); app.over?.clear(); app.marshals?.dispose(); app.replay?.reset(0); app.replaying = false; app.manual = false; app.passSeen = 0;
  if (app.S && !app.attract) ads.report(); // keeps the counts of adverts seen
  if (app.podium) { app.podium.dispose(g.three.scene); app.podium = null; }
}
function makeSession(o) {
  const ai = (DIFFICULTY.find((d) => d.id === (o.difficulty ?? settings.difficulty)) ?? DIFFICULTY[1]).ai;
  return new Session({ T: app.T, type: o.type, teams: TEAMS, entries: o.entries, grid: o.grid, laps: o.laps, seed: o.seed ?? ((Math.random() * 1e6) | 0), wetChance: o.wet === "dry" ? 0 : o.wet === "wet" ? 1 : undefined,
    assists: settings.assists, aiPace: o.watch ? 1 : ai, linger: 4, runs: o.runs, minutes: o.minutes, stops: o.stops });
}
/** Start a session on track. o: { circuit, type, entries, grid, laps, wet, watch, title, onDone(results | null) } */
async function run(o) {
  app.inMenu = true; app.attract = !!o.attract;
  if (!o.attract) app.ui.progress(circuit(o.circuit).name, "Getting the circuit ready…")(0.4);
  await loadCircuit(o.circuit);
  endSession();
  o.seed ??= (Math.random() * 1e6) | 0; o.difficulty ??= settings.difficulty; // (kept with a saved session, so that it can be made again exactly)
  const S = (app.S = makeSession(o)); app.opts = o; app.evSeen = 0; app.speedX = o.speed ?? 1; app.steer = 0; app.t = 0;
  const rec = o.resume ?? null, back = !!rec && S.restore(rec.state); // going on from where a session was left
  o.resume = null; app.keptAt = performance.now();
  if (rec && !back) forget(o.ctx);
  // the cars' ad space: the rear wing, the sidepods, the nose and the helmets are let separately (a team that an
  // advertiser has taken over carries that advertiser everywhere), each team's wheel covers too, and one supplier has the tyres
  const N = TEAMS.length, parts = { wing: ads.plan(N, "cars", "car.wing"), sidepod: ads.plan(N, "cars", "car.sidepod"), nose: ads.plan(N, "cars", "car.nose"), helmet: ads.plan(N, "cars", "helmet"), wheel: ads.plan(N, "wheels", "wheel") };
  for (const c of S.cars) { const k = TEAMS.indexOf(c.team), own = c.team.owner?.creative; c.sponsor = Object.fromEntries(Object.keys(parts).map((p) => [p, own ?? parts[p][k]])); }
  const tyres = ads.plan(1, "tyres", "tyre")[0]; setTyreBrand(tyres && tyres.campaign !== "house" ? tyres : null); // (the house brands do not make tyres: with no supplier, a sidewall carries the name on its wheel's cover)
  app.views = S.cars.map((c) => new CarView(c, g.three.scene, app.q));
  app.player = o.watch || o.attract ? null : S.player;
  app.focus = app.player ?? (back && S.cars.find((c) => c.driver.id === rec.view?.focus)) ?? S.order?.[0] ?? S.cars[0];
  app.names = (id) => { const e = o.entries.find((x) => x.driver.id === id); return { name: e.driver.name, code: e.driver.code, team: e.team.id, player: !!e.player && !o.watch }; };
  if (!app.player) for (const c of S.cars) c.auto = true;
  // nobody at the wheel: the director covers the session (V, or taking a camera yourself, switches it off)
  app.director.reset(); app.directing = !app.player; app.cams.also = null; app.hud.tv(""); app.hintT = 9;
  app.radio = new Radio(S, () => (app.attract ? null : app.focus), (m) => { app.hud.say(m, app.focus.driver.name.toUpperCase(), app.focus.team.livery[0]); if (settings.voice !== false) app.talk.radioMsg(m, app.focus); else app.audio.chirp(); });
  app.cams.set(app.player ? settings.camera : "tv");
  app.lineMesh.visible = settings.assists.line && !!app.player;
  app.hud.show(!o.attract); app.hudOn = true;
  app.tyreChoice = S.isRace ? null : (S.K.tyres?.[0] ?? "S");
  if (back) { // what had already happened is not announced again, and the cameras are as they were
    app.evSeen = app.radio.seen = app.director.ev = S.events.length;
    const v = rec.view ?? {};
    if (v.speedX) app.speedX = v.speedX;
    if (!app.player) { if (v.cam) app.cams.set(v.cam); app.directing = v.directing !== false; }
    if (v.tyre) app.tyreChoice = v.tyre;
    if (app.player) app.steer = app.player.steer ?? 0;
  }
  if (!o.attract) { app.ui.close(); app.inMenu = false; app.talk.hush("screen"); app.hud.message(o.title ?? S.K.name, circuit(o.circuit).name + " · " + circuit(o.circuit).country, 3); app.comm.begin(S, { place: circuit(o.circuit).name, session: o.title ?? S.K.name, ...memory(o) }); }
  // somebody at the wheel is not dropped into a corner at speed: the session waits for them
  if (back && app.player && S.state !== "done") { app.inMenu = true; app.ui.screen({ mid: true, title: "Ready?", sub: `${o.title ?? S.K.name} · ${circuit(o.circuit).name} · ${rec.label}`, parts: [app.ui.html("The session is exactly where you left it.", "note")], buttons: [{ label: "Go on", pri: true, go: () => { app.ui.close(); app.inMenu = false; } }] }); }
  g.three.refreshShadows();
}
/** What the commentators know before a session starts: the championship, the last race, this weekend so far. */
function seasonOf(o) { return o.career || o.ctx === "career" ? app.career : o.tour || o.ctx === "tour" ? app.tour : o.ctx === "weekend" ? app.weekend : null; }
function memory(o) {
  const s = seasonOf(o); if (!s) return { round: 0, rounds: 0, mem: {} };
  const ds = s.drivers(), here = s.done.filter((d) => d.round === s.round && d.top), of = (type) => here.filter((d) => d.type === type).pop()?.top?.[0], last = s.history[s.history.length - 1];
  return { round: s.round + 1, rounds: s.rounds.length, mem: { leader: ds[0] ? { id: ds[0].id, pts: ds[0].points } : null, second: ds[1] ? { id: ds[1].id, pts: ds[1].points } : null, played: s.history.length,
    last: last ? { winner: last.winner, place: circuit(last.circuit).name } : null, wins: { ...s.wins }, points: { ...s.points }, pole: s.grids.race?.[0] ?? null, practice: of("practice") ?? null, sprint: of("sprint") ?? null } };
}
/**
 * Teams that advertisers have taken over race under the advertiser's name and colours (ads engine, placement
 * "team"). The team itself is the same: its cars, drivers, garage and points. Returns true when anything changed.
 */
function teamAds() {
  app.teamsStale = false;
  const before = TEAMS.map((t) => t.name + t.livery.join()).join("|");
  for (const t of TEAMS) { t.own ??= { name: t.name, short: t.short, livery: t.livery }; Object.assign(t, t.own, { owner: null }); }
  const bought = ads.teams(TEAMS.map((t) => t.id).reverse()); // when the advertiser names no team, from the back of the list
  for (const [id, b] of Object.entries(bought)) Object.assign(team(id), { name: b.name, short: b.short ?? b.name.split(" ")[0].slice(0, 12), livery: b.livery, owner: b });
  return TEAMS.map((t) => t.name + t.livery.join()).join("|") !== before;
}

// ------------------------------------------------------------------------------------------ leaving and coming back
/** Where a session stands, in a few words. */
function standing(S, o) {
  const me = S.player && !o.watch ? S.player : null, pos = me ? ` · P${(S.order?.indexOf(me) ?? 0) + 1}` : "";
  if (S.state === "done") return "finished: the result is waiting";
  if (S.isRace) { const lead = S.order?.[0] ?? S.cars[0], lap = clamp((lead?.tm.laps ?? 0) + 1, 1, S.laps); return (S.state === "grid" || S.state === "pre" ? "on the grid" : `lap ${lap} of ${S.laps}`) + pos + (me ? "" : lead && S.state !== "grid" ? ` · ${lead.driver.name} leads` : ""); }
  const left = Math.max(0, (S.partEnd ?? S.t) - S.t), part = S.K.parts?.[S.part];
  return `${part ? part + " · " : ""}${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} left` + (me && S.order?.includes(me) && me.tm.best ? pos : "");
}
/** Keep the session exactly as it is now (see sim/state.js), with what is needed to make it again. */
function keep() {
  const S = app.S, o = app.opts;
  if (!S || !o || app.attract || !o.ctx || app.podium || !app.ready) return null;
  app.keptAt = performance.now();
  const season = o.ctx === "career" ? app.career : o.ctx === "weekend" ? app.weekend : o.ctx === "tour" ? app.tour : null;
  const rec = { v: 1, ctx: o.ctx, at: Date.now(), label: standing(S, o), title: o.title ?? S.K.name, circuit: o.circuit, year: season?.year, round: season?.round, stage: season?.stage,
    opts: { circuit: o.circuit, type: o.type, name: o.name, laps: o.laps, wet: o.wet, watch: !!o.watch, title: o.title, difficulty: o.difficulty, runs: o.runs, minutes: o.minutes, stops: o.stops, seed: o.seed, grid: o.grid, career: o.career, tour: o.tour, ctx: o.ctx, speed: o.speed,
      entries: o.entries.map((e) => ({ driver: e.driver, team: e.team.id, player: !!e.player, ...(e.pace != null ? { pace: e.pace } : {}) })) },
    view: { cam: app.cams.view, focus: app.focus?.driver.id, directing: app.directing, speedX: app.speedX, tyre: app.tyreChoice },
    state: S.snapshot() };
  app.saved[o.ctx] = rec;
  save(RESUME_KEY(o.ctx), rec);
  return rec;
}
function forget(ctx) { if (!ctx) return; if (app.saved[ctx]) { delete app.saved[ctx]; save(RESUME_KEY(ctx), null); } }
/** The session kept for this way of playing, when it is still the one that is next (same season, round and session). */
function kept(ctx, season = null) {
  const r = app.saved[ctx];
  if (!r) return null;
  if (season && (r.year !== season.year || r.round !== season.round || r.stage !== season.stage || season.finished)) return null;
  return r;
}
/** Go on with a kept session. extra: where it leads (onDone, onQuit). */
function goOn(rec, extra = {}) {
  return run({ ...rec.opts, entries: rec.opts.entries.map((e) => ({ driver: e.driver, team: team(e.team), player: e.player, ...(e.pace != null ? { pace: e.pace } : {}) })), resume: rec, ...extra });
}

Object.assign(app, { keep, kept, goOn, forget, run }); // (for tools and tests, with the rest of window.__apex)

function attract() {
  const list = formed(entryList(null), circuit(app.T.id));
  run({ circuit: app.T.id, type: "race", entries: list, grid: quickGrid(list), laps: 60, watch: true, attract: true, wet: "dry", stops: false });
}

// ------------------------------------------------------------------------------------------ driving
const ctl = { throttle: 0, brake: 0, steer: 0, boost: false, reverse: false };
function readPlayer(dt, car, T) {
  const m = inp.move("keys"), pad = navigator.getGamepads?.()[0];
  let steerIn = m.x, thr = inp.down("up") ? 1 : 0, brk = inp.down("down") ? 1 : 0;
  if (pad) { if (Math.abs(pad.axes[0]) > 0.08) steerIn = pad.axes[0]; thr = Math.max(thr, pad.buttons[7]?.value ?? 0); brk = Math.max(brk, pad.buttons[6]?.value ?? 0); }
  const v = Math.abs(car.speed), A = settings.assists;
  // steering: quicker to centre than to turn in, and no more lock than the speed can use
  const amax = BASE.mu * (9.81 + (0.5 * 1.2 * BASE.ClA * v * v) / 785), maxK = clamp((1.5 * Math.atan((WHEELBASE * amax) / Math.max(v * v, 30))) / STEER_MAX, 0.07, 1);
  const target = clamp(steerIn, -1, 1) * maxK, rate = Math.abs(target) < Math.abs(app.steer) || Math.sign(target) !== Math.sign(app.steer) ? 4.5 : 2.2 + (pad ? 3 : 0);
  app.steer += clamp(target - app.steer, -rate * dt, rate * dt);
  let steer = app.steer;
  const iV = T.idx(car.i + Math.round((v * 0.07) / T.ds)), iS = T.idx(car.i + Math.round((1 + v * 0.09) / T.ds));
  const sk = A.steer === "strong" ? [0.75, 0.4] : A.steer && A.steer !== "off" ? [0.4, 0.2] : null;
  if (sk && car.surf <= 1 && !car.inPit && v > 12) { // a hand on the wheel: towards the racing line, less when you are steering yourself
    const e = T.line[car.i] - car.d, a = Math.atan2(Math.sin(T.lh[iS] - car.h), Math.cos(T.lh[iS] - car.h));
    const help = (Math.atan(WHEELBASE * T.lk[iS]) + 1.2 * a + Math.atan((1.0 * e) / (8 + v))) / STEER_MAX;
    steer = clamp(steer + help * (Math.abs(steerIn) > 0.1 ? sk[1] : sk[0]), -1, 1);
  }
  if (A.brake && !car.inPit && v > 20) { // brake for the corners when you have not
    const vt = T.vref[iV] * Math.sqrt(clamp(car.tyreFactor(app.S.wet) * (0.82 + 0.18 * car.perf), 0.3, 1.1)) * 0.95;
    if (v > vt + 1.5) { brk = Math.max(brk, clamp((v - vt) * 0.16, 0.15, 1)); thr = 0; }
  }
  // holding the brake at a standstill selects reverse
  if (brk > 0.5 && thr < 0.1 && car.speed < 1.2) app.revT += dt; else app.revT = 0;
  ctl.steer = steer; ctl.throttle = thr; ctl.brake = app.revT > 0.5 ? 0 : brk; ctl.reverse = app.revT > 0.5; ctl.boost = inp.down("boost");
  return ctl;
}

function tick(dt) {
  const S = app.S;
  if (S) app.between?.mark(S); // where the cars are before this step: the picture is drawn between that and where they get to (view/between.js)
  app.stepsNow = (app.stepsNow ?? 0) + 1;
  if (!S || !app.ready || app.podium) return;
  if (app.inMenu && !app.attract) return;
  app.t += dt;
  const car = app.player, T = app.T;
  if (S.state !== "done") for (let k = 0; k < app.speedX; k++) { S.step(dt, car && !car.auto ? readPlayer(dt, car, T) : null); if (S.state === "done") break; }
  app.radio?.update(dt);
  events(S);
  if (!app.attract) {
    app.comm.tick(dt, app.focus);
    const H = app.comm.history ?? []; // an overtake near the front is worth a second look too
    for (; app.passSeen < H.length; app.passSeen++) { const h = H[app.passSeen]; if (h.kind === "pass" && h.pos <= 5 && !app.player) app.replay.ask({ kind: "pass", car: h.car, other: h.other, label: `${h.car.driver.name.split(" ").pop()} takes P${h.pos}`, ago: 1.2, before: 5, after: 2.4, wait: 4 }); }
    if (app.passSeen > H.length) app.passSeen = H.length;
  }
  if (app.attract) { if (S.state === "done") attract(); return; }
  if (performance.now() - (app.keptAt ?? 0) > 8000) keep(); // kept as it goes, so that even a power cut costs a few seconds at most
  // keys
  const hands = () => { if (app.directing) { app.directing = false; app.cams.also = null; app.hud.tv(""); app.hud.note("Director off · V hands the cameras back"); } };
  if (inp.pressed("cam")) { if (!car) hands(); const name = app.cams.next(); if (car || !app.directing) app.hud.camera(name); if (app.player) { settings.camera = app.cams.view; save(SET_KEY, settings); } }
  if (inp.pressed("hud")) { app.hudOn = !app.hudOn; app.hud.show(app.hudOn); }
  if (!car) { // watching
    const o = S.order, i = o.indexOf(app.focus);
    if (inp.pressed("nextcar") || inp.pressed("right")) { hands(); app.focus = o[(i + 1) % o.length]; }
    if (inp.pressed("prevcar") || inp.pressed("left")) { hands(); app.focus = o[(i - 1 + o.length) % o.length]; }
    if (inp.pressed("director")) { if (app.directing) hands(); else { app.directing = true; app.director.shot = null; app.hud.note("Director on"); } }
    if (inp.pressed("faster")) app.speedX = Math.min(8, app.speedX * 2);
    if (inp.pressed("slower")) app.speedX = Math.max(1, app.speedX / 2);
    if (inp.pressed("ok")) { S.run(); }
    // the keys are shown as the session starts and whenever one of them is used, then leave the picture to the race
    if (["cam", "nextcar", "prevcar", "right", "left", "director", "faster", "slower"].some((k) => inp.pressed(k))) app.hintT = app.t + 6;
    app.hud.setHint(app.t < (app.hintT ?? 9) || !app.directing ? `<kbd>V</kbd> director ${app.directing ? "on" : "off"} · <kbd>Tab</kbd> next car · <kbd>C</kbd> camera · <kbd>+</kbd><kbd>−</kbd> speed · <kbd>Enter</kbd> skip to the result` : "");
  } else playerKeys(S, car, T);
  if (S.state === "done" && !app.finishing) { app.finishing = true; setTimeout(() => { app.finishing = false; finish(S.results); }, 900); }
}

function playerKeys(S, car, T) {
  const hud = app.hud;
  if (car.auto) { // the race is over for this car
    hud.setHint(`<kbd>Enter</kbd> go to the result`);
    if (inp.pressed("ok")) S.run();
    return;
  }
  if (inp.pressed("reset") && !car.inPit && Math.abs(car.speed) < 30) { car.place(T, car.s, clamp(car.d, -T.hw + 1.5, T.hw - 1.5), 0); car.h = T.h[car.i]; hud.message("Back on the track", "", 1.2); }
  const order = ["S", "M", "H", "I", "W"];
  if (S.isRace) {
    if (car.tm.finish) { car.auto = true; return; }
    if (inp.pressed("tyre")) { car.nextTyre = order[(order.indexOf(car.nextTyre ?? "M") + 1) % order.length]; hud.message(`Next tyres: ${TYRES[car.nextTyre].name}`, "", 1.4); }
    if (inp.pressed("pit") && !car.inPit) { car.wantPit = !car.wantPit; hud.message(car.wantPit ? `Pit stop requested` : "Pit stop cancelled", car.wantPit ? `${TYRES[car.nextTyre ?? "M"].name} tyres${settings.assists.pit ? " · the car drives itself in the pit lane" : ""}` : "", 2); if (car.wantPit) car.nextTyre = car.nextTyre ?? "M"; }
    if (S.state === "grid") hud.setHint(S.gridT > 2 ? `Hold the brake · go when the lights go <b>out</b>` : "");
    else if (car.retired) { hud.setHint(`Out of the race · <kbd>Enter</kbd> go to the result`); if (inp.pressed("ok")) { car.auto = true; S.run(); } }
    else if (car.wantPit && !car.inPit) hud.setHint(`Pit stop this lap · ${TYRES[car.nextTyre ?? "M"].name} · <kbd>T</kbd> change tyres · <kbd>Q</kbd> cancel`);
    else if (car.off > 1.5 && Math.abs(car.speed) < 8) hud.setHint(`<kbd>R</kbd> back on the track`);
    else hud.setHint("");
  } else {
    if (car.parked) {
      if (inp.pressed("tyre")) app.tyreChoice = order[(order.indexOf(app.tyreChoice) + 1) % order.length];
      const left = S.partEnd - S.t;
      hud.setHint(S.flag ? `The session is over` : `In the garage · <kbd>Enter</kbd> go out on ${TYRES[app.tyreChoice].name}s · <kbd>T</kbd> tyres · <kbd>K</kbd> skip the rest of the session`);
      if ((inp.pressed("ok") || inp.down("up")) && !S.flag && left > 5) { if (!S.leaveGarage(car, app.tyreChoice)) hud.message("Waiting for a gap in the pit lane", "", 1); else car.q = null; }
      if (keyK) { keyK = false; car.auto = true; S.run(); }
    } else if (car.inPit) hud.setHint(settings.assists.pit ? "Pit lane · the car drives itself here" : `Pit lane · limit ${T.c.pitLimit} km/h`);
    else { if (inp.pressed("pit")) { car.wantPit = !car.wantPit; hud.message(car.wantPit ? "Box this lap" : "Staying out", "", 1.5); } hud.setHint(car.wantPit ? `Returning to the pits · drive into the pit lane` : car.tm.valid ? "" : `Out lap · the next time across the line starts a timed lap · <kbd>Q</kbd> return to the pits`); }
    keyK = false;
  }
}
let keyK = false;
addEventListener("keydown", (e) => { if (e.code === "KeyK") keyK = true; });

/** Messages and sounds for what just happened. */
function events(S) {
  const hud = app.hud, me = app.focus;
  for (; app.evSeen < S.events.length; app.evSeen++) {
    const e = S.events[app.evSeen];
    if (app.attract) continue;
    app.comm.event(e, me);
    // what is worth seeing again (the director shows it when there is a moment: view/replay.js)
    if (e.car && !app.player) {
      const nm = e.car.driver.name.split(" ").pop(), at = cornerNear(S.T, e.car.s, 200, 80)?.c.label.split(" · ")[0];
      if (e.type === "crash" && (e.heavy || (e.car.pos ?? 99) <= 12)) app.replay.ask({ kind: "crash", car: e.car, label: `${nm}${at ? " · " + at : ""}`, after: 3.4, gap: e.heavy ? 5 : 16 });
      else if (e.type === "contact" && e.hard) app.replay.ask({ kind: "contact", car: e.car, other: e.other, label: `${nm} and ${e.other.driver.name.split(" ").pop()}`, after: 3 });
      else if (e.type === "puncture") app.replay.ask({ kind: "puncture", car: e.car, label: `${nm} · puncture`, before: 3, after: 3 });
      else if (e.type === "retire" && e.why === "mechanical") app.replay.ask({ kind: "retire", car: e.car, label: `${nm} · ${e.kind ?? "failure"}`, before: 3, after: 3.5 });
      else if (e.type === "finish" && e.pos === 1) app.replay.ask({ kind: "finish", car: e.car, label: `${nm} wins`, before: 5, after: 2.2, wait: 7, gap: 3 });
    }
    if (e.type === "go" && !app.player) app.replay.ask({ kind: "start", car: S.order[0], other: S.order[3], label: "The start", before: 0.6, after: 8.5, wait: 24, expire: 45, rate: 0.7 });
    const mine = e.car && e.car === me;
    switch (e.type) {
      case "light": if (e.n > 0) app.audio.light(); break;
      case "go": app.audio.go(); hud.message("LIGHTS OUT", "", 1.6); break;
      case "lap": if (e.fastest && S.isRace && e.lap > 1) hud.message("FASTEST LAP", `${e.car.driver.name} · ${fmt(e.time)}`, 2.2); else if (mine && !S.isRace && !e.cut) hud.message(fmt(e.time), e.fastest ? "Fastest of the session" : e.pb ? "Personal best" : "", 2.2); break;
      case "flag": hud.message("CHEQUERED FLAG", "", 2.4); break;
      case "penalty": if (mine) hud.message(`${e.sec} SECOND PENALTY`, e.why, 3); break;
      case "retire": if (mine) hud.message("OUT OF THE RACE", e.why === "mechanical" ? `${(e.kind ?? "mechanical")[0].toUpperCase() + (e.kind ?? "mechanical").slice(1)} failure` : e.why === "stopped" ? "Stopped on track" : "Too much damage", 3); break;
      case "puncture": if (mine) hud.message("PUNCTURE", "Back to the pits", 3); break;
      case "wing": if (mine) hud.message("FRONT WING DAMAGE", "", 2.4); break;
      case "debris": hud.message("YELLOW FLAG", `Debris · sector ${e.sector}`, 2); break;
      case "serving": if (mine) hud.message(`SERVING ${e.sec} s`, "Penalty", 3); break;
      case "sector": if (e.best && S.inPart.filter((c) => c.tm.best).length > 2) app.over.note(`PURPLE S${e.k + 1} · ${e.car.driver.code}`); else if (mine && e.pb) app.over.note(`GREEN S${e.k + 1} · ${e.car.driver.code}`, "#1ea653"); else if (mine && e.car.tm.bestSec[e.k]) app.over.note(`YELLOW S${e.k + 1} · +${(e.time - e.car.tm.bestSec[e.k]).toFixed(3)}`, "#b88a00"); break;
      case "rain": if (e.start) hud.message("RAIN", "", 2); break;
      case "yellow": hud.message("YELLOW FLAG", `Sector ${e.sector}`, 2); break;
      case "green": if (!S.yellow.length) hud.message("GREEN FLAG", "Track clear", 1.8); break;
      case "pitstop": if (mine) { app.audio.gun(); if (e.phase === "out") { app.audio.gun(); hud.message(`${e.time.toFixed(1)} s`, "Pit stop", 2); } } break;
      case "partend": if (!e.final && S.K.parts) hud.message(`${e.name} is over`, me && app.player ? (e.through ? "You are through" : "You are out") : "", 3); break;
      case "finish": if (mine) hud.message(`P${e.pos}`, "Chequered flag", 3.5); break;
    }
  }
}

// ------------------------------------------------------------------------------------------ the frame
const focusV = new THREE.Vector3();
function frame(dt) {
  if (!app.ready || !app.B) return;
  const S = app.S, cam = g.three.camera, paused = g.state === "paused";
  cam.userData.height = g.root.clientHeight || innerHeight;
  if (app.podium || !S) app.audio.mix(); // (on the track, the sound's own update does this)
  if (app.podium) {
    const t = app.podium.update(paused ? 0 : dt, cam);
    focusV.set(app.podium.where[0], app.podium.where[1], app.podium.where[2]);
    app.sky.update(dt, focusV); app.fx.update(dt, cam);
    if (t > 23 || inp.pressed("ok")) endPodium();
    return;
  }
  if (!S) { app.sky.update(dt, focusV); return; }
  let car = app.focus;
  if (app.directing && !app.player && S.state !== "done" && !app.replay.active) { // the broadcast (and the picture behind the menus)
    const shot = app.director.update(paused ? 0 : dt, S);
    if (shot) {
      car = app.focus = shot.car;
      if (app.cams.view !== shot.view) app.cams.set(shot.view);
      app.cams.also = shot.pair ?? null;
      if (!app.attract) app.hud.tv(shot.title ?? "", shot.sub ?? "", shot.color);
    }
  }
  if (!car) return;
  // replays: the last half minute is always kept; when one is on, the cars in the picture are stand-ins fed from it
  if (!paused && !app.inMenu && S.state !== "done") app.replay.record(dt, S);
  if (!app.attract && !app.replay.active && app.directing && !app.player && !app.inMenu) {
    const calm = !(app.director.urgent?.[0]?.prio >= 95) && (!S.isRace || (S.state === "green" && S.t > 14 && !(S.flag && !S.order[0]?.tm.finish)));
    const p = app.replay.due(S, calm);
    if (p) { app.replaying = true; p.view = "tv"; app.over.replaying(p.label ?? ""); app.comm.replay(p.kind, p.car, p.other); app.hud.tv("REPLAY", p.label ?? "", "#e0261c"); }
  }
  const rp = app.replay.active ? app.replay.step(app.manual ? dt : paused ? 0 : dt) : null;
  if (!rp && app.replaying) { // back to the live picture
    app.replaying = false; app.over.replaying(""); app.cams.snap = true; if (app.director.shot) app.director.shot.until = 0;
    if (app.manual) { app.manual = false; app.cams.set(app.manualView ?? "chase"); pauseMenu(); }
  }
  // what is drawn: the replay's stand-ins, or the cars placed between the last two steps of the simulation
  // (how far between two steps the picture is: the engine says, from 0.9; an older engine, as inside a KimiLM that
  // has not been brought up to date, does not, and the same sum is done here)
  const n = app.stepsNow ?? 0; app.stepsNow = 0; app.part = n >= 5 ? 0 : Math.max(0, (app.part ?? 0) + dt - n / 60); if (app.part >= 1 / 60) app.part = 0;
  const cars = rp ? app.replay.proxies : app.between.at(S, paused ? 1 : g.alpha ?? app.part * 60), shown = (c) => (c && !rp ? cars[S.cars.indexOf(c)] ?? c : c);
  for (let k = 0; k < app.views.length; k++) app.views[k].car = cars[k];
  if (rp) { car = rp.focus; app.cams.also = rp.also ?? null; if (app.cams.view !== (rp.view ?? "tv")) app.cams.set(rp.view ?? "tv"); }
  const live = car; car = shown(car); if (!rp) app.cams.also = shown(app.cams.also);
  const wet = S.wet, t = (app.clock = (app.clock ?? 0) + dt);
  // the crowd: lively at the start and the finish, and whenever cars go by close to the camera
  let near = 0; for (const c of S.cars) { if (c.parked || c.cleared) continue; const d2 = (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2; if (d2 < 150 * 150 && Math.abs(c.speed) > 20) near++; }
  app.B.excite = clamp(0.18 + (S.isRace && (S.state === "grid" || S.t < 25) ? 0.6 : 0) + (S.flag ? 0.7 : 0) + Math.min(0.45, near * 0.09), 0, 1);
  if (!app.attract && !paused && !app.inMenu) ads.measure(dt, cam, app.B.adSlots);
  CarView.budget(app.views, cam, app.q ?? 2);
  for (const v of app.views) v.update(dt, t, wet, cam);
  if (!rp) app.marshals.update(paused ? 0 : dt, S, app.views, app.T);
  app.B.update(dt, S, t);
  app.crews.update(paused ? 0 : dt, S, cam);
  const back = !!app.player && inp.down("back");
  // a parked car is watched from outside its garage
  if (car.parked && app.player === live) { const p = app.T.pos(car.boxS + 9, app.T.pit.side * (app.T.pit.laneD - 1)); cam.position.set(p.x, p.y + 1.7, p.z); cam.up.set(0, 1, 0); cam.lookAt(car.x, car.y + 0.6, car.z); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } app.cams.snap = true; }
  else app.cams.update(dt, car, app.T, back);
  focusV.set(car.x, car.y, car.z);
  const cover = clamp(Math.max(S.rain * 1.3, S.wet * 0.9), 0, 1);
  if (Math.abs(cover - app.sky.cover) > 0.04) app.sky.set(app.sky.hour, Math.round(cover * 20) / 20);
  app.sky.update(dt, focusV);
  if (!paused || app.manual) app.fx.cars(cars, wet, dt, cam, S.t);
  app.fx.update(paused ? 0 : dt, cam, S.rain, Math.abs(car.speed), car.h);
  // the driver's own helmet and halo would fill the cockpit view
  for (const v of app.views) { const mine = v.car === car && app.cams.view === "cockpit" && !back; v.head.visible = !mine; v.steering.visible = mine; }
  if (!app.attract) app.hud.update(dt, S, live, { watching: !app.player, speedX: app.speedX, interval: settings.interval, title: app.opts?.title, hideDash: car.parked });
  app.over.update(dt, S, live, { watching: !app.player, hide: app.attract || !app.hudOn || app.inMenu });
  // crowd noise near the stands, engines, the rest
  let crowd = 0; for (const st of app.B.stands) { const p = app.B.P(st.i, st.sd * 30); const d = Math.hypot(p[0] - cam.position.x, p[2] - cam.position.z); crowd = Math.max(crowd, 1 - d / 160); }
  app.audio.update(live, rp ? cars : S.cars, cam, { onboard: app.cams.onboard || app.cams.view === "chase" || app.cams.view === "far", crowd: Math.max(0, crowd), rain: S.rain, silent: app.attract || (paused && !app.manual) });
}

// ------------------------------------------------------------------------------------------ results, podium
function finish(results) {
  const S = app.S, o = app.opts;
  if (!S || !results) return;
  app.inMenu = true; app.hud.show(false); app.hud.tv(""); app.audio.stop(); app.talk.hush("tv"); app.talk.hush("radio"); app.over.clear();
  const names = app.names, me = results.order.find((r) => names(r.id).player), ui = app.ui, race = S.type === "race" || S.type === "sprint";
  const title = `${o.title ?? S.K.name} — ${app.T.c.name}`, nm = (id) => names(id).name, top = results.order;
  // what this session added, and where that leaves the championship (a single race has only its own points)
  const season = seasonOf(o), auto = (go) => (o.tour ? { secs: 14, go } : null);
  const gained = {}, tGained = {}; if (race) for (const r of top) if (r.points) { gained[r.id] = r.points; tGained[r.team] = (tGained[r.team] ?? 0) + r.points; }
  const drivers = (season ? season.drivers() : top.map((r) => ({ id: r.id, name: nm(r.id), team: r.team, points: 0, wins: 0, player: names(r.id).player }))).map((d) => ({ ...d, add: gained[d.id] ?? 0, points: d.points + (gained[d.id] ?? 0), wins: d.wins + (S.type === "race" && top[0].id === d.id ? 1 : 0) })).sort((a, b) => b.points - a.points || b.wins - a.wins);
  const teams = (season ? season.teams() : TEAMS.map((t) => ({ id: t.id, name: t.name, points: 0 }))).map((t) => ({ ...t, name: team(t.id).name, add: tGained[t.id] ?? 0, points: t.points + (tGained[t.id] ?? 0) })).sort((a, b) => b.points - a.points);
  const what = season ? "championship" : "points";
  const toEnd = () => done(results);
  const constructors = () => ui.screen({ wide: true, title: season ? `Constructors' championship · after ${o.title ?? S.K.name}, ${app.T.c.name}` : `Constructors' points — ${app.T.c.name}`, sub: `${teams[0].name} ${season ? "lead" : "scored most"} with ${teams[0].points} points`,
    say: `The constructors' ${what}. ${teams.filter((t) => t.add).slice(0, 3).map((t) => `${t.name} scored ${t.add} here`).join(", ")}. ${season ? `In the standings: ${teams.slice(0, 3).map((t, k) => `${["first", "second", "third"][k]}, ${t.name}, ${t.points} points`).join("; ")}.` : ""}`,
    parts: [ui.table("teams", teams)], buttons: [{ label: "Continue", pri: true, go: toEnd }], back: toEnd, auto: auto(toEnd) });
  const standings = () => ui.screen({ wide: true, title: season ? `Drivers' championship · after ${o.title ?? S.K.name}, ${app.T.c.name}` : `Drivers' points — ${app.T.c.name}`, sub: `${drivers[0].name} ${season ? "leads" : "scored most"} with ${drivers[0].points} points`,
    say: `The drivers' ${what}. ${top.filter((r) => r.points).slice(0, 3).map((r) => `${nm(r.id)} scored ${r.points}`).join(", ")}. ${season ? `In the standings: ${drivers.slice(0, 3).map((d, k) => `${["first", "second", "third"][k]}, ${d.name}, ${d.points} points`).join("; ")}.` : ""}`,
    parts: [ui.table("drivers", drivers)], buttons: [{ label: "Constructors", pri: true, go: constructors }], back: constructors, auto: auto(constructors) });
  const after = race ? standings : toEnd;
  const go = () => { if ((S.type === "race") && !results.quick) podium(results, after); else after(); };
  const dnf = top.filter((r) => r.status === "dnf");
  const say = race
    ? `${title}. ${nm(top[0].id)} wins for ${team(top[0].team).name}. Second, ${nm(top[1].id)}. Third, ${nm(top[2].id)}.${results.fastest ? ` Fastest lap: ${nm(results.fastest)}.` : ""}${dnf.length ? ` Not classified: ${dnf.slice(0, 4).map((r) => nm(r.id)).join(", ")}.` : ""}${me ? ` You finished ${me.status === "dnf" ? "outside the classification" : "P" + me.pos}${me.points ? `, with ${me.points} points` : ""}.` : ""}`
    : `${title}. Fastest, ${nm(top[0].id)}, with a ${fmt(top[0].best)}. Second, ${nm(top[1].id)}. Third, ${nm(top[2].id)}.${me ? ` You were P${me.pos}.` : ""}`;
  ui.screen({ wide: true, title, say, sub: me ? `You: P${me.pos}${me.points ? ` · ${me.points} points` : ""}${results.fastest === me.id ? " · fastest lap" : ""}` : S.isRace ? `Winner: ${nm(top[0].id)}` : `Fastest: ${nm(top[0].id)}`,
    parts: [ui.results(results, names, { parts: S.K.parts })], buttons: [{ label: S.type === "race" && !results.quick ? "To the podium" : race ? "Drivers' standings" : "Continue", pri: true, go }], back: go,
    auto: auto(go) }); // a season broadcast moves on by itself
}
function done(results) { const o = app.opts; forget(o.ctx); endSession(); app.ui.close(); (o.onDone ?? mainMenu)(results); }
function podium(results, then) {
  const o = app.opts, top = results.order.slice(0, 3).map((r) => o.entries.find((e) => e.driver.id === r.id));
  app.ui.close(); app.hud.show(false);
  for (const v of app.views) v.root.visible = false;
  app.fx.clear();
  app.podium = new Podium(g.three.scene, top, `${app.T.c.name} Grand Prix`, app.fx, [app.B.bb.cx, app.B.bb.y1 + 600, app.B.bb.cz]);
  app.podiumThen = then; app.audio.fanfare();
  // the announcer calls them up: third, second, then the winner
  setTimeout(() => { if (app.podium) app.talk.announce(`In third place, for ${top[2].team.name}: ${top[2].driver.name}!`); }, 1200);
  setTimeout(() => { if (app.podium) app.talk.announce(`In second place, for ${top[1].team.name}: ${top[1].driver.name}!`); }, 5200);
  setTimeout(() => { if (app.podium) app.talk.announce(`And the winner of the ${app.T.c.name} Grand Prix, driving for ${top[0].team.name}: ${top[0].driver.name}!`); }, 9200);
  setTimeout(() => { if (app.podium) app.talk.announce(`The trophy for the winning constructor goes to ${top[0].team.name}.`); }, 15500);
  app.hud.show(true); app.hud.root.querySelectorAll(".p").forEach((e) => (e.style.visibility = "hidden")); app.hud.msg.style.opacity = 0;
  const names = top.map((e, k) => `${k + 1}. ${e.driver.name} — ${e.team.name}`).join("<br>");
  setTimeout(() => { if (app.podium) app.hud.message(top[0].driver.name, top[0].team.name + " · winner", 4); }, 3600);
  setTimeout(() => { if (app.podium) app.hud.message("", names, 8); }, 9500);
}
function endPodium() {
  app.podium.dispose(g.three.scene); app.podium = null; app.fx.clear(); app.audio.stop(); app.talk.hush("pa");
  app.hud.root.querySelectorAll(".p").forEach((e) => (e.style.visibility = "")); app.hud.show(false);
  g.three.camera.up.set(0, 1, 0);
  const f = app.podiumThen; app.podiumThen = null; f?.();
}

/** Run a session without drawing it, a slice at a time so the page stays alive. */
async function simulate(o) {
  const c = circuit(o.circuit), race = o.type === "race" || o.type === "sprint";
  if (race && o.laps > 14) { let T = app.tracks.get(o.circuit); const lap = T?.refLap ?? c.ref * 1.03; return quickResult(o.type, o.entries, o.seed ?? 1, o.laps, lap); }
  const setP = app.ui.progress(`Simulating ${o.title ?? KIND[o.type].name}`, c.name);
  await loadCircuit(o.circuit);
  const S = makeSession({ ...o, entries: o.entries.map((e) => ({ ...e, player: false })), watch: false });
  const total = S.isRace ? S.duration : S.partMin.reduce((a, b) => a + b, 0) * 60;
  while (S.state !== "done") { S.run(25); setP(Math.min(1, (S.isRace ? S.t : S.t) / total)); await later(0); }
  return S.results;
}

// ------------------------------------------------------------------------------------------ menus
function mainMenu() {
  app.inMenu = true;
  if (!app.S) attract();
  const c = app.career, one = kept("single"), wk = app.weekend && !app.weekend.finished ? app.weekend : null, kc = c && kept("career", c), kt = app.tour && kept("tour", app.tour);
  app.ui.screen({ logo: true, sub: "Twenty-two cars, every circuit of the calendar, whole race weekends.",
    buttons: [
      ...(one ? [{ label: `Go on: ${one.title}`, sub: `${circuit(one.circuit).name} · ${one.label} · exactly where you left it`, pri: true, go: () => goOn(one, { onDone: mainMenu, onQuit: mainMenu }) }] : []),
      { label: c && !c.finished ? "Continue career" : "Career", sub: c && !c.finished ? `${c.team.name} · round ${c.round + 1} of ${c.rounds.length} · ${c.circuit.name}${kc ? ` · ${kc.title}, ${kc.label}` : ""}` : "Sign for a team and race the season", pri: !one, go: () => (c && !c.finished ? hub(c) : newCareer()) },
      { label: wk ? "Continue the race weekend" : "Race weekend", sub: wk ? `${wk.circuit.name} · ${wk.session.name}${kept("weekend", wk) ? ` · ${kept("weekend", wk).label}` : ""}` : "One circuit: practice, qualifying and the race (or a sprint weekend)", go: () => (wk ? hub(wk) : setup("weekend")) },
      ...(wk ? [{ label: "A new race weekend", sub: "Leaves the one in progress", go: () => setup("weekend") }] : []),
      { label: "Quick race", sub: "Straight to the grid", go: () => setup("race") },
      { label: "Time trial", sub: "The track to yourself", go: () => setup("trial") },
      { label: "Watch a race", sub: "The computer drives every car and a director covers the race; take the cameras whenever you like", go: () => setup("watch") },
      { label: app.tour && !app.tour.finished ? "Continue the season broadcast" : "Watch a season", sub: app.tour && !app.tour.finished ? `Season ${app.tour.year} · round ${app.tour.round + 1} of ${app.tour.rounds.length} · ${app.tour.circuit.name} · ${app.tour.session.name}${kt ? ` · ${kt.label}` : ""}` : "Back to back: the computer races every session of every round, first circuit to last", go: tourMenu },
      { label: "Stream and record", sub: "Go live on Twitch, YouTube, Kick and others, or record a clip", go: () => streamPanel(mainMenu) },
      { label: "Settings", go: () => settingsMenu(mainMenu) },
    ],
    parts: [], });
}
function pauseMenu() {
  app.ui.screen({ mid: true, title: "Paused", parts: [keysHtml()], buttons: [
    { label: "Resume", pri: true, go: () => { app.ui.close(); g.resume(); } },
    ...(app.S && app.replay?.depth > 4 ? [{ label: "Replay", sub: "The last twenty seconds again, from the trackside cameras", go: () => {
      const S = app.S, n = Math.min(20, app.replay.depth - 0.5), p = app.replay.start(S, { at: app.replay.clock - n / 2, before: n / 2, after: n / 2 - 0.1, rate: 1, car: app.focus, kind: "own", label: "The last twenty seconds" });
      if (!p) return; app.ui.close(); p.view = "tv"; p.rate = 0.8; app.manualView = app.cams.view; app.manual = true; app.replaying = true; app.over.show(true); app.over.replaying(p.label);
    } }] : []),
    { label: "Stream and record", go: () => streamPanel(pauseMenu) },
    { label: "Settings", go: () => settingsMenu(pauseMenu) },
    { label: "Leave the session", sub: "It is kept exactly as it is: come back to this instant whenever you like", go: () => { const o = app.opts; keep(); g.resume(); endSession(); app.inMenu = true; (o.onQuit ?? mainMenu)(); } },
  ], back: () => { app.ui.close(); g.resume(); } });
}
function streamPanel(ret) { app.ui.close(); stream.panel(g.root, { onClose: ret }); }
const keysHtml = () => `<div class="keys">${KEYS.map(([k, v]) => `<div>${k.split(" ").map((x) => (x === "/" ? "/" : `<kbd>${x}</kbd>`)).join("")}</div><div>${v}</div>`).join("")}</div>`;

function settingsMenu(ret) {
  const ui = app.ui, A = settings.assists, yn = [{ id: true, name: "On" }, { id: false, name: "Off" }];
  const parts = [
    ui.pick("Graphics", [{ id: "auto", name: "Automatic" }, { id: 0, name: "Low" }, { id: 1, name: "Medium" }, { id: 2, name: "High" }, { id: 3, name: "Ultra" }], settings.quality, (v) => { settings.quality = v; applySettings(); }),
    ui.pick("Opponents", DIFFICULTY, settings.difficulty, (v) => { settings.difficulty = v; applySettings(); }),
    ui.pick("Steering help", [{ id: "off", name: "Off" }, { id: "light", name: "Light" }, { id: "strong", name: "Strong" }], A.steer === true ? "light" : A.steer || "off", (v) => { A.steer = v; applySettings(); }),
    ui.pick("Braking help", yn, A.brake, (v) => { A.brake = v; applySettings(); }),
    ui.pick("Racing line", yn, A.line, (v) => { A.line = v; applySettings(); }),
    ui.pick("Pit lane assistant", yn, A.pit, (v) => { A.pit = v; applySettings(); }),
    ui.pick("Traction control", yn, A.tc, (v) => { A.tc = v; applySettings(); }),
    ui.pick("Anti-lock brakes", yn, A.abs, (v) => { A.abs = v; applySettings(); }),
    ui.pick("Timing tower shows", [{ id: false, name: "Gap to the leader" }, { id: true, name: "Gap to the car ahead" }], settings.interval, (v) => { settings.interval = v; applySettings(); }),
    ui.pick("Volume (everything)", [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ id: v, name: Math.round(v * 100) + "%" })), settings.volume, (v) => { settings.volume = v; applySettings(); }),
    ui.pick("Cars and circuit", [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ id: v, name: v ? Math.round(v * 100) + "%" : "Off" })), settings.volCars ?? 0.8, (v) => { settings.volCars = v; applySettings(); }),
    ui.pick("Commentators and radio", [0, 0.25, 0.5, 0.75, 1].map((v) => ({ id: v, name: v ? Math.round(v * 100) + "%" : "Off" })), settings.volVoice ?? 1, (v) => { settings.volVoice = v; applySettings(); app.talk.hush(); if (v) app.talk.say("lead", "This is how loud the commentators are.", { priority: 5 }); }),
    ui.pick("Commentary", yn, settings.commentary !== false, (v) => { settings.commentary = v; applySettings(); }),
    ui.pick("Commentary team", BOOTHS, settings.booth ?? "a", (v) => { settings.booth = v; applySettings(); app.talk.hush(); app.talk.say("lead", "Hello, and welcome to Apex Grand Prix.", { priority: 5 }); app.talk.say("expert", "Good to be with you. This should be a good one.", { priority: 4, ttl: 9 }); }),
    ui.pick("Team radio voices", yn, settings.voice, (v) => { settings.voice = v; applySettings(); }),
    ui.pick("Screens read aloud", yn, settings.screens !== false, (v) => { settings.screens = v; applySettings(); }),
    ui.pick("Captions", yn, settings.captions !== false, (v) => { settings.captions = v; applySettings(); }),
    ui.html(voice.ready ? "The voices are computer-generated (no person recorded these lines) and are part of the game's sound, so a stream or a recording carries them." : voice.state === "loading" ? "The voices are being loaded…" : "This copy of the game has no voice pack: every line is shown as a caption instead.", "note"),
    ui.pick("Online adverts", [{ id: true, name: "On" }, { id: false, name: "Off (house brands only)" }], settings.ads !== false, (v) => { settings.ads = v; ads.setOnline(v); applySettings(); }),
    ui.pick("Adverts for my region", [{ id: true, name: "On (worked out on this computer)" }, { id: false, name: "Off (the same for everybody)" }], settings.adsLocal !== false, (v) => { settings.adsLocal = v; ads.setLocal(v); applySettings(); }),
    ui.html(adsLine(), "note"),
    keysHtml(),
  ];
  ui.screen({ title: "Settings", parts, buttons: [{ label: "Back", pri: true, go: ret }], back: ret });
}

function adsLine() {
  const s = ads.status(), a = s.audience, where = a.country ?? a.regions[0] ?? "not known";
  const who = s.campaigns.length ? `Advertisers now: ${s.campaigns.map((c) => `${c.advertiser}${c.team ? ` (the team ${c.team})` : c.placements ? ` (${c.placements.join(", ")})` : ` (${c.share}%)`}`).join(", ")}. The rest of the space carries Datavera.io, KimiLM, KimiOS and SemaFacts.`
    : "The boards, billboards and cars carry Datavera.io, KimiLM, KimiOS and SemaFacts.";
  return `${who} When online, the game fetches the list of advertisers; the adverts last fetched stay, with their pictures, until the next time it is online${s.keptSince ? ` (last fetched ${s.keptSince.slice(0, 10)})` : ""}. `
    + (s.local ? `Adverts can be meant for a region or a language: this computer works out its own (region: ${where}, from the time zone of its clock; language: ${a.language ?? "not known"}) and chooses. ` : "") + "Nothing about you is sent.";
}

/** Choose a circuit, a car and the rest, for a single event. kind: weekend | race | trial | watch */
function setup(kind) {
  const ui = app.ui, st = (app.setup = app.setup ?? { circuit: app.T.id, seat: "serrano", length: settings.length, wet: "random", grid: "mid" });
  const titles = { weekend: "Race weekend", race: "Quick race", trial: "Time trial", watch: "Watch a race" };
  const parts = [ui.pick("Circuit", CIRCUITS.map((c) => ({ id: c.id, name: `${c.round}. ${c.name}${c.sprint ? " (sprint)" : ""}` })), st.circuit, (v) => (st.circuit = v))];
  if (kind !== "watch") parts.push(ui.pick("Car", DRIVERS.map((d) => ({ id: d.id, name: `${team(d.team).short} #${d.no}` })), st.seat, (v) => (st.seat = v)));
  if (kind !== "trial") parts.push(ui.pick("Race distance", LENGTHS, st.length, (v) => (st.length = v)), ui.pick("Weather", [{ id: "random", name: "As it comes" }, { id: "dry", name: "Dry" }, { id: "wet", name: "Rain" }], st.wet, (v) => (st.wet = v)));
  if (kind === "race") parts.push(ui.pick("Start from", [{ id: "pole", name: "Pole position" }, { id: "mid", name: "Where qualifying puts you" }, { id: "random", name: "Anywhere (drawn by lot)" }, { id: "last", name: "The back" }], st.grid, (v) => (st.grid = v)));
  parts.push(ui.html(kind === "weekend" ? "Sprint weekends: practice, sprint qualifying, the sprint, qualifying and the race. Other weekends: three practice sessions, qualifying and the race." : kind === "watch" ? "Follow any car, cut between the trackside cameras, listen to its radio, speed the race up." : "", "note"));
  ui.screen({ title: titles[kind], parts, back: mainMenu, buttons: [{ label: kind === "watch" ? "Watch" : "Drive", pri: true, go: () => {
    const c = circuit(st.circuit), player = kind === "watch" ? null : { name: "You", code: "YOU", seat: st.seat }, list = formed(entryList(player), c); // (every single event has its own form: nobody is always the quickest)
    if (kind === "weekend") { const s = new Season({ only: c.id, seat: st.seat, name: "You", code: "YOU", length: st.length, difficulty: settings.difficulty }); app.weekend = s; s.wet = st.wet; forget("weekend"); save(WEEKEND_KEY, s.toJSON()); return hub(s); }
    forget("single");
    if (kind === "trial") return run({ ctx: "single", circuit: c.id, type: "practice", title: "Time trial", entries: list.filter((e) => e.player), minutes: 600, wet: "dry", onDone: mainMenu });
    let grid = quickGrid(list);
    if (kind === "race" && st.grid !== "mid") { grid = grid.filter((id) => id !== "player"); if (st.grid === "pole") grid.unshift("player"); else if (st.grid === "random") grid.splice(Math.floor(Math.random() * (grid.length + 1)), 0, "player"); else grid.push("player"); }
    run({ ctx: "single", circuit: c.id, type: "race", title: kind === "watch" ? "Watch a race" : "Quick race", entries: list, grid, laps: raceLaps(c, st.length), wet: st.wet, watch: kind === "watch", onDone: mainMenu });
  } }, { label: "Back", go: mainMenu }] });
}

function newCareer() {
  const ui = app.ui;
  const name = ui.input("Your name", app.career?.name ?? "", 18), code = ui.input("Three letters for the timing screen", app.career?.code ?? "", 3), no = ui.input("Race number", String(app.career?.no ?? 27), 2);
  const len = ui.pick("Race distance", LENGTHS, settings.length), diff = ui.pick("Opponents", DIFFICULTY, settings.difficulty);
  ui.screen({ wide: true, title: "Sign for a team", sub: "Eleven teams, close together. The bar is where each car starts from; form changes with the season, the circuit and the weekend, so no team stays in front. You can change team whenever you like.", back: mainMenu,
    parts: [name, code, no, len, diff, ui.teams((t) => {
      const ds = DRIVERS.filter((d) => d.team === t.id);
      ui.screen({ title: t.name, sub: "Whose car do you take? The other driver is your team-mate.", back: newCareer, buttons: ds.map((d) => ({ label: `Replace ${d.name}`, sub: `#${d.no} · your team-mate will be ${ds.find((x) => x !== d).name}`, go: () => {
        const nm = name.get() || "You", cd = (code.get() || nm.replace(/[^A-Za-z]/g, "").slice(0, 3) || "YOU").toUpperCase();
        app.career = new Season({ name: nm, code: cd, no: clamp(parseInt(no.get(), 10) || d.no, 1, 99), seat: d.id, length: len.get(), difficulty: diff.get() });
        forget("career"); save(CAREER_KEY, app.career.toJSON()); hub(app.career);
      } })).concat([{ label: "Back", go: newCareer }]) });
    })] });
}
const HELMETS = [{ id: "", name: "The colours of the seat you take" }, ...[["Red and white", "#e03131", "#ffffff"], ["Blue and yellow", "#1c4fd8", "#ffd400"], ["Green and white", "#0a8f4f", "#ffffff"], ["Black and yellow", "#141414", "#f5d400"], ["Orange and navy", "#ff7a1a", "#101820"],
  ["Purple and lilac", "#7b2cbf", "#e0aaff"], ["White and red", "#ffffff", "#d81e2c"], ["Sky and navy", "#19b5e6", "#0b2a3d"], ["Pink and black", "#e83f8c", "#101820"], ["Gold and green", "#f7c400", "#0b7a3b"]].map(([name, a, b]) => ({ id: a + "," + b, name }))];
/** How quick each team's car is at this round of a season, 0..1 across the field (for the bars on the team cards). */
function paceNow(season) {
  const m = new Map(season.entries(season.circuit).map((e) => [e.team.id, e.pace])), lo = Math.min(...m.values()), hi = Math.max(...m.values());
  return (t) => 0.1 + (0.9 * (m.get(t.id) - lo)) / Math.max(1e-6, hi - lo);
}
/** Pick a seat in any team. then(driver id) */
function pickSeat(title, sub, season, back, then) {
  const ui = app.ui;
  ui.screen({ wide: true, title, sub, back, parts: [ui.teams((t) => {
    const ds = DRIVERS.filter((d) => d.team === t.id);
    ui.screen({ title: t.name, sub: "Whose car do you take? The other driver is your team-mate.", back: () => pickSeat(title, sub, season, back, then),
      buttons: ds.map((d) => ({ label: d.id === season.seat ? `Stay in the car you have (#${d.no})` : `Replace ${d.name}`, sub: `Your team-mate will be ${ds.find((x) => x !== d).name}`, go: () => then(d.id) })).concat([{ label: "Back", go: () => pickSeat(title, sub, season, back, then) }]) });
  }, paceNow(season))], buttons: [{ label: "Back", go: back }] });
}
/** The driver and the team, at any time in a career: name, number, helmet, race distance, opponents, and a move to another team. */
function driverMenu(season) {
  const ui = app.ui, ret = () => hub(season), career = season === app.career;
  const name = ui.input("Your name", season.name, 18), code = ui.input("Three letters for the timing screen", season.code, 3), no = ui.input("Race number", String(season.no), 2);
  const helmet = ui.pick("Helmet", HELMETS, season.helmet ? season.helmet.join(",") : ""), len = ui.pick("Race distance", LENGTHS, season.length), diff = ui.pick("Opponents", DIFFICULTY, season.difficulty);
  const persist = () => save(career ? CAREER_KEY : WEEKEND_KEY, season.toJSON());
  const apply = () => {
    const nm = name.get() || season.name, h = helmet.get();
    const now = { name: nm, code: (code.get() || nm.replace(/[^A-Za-z]/g, "").slice(0, 3) || "YOU").toUpperCase(), no: clamp(parseInt(no.get(), 10) || season.no, 1, 99), helmet: h ? h.split(",") : null, length: len.get(), difficulty: diff.get() };
    // a session left in the middle was made with the old name, colours and distance: it is started afresh
    if (Object.keys(now).some((k) => JSON.stringify(now[k]) !== JSON.stringify(season[k]))) forget(career ? "career" : "weekend");
    Object.assign(season, now); persist();
  };
  const mid = season.stage > 0 ? " The weekend goes on from the next session with you in the new car." : "";
  ui.screen({ title: "Driver and team", sub: `${season.team.name} · #${season.no}`, back: ret, parts: [name, code, no, helmet, len, diff,
    ui.html("Your points go with you when you move; each team keeps what it has scored. The driver whose car you leave returns to it, and the one whose car you take stands down." + mid, "note")],
    buttons: [{ label: "Save", pri: true, go: () => { apply(); ret(); } },
      { label: "Move to another team", sub: "Any seat, now", go: () => { apply(); pickSeat("Move to another team", "The bar shows how quick each car is at this round. It will not last: form changes with the circuit and the weekend.", season, () => driverMenu(season), (seat) => { if (seat !== season.seat) { season.move(seat); forget(career ? "career" : "weekend"); persist(); } hub(season); }); } },
      { label: "Back", go: ret }] });
}

/** The paddock between sessions (career, or a single weekend). */
function hub(season) {
  const ui = app.ui, career = season === app.career;
  app.inMenu = true;
  if (!app.S) attract();
  const ctx = career ? "career" : "weekend";
  const persist = () => save(career ? CAREER_KEY : WEEKEND_KEY, season.toJSON());
  if (season.finished) {
    const ds = season.drivers(), pos = season.position();
    forget(ctx);
    if (!career) { app.weekend = null; save(WEEKEND_KEY, null); return mainMenu(); }
    const next = (seat) => { app.career = season.following(seat); save(CAREER_KEY, app.career.toJSON()); hub(app.career); };
    return ui.screen({ wide: true, title: `Season ${season.year} complete — you finished P${pos}`, sub: pos === 1 ? "World champion!" : `Champion: ${ds[0].name}`, parts: [ui.standings(ds, season.teams())], back: mainMenu,
      buttons: [{ label: `Season ${season.year + 1} with ${season.team.short}`, sub: "The order of the teams will not be the same", pri: true, go: () => next(season.seat) },
        { label: `Season ${season.year + 1} with another team`, go: () => pickSeat(`Season ${season.year + 1}`, "Any seat. The bar is how each car ended this season; next season is another story.", season, () => hub(season), next) },
        { label: "A new career from nothing", go: newCareer }, { label: "Main menu", go: mainMenu }] });
  }
  const c = season.circuit, ses = season.session, list = weekend(c), o = season.next();
  const steps = list.map((x, k) => `<span style="opacity:${k < season.stage ? 0.45 : 1};${k === season.stage ? "font-weight:800;color:#ff5a4f" : ""}">${x.name}</span>`).join(" → ");
  const go = (results) => { if (results) { season.record(results); persist(); } hub(season); };
  const base = { ...o, ctx, title: ses.name, difficulty: season.difficulty, wet: season.wet ?? "random", runs: season.length === "full" ? 2 : 1, career: true, onDone: go, onQuit: () => hub(season) };
  const left = kept(ctx, season); // this session, left in the middle
  const buttons = [
    ...(left ? [{ label: `Go on with ${ses.name}`, sub: `${left.label} · exactly where you left it`, pri: true, go: () => goOn(left, { onDone: go, onQuit: () => hub(season) }) }] : []),
    { label: left ? `Start ${ses.name} again` : `Drive ${ses.name}`, sub: o.laps ? `${o.laps} laps` : ses.type === "practice" ? "Learn the circuit; no result is at stake" : "Three knock-out parts", pri: !left, go: () => { forget(ctx); run(base); } },
    { label: `Simulate ${ses.name}`, sub: "Let the session run without you", go: async () => { forget(ctx); const res = await simulate(base); app.opts = { ...base, entries: o.entries }; app.names = (id) => { const e = o.entries.find((x) => x.driver.id === id); return { name: e.driver.name, code: e.driver.code, team: e.team.id, player: !!e.player }; }; showSimulated(res, ses, go); } },
  ];
  if (ses.type === "practice") buttons.push({ label: "Skip to qualifying", go: () => { forget(ctx); season.skipToQualifying(); persist(); hub(season); } });
  buttons.push({ label: "Driver and team", sub: "Your name, number and helmet, the race distance, the opponents, or a move to another team", go: () => driverMenu(season) });
  if (career) buttons.push({ label: "Standings", go: () => ui.screen({ wide: true, title: "Championship", parts: [ui.standings(season.drivers(), season.teams())], buttons: [{ label: "Back", pri: true, go: () => hub(season) }], back: () => hub(season) }) },
    { label: "Calendar", go: () => ui.screen({ wide: true, title: "Calendar", parts: [`<table><tr><th>Round</th><th>Circuit</th><th>Country</th><th>Weekend</th><th>Winner</th><th class="r">You</th></tr>${season.rounds.map((r, k) => { const h = season.history.find((x) => x.round === k); return `<tr class="${k === season.round ? "me" : ""}"><td>${k + 1}</td><td>${r.name}</td><td>${r.country}</td><td>${r.sprint ? "Sprint" : "Standard"}</td><td>${h ? DRIVERS.find((d) => d.id === h.winner)?.name ?? season.name : ""}</td><td class="r">${h?.me ? (h.me.status === "fin" ? "P" + h.me.pos : "DNF") : ""}</td></tr>`; }).join("")}</table>`], buttons: [{ label: "Back", pri: true, go: () => hub(season) }], back: () => hub(season) }) });
  buttons.push({ label: "Main menu", go: mainMenu });
  ui.screen({ title: `${career ? `Round ${season.round + 1} of ${season.rounds.length} · ` : ""}${c.name}`, sub: `${c.country} · ${c.sprint ? "Sprint weekend" : "Race weekend"} · ${season.team.name}${career ? ` · P${season.position()} in the championship` : ""}`,
    parts: [ui.html(steps, "note")], buttons, back: mainMenu });
}
// ------------------------------------------------------------------------------------------ a season, back to back
/** The computer plays the whole calendar: every session of every weekend, one after another, by itself. */
function tourMenu() {
  const ui = app.ui, t = app.tour && !app.tour.finished ? app.tour : null;
  const st = (app.tourSetup = app.tourSetup ?? { length: t?.length ?? "short", practice: t?.practice ?? true, wet: t?.wet ?? "random", speed: t?.speed ?? 1, loop: t?.loop ?? true });
  app.inMenu = true;
  if (!app.S) attract();
  const parts = [
    ui.pick("Race distance", LENGTHS, st.length, (v) => (st.length = v)),
    ui.pick("Sessions", [{ id: true, name: "Every session of the weekend" }, { id: false, name: "Qualifying, sprints and races" }], st.practice, (v) => (st.practice = v)),
    ui.pick("Weather", [{ id: "random", name: "As it comes" }, { id: "dry", name: "Always dry" }], st.wet, (v) => (st.wet = v)),
    ui.pick("Speed", [{ id: 1, name: "Real time" }, { id: 2, name: "Twice as fast" }, { id: 4, name: "Four times as fast" }], st.speed, (v) => (st.speed = v)),
    ui.pick("After the last round", [{ id: true, name: "Start the next season" }, { id: false, name: "Stop" }], st.loop, (v) => (st.loop = v)),
    ui.html("Practice, qualifying, the sprint weekends with their sprint qualifying and sprint, the race and the podium: each follows the last without a key being pressed, with the championship after every round. It is saved after each session, so it can be stopped and picked up again. <kbd>+</kbd> <kbd>−</kbd> change the speed while it runs, <kbd>Enter</kbd> skips to a session's result.", "note"),
  ];
  const apply = (s) => Object.assign(s, { length: st.length, practice: st.practice, wet: st.wet, speed: st.speed, loop: st.loop });
  const buttons = [];
  if (t) buttons.push({ label: "Continue", sub: `Season ${t.year} · round ${t.round + 1} of ${t.rounds.length} · ${t.circuit.name} · ${t.session.name}${kept("tour", t) ? ` · ${kept("tour", t).label}, exactly where it stopped` : ""}`, pri: true, go: () => { apply(t); tourNext(); } });
  buttons.push({ label: t ? "Start a new season" : "Start", sub: `${calendar().length} rounds, from ${calendar()[0].name} to ${calendar()[calendar().length - 1].name}`, pri: !t, go: () => { forget("tour"); app.tour = apply(new Season({ watch: true, difficulty: "pro" })); tourNext(); } });
  buttons.push({ label: "Back", go: mainMenu });
  ui.screen({ title: "Watch a season", sub: "The whole championship, back to back", parts, buttons, back: mainMenu });
}
function tourNext() {
  const s = app.tour;
  if (!s) return mainMenu();
  if (s.finished) return tourEnd(s);
  if (!s.practice && s.session.type === "practice") s.skipToQualifying();
  const c = s.circuit, ses = s.session, o = s.next(), round = s.round;
  save(TOUR_KEY, s.toJSON());
  const lead = { onQuit: mainMenu, onDone: (res) => {
    if (res) { s.record(res); save(TOUR_KEY, s.toJSON()); }
    if (res && ses.type === "race") tourStandings(s, c, round, res); else tourNext();
  } };
  const left = kept("tour", s); // the broadcast was stopped in the middle of this session: it goes on from that instant
  if (left) return goOn(left, lead);
  run({ ...o, ctx: "tour", title: `Round ${round + 1} · ${ses.name}`, watch: true, wet: s.wet ?? "random", runs: 1, speed: s.speed ?? 1, tour: true, ...lead });
}
/** Between rounds: the championship, then on to the next circuit. */
function tourStandings(s, c, round, res) {
  const ui = app.ui, w = app.names?.(res.order[0].id), last = s.finished;
  app.inMenu = true;
  if (!app.S) attract();
  ui.screen({ wide: true, title: `After round ${round + 1} of ${s.rounds.length} · ${c.name}`, sub: `${w ? `Winner: ${w.name}` : ""}${last ? "" : ` · Next: ${s.circuit.name}, ${s.circuit.country}`}`,
    parts: [ui.standings(s.drivers(), s.teams())], back: mainMenu, auto: { secs: 16, go: tourNext },
    buttons: [{ label: last ? "The season is over" : `On to ${s.circuit.name}`, pri: true, go: tourNext }, { label: "Stop here (it is saved)", go: mainMenu }] });
}
function tourEnd(s) {
  const ui = app.ui, ds = s.drivers(), ts = s.teams();
  app.inMenu = true;
  if (!app.S) attract();
  const again = () => { forget("tour"); app.tour = s.following(); app.tour.difficulty = "pro"; tourNext(); };
  ui.screen({ wide: true, title: `Season ${s.year} · champion: ${ds[0].name}`, sub: `${ds[0].wins} win${ds[0].wins === 1 ? "" : "s"}, ${ds[0].points} points · Teams' champion: ${ts[0].name}`,
    parts: [ui.standings(ds, ts)], back: mainMenu, auto: s.loop ? { secs: 25, go: again } : null,
    buttons: [{ label: `Season ${s.year + 1}`, pri: true, go: again }, { label: "Main menu", go: mainMenu }] });
}

function showSimulated(res, ses, go) {
  app.ui.screen({ wide: true, title: `${ses.name} — result`, parts: [app.ui.results(res, app.names, { parts: KIND[res.type]?.parts })], buttons: [{ label: "Continue", pri: true, go: () => go(res) }], back: () => go(res) });
}

g.start("play");
