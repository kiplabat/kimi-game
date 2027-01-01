// Kimi Lab: the strip on top of every nuclear bench: where you are between the fuel and the fish, and a way to carry one
// plant along. What was last set on each bench stays as long as the page is open.
import { h } from "./dom.js"; import { PATH } from "../sim/benches-nuclear.js"; import { BENCHES } from "../sim/benches.js";
const last = {};
export const remember = (id, name, p) => { last[id] = { name, data: { ...p } }; };
export const onPath = (id) => BENCHES[id]?.field === "nuclear";
/** here: {id, name, p, r}; go(id, start). A direct link carries this design's numbers over what was set there before. */
export function pathStrip(here, go) {
  const B = BENCHES[here.id]; return h("nav", { class: "path", "aria-label": "From the fuel to the living world" }, h("ol", {}, PATH.map(([id, t]) => h("li", {}, h("button", { "aria-current": id === here.id ? "step" : null, class: last[id] ? "been" : "", onclick: () => { if (id === here.id) return; const s = here.now(); remember(here.id, s.name, s.p); const l = B.links.find((x) => x.to === id), was = last[id] || { name: BENCHES[id].presets[0].name, data: BENCHES[id].base }; let d = {}; try { d = l && s.r ? l.make(s.p, s.r) : {}; } catch { d = {}; } go(id, { name: id === "plant" ? undefined : l && here.id !== "plant" ? s.name : was.name, data: { ...BENCHES[id].base, ...was.data, ...d } }); } }, t)))));
}
