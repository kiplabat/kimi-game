// The voices' worker: runs the speech model (a Piper voice, ONNX) with onnxruntime-web, away from the page's
// own thread. Built on its own to dist/voice/voice-worker.js; src/voice.ts starts it and feeds it.
import * as ort from "onnxruntime-web/wasm";

let session = null, many = false;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === "load") {
      ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = m.wasm;
      session = await ort.InferenceSession.create(new Uint8Array(m.model), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
      many = session.inputNames.includes("sid");
      self.postMessage({ type: "ready" });
    } else if (m.type === "say") {
      const n = m.ids.length, big = (a) => BigInt64Array.from(a, (x) => BigInt(x));
      const feeds = { input: new ort.Tensor("int64", big(m.ids), [1, n]), input_lengths: new ort.Tensor("int64", big([n]), [1]), scales: new ort.Tensor("float32", Float32Array.from(m.scales), [3]) };
      if (many) feeds.sid = new ort.Tensor("int64", big([m.sid ?? 0]), [1]);
      const out = await session.run(feeds), pcm = new Float32Array(out[session.outputNames[0]].data);
      self.postMessage({ type: "pcm", id: m.id, pcm }, [pcm.buffer]);
    }
  } catch (err) { self.postMessage({ type: "error", id: m.id, error: String((err && err.message) || err) }); }
};
