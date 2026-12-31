// Kimi Lab: several runs at once. A run belongs to the screen that started it; leave the screen, or set up another, and
// the run goes on here with its own thread. Open it again and the screen takes it back as if you had never left.
import { fill, h, num, toast } from "./dom.js";
const list = []; let n = 0, api = { go() {}, titles: {} }, btn, box; const cores = navigator.hardwareConcurrency || 4;
export const setRuns = (o) => { api = o; };
const live = () => list.filter((r) => r.state === "running"), share = (m) => m.type === "progress" ? (m.p ?? (m.result && m.of ? Math.min(0.99, m.result.passes / m.of) : null)) : m.type === "builds" ? m.done / m.of : m.type === "shape" && m.live ? 0.5 : null;
const over = (m) => m.type === "done" || m.type === "error" || m.type === "notes" || m.type === "run" || (m.type === "shape" && !m.live) || (m.type === "builds" && m.end) || m.type === "board";
/** Takes a running job off a screen. o: {bench, name, w (its thread), job, data (the design as it was run), seen (messages so far), p, last} */
export function leave(o) {
  const r = { id: ++n, t0: performance.now(), p0: o.p || 0, state: "running", ...o, seen: new Map(o.seen || []) }; list.unshift(r);
  r.w.onmessage = ({ data: m }) => { if (m.job !== undefined && m.job !== r.job) return; const was = r.seen.get(m.type); if (m.type === "progress" && was?.fields && !m.fields) { m.fields = was.fields; m.solid ||= was.solid; } r.seen.delete(m.type); r.seen.set(m.type, m); const p = share(m); if (p !== null) r.p = p;
    if (over(m)) { r.state = m.type === "error" ? "failed" : "done"; r.why = m.text; r.p = 1; r.took = performance.now() - r.t0; toast(m.type === "error" ? `${r.name}: ${m.text}` : `${r.name} is done.`, ["Open", () => open(r)]); } paint(); };
  r.w.onerror = () => { r.state = "failed"; r.why = "It could not be worked out here."; paint(); }; paint();
  if (live().length > cores - 1) toast(`${live().length} runs share ${cores} processor cores, so each goes slower.`); while (list.filter((x) => x.state !== "running").length > 12) { const i = list.findLastIndex((x) => x.state !== "running"); list[i].w.terminate(); list.splice(i, 1); } return r;
}
/** Gives a run back to its screen. */
export function open(r) { const i = list.indexOf(r); if (i < 0) return; list.splice(i, 1); r.w.onmessage = null; toggle(false); api.go(r.bench, { ...r.data, run: r }); paint(); }
export function stop(r) { r.w.terminate(); const i = list.indexOf(r); if (i >= 0) list.splice(i, 1); paint(); }
export const all = () => list.map((r) => ({ id: r.id, bench: r.bench, name: r.name, state: r.state, percent: Math.round((r.p || 0) * 100), ...(r.why ? { why: r.why } : {}) }));
export const find = (id) => list.find((r) => r.id === +id);
/** The button that shows what is running; one for the whole lab, moved to whichever screen is open. */
export function runsButton() { btn ||= h("button", { class: "btn small runs-btn", hidden: true, "aria-expanded": "false", onclick: () => toggle(box?.hidden ?? true) }); paint(); return btn; }
function toggle(on) { if (!box) document.body.append(box = h("aside", { class: "runs", hidden: true, "aria-label": "Runs" })); box.hidden = !on; btn?.setAttribute("aria-expanded", String(on)); paint(); }
let due = 0; function paint() { if (due) return; due = setTimeout(() => { due = 0; draw(); }, 120); }
function draw() {
  const l = live(); if (btn) { btn.hidden = !list.length; const p = l.length ? l.reduce((s, r) => s + (r.p || 0), 0) / l.length : 1; fill(btn, l.length ? `${l.length} running` : `${list.length} done`, l.length ? h("i", { style: { "--p": `${p * 100}%` } }) : null); btn.querySelector("i")?.style.setProperty("--p", `${p * 100}%`); }
  if (!box || box.hidden) return; if (!list.length) { box.hidden = true; return; }
  fill(box, h("h2", {}, "Your runs"), h("p", { class: "muted" }, "Each goes on by itself while you work on something else."), list.map((r) => { const left = r.state === "running" && r.p > r.p0 + 0.03 ? (performance.now() - r.t0) / (r.p - r.p0) * (1 - r.p) / 1000 : 0; return h("div", { class: "run" }, h("b", {}, r.name), h("small", {}, `${api.titles[r.bench] || r.bench}. ${r.state === "running" ? left ? `About ${left < 90 ? `${num(Math.max(1, left))} s` : `${num(left / 60)} min`} to go` : "Running" : r.state === "done" ? "Done" : r.why || "Failed"}`), h("div", { class: "acts" }, h("button", { class: "btn small", onclick: () => open(r) }, "Open"), h("button", { class: "link", onclick: () => stop(r) }, r.state === "running" ? "Stop" : "Remove")), r.state === "running" && h("div", { class: "track" }, h("i", { style: { width: `${(r.p || 0) * 100}%` } }))); }), h("button", { class: "link", onclick: () => toggle(false) }, "Close"));
}
