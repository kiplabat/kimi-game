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
  assert.equal(target(by("rtmp"), "", "rtmp://127.0.0.1/live/test"), "rtmp://127.0.0.1/live/test");
  assert.equal(target(by("whip"), "token", " https://whip.example/endpoint "), "https://whip.example/endpoint");
  for (const q of stream.QUALITIES) { assert.ok(q.kbps >= 2500 && q.kbps <= 24000, q.id); assert.ok([30, 60].includes(q.fps)); assert.equal(Math.round((q.w / q.h) * 9), 16); }
  // the quality every service takes as it is
  const all = stream.QUALITIES.find((q) => q.id === "1080p60");
  for (const p of PLATFORMS) { assert.ok(p.kbps >= all.kbps, p.id); assert.ok(p.maxH >= all.h, p.id); }
});

test("several destinations at once: the upload adds up, and services that take less are named", () => {
  const same = stream.advise(["twitch", "youtube", "kick"], "1080p60");
  assert.equal(same.upload, 3 * (6000 + 160));
  assert.equal(same.notes.length, 1); assert.match(same.notes[0], /18\.5 Mbps in all/);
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
