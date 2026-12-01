// Where on the lap a car is, in the words people use for it: the circuit's own turn numbers and corner names
// (data/corners.js, placed on the track model by tools/corners.mjs).
import { CORNERS } from "../data/corners.js";

// names that are things rather than proper names take "the"
const THE = new Set(["Hairpin", "Chicane", "Tunnel", "Final Chicane", "Bus Stop", "Swimming Pool", "Stadium", "Castle", "First Curve", "S Curves", "Senna S", "Nouvelle Chicane", "Grand Hotel Hairpin"]);
const turns = (nums) => { const [a, b] = nums.split("-"); return b ? `turns ${a} and ${b}` : `turn ${a}`; };

/** The corners of a track, in lap order: { s, dir: "L"|"R", nums, name, label (for the screen), say (for a sentence) }. */
export function cornersOf(T) {
  if (!T.corners) {
    T.corners = (CORNERS[T.id ?? T.c?.id] ?? []).map(([pm, dir, nums, name]) => ({
      s: (pm / 1000) * T.L, dir, nums, name,
      label: (name ? name + " · " : "") + (nums.includes("-") ? "Turns " + nums.replace("-", "–") : "Turn " + nums),
      say: name ? (THE.has(name) ? "the " + name : name) : turns(nums),
    }));
  }
  return T.corners;
}
/** The corner a car at s is in or coming to: { c, ahead (metres to it; negative when just past) }, or null on a straight. */
export function cornerNear(T, s, before = 160, after = 45) {
  let best = null;
  for (const c of cornersOf(T)) { const g = T.gap(s, c.s); if (g > -after && g < before && (!best || Math.abs(g) < Math.abs(best.ahead))) best = { c, ahead: g }; }
  return best;
}
/** "at Tabac", "into turn 4", "on the run to the Hairpin", "on the straight": for a sentence. */
export function where(T, s) {
  const n = cornerNear(T, s, 260, 50);
  if (n) return n.ahead < 70 ? "at " + n.c.say : "into " + n.c.say;
  let next = null; for (const c of cornersOf(T)) { const g = T.gap(s, c.s); const a = g < 0 ? g + T.L : g; if (!next || a < next.a) next = { c, a }; }
  return next && next.a < 520 ? "on the run to " + next.c.say : next && T.inPitSpan?.(s, 0) ? "on the pit straight" : "on the straight";
}
/** The first corner after the start line. */
export function firstCorner(T) { return cornersOf(T)[0] ?? null; }
