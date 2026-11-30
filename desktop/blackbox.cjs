// The black box: a small process of its own beside the game. It writes the game's logs to disk, watches the
// computer and the game from outside, and is still there when the game is not, so that what happened can be read
// afterwards without the game (and, when the game has hung for good, so that the computer is given back).
//
//   stream.log   what the game and ffmpeg said (lines sent by the shell), written and flushed at once
//   system.log   every second or two: load, free memory, swap, memory and processor pressure, the game's own
//                processes and how much they hold, and how long since the game last answered
//   last-crash.txt   written when the game ends without saying goodbye: what was known at the end
//
// Started by shell.cjs as:  ELECTRON_RUN_AS_NODE=1 <the app> -e <this file> -- <json>
// The shell talks to it over stdin, one JSON object a line: { beat }, { line }, { pids }, { stream }, { bye }.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const arg = (() => { try { return JSON.parse(process.argv[process.argv.length - 1]); } catch { return {}; } })();
const dir = arg.dir, parent = arg.pid | 0, title = arg.title ?? "The game", linux = process.platform === "linux";
if (!dir || !parent) process.exit(0);
try { fs.mkdirSync(dir, { recursive: true }); } catch {}

const KILL_FFMPEG = 10000, KILL_GAME = 30000; // how long the game may be silent before its senders, then the game itself, are ended
const files = {};
function write(name, text) {
  try {
    const f = path.join(dir, name);
    let h = files[name];
    if (!h || h.size > 800000) { // keep one older file of each
      if (h) { try { fs.closeSync(h.fd); } catch {} try { fs.renameSync(f, f + ".1"); } catch {} }
      let size = 0; try { size = fs.statSync(f).size; } catch {}
      if (size > 800000) { try { fs.renameSync(f, f + ".1"); } catch {} size = 0; }
      h = files[name] = { fd: fs.openSync(f, "a"), size };
    }
    const b = Buffer.from(text.endsWith("\n") ? text : text + "\n");
    fs.writeSync(h.fd, b); h.size += b.length;
    try { fs.fsyncSync(h.fd); } catch {} // on the disk now: it must survive the power button
  } catch {}
}
const clock = () => new Date().toTimeString().slice(0, 8); // the time on the computer's own clock
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const tail = (name, n) => read(path.join(dir, name)).split(/\r?\n/).filter(Boolean).slice(-n).join("\n");
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };

// ---- what the computer is doing (Linux reads /proc; elsewhere only what Node knows)
const kb = (text, key) => { const m = new RegExp("^" + key + ":\\s+(\\d+)", "m").exec(text); return m ? +m[1] : 0; };
const psi = (what) => { const m = /some avg10=([\d.]+)/.exec(read("/proc/pressure/" + what)); return m ? +m[1] : -1; };
function family() { // the game's processes: the main one and everything under it
  const out = [];
  if (!linux) return out;
  let names = []; try { names = fs.readdirSync("/proc").filter((n) => /^\d+$/.test(n)); } catch {}
  const all = new Map();
  for (const n of names) {
    const s = read(`/proc/${n}/stat`), close = s.lastIndexOf(")"); if (close < 0) continue;
    const f = s.slice(close + 2).split(" "); // state ppid …
    all.set(+n, { pid: +n, name: s.slice(s.indexOf("(") + 1, close), state: f[0], ppid: +f[1], rss: Math.round((+f[21] * 4096) / 1048576) });
  }
  const mine = new Set([parent]);
  for (let grew = true; grew;) { grew = false; for (const p of all.values()) if (!mine.has(p.pid) && mine.has(p.ppid) && p.pid !== process.pid) { mine.add(p.pid); grew = true; } }
  for (const pid of mine) { const p = all.get(pid); if (!p) continue; const cmd = read(`/proc/${pid}/cmdline`); const type = kinds[pid] ?? /--type=([a-z-]+)/.exec(cmd)?.[1] ?? (pid === parent ? "main" : p.name); out.push({ ...p, type: /ffmpeg/.test(p.name) ? "ffmpeg" : type }); }
  return out;
}
let kinds = {}; // what the shell says each of its processes is: browser (the main one), tab (the game's page), gpu, utility
let streaming = false, senders = [], lastBeat = Date.now(), lastTick = Date.now(), said = "", info = "", ended = false, killedSenders = false;
function sample() {
  const now = Date.now();
  if (now - lastTick > 45000) lastBeat = now; // the computer was asleep: not the game's silence
  lastTick = now;
  const quiet = now - lastBeat, mem = linux ? read("/proc/meminfo") : "";
  const avail = linux ? Math.round(kb(mem, "MemAvailable") / 1024) : Math.round(os.freemem() / 1048576), swapT = kb(mem, "SwapTotal"), swapF = kb(mem, "SwapFree");
  const fam = family(), total = fam.reduce((a, p) => a + p.rss, 0), big = fam.slice().sort((a, b) => b.rss - a.rss).slice(0, 4).map((p) => `${p.type} ${p.rss}${p.state === "R" || p.state === "S" ? "" : "(" + p.state + ")"}`).join(", ");
  const line = `${clock()} load ${os.loadavg()[0].toFixed(1)} · free ${avail} MB` + (swapT ? ` · swap used ${Math.round((swapT - swapF) / 1024)} MB` : "")
    + (linux ? ` · pressure mem ${psi("memory")} cpu ${psi("cpu")} io ${psi("io")}` : "") + (fam.length ? ` · game ${total} MB in ${fam.length} (${big})` : "")
    + ` · ${streaming ? "streaming" : "idle"} · answered ${(quiet / 1000).toFixed(0)} s ago` + (info ? ` · ${info}` : "");
  write("system.log", line);
  if (!alive(parent)) return gone("the game's main process is gone");
  // the game has stopped answering
  const note = (text) => { if (said !== text) { said = text; write("stream.log", `${clock()} black box: ${text}`); write("system.log", `${clock()} ** ${text}`); } };
  if (quiet > 5000 && quiet <= KILL_FFMPEG) note("the game has not answered for 5 seconds");
  if (quiet > KILL_FFMPEG && streaming && !killedSenders) {
    killedSenders = true; note("the game has not answered for 10 seconds while streaming: ending the stream's senders");
    for (const pid of new Set([...senders, ...fam.filter((p) => p.type === "ffmpeg").map((p) => p.pid)])) { try { process.kill(pid, "SIGKILL"); } catch {} }
  }
  if (quiet > KILL_GAME) {
    note(`the game has not answered for ${Math.round(KILL_GAME / 1000)} seconds: closing it so that the computer is free again`);
    for (const p of fam.sort((a, b) => (a.pid === parent ? 1 : 0) - (b.pid === parent ? 1 : 0))) { try { process.kill(p.pid, "SIGKILL"); } catch {} }
    try { process.kill(parent, "SIGKILL"); } catch {}
    return gone(`the game stopped answering for ${Math.round(KILL_GAME / 1000)} seconds and was closed by its black box`);
  }
  if (quiet < 3000) { said = ""; killedSenders = false; }
}
/** The game ended without saying goodbye: leave an account of it, clear up, go. */
function gone(why) {
  if (ended) return; ended = true;
  for (const pid of senders) { try { process.kill(pid, "SIGKILL"); } catch {} }
  write("stream.log", `${clock()} black box: ${why}`);
  const text = `${title} did not close properly.\n${new Date().toString()} · ${why}${streaming ? " · a stream was running" : ""}\n`
    + `\n-- the computer and the game, second by second (system.log) --\n${tail("system.log", 45)}\n\n-- the stream (stream.log) --\n${tail("stream.log", 70)}\n`;
  try { fs.writeFileSync(path.join(dir, "last-crash.txt"), text); } catch {}
  process.exit(0);
}

write("system.log", `\n${new Date().toISOString()} ==== ${title} ${arg.version ?? ""} started (process ${parent}) · ${os.cpus().length} × ${os.cpus()[0]?.model ?? "?"} · ${Math.round(os.totalmem() / 1048576)} MB · ${process.platform} ${os.release()}`);
let rest = "";
process.stdin.on("data", (d) => {
  rest += d; let i;
  while ((i = rest.indexOf("\n")) >= 0) {
    const text = rest.slice(0, i); rest = rest.slice(i + 1);
    let m; try { m = JSON.parse(text); } catch { continue; }
    if (m.beat) { lastBeat = Date.now(); if (typeof m.info === "string") info = m.info.slice(0, 200); if (m.kinds && typeof m.kinds === "object") kinds = m.kinds; }
    if (typeof m.line === "string") write("stream.log", m.line);
    if (Array.isArray(m.pids)) senders = m.pids.filter((p) => Number.isInteger(p) && p > 1);
    if (typeof m.stream === "boolean") { streaming = m.stream; retime(); }
    if (m.bye) { ended = true; write("system.log", `${clock()} closed properly`); process.exit(0); }
  }
});
process.stdin.on("end", () => setTimeout(() => gone(alive(parent) ? "the game let go of its black box" : "the game ended suddenly (it crashed, or the system closed it)"), 800));
process.stdin.on("error", () => {});
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => {}); // it outlives the game by a moment, on purpose
let timer = null;
function retime() { clearInterval(timer); timer = setInterval(sample, streaming ? 1000 : 2500); }
retime();
