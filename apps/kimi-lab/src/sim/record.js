// Kimi Lab: one plant, one record (0.6.0). Every nuclear bench used to hold numbers of its own and guess the others from
// the last link that was followed, which once sent 4,000 MW of a 1,000 MW core to the turbine. Now the heat of the plant is
// written down once, and each bench works out what reaches it from the benches before it. Nothing here draws.
import { BENCHES, clean, params } from "./benches.js"; import { NUCLEAR } from "./benches-nuclear.js";
/** What feeds what, and, for the benches that set it, the heat of the whole plant in MW. */
export const FROM = { steamgen: "core", steam: "steamgen", plant: "steam", inventory: "core", pool: "inventory", contain: "plant", people: "contain", water: "people", wildlife: "water" };
const HEAT = { core: (p) => p.mw, steamgen: (p) => p.duty * p.loops, steam: (p) => p.heat, plant: (p) => p.mw, inventory: (p) => p.mw };
// a heat changed on a later bench is the heat of the whole plant: it goes back to the core
const own = (id, d, mine, loops) => { const o = { ...d }; if (id === "plant") delete o.scene; if (id === "steamgen" && loops) { const all = o.duty * o.loops; o.loops = loops; o.duty = all / loops; o.flow = o.flow * d.loops / loops; o.count = mine.count; } return o; };
const range = (id, k) => { const q = params(id).find((x) => x.key === k); return [q.min, q.max]; }, hold = (v, [a, b]) => Math.min(b, Math.max(a, v));
export class PlantRecord {
  constructor() { this.sets = {}; this.names = {}; this.mw = null; this.asked = null; }
  get begun() { return Object.keys(this.sets).length > 0; }
  /** What was set on a bench. Its heat, when it has one, becomes the plant's. */
  put(id, p, name) { if (!NUCLEAR[id]) return; this.sets[id] = { ...p }; if (name) this.names[id] = name; if (HEAT[id]) { this.asked = HEAT[id](p); this.mw = hold(this.asked, range("core", "mw")); } this.kept = {}; }
  /** How many steam generators can carry this reactor's heat and water, and how many are used. What was chosen is kept (asked),
   *  and used again as soon as it fits; until then the nearest number that fits takes its place, and notes() says so. */
  loops() {
    const asked = this.sets.steamgen?.loops; if (!asked || this.mw === null) return null; const c = this.inputs("core"), f = this.solve("core").flow / 1000, wet = c.coolant !== "gas" && c.coolant !== "boil", D = range("steamgen", "duty"), F = range("steamgen", "flow"), N = range("steamgen", "loops"), t = 1e-9;
    const least = hold(Math.ceil(Math.max(c.mw / D[1], wet ? f / F[1] : 0) - t), N), most = hold(Math.floor(Math.min(c.mw / D[0], wet ? f / F[0] : Infinity) + t), N), k = wet ? f / c.mw : 0, C = range("core", "mw");
    return { asked, used: hold(asked, [least, Math.max(least, most)]), least, most, mw: [hold(Math.ceil(asked * Math.max(D[0], k ? F[0] / k : 0)), C), hold(Math.floor(asked * Math.min(D[1], k ? F[1] / k : Infinity)), C)] };
  }
  /** What was asked for and could not be had, with the ways out. Empty when the plant is exactly what was asked for. */
  notes() {
    const out = [], [a, b] = range("core", "mw"), l = this.loops(), n = (x) => `${x} steam generator${x === 1 ? "" : "s"}`; if (this.asked !== null && Math.abs(this.asked - this.mw) > 1e-9 * this.mw) out.push({ what: "heat", asked: this.asked, used: this.mw, text: `You asked for ${Math.round(this.asked).toLocaleString("en")} MW of heat. The core here goes from ${a} to ${b.toLocaleString("en")} MW, so the plant runs at ${this.mw.toLocaleString("en")} MW.`, options: [] });
    if (l && l.used !== l.asked) { const mw = Math.round(hold(this.mw, l.mw)); out.push({ what: "loops", asked: l.asked, used: l.used, fits: { loops: [l.least, l.most], mw: l.mw }, text: `${n(l.asked)} cannot carry ${Math.round(this.mw).toLocaleString("en")} MW: each one takes only so much heat and water. This sheet uses ${l.used}, and your ${l.asked} ${l.asked === 1 ? "is" : "are"} kept for when ${l.asked === 1 ? "it fits" : "they fit"} again.`, options: [{ label: `Use ${n(l.used)}`, id: "steamgen", set: { loops: l.used } }, { label: `Keep ${l.asked}, and run the reactor at ${mw.toLocaleString("en")} MW`, id: "core", set: { mw } }] }); }
    return out;
  }
  /** Takes one of the ways out of a note. */
  take(o) { const mw = this.mw; if (o.id === "core") this.put("core", { ...this.inputs("core"), ...o.set }); else { this.sets.steamgen = { ...this.sets.steamgen, ...o.set }; this.mw = this.asked = mw; this.kept = {}; } }
  /** The inputs of a bench: its own choices, and over them everything that comes from the benches before it. */
  inputs(id) {
    const B = BENCHES[id], mine = this.sets[id], from = FROM[id]; let d = {};
    if (id === "core" && this.mw) d = { mw: this.mw };
    else if (from && this.reaches(from)) { const q = this.inputs(from), l = BENCHES[from].links.find((x) => x.to === id); if (l) try { d = own(id, l.make(q, this.solve(from)), mine, id === "steamgen" ? this.loops()?.used : 0); } catch { d = {}; } }
    const p = clean(id, { ...B.base, ...mine, ...d });
    // the turbine's heaters warm the feedwater with steam that has already worked, so it stays below the boiling point
    if (id === "steamgen" && this.mw !== null) { const ts = BENCHES.steamgen.solve(p).ts, most = Math.floor(33 + 0.88 * (ts - 33)); if (p.feed > most) p.feed = Math.max(40, most); }
    return p;
  }
  reaches(id) { return this.mw !== null && ["core", "steamgen", "steam", "plant", "inventory"].includes(id) || !!this.sets[id] || !!(FROM[id] && this.reaches(FROM[id])); }
  solve(id) { const p = this.inputs(id), k = JSON.stringify(p), was = (this.kept ||= {})[id]; if (was?.k === k) return was.r; const r = BENCHES[id].solve(p); this.kept[id] = { k, r }; return r; }
  /** The heat and the flows, as they leave one part and as they arrive at the next. */
  balance() {
    const c = this.inputs("core"), g = this.inputs("steamgen"), t = this.inputs("steam"), n = this.inputs("plant"), i = this.inputs("inventory"), C = this.solve("core"), G = this.solve("steamgen"), T = this.solve("steam"), rows = [];
    const row = (what, unit, left, came, a, b, within, why) => rows.push({ what, unit, left, came, a, b, off: (b - a) / (Math.abs(a) || 1), within, ok: Math.abs(b - a) <= within * (Math.abs(a) || 1), why });
    row("Heat", "MW", "Reactor core", "Steam generators", c.mw, g.duty * g.loops, 1e-6); row("Heat", "MW", "Steam generators", "Turbine", g.duty * g.loops, t.heat, 1e-3); row("Heat", "MW", "Turbine", "Electricity, condenser and losses", t.heat, T.mwe + T.cooled + T.lost, 1e-6, "Added up stream by stream: the steam and the drains that reach the condenser, and what bearings, generator and pumps lose."); row("Heat", "MW", "Reactor core", "Control room", c.mw, n.mw, 1e-3);
    if (c.coolant !== "gas" && c.coolant !== "boil") row("Reactor water", "kg/s", "Reactor core", "Steam generators", C.flow, g.flow * g.loops * 1000, 0.01);
    if (Number.isFinite(G.ps)) row("Steam", "kg/s", "Steam generators", "Turbine", G.steam * g.loops, T.flow, 0.01, "Each bench works its steam out for itself, from its own feedwater and pressure. They agree within one per cent.");
    row("Fuel", "t", "Reactor core", "What is inside", C.U, i.tonnes, Math.max(0.02, 0.5 / C.U), "Rounded to whole tonnes.");
    return { rows, ok: rows.every((r) => r.ok), worst: rows.reduce((m, r) => Math.max(m, r.what === "Heat" ? Math.abs(r.off) : 0), 0), core: C, gen: G, turb: T, p: { core: c, steamgen: g, steam: t, plant: n } };
  }
}
/** Random numbers that can be repeated, spread like a bell. */
export function bell(seed) { let a = (seed * 2654435761) >>> 0 || 1; const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); }
/** What is not known exactly about a plant, one standard deviation each. The same draw goes through the whole chain. */
export const UNSURE = [["mw", "Heat of the core, as plants measure it", 0.005, "share"], ["hot", "Water leaving the core", 1, "°C"], ["dirt", "Deposits on the tubes", 1, "steps"], ["blades", "Blade quality", 0.7, "%"], ["sea", "Cooling water", 0.7, "°C"], ["pinch", "Condenser", 0.7, "°C"]];
/** The chain from core to grid, many times over, each time with other small errors. */
export function spread(rec, { runs = 160, seed = 1 } = {}) {
  const c = rec.inputs("core"), g0 = rec.inputs("steamgen"), t0 = rec.inputs("steam"), z = bell(seed), keys = ["mwe", "eta", "ps", "reject"], out = Object.fromEntries(keys.map((k) => [k, []])), draws = []; void c;
  const one = (d) => { const k = 1 + d.mw, g = { ...g0, duty: g0.duty * k, hot: g0.hot + d.hot, dirt: Math.max(0, g0.dirt + d.dirt) }, G = BENCHES.steamgen.solve(g), l = BENCHES.steamgen.links.find((x) => x.to === "steam").make(g, G), T = BENCHES.steam.solve({ ...t0, ...l, bar: Math.max(3, G.ps || t0.bar), blades: Math.min(95, t0.blades + d.blades), sea: Math.max(0, t0.sea + d.sea), pinch: Math.max(1, t0.pinch + d.pinch) }); return { mwe: T.mwe, eta: T.eta, ps: G.ps, reject: T.reject }; };
  for (let i = 0; i < runs; i++) { const d = Object.fromEntries(UNSURE.map(([k, , s]) => [k, z() * s])), r = one(d); if (keys.every((k) => Number.isFinite(r[k]))) { draws.push(d); keys.forEach((k) => out[k].push(r[k])); } }
  const q = (l, f) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))]; }, band = Object.fromEntries(keys.map((k) => [k, [q(out[k], 0.025), q(out[k], 0.5), q(out[k], 0.975)]]));
  // what each unknown alone does to the electricity: the one worth measuring better
  const mid = one(Object.fromEntries(UNSURE.map(([k]) => [k, 0]))).mwe, by = UNSURE.map(([k, label, s]) => ({ k, label, mw: Math.abs(one(Object.fromEntries(UNSURE.map(([q_]) => [q_, q_ === k ? s : 0]))).mwe - mid) * 1.96 })).sort((a, b) => b.mw - a.mw);
  return { band, by, runs: draws.length, all: out };
}
