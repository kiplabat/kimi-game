// Kimi Lab: what an experienced eye would ask about a circuit, from its wiring alone.
import { nets, PARTS } from "./circuit.js";
export function worries(d) {
  let n; try { n = nets(d); } catch { return []; } const out = [], at = Array.from({ length: n.n + 1 }, () => []), name = (c) => c.name || c.id; d.parts.forEach((c, i) => c.k !== "gnd" && n.pins[i].forEach((k, j) => at[k]?.push([c, j])));
  d.parts.forEach((c, i) => { if (c.k !== "ind") return; for (const k of n.pins[i]) { if (!k) continue; const others = at[k].filter(([q]) => q !== c); if (others.length === 1 && ["diode", "schottky", "sw", "nmos", "pmos", "npn", "pnp"].includes(others[0][0].k)) out.push(`The coil ${name(c)} has only ${name(others[0][0])} at one end. When that stops conducting, the coil's current has nowhere to go. A step-down converter needs a diode from ground to that point.`); } });
  d.parts.forEach((c, i) => { if (c.k !== "led") return; const both = n.pins[i].map((k) => at[k].filter(([q]) => q !== c)); if (both.every((l) => l.every(([q]) => !["res", "isrc", "pot", "shift8", "count10", "reg", "opamp"].includes(q.k) && !PARTS[q.k].logic))) out.push(`${name(c)} has no resistor beside it. Its current is then set by luck.`); });
  d.parts.forEach((c, i) => { if (["nmos", "pmos", "igbt"].includes(c.k) && n.pins[i][0] && at[n.pins[i][0]].length < 2) out.push(`The gate of ${name(c)} is joined to nothing, so nobody knows whether it is on.`); });
  return out;
}
