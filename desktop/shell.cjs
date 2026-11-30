// The desktop shell shared by the games in this repository: a window around one self-contained HTML file.
// The game cannot reach the internet, except for:
//   - the adverts manifest (a JSON file and pictures the operator publishes; nothing is sent);
//   - a live stream the player starts (ffmpeg sends it over RTMP, or the page sends it to a WHIP address).
// prepare.cjs copies this file and preload.cjs next to each game's main.cjs.
const { app, BrowserWindow, Menu, session, ipcMain, safeStorage, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawn, spawnSync } = require("child_process");

const ADS = ["https://raw.githubusercontent.com/kiplabat/kimi-game/"];

// games want the graphics card even on machines Chromium is cautious about, and full speed when unfocused
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
// a live stream is encoded in software on Linux: a hardware video encoder that misbehaves can hang the graphics
// driver, and with it the whole desktop (the blocklist that would keep such an encoder off is ignored above)
if (process.platform === "linux") app.commandLine.appendSwitch("disable-accelerated-video-encode");
// Stream keys on Linux: kept in a file only the player can read, as streaming programs usually do, and not in the
// desktop's keyring. Asking the keyring is a call that holds this whole process until it answers; when the keyring
// is locked, or puts up a prompt behind a full-screen game, the window stops answering and the desktop offers to
// force it closed. KIMI_KEYCHAIN=1 uses the keyring all the same.
const PLAIN_KEYS = process.platform === "linux" && !process.env.KIMI_KEYCHAIN;
if (PLAIN_KEYS) app.commandLine.appendSwitch("password-store", "basic");

/** Where ffmpeg is: KIMI_FFMPEG, beside the app, or on the PATH. */
let ffmpegPath;
function findFfmpeg() {
  if (ffmpegPath !== undefined) return ffmpegPath;
  const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const tries = [process.env.KIMI_FFMPEG, path.join(process.resourcesPath ?? __dirname, exe), path.join(path.dirname(process.execPath), exe), exe].filter(Boolean);
  for (const t of tries) { try { const r = spawnSync(t, ["-version"], { timeout: 4000, windowsHide: true }); if (r.status === 0) return (ffmpegPath = t); } catch {} }
  return (ffmpegPath = null);
}
let encoders;
function h264Encoder(ff) {
  if (encoders === undefined) { try { encoders = String(spawnSync(ff, ["-hide_banner", "-encoders"], { timeout: 5000, windowsHide: true }).stdout); } catch { encoders = ""; } }
  return ["libx264", "libopenh264", "h264_nvenc", "h264_qsv", "h264_amf", "h264_vaapi"].find((e) => encoders.includes(" " + e + " ")) ?? null;
}
/** ffmpeg's last words, in plain language. */
function explain(text) {
  if (/Connection refused|timed out|Network is unreachable|Failed to resolve|Name or service not known|Cannot open connection|No route/i.test(text)) return "The service could not be reached. Check the address and the internet connection.";
  if (/Unauthorized|\b40[13]\b|Invalid stream key|NetStream\.Publish\.(BadName|Denied)|Authentication/i.test(text)) return "The service refused the stream key.";
  if (/Broken pipe|Connection reset|End of file|Error writing trailer|I\/O error/i.test(text)) return "The service closed the connection (it does that for a wrong stream key or address, or a stream it does not accept).";
  if (/Unknown encoder|Encoder .* not found/i.test(text)) return "This ffmpeg cannot encode for the service (no H.264 or AAC encoder).";
  if (/Protocol not found|tls|ssl/i.test(text) && /rtmps/i.test(text)) return "This ffmpeg cannot make secure (rtmps) connections.";
  const last = text.trim().split(/\r?\n/).filter(Boolean).pop();
  return last ? "ffmpeg: " + last.slice(0, 160) : "";
}

exports.run = function run({ title, file = path.join(__dirname, "app", "index.html"), search = () => ({}) }) {
  let win = null;
  const outs = new Map(), done = new Map(); // destinations being sent to, and those that have ended
  const allowed = new Set();
  const keyFile = () => path.join(app.getPath("userData"), "stream-keys.json");
  const readKeys = () => { try { return JSON.parse(fs.readFileSync(keyFile(), "utf8")); } catch { return {}; } };

  // ---- the stream log: everything needed to see why a stream failed, written as it happens so that it
  // survives a crash or a forced restart. Stream keys never go into it.
  const logFile = () => path.join(app.getPath("userData"), "logs", "stream.log");
  let secrets = [], beat = 0, guard = null, mem0 = 0;
  const mask = (text) => { let t = String(text); for (const k of secrets) if (k) t = t.split(k).join(k.slice(0, 4) + "…"); return t; };
  function logLine(text) {
    try {
      const f = logFile(); fs.mkdirSync(path.dirname(f), { recursive: true });
      try { if (fs.statSync(f).size > 600000) fs.renameSync(f, f + ".1"); } catch {}
      fs.appendFileSync(f, mask(text).replace(/\r?\n$/, "") + "\n");
    } catch {}
  }
  const stamp = () => new Date().toISOString().slice(11, 19);
  const appMem = () => { try { return Math.round(app.getAppMetrics().reduce((a, m) => a + (m.memory?.workingSetSize ?? 0), 0) / 1024); } catch { return 0; } };

  function create() {
    win = new BrowserWindow({
      width: 1600, height: 900, minWidth: 960, minHeight: 540,
      backgroundColor: "#000000", title, show: false, autoHideMenuBar: true,
      icon: path.join(process.resourcesPath ?? __dirname, "icon.png"),
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false, preload: path.join(__dirname, "preload.cjs") },
    });
    Menu.setApplicationMenu(null);
    win.once("ready-to-show", () => win.show());
    win.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      if (input.key === "F11" || (input.alt && input.key === "Enter")) { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.on("closed", () => { stop(); win = null; });
    // a window that stops answering, or loses its page or the graphics process, must not go on feeding a stream
    win.on("unresponsive", () => { logLine(`${stamp()} shell: the window stopped answering`); if (outs.size) stop("the game's window stopped answering"); });
    win.on("responsive", () => logLine(`${stamp()} shell: the window answers again`));
    win.webContents.on("render-process-gone", (_e, d) => { logLine(`${stamp()} shell: the game's page stopped (${d.reason}, exit ${d.exitCode})`); stop("the game's page stopped: " + d.reason); });
    win.loadFile(file, search(process.argv));
  }
  // One ffmpeg per destination: each gets the same encoded stream on its standard input, so a service that
  // refuses or drops out ends alone and the others carry on.
  function stop(why = "") {
    if (outs.size) logLine(`${stamp()} shell: stream stopped${why ? " (" + why + ")" : ""}`);
    clearInterval(guard); guard = null;
    for (const o of outs.values()) { const p = o.proc; o.proc = null; if (!p) continue; try { p.stdin.end(); } catch {} setTimeout(() => { try { p.kill(); } catch {} }, why ? 300 : 2500); }
    outs.clear();
    if (why) win?.webContents.send("stream:status", { ...snapshot(), stopped: why });
  }
  function snapshot() {
    const outputs = {}; let sent = 0, live = false, error = "";
    for (const [id, o] of [...outs, ...done]) { outputs[id] = { live: !!o.proc, ended: !o.proc, error: o.error, sent: o.sent, detail: mask((o.tail ?? "").trim().split(/\r?\n/).slice(-3).join(" | ")).slice(0, 400) }; sent = Math.max(sent, o.sent); live = live || !!o.proc; error = error || o.error; }
    return { live, ended: !live && (outs.size > 0 || done.size > 0), error: live ? "" : error, sent, outputs };
  }
  function finish(id, o, error) {
    if (outs.get(id) !== o) return; // stopped on purpose
    o.proc = null; o.error = error; outs.delete(id); done.set(id, o);
    logLine(`${stamp()} [${id}] ended: ${error || "closed normally"} · sent ${o.sent} bytes`);
    if (!outs.size) { clearInterval(guard); guard = null; }
    win?.webContents.send("stream:status", snapshot());
  }
  function videoArgs(ff, o, fps) {
    const kbps = Math.max(500, Math.min(51000, o.kbps | 0 || 3000));
    if (o.copy && !o.scaleH) return ["-c:v", "copy"];
    const enc = h264Encoder(ff);
    if (!enc) return null;
    const tune = enc === "libx264" ? ["-preset", "veryfast", "-tune", "zerolatency", "-profile:v", "high"] : enc === "h264_nvenc" ? ["-preset", "p4", "-rc", "cbr"] : [];
    const scale = o.scaleH ? ["-vf", `scale=-2:'min(${o.scaleH | 0},ih)':flags=bicubic`] : [];
    return [...scale, "-c:v", enc, "-pix_fmt", "yuv420p", "-b:v", kbps + "k", "-maxrate", kbps + "k", "-bufsize", kbps * 2 + "k", "-g", String(fps * 2), ...tune];
  }

  ipcMain.handle("stream:probe", () => findFfmpeg());
  ipcMain.handle("stream:state", () => snapshot());
  ipcMain.handle("stream:start", (_e, o) => {
    const ff = findFfmpeg();
    if (!ff) return { error: "ffmpeg was not found on this computer." };
    const list = Array.isArray(o?.outputs) ? o.outputs : [{ id: "main", url: o?.url, copy: o?.copy, kbps: o?.kbps }];
    if (!list.length || list.length > 8) return { error: "Choose between one and eight destinations." };
    for (const x of list) if (typeof x?.url !== "string" || !/^rtmps?:\/\/[^\s]+$/.test(x.url)) return { error: "The address should start with rtmp:// or rtmps://" };
    stop(); done.clear();
    const fps = Math.max(15, Math.min(60, o.fps | 0 || 30)), errors = {};
    secrets = list.map((x) => x.url.replace(/\/+$/, "").split("/").pop()).filter((k) => k && k.length >= 8);
    logLine(`\n${new Date().toISOString()} ==== ${title} ${app.getVersion()} · Electron ${process.versions.electron} (Chrome ${process.versions.chrome}) · ${process.platform} ${os.release()} · ${os.cpus().length} × ${os.cpus()[0]?.model ?? "cpu"} · ${Math.round(os.totalmem() / 1048576)} MB (${Math.round(os.freemem() / 1048576)} free) · session ${process.env.XDG_SESSION_TYPE ?? "-"}`);
    try { logLine(`${stamp()} shell: ${ff} · ${String(spawnSync(ff, ["-hide_banner", "-version"], { timeout: 4000, windowsHide: true }).stdout).split(/\r?\n/)[0]} · gpu ${JSON.stringify(app.getGPUFeatureStatus())}`); } catch {}
    for (const x of list) {
      const id = String(x.id ?? "main").slice(0, 40), video = videoArgs(ff, x, fps);
      if (!video) { errors[id] = "This ffmpeg has no H.264 encoder, which this destination needs at the chosen quality."; done.set(id, { proc: null, sent: 0, error: errors[id] }); logLine(`${stamp()} [${id}] ${errors[id]}`); continue; }
      // the page sends Matroska (H.264 and samples); the picture is repackaged as it is, the sound becomes AAC
      const args = ["-hide_banner", "-loglevel", "info", "-nostats", "-progress", "pipe:1", "-analyzeduration", "1500000", "-probesize", "3000000", "-f", "matroska", "-i", "pipe:0", ...video,
        "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-max_muxing_queue_size", "1024", "-f", "flv", "-flvflags", "no_duration_filesize", x.url];
      const out = { proc: null, sent: 0, error: "", tail: "" };
      logLine(`${stamp()} [${id}] ffmpeg ${args.join(" ")}`);
      const p = (out.proc = spawn(ff, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }));
      try { os.setPriority(p.pid, 5); } catch {} // the game comes first
      outs.set(id, out);
      // ffmpeg reports how much it has sent: that is how the page knows the service accepted the stream
      p.stdout.on("data", (d) => { const m = String(d).match(/total_size=(\d+)/g); if (m) out.sent = +m[m.length - 1].slice(11); });
      p.stderr.on("data", (d) => { const t = String(d); out.tail = (out.tail + t).slice(-4000); for (const line of t.split(/\r?\n/)) if (line.trim()) logLine(`${stamp()} [${id}] ${line}`); });
      p.stdin.on("error", () => {});
      p.on("error", (e) => finish(id, out, "ffmpeg could not be started: " + e.message));
      p.on("exit", (code, signal) => { logLine(`${stamp()} [${id}] ffmpeg exit ${code ?? signal}`); finish(id, out, out.error || (code === 0 ? "" : explain(out.tail) || "The stream stopped.")); });
    }
    // the shell's own watch: a page that stops reporting, or memory that keeps climbing, ends the stream
    beat = Date.now(); mem0 = appMem(); let high = 0;
    clearInterval(guard);
    guard = setInterval(() => {
      if (!outs.size) return;
      const mem = appMem(), free = Math.round(os.freemem() / 1048576), back = Math.max(0, ...[...outs.values()].map((x) => x.proc?.stdin.writableLength ?? 0));
      logLine(`${stamp()} shell: app ${mem} MB (${mem - mem0 >= 0 ? "+" : ""}${mem - mem0}) · free ${free} MB · waiting to be sent ${Math.round(back / 1024)} kB · ${[...outs].map(([k, x]) => `${k} ${x.sent}`).join(" · ")}`);
      high = mem - mem0 > 1500 ? high + 1 : 0;
      if (Date.now() - beat > 15000) stop("the game's window stopped answering for 15 seconds");
      else if (high >= 2) stop(`the game's memory grew by ${mem - mem0} MB while streaming`);
    }, 4000);
    return { ok: outs.size > 0, errors, error: outs.size ? "" : Object.values(errors)[0] };
  });
  ipcMain.on("stream:write", (_e, buf) => {
    if (!buf || !outs.size) return;
    const data = Buffer.from(buf);
    for (const [id, o] of outs) {
      if (!o.proc) continue;
      // a destination whose connection cannot keep up is ended (a gap would break its stream), the rest carry on
      if (o.proc.stdin.writableLength > 16 * 1024 * 1024) { const p = o.proc; o.error = "The connection to this service is too slow for the chosen quality."; try { p.kill(); } catch {} continue; }
      try { o.proc.stdin.write(data); } catch {}
    }
  });
  ipcMain.handle("stream:stop", () => { stop(); return { ok: true }; });
  ipcMain.on("stream:log", (_e, text) => { beat = Date.now(); if (typeof text === "string" && text) logLine(text.slice(0, 600)); });
  ipcMain.handle("stream:logs", () => { let tail = ""; try { tail = fs.readFileSync(logFile(), "utf8").split(/\r?\n/).slice(-80).join("\n"); } catch {} return { path: logFile(), tail }; });
  ipcMain.handle("stream:openlog", () => { try { shell.showItemInFolder(logFile()); return true; } catch { return false; } });
  // stream keys: encrypted by the system's keychain on Windows and macOS; on Linux in a file only the player can
  // read (see PLAIN_KEYS above). Where neither is possible they are not kept at all.
  app.whenReady().then(() => { if (PLAIN_KEYS) { try { safeStorage.setUsePlainTextEncryption(true); } catch {} } });
  ipcMain.handle("keys:get", (_e, id) => {
    try { const v = readKeys()[String(id)]; return v && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(v, "base64")) : ""; } catch { return ""; }
  });
  ipcMain.handle("keys:set", (_e, id, key) => {
    try {
      logLine(`${stamp()} shell: keeping the key for ${String(id).slice(0, 20)} (${PLAIN_KEYS ? "in a file only you can read" : "in the system keychain: " + (safeStorage.getSelectedStorageBackend?.() ?? process.platform)})…`);
      if (!safeStorage.isEncryptionAvailable()) { logLine(`${stamp()} shell: no keychain; the key is not kept`); return false; }
      const all = readKeys();
      if (key) all[String(id)] = safeStorage.encryptString(String(key)).toString("base64"); else delete all[String(id)];
      fs.writeFileSync(keyFile(), JSON.stringify(all), { mode: 0o600 });
      return true;
    } catch { return false; }
  });
  // a WHIP address the player typed: let the page reach that one origin
  ipcMain.handle("net:allow", (_e, origin) => { if (typeof origin === "string" && /^(https:\/\/[^/\s]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(origin)) { allowed.add(origin); return true; } return false; });

  app.whenReady().then(() => {
    const s = session.defaultSession;
    s.setPermissionRequestHandler((_wc, permission, done) => done(["pointerLock", "fullscreen", "media", "display-capture"].includes(permission)));
    s.setPermissionCheckHandler((_wc, permission) => ["pointerLock", "fullscreen", "media", "display-capture"].includes(permission));
    // recording and streaming capture the game's own window, without a system prompt
    s.setDisplayMediaRequestHandler((request, callback) => callback({ video: request.frame }));
    s.webRequest.onBeforeRequest((d, done) => {
      const u = d.url;
      const ok = /^(file|data|blob|devtools):/.test(u) || ADS.some((p) => u.startsWith(p)) || [...allowed].some((o) => u.startsWith(o + "/") || u === o);
      done({ cancel: !ok });
    });
    create();
  });
  app.on("child-process-gone", (_e, d) => { logLine(`${stamp()} shell: a ${d.type} process stopped (${d.reason}, exit ${d.exitCode})`); if (d.type === "GPU" && outs.size) stop("the graphics process stopped; the stream was ended so that the game can recover"); });
  app.on("window-all-closed", () => { stop(); app.quit(); });
};
