// Kimi Lab: the strip on top of every nuclear bench: where you are between the fuel and the fish. All the benches share one
// plant (sim/record.js): what is set on one is what the next one gets, in whatever order they are opened.
import { h } from "./dom.js"; import { PATH } from "../sim/benches-nuclear.js"; import { BENCHES } from "../sim/benches.js"; import { FROM, PlantRecord } from "../sim/record.js";
export const plant = new PlantRecord();
export const remember = (id, name, p) => plant.put(id, p, name);
export const onPath = (id) => BENCHES[id]?.field === "nuclear";
const before = (id, a) => { for (let x = FROM[id]; x; x = FROM[x]) if (x === a) return true; return false; };
/** The inputs bench `to` opens with when one comes from `here`. Beside the main chain, a direct link adds its numbers. */
export function carried(here, to, r) { const p = plant.inputs(to), l = BENCHES[here]?.links.find((x) => x.to === to); if (!l || !r) return p; let d = {}; try { d = l.make(plant.sets[here] || plant.inputs(here), r); } catch { d = {}; } return before(to, here) && to !== "people" && to !== "contain" && to !== "pool" ? { ...p, ...(d.scene ? { scene: d.scene } : {}) } : { ...p, ...d }; }
/** here: {id, now()}; go(id, start). */
export function pathStrip(here, go) {
  const stop = (id, t, on) => h("li", {}, h("button", { "aria-current": id === here.id ? "step" : null, class: plant.sets[id] ? "been" : "", onclick: () => { if (id === here.id) return; const s = here.now?.(); if (s) remember(here.id, s.name, s.p); on(s); } }, t));
  return h("nav", { class: "path", "aria-label": "From the fuel to the living world" }, h("ol", {}, stop("whole", "Whole plant", () => go("whole")), PATH.map(([id, t]) => stop(id, t, (s) => { const direct = BENCHES[here.id]?.links.some((x) => x.to === id); go(id, { name: id === "plant" ? undefined : plant.names[id] || (direct && s?.name) || BENCHES[id].presets[0].name, data: carried(here.id, id, s?.r) }); }))));
}
