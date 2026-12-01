// Copies the built game (one self-contained HTML file: three.js, kimi/game and the game inlined)
// into app/, which is what the desktop app loads. Run `npm run build` at the repository root first.
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "..", "..", "..", "dist", "play", "apex-gp.html");
if (!fs.existsSync(src)) {
  console.error("Build the game first: npm ci && npm run build (at the repository root)");
  process.exit(1);
}
fs.mkdirSync(path.join(__dirname, "app"), { recursive: true });
// the shell shared by every game's desktop app
for (const f of ["shell.cjs", "preload.cjs", "blackbox.cjs"]) fs.copyFileSync(path.join(__dirname, "..", "..", "..", "desktop", f), path.join(__dirname, f));
fs.copyFileSync(src, path.join(__dirname, "app", "index.html"));
console.log("app/index.html", (fs.statSync(src).size / 1024).toFixed(0), "KB");
// the voice pack (the speech model and what runs it), when it has been built and fetched: npm run build, then
// node tools/voice/fetch.mjs. Without it the game shows its lines as captions.
const voice = path.join(__dirname, "..", "..", "..", "dist", "voice"), need = ["voice.json", "voice.onnx", "ort.wasm", "voice-worker.js", "NOTICE.txt"];
fs.rmSync(path.join(__dirname, "voice"), { recursive: true, force: true });
if (true && need.every((f) => fs.existsSync(path.join(voice, f)))) {
  fs.mkdirSync(path.join(__dirname, "voice"), { recursive: true });
  for (const f of need) fs.copyFileSync(path.join(voice, f), path.join(__dirname, "voice", f));
  console.log("voice/", (need.reduce((a, f) => a + fs.statSync(path.join(voice, f)).size, 0) / 1048576).toFixed(0), "MB");
} else if (true) { fs.mkdirSync(path.join(__dirname, "voice"), { recursive: true }); console.log("no voice pack in dist/voice: this build shows captions only (node tools/voice/fetch.mjs)"); }
