// The operator's tool for the adverts manifest (ads/manifest.json).
//
//   node tools/ads.mjs check [file]          validate, warn of conflicts, and show who gets what in every game
//   node tools/ads.mjs inventory             the ad space each game has: what an advertiser can choose from
//   node tools/ads.mjs plan [file] --game apex-gp [--zone Africa/Nairobi] [--lang en-KE] [--hour 20]
//                           [--scene monaco] [--platform desktop] [--on 2026-12-24]
//                                            what one device would show: every placement, and the teams taken
//   node tools/ads.mjs keygen <private.jwk>  make a signing key: the private half goes to that file (keep it
//                                            out of the repository), the public half to ads/key.json
//   node tools/ads.mjs sign <private.jwk>    write ads/manifest.sig for ads/manifest.json
//   node tools/ads.mjs verify                check ads/manifest.sig against ads/key.json
//
// Once ads/key.json exists, games built from this repository refuse a manifest that is not signed.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [cmd, ...rest] = process.argv.slice(2);
const flags = {}, plain = [];
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith("--")) flags[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : true; else plain.push(rest[i]); }
const arg = plain[0];
// the engine's own rules, so the tool and the games can never disagree
const out = await esbuild.build({ entryPoints: [join(root, "src/ads.ts")], bundle: true, format: "esm", write: false, platform: "node", logLevel: "silent" });
const { ads, HOUSE } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const manifestPath = join(root, "ads/manifest.json"), sigPath = join(root, "ads/manifest.sig"), keyPath = join(root, "ads/key.json");
const alg = { name: "ECDSA", namedCurve: "P-256" }, hash = { name: "ECDSA", hash: "SHA-256" };
// the ad space of each game: the list the game itself gives the engine (games/<name>/src/**/adspace.json)
const stock = {};
for (const game of readdirSync(join(root, "games"))) for (const f of ["src/data/adspace.json", "src/adspace.json"]) { const p = join(root, "games", game, f); if (existsSync(p)) stock[game] = JSON.parse(readFileSync(p, "utf8")); }
const pct = (x) => Math.round(x * 10) / 10 + "%";
/** Who has what on every placement of a game, for one audience. */
function show(manifest, game, a, indent = "  ") {
  const houseList = (manifest.house?.creatives ?? HOUSE).map((c) => ({ ...c, campaign: "house" }));
  for (const st of stock[game] ?? [{ placement: "board", count: 20 }, { placement: "billboard", count: 8 }]) {
    if (st.placement === "team") { const t = ads.teamsFor(manifest, a, Array.from({ length: st.count }, (_, k) => "team " + (st.count - k))); console.log(`${indent}${"team".padEnd(12)} ${Object.values(t).length ? Object.values(t).map((x) => `${x.campaign} → "${x.name}"${x.id.startsWith("team ") ? "" : " (" + x.id + ")"}`).join(", ") : "none taken"}`); continue; }
    const line = ads.lineup(manifest, a, st.placement), counts = ads.shares(ads.allocate(st.count, line, houseList));
    const parts = Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(", ");
    console.log(`${indent}${st.placement.padEnd(12)} ${String(st.count).padStart(3)} place${st.count === 1 ? " " : "s"}: ${parts}${line.length === 1 && line[0].exclusive?.some((x) => st.placement === x || st.placement.startsWith(x + ".")) ? "  (exclusive)" : ""}`);
  }
}

if (cmd === "check") {
  const file = arg ?? manifestPath, text = readFileSync(file, "utf8");
  const v = ads.validate(JSON.parse(text));
  if (!v.ok) { console.error("Refused:\n  " + v.errors.join("\n  ")); process.exit(1); }
  console.log(`${file}: valid (${text.length} bytes)`);
  for (const c of v.manifest.campaigns) for (const cr of c.creatives) for (const k of ["mark", "board", "billboard", "square", "image"]) if (cr[k] && !existsSync(join(dirname(file), cr[k]))) console.log(`  missing picture: ${cr[k]} (campaign ${c.id})`);
  const warn = ads.conflicts(v.manifest);
  if (warn.length) console.log("\nLook at these before publishing:\n  " + warn.join("\n  "));
  const games = [...new Set([...Object.keys(stock), ...v.manifest.campaigns.flatMap((c) => c.games ?? [])])];
  // the same manifest reaches everybody; each device picks. Shown here: a device nothing is known of, then one
  // for every region and scene a campaign asks for
  const asked = [...new Set(v.manifest.campaigns.flatMap((c) => c.target?.regions ?? []))], scenes = [...new Set(v.manifest.campaigns.flatMap((c) => c.target?.scenes ?? []))];
  for (const game of games) {
    const base = { game }, live = ads.eligible(v.manifest, base);
    console.log(`\n${game}: ${live.length} campaign${live.length === 1 ? "" : "s"} for everybody today` + (v.manifest.campaigns.length > live.length ? `, ${v.manifest.campaigns.length - live.length} more for particular regions, hours, places or dates` : ""));
    show(v.manifest, game, base);
    for (const r of asked) { const a = { game, country: /^[A-Z]{2}$/.test(r) ? r : undefined, regions: /^[A-Z]{2}$/.test(r) ? Object.keys(ads.REGIONS).filter((k) => ads.REGIONS[k].includes(r)) : [r], language: "en", hour: 20 }; if (ads.eligible(v.manifest, a).some((c) => c.target?.regions && (!c.games || c.games.includes(game)))) { console.log(`  a device in ${r}, at 20:00:`); show(v.manifest, game, a, "    "); } }
    for (const sc of scenes) { const a = { game, scene: sc }; if (ads.eligible(v.manifest, a).some((c) => c.target?.scenes?.includes(sc) && (!c.games || c.games.includes(game)))) { console.log(`  at ${sc}:`); show(v.manifest, game, a, "    "); } }
  }
} else if (cmd === "inventory") {
  for (const [game, list] of Object.entries(stock)) {
    console.log(`\n${game}`);
    for (const st of list) console.log(`  ${st.placement.padEnd(12)} ${String(st.count).padStart(3)}  ${(st.shape ?? "").padEnd(9)} ${ads.PLACEMENTS[st.placement] ?? st.placement}${st.note ? " — " + st.note : ""}`);
  }
  console.log(`\nRegions a campaign can name: ${Object.keys(ads.REGIONS).join(", ")}, or any country by its two letters (KE, DE, BR).`);
} else if (cmd === "plan") {
  const file = arg ?? manifestPath, v = ads.validate(JSON.parse(readFileSync(file, "utf8")));
  if (!v.ok) { console.error("Refused:\n  " + v.errors.join("\n  ")); process.exit(1); }
  const game = flags.game ?? "apex-gp", where = flags.zone ? ads.audienceFrom(String(flags.zone), flags.lang ? [String(flags.lang)] : []) : { regions: [], language: flags.lang ? String(flags.lang).toLowerCase() : undefined };
  const a = { game, country: where.country, regions: where.regions, language: where.language, hour: flags.hour !== undefined ? +flags.hour : undefined, scene: flags.scene, platform: flags.platform, now: flags.on ? Date.parse(String(flags.on)) : Date.now() };
  console.log(`${game}, for a device ${where.country ? "in " + where.country + " (" + where.regions.join(", ") + ")" : where.regions?.length ? "in " + where.regions.join(", ") : "nothing is known of"}` + (a.language ? `, language ${a.language}` : "") + (a.hour !== undefined ? `, at ${a.hour}:00` : "") + (a.scene ? `, at ${a.scene}` : "") + (a.platform ? `, on ${a.platform}` : "") + (flags.on ? `, on ${flags.on}` : ""));
  const live = ads.eligible(v.manifest, a);
  console.log(`Campaigns shown: ${live.length ? live.map((c) => c.id).join(", ") : "none (house brands only)"}`);
  show(v.manifest, game, a);
} else if (cmd === "keygen") {
  if (!arg) { console.error("Give a file for the private key, outside the repository: node tools/ads.mjs keygen ~/kimi-ads-private.jwk"); process.exit(1); }
  if (existsSync(arg)) { console.error(arg + " already exists; not overwriting it."); process.exit(1); }
  const pair = await webcrypto.subtle.generateKey(alg, true, ["sign", "verify"]);
  writeFileSync(arg, JSON.stringify(await webcrypto.subtle.exportKey("jwk", pair.privateKey)), { mode: 0o600 });
  writeFileSync(keyPath, JSON.stringify(await webcrypto.subtle.exportKey("jwk", pair.publicKey), null, 2) + "\n");
  console.log(`Private key: ${arg} (keep it safe and out of the repository)\nPublic key:  ads/key.json (commit it; games built after that accept signed manifests only)`);
} else if (cmd === "sign") {
  if (!arg) { console.error("node tools/ads.mjs sign <private.jwk>"); process.exit(1); }
  const text = readFileSync(manifestPath, "utf8"), v = ads.validate(JSON.parse(text));
  if (!v.ok) { console.error("Not signing an invalid manifest:\n  " + v.errors.join("\n  ")); process.exit(1); }
  const key = await webcrypto.subtle.importKey("jwk", JSON.parse(readFileSync(arg, "utf8")), alg, false, ["sign"]);
  const sig = Buffer.from(await webcrypto.subtle.sign(hash, key, new TextEncoder().encode(text))).toString("base64");
  writeFileSync(sigPath, sig + "\n");
  console.log("ads/manifest.sig written. Commit it together with ads/manifest.json.");
} else if (cmd === "verify") {
  const ok = await ads.verify(readFileSync(manifestPath, "utf8"), readFileSync(sigPath, "utf8"), JSON.parse(readFileSync(keyPath, "utf8")));
  console.log(ok ? "The signature matches." : "The signature does NOT match."); process.exit(ok ? 0 : 1);
} else {
  console.log("node tools/ads.mjs check [file] | inventory | plan [file] --game <name> [--zone Africa/Nairobi --lang en-KE --hour 20 --scene monaco --platform desktop --on 2026-12-24] | keygen <private.jwk> | sign <private.jwk> | verify");
}
