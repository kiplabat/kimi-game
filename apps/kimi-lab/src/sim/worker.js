// Kimi Lab: the wind tunnel on its own thread, so the window never waits for it.
import wasm from "../core/lbm.wasm"; import { Tunnel } from "./tunnel.js";
let mod, t = null, job = 0, live = false, paused = false, passes = 3.2, last = 0, lastField = 0, spent = 0;
const chan = new MessageChannel(); chan.port1.onmessage = () => tick();
const again = () => chan.port2.postMessage(0);
function send(done) {
  const r = t.result(), g = t.g, msg = { type: done ? "done" : "progress", job, result: r, grid: { n: g.n, h: g.h, o: g.o, half: g.half, box: g.box, zoom: g.zoom }, of: passes, rate: g.n[0] * g.n[1] * g.n[2] * t.steps / Math.max(spent, 1) / 1000, hist: t.hist.slice(-1)[0] }, now = performance.now();
  if (done || live || now - lastField > 5000) { lastField = now; msg.fields = t.fields(live); if (live || !t.sent) { msg.solid = Uint8Array.from(solidOf(t)); t.sent = true; } }
  postMessage(msg, msg.fields ? [msg.fields.buffer] : []);
}
function solidOf(t) { const [nx, ny, nz] = t.g.n, out = new Uint8Array(nx * ny * nz); let o = 0; for (let x = 1; x <= nx; x++) for (let y = 1; y <= ny; y++) for (let z = 1; z <= nz; z++) out[o++] = t.solid[x * t.SX + y * t.SY + z]; return out; }
function tick() {
  if (!t || paused) return;
  try {
    const t0 = performance.now(), cells = t.g.n[0] * t.g.n[1] * t.g.n[2], n = Math.max(2, Math.min(200, Math.round(1.2e6 / cells) || 2)); do t.run(n); while (performance.now() - t0 < (live ? 34 : 90)); const now = performance.now(); spent += now - t0;
    const p = t.steps / t.g.passes, r = p > 2.3 && !live ? t.result() : null;
    if (!live && (p >= passes || (r && r.wobble !== null && r.wobble < 0.006 * Math.abs(r.drag)))) { send(true); t = null; return; }
    if (now - last > (live ? 40 : 350)) { last = now; send(false); }
    if (live) setTimeout(tick, 12); else again();
  } catch (e) { postMessage({ type: "error", job, text: e.message }); t = null; }
}
onmessage = ({ data: m }) => {
  if (m.cmd === "start") { try { mod ||= new WebAssembly.Module(wasm); job = m.job; live = !!m.set.slice; paused = false; passes = m.passes || (m.set.zoom ? 3.6 : 3.2); spent = 0; last = lastField = 0; t = null; t = new Tunnel(mod).setup(m.parts, m.set); send(false); again(); } catch (e) { postMessage({ type: "error", job: m.job, text: /memory|Memory/.test(e.message) ? "This computer does not have enough free memory for this quality. Choose a quicker one." : e.message }); } }
  else if (m.cmd === "pause") paused = true; else if (m.cmd === "resume") { if (paused) { paused = false; again(); } } else if (m.cmd === "stop") { if (t && !live && t.Fn) send(true); t = null; }
};
