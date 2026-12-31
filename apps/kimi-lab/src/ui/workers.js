// Kimi Lab: the solvers' threads. Each is started when first needed.
import air from "worker:../sim/worker.js"; import solid from "worker:../sim/solid-worker.js"; import atoms from "worker:../sim/atoms-worker.js"; import twin from "worker:../sim/twin-worker.js"; import circuit from "worker:../sim/circuit-worker.js";
const SRC = { air, solid, atoms, twin, circuit }, urls = {}; export const spawn = (k = "air") => new Worker(urls[k] ||= URL.createObjectURL(new Blob([SRC[k]], { type: "text/javascript" })));
/** One job for the solid worker, as a promise. */
export const labWorker = (m) => new Promise((ok, no) => { const w = spawn("solid"); w.onmessage = ({ data }) => { if (data.type === "mesh") { w.terminate(); ok(data); } if (data.type === "error") { w.terminate(); no(new Error(data.text)); } }; w.onerror = (e) => { w.terminate(); no(new Error(e.message || "It could not be worked out here.")); }; w.postMessage({ job: 1, ...m }); });
