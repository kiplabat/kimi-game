// The adverts engine and the streaming helpers: the parts that run without a screen.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = async (file) => {
  const out = await esbuild.build({ entryPoints: [join(root, file)], bundle: true, format: "esm", write: false, platform: "node", external: ["three"], define: { __ADS_KEY__: "null" }, logLevel: "silent" });
  return import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
};
const { ads, HOUSE } = await bundle("src/ads.ts");
const { stream, PLATFORMS, target } = await bundle("src/stream.ts");
const house = HOUSE.map((c) => ({ ...c, campaign: "house" }));
const camp = (id, share, extra = {}) => ({ id, share, creatives: [{ brand: id.toUpperCase() }], ...extra });

test("the house brands: Datavera.io, KimiLM, KimiOS and SemaFacts", () => {
  assert.deepEqual(HOUSE.map((c) => c.brand), ["Datavera.io", "KimiLM", "KimiOS", "SemaFacts"]);
  for (const c of HOUSE) { assert.match(c.bg, /^#[0-9a-f]{6}$/i); assert.ok(c.tagline); }
});

test("the manifests in ads/ are valid", () => {
  for (const f of ["manifest.json", "example.json"]) {
    const v = ads.validate(JSON.parse(readFileSync(join(root, "ads", f), "utf8")));
    assert.ok(v.ok, f + ": " + v.errors.join("; "));
  }
});

test("a manifest is refused for: a wrong version, shares over 100, bad colours, pictures outside its folder, plain http", () => {
  const bad = (m) => assert.equal(ads.validate(m).ok, false, JSON.stringify(m).slice(0, 80));
  bad(null); bad({ v: 2, campaigns: [] }); bad({ v: 1 });
  bad({ v: 1, campaigns: [camp("a", 0)] }); bad({ v: 1, campaigns: [camp("a", 101)] });
  bad({ v: 1, campaigns: [{ id: "a", share: 10, creatives: [] }] });
  bad({ v: 1, campaigns: [{ id: "a", share: 10, creatives: [{ brand: "A", bg: "red" }] }] });
  bad({ v: 1, campaigns: [{ id: "a", share: 10, creatives: [{ brand: "A", board: "../secret.png" }] }] });
  bad({ v: 1, campaigns: [{ id: "a", share: 10, creatives: [{ brand: "A", board: "https://elsewhere.example/a.png" }] }] });
  bad({ v: 1, campaigns: [{ id: "a", share: 10, creatives: [{ brand: "A", url: "http://plain.example" }] }] });
  bad({ v: 1, campaigns: Array.from({ length: 17 }, (_, k) => camp("c" + k, 1)) });
  assert.ok(ads.validate({ v: 1, campaigns: [camp("a", 25), camp("b", 15)] }).ok);
});

test("campaigns run only in their dates and their games, and never take more than the whole space", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  const m = ads.validate({ v: 1, campaigns: [
    camp("past", 20, { until: "2026-12-01" }), camp("future", 20, { from: "2027-01-01" }), camp("other", 20, { games: ["sundown-city"] }),
    camp("now", 30, { from: "2026-12-01", until: "2026-12-31", games: ["apex-gp"] }), camp("always", 10)] }).manifest;
  assert.deepEqual(ads.active(m, "apex-gp", now).map((c) => c.id), ["now", "always"]);
  assert.deepEqual(ads.active(m, "sundown-city", now).map((c) => c.id), ["other", "always"]);
  const over = ads.validate({ v: 1, campaigns: [camp("a", 80), camp("b", 80)] }).manifest;
  const sum = ads.active(over, "x", now).reduce((a, c) => a + c.share, 0);
  assert.ok(sum <= 100.0001, "scaled down to " + sum);
});

test("slots are shared out by percentage, the house keeps the rest, and the same plan comes out every time", () => {
  const checked = (list) => ads.validate({ v: 1, campaigns: list }).manifest.campaigns; // the engine labels each advert with its campaign
  const live = checked([camp("a", 25), camp("b", 15)]);
  for (const [n, a, b] of [[20, 5, 3], [120, 30, 18], [8, 2, 2], [100, 25, 15]]) { // on a tie for the last slot the advertiser wins it over the house
    const plan = ads.allocate(n, live, house), s = ads.shares(plan);
    assert.equal(plan.length, n);
    assert.equal(s.a ?? 0, a, `${n} slots, a`); assert.equal(s.b ?? 0, b, `${n} slots, b`);
    assert.equal(s.house, n - a - b);
    assert.deepEqual(ads.allocate(n, live, house).map((c) => c.brand), plan.map((c) => c.brand));
  }
  // nobody has bought anything: the four house brands, evenly
  const none = ads.allocate(20, [], house);
  for (const h of HOUSE) assert.equal(none.filter((c) => c.brand === h.brand).length, 5);
  // an advertiser's slots are spread along the list, not bunched at one end
  const plan = ads.allocate(40, checked([camp("a", 25)]), house), at = plan.map((c, i) => (c.campaign === "a" ? i : -1)).filter((i) => i >= 0);
  assert.equal(at.length, 10); assert.ok(at[at.length - 1] - at[0] > 30, "spread: " + at);
  // a tiny share on few slots still rounds sensibly and never exceeds the list
  assert.equal(ads.allocate(3, checked([camp("a", 100)]), house).filter((c) => c.campaign === "a").length, 3);
  assert.equal(ads.allocate(0, live, house).length, 0);
});

test("a signed manifest verifies; a changed one, or another key, does not", async () => {
  const alg = { name: "ECDSA", namedCurve: "P-256" }, hash = { name: "ECDSA", hash: "SHA-256" };
  const pair = await webcrypto.subtle.generateKey(alg, true, ["sign", "verify"]), other = await webcrypto.subtle.generateKey(alg, true, ["sign", "verify"]);
  const text = JSON.stringify({ v: 1, campaigns: [camp("a", 25)] });
  const sig = Buffer.from(await webcrypto.subtle.sign(hash, pair.privateKey, new TextEncoder().encode(text))).toString("base64");
  const pub = await webcrypto.subtle.exportKey("jwk", pair.publicKey), pub2 = await webcrypto.subtle.exportKey("jwk", other.publicKey);
  assert.equal(await ads.verify(text, sig, pub), true);
  assert.equal(await ads.verify(text.replace("25", "95"), sig, pub), false);
  assert.equal(await ads.verify(text, sig, pub2), false);
  assert.equal(await ads.verify(text, "", pub), false);
  assert.equal(await ads.verify(text, "not base64 !!", pub), false);
});

test("streaming: every platform has a name and a way in, and the address is built from the key", () => {
  const ids = PLATFORMS.map((p) => p.id);
  for (const id of ["twitch", "youtube", "kick", "facebook", "tiktok", "restream", "rtmp", "whip"]) assert.ok(ids.includes(id), id);
  const by = (id) => PLATFORMS.find((p) => p.id === id);
  assert.equal(target(by("twitch"), " live_123 "), "rtmps://ingest.global-contribute.live-video.net:443/app/live_123");
  assert.equal(target(by("youtube"), "abcd-efgh"), "rtmps://a.rtmps.youtube.com:443/live2/abcd-efgh");
  assert.equal(target(by("kick"), "sk_1", "rtmps://example.live-video.net/app/"), "rtmps://example.live-video.net/app/sk_1");
  // Kick shows its address without the port and the "app" path that a sender other than OBS must add
  assert.equal(target(by("kick"), "sk_us-west-2_abc", "rtmps://fa723fc1b171.global-contribute.live-video.net"), "rtmps://fa723fc1b171.global-contribute.live-video.net:443/app/sk_us-west-2_abc");
  assert.equal(target(by("kick"), "sk_1", "rtmps://fa723fc1b171.global-contribute.live-video.net:443"), "rtmps://fa723fc1b171.global-contribute.live-video.net:443/app/sk_1");
  assert.equal(target(by("kick"), "sk_1", "rtmps://fa723fc1b171.global-contribute.live-video.net:443/app/"), "rtmps://fa723fc1b171.global-contribute.live-video.net:443/app/sk_1");
  assert.equal(target(by("rtmp"), "k", "rtmps://abc.global-contribute.live-video.net"), "rtmps://abc.global-contribute.live-video.net:443/app/k");
  assert.equal(target(by("rtmp"), "k", "rtmp://my.server/live"), "rtmp://my.server/live/k");
  assert.equal(target(by("rtmp"), "", "rtmp://127.0.0.1/live/test"), "rtmp://127.0.0.1/live/test");
  assert.equal(target(by("whip"), "token", " https://whip.example/endpoint "), "https://whip.example/endpoint");
  assert.equal(stream.QUALITIES[0].id, "auto");
  for (const q of stream.QUALITIES) { assert.ok(q.kbps >= 2500 && q.kbps <= 24000, q.id); assert.ok([30, 60].includes(q.fps)); assert.equal(Math.round((q.w / q.h) * 9), 16); }
  // the quality every service takes as it is
  const all = stream.QUALITIES.find((q) => q.id === "1080p60");
  for (const p of PLATFORMS) { assert.ok(p.kbps >= all.kbps, p.id); assert.ok(p.maxH >= all.h, p.id); }
});

test("several destinations at once: the upload adds up, and services that take less are named", () => {
  const same = stream.advise(["twitch", "youtube", "kick"], "1080p60");
  assert.equal(same.upload, 3 * (6000 + 160));
  assert.equal(same.notes.length, 1); assert.match(same.notes[0], /about 18\.5 Mbps in all/);
  const auto = stream.advise(["twitch", "kick"], "auto"); // decided when the stream starts, from how the game is running
  assert.match(auto.notes[0], /^Automatic/); assert.match(auto.notes[1], /up to 12\.3 Mbps/);
  const high = stream.advise(["twitch", "youtube", "kick"], "1080p60max"); // 12 Mbps: YouTube takes it, Kick 8, Twitch 6
  assert.equal(high.upload, 6000 + 12000 + 8000 + 3 * 160);
  assert.match(high.notes[0], /Twitch and Kick take less/); assert.match(high.notes[1], /Twitch asks/);
  const big = stream.advise(["twitch", "youtube"], "1440p60"); // Twitch stops at 1080p
  assert.match(big.notes[0], /^Twitch takes less/);
  const one = stream.advise(["twitch"], "1440p60max"); // alone, nothing is re-encoded: the stream is made at what Twitch takes
  assert.deepEqual(one.notes, []); assert.equal(one.upload, 6160);
});

test("going live checks every destination before anything starts", async () => {
  const errs = [];
  stream.onStatus((s) => { if (s.error) errs.push(s.error); });
  await stream.goLive({ destinations: [] });
  await stream.goLive({ destinations: [{ platform: "twitch", key: "a" }, { platform: "youtube", key: "" }] });
  await stream.goLive({ destinations: [{ platform: "twitch", key: "a" }, { platform: "twitch", key: "b" }] });
  await stream.goLive({ destinations: [{ platform: "kick", key: "k", url: "https://not-rtmp.example" }, { platform: "twitch", key: "a" }] });
  await stream.goLive({ platform: "whip", url: "http://plain.example/in" });
  assert.deepEqual(errs, ["Choose at least one destination.", "YouTube Live: Paste your stream key first.", "Twitch: chosen twice.", "Kick: The server address should start with rtmp:// or rtmps://", "A WHIP address starts with https://"]);
  assert.equal(stream.status.live, false);
});

test("the live stream's container: frames and samples written as Matroska that ffmpeg reads back exactly", async (t) => {
  const { spawnSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync, readFileSync: read } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const has = (() => { try { return spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { timeout: 8000 }).stdout.toString(); } catch { return ""; } })();
  const enc = ["libx264", "libopenh264"].find((e) => has.includes(" " + e + " "));
  if (!enc) return t.skip("no ffmpeg with an H.264 encoder here");
  const { Mkv } = await bundle("src/mkv.ts");
  const dir = mkdtempSync(join(tmpdir(), "mkv-"));
  // 60 frames of a test picture at 30 a second, as a raw H.264 stream
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=30", "-frames:v", "60", "-c:v", enc, "-g", "30", "-bf", "0", "-pix_fmt", "yuv420p", "-bsf:v", "h264_mp4toannexb", "-f", "h264", "pipe:1"], { maxBuffer: 1 << 26 });
  const raw = new Uint8Array(r.stdout);
  // split at the start codes
  const nals = []; let at = -1;
  for (let i = 0; i + 3 < raw.length; i++) if (raw[i] === 0 && raw[i + 1] === 0 && (raw[i + 2] === 1 || (raw[i + 2] === 0 && raw[i + 3] === 1))) { const s = raw[i + 2] === 1 ? i + 3 : i + 4; if (at >= 0) nals.push(raw.subarray(at, i)); at = s; i = s - 1; }
  nals.push(raw.subarray(at));
  const sps = nals.find((n) => (n[0] & 31) === 7), pps = nals.find((n) => (n[0] & 31) === 8);
  const avcC = new Uint8Array([1, sps[1], sps[2], sps[3], 0xff, 0xe1, sps.length >> 8, sps.length & 255, ...sps, 1, pps.length >> 8, pps.length & 255, ...pps]);
  const out = [], mkv = new Mkv((b) => out.push(Buffer.from(b)), { width: 320, height: 180, avcC }, { rate: 48000, channels: 2 });
  const lp = (n) => { const b = new Uint8Array(4 + n.length); new DataView(b.buffer).setUint32(0, n.length); b.set(n, 4); return b; };
  let frame = 0, pend = [];
  for (const n of nals) {
    const type = n[0] & 31;
    if (type !== 1 && type !== 5) { if (type !== 7 && type !== 8 && type !== 9) pend.push(lp(n)); continue; }
    const first = n[1] & 0x80; // first_mb_in_slice == 0: a new picture
    if (first && pend.frame !== undefined) { mkv.video(Buffer.concat(pend.data), (pend.frame * 1000) / 30, pend.key); pend = []; }
    if (pend.frame === undefined) { pend = Object.assign([], { frame: frame++, key: type === 5, data: [...pend] }); }
    pend.data.push(lp(n));
  }
  if (pend.frame !== undefined) mkv.video(Buffer.concat(pend.data), (pend.frame * 1000) / 30, pend.key);
  // two seconds of a 440 Hz tone beside it
  for (let k = 0; k < 2 * 48000; k += 2048) { const a = new Float32Array(4096); for (let i = 0; i < 2048; i++) a[i * 2] = a[i * 2 + 1] = Math.sin(((k + i) * 2 * Math.PI * 440) / 48000) * 0.3; mkv.audio(a, (k / 48000) * 1000); }
  mkv.end();
  const file = join(dir, "t.mkv"); writeFileSync(file, Buffer.concat(out));
  const probe = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "stream=codec_name,width,height,nb_read_frames,sample_rate,channels", "-of", "json", file]);
  const info = JSON.parse(probe.stdout.toString()), v = info.streams.find((s) => s.codec_name === "h264"), a = info.streams.find((s) => s.codec_name.startsWith("pcm"));
  assert.equal(v.width, 320); assert.equal(v.height, 180); assert.equal(+v.nb_read_frames, 60);
  assert.equal(a.sample_rate, "48000"); assert.equal(a.channels, 2);
  // and it turns into what the services take: H.264 untouched, AAC sound, in FLV
  const flv = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "matroska", "-i", file, "-c:v", "copy", "-c:a", "aac", "-f", "flv", join(dir, "t.flv")]);
  assert.equal(flv.status, 0, flv.stderr.toString());
  assert.ok(read(join(dir, "t.flv")).length > 20000);
});
