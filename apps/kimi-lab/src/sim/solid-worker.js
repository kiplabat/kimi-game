// Kimi Lab: the strength solver on its own thread.
import wasm from "../core/solid.wasm"; import { skin, Solid } from "./solid.js"; import { hollow, join } from "./models.js"; import { findParts } from "./split.js";
let mod, job = 0, stop = false; const rest = () => new Promise((r) => setTimeout(r, 0)), say = (m, t) => postMessage({ job, ...m }, t || []);
async function strength(m) { const t0 = performance.now(), s = new Solid(mod).setup(m.parts, m.set); say({ type: "progress", p: 0.05, text: "Solving" }); let r = 1, k = 0, best = 1; while (r > 2e-4 && k < 700) { r = s.step(6, 2e-4); k += 6; best = Math.min(best, r); say({ type: "progress", p: Math.min(0.95, 0.05 + 0.9 * Math.log10(Math.max(1, 1 / best)) / 3.7), text: "Solving" }); await rest(); if (stop) return; } const R = s.result(); say({ type: "done", result: { ...R, ms: performance.now() - t0, rough: r > 2e-3 }, full: s.full }, [R.vm.buffer, R.u.buffer]); s.keep = m; return s; }
let last = null;
onmessage = async ({ data: m }) => {
  if (m.cmd === "stop") { stop = true; return; } stop = false; job = m.job; mod ||= new WebAssembly.Module(wasm);
  try {
    if (m.cmd === "run") last = await strength(m);
    else if (m.cmd === "notes") { if (!last) throw new Error("Run the test first"); say({ type: "progress", p: 0.3, text: "Finding its notes" }); await rest(); const n = last.notes(m.count || 4); say({ type: "notes", notes: n }, n.map((x) => x.shape.buffer)); }
    else if (m.cmd === "lighten") { const s = new Solid(mod).setup(m.parts, m.set); let r; for (r of s.lighten(m.keep, m.rounds || 26)) { say({ type: "progress", p: r.round / r.of, text: `Round ${r.round}: taking away what does little` }); if (r.round % 5 === 0 || r.round < 3) say({ type: "shape", mesh: skin(r.dens, s.n, s.h, s.o, 0.5, 1), live: true }); await rest(); if (stop) return; } const mesh = skin(r.dens, s.n, s.h, s.o, 0.5, 2); if (mesh.idx.length < 30) throw new Error("Too little is left to carry the load. Keep more of it."); say({ type: "shape", mesh, live: false, stiff: r.stiff }); last = null; }
    else if (m.cmd === "join") say({ type: "mesh", mesh: join(m.parts, m.cells || 170), what: m.cmd }); else if (m.cmd === "find") say({ type: "mesh", meshes: findParts(m.mesh, { by: m.by, fine: m.fine, cells: 110 }), what: m.cmd }); else if (m.cmd === "hollow") say({ type: "mesh", mesh: hollow(m.mesh, m.wall, m.open, 170), what: m.cmd });
  } catch (e) { say({ type: "error", text: /memory|Memory|allocation/.test(e.message) ? "This computer does not have enough free memory for this quality. Choose a quicker one." : e.message }); }
};
