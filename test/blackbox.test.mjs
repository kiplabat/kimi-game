// The black box (desktop/blackbox.cjs): it writes the logs for the game, and leaves an account when the game
// goes without saying goodbye. Run here beside a stand-in for the game (a process that only sleeps).
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "desktop", "blackbox.cjs"), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = (dir, pid) => spawn(process.execPath, ["-e", src, "--", JSON.stringify({ dir, pid, title: "A Game", version: "1.2.3" })], { stdio: ["pipe", "ignore", "inherit"] });
const say = (box, o) => box.stdin.write(JSON.stringify(o) + "\n");
const until = async (fn, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (fn()) return true; await sleep(100); } return false; };
const linux = process.platform === "linux";

test("the black box writes the game's lines to disk and samples the computer", { skip: !linux }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "box-")), game = spawn("sleep", ["30"]), box = start(dir, game.pid);
  say(box, { stream: true, pids: [] }); say(box, { beat: 1, info: "page heard 0 s ago", kinds: { [game.pid]: "browser" } });
  say(box, { line: "12:00:00 shell: hello" }); say(box, { line: "12:00:01 [twitch] ffmpeg said something" });
  assert.ok(await until(() => existsSync(join(dir, "stream.log")) && /ffmpeg said something/.test(readFileSync(join(dir, "stream.log"), "utf8"))), "the lines are in stream.log");
  assert.ok(await until(() => /free \d+ MB .*streaming · answered \d+ s ago · page heard 0 s ago/.test(readFileSync(join(dir, "system.log"), "utf8"))), "a sample: " + readFileSync(join(dir, "system.log"), "utf8"));
  assert.match(readFileSync(join(dir, "system.log"), "utf8"), /A Game 1\.2\.3 started/);
  assert.match(readFileSync(join(dir, "system.log"), "utf8"), /game \d+ MB in 1 \(browser \d+\)/); // the game's own processes, by what they are
  // a proper goodbye: no account of a crash
  say(box, { bye: 1 });
  await new Promise((r) => box.on("exit", r));
  assert.match(readFileSync(join(dir, "system.log"), "utf8"), /closed properly/);
  assert.equal(existsSync(join(dir, "last-crash.txt")), false);
  game.kill();
});

test("when the game ends suddenly the black box says what was known, and ends what the game left running", { skip: !linux }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "box-")), game = spawn("sleep", ["30"]), sender = spawn("sleep", ["30"]), box = start(dir, game.pid);
  let senderGone = false; sender.on("exit", () => (senderGone = true));
  say(box, { stream: true, pids: [sender.pid] }); say(box, { beat: 1 }); say(box, { line: "12:00:00 shell: live on Twitch" });
  await until(() => existsSync(join(dir, "system.log")) && /streaming/.test(readFileSync(join(dir, "system.log"), "utf8")));
  game.kill("SIGKILL"); // (the pipe to the box stays open here, as it would if only the main process's thread had died)
  assert.ok(await until(() => existsSync(join(dir, "last-crash.txt"))), "an account was left");
  const text = readFileSync(join(dir, "last-crash.txt"), "utf8");
  assert.match(text, /A Game did not close properly/); assert.match(text, /main process is gone · a stream was running/);
  assert.match(text, /live on Twitch/); assert.match(text, /free \d+ MB/);
  assert.ok(await until(() => senderGone), "the stream's sender was ended");
  await new Promise((r) => (box.exitCode !== null ? r() : box.on("exit", r)));
});
