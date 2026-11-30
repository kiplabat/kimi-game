// The operator's tool for the adverts manifest (ads/manifest.json).
//
//   node tools/ads.mjs check [file]          validate, and show who gets how many slots
//   node tools/ads.mjs keygen <private.jwk>  make a signing key: the private half goes to that file (keep it
//                                            out of the repository), the public half to ads/key.json
//   node tools/ads.mjs sign <private.jwk>    write ads/manifest.sig for ads/manifest.json
//   node tools/ads.mjs verify                check ads/manifest.sig against ads/key.json
//
// Once ads/key.json exists, games built from this repository refuse a manifest that is not signed.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [cmd, arg] = process.argv.slice(2);
// the engine's own rules, so the tool and the games can never disagree
const out = await esbuild.build({ entryPoints: [join(root, "src/ads.ts")], bundle: true, format: "esm", write: false, platform: "node", logLevel: "silent" });
const { ads, HOUSE } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const manifestPath = join(root, "ads/manifest.json"), sigPath = join(root, "ads/manifest.sig"), keyPath = join(root, "ads/key.json");
const alg = { name: "ECDSA", namedCurve: "P-256" }, hash = { name: "ECDSA", hash: "SHA-256" };

if (cmd === "check") {
  const file = arg ?? manifestPath, text = readFileSync(file, "utf8");
  const v = ads.validate(JSON.parse(text));
  if (!v.ok) { console.error("Refused:\n  " + v.errors.join("\n  ")); process.exit(1); }
  console.log(`${file}: valid (${text.length} bytes)`);
  for (const c of v.manifest.campaigns) for (const cr of c.creatives) for (const k of ["mark", "board", "billboard", "square", "image"]) if (cr[k] && !existsSync(join(dirname(file), cr[k]))) console.log(`  missing picture: ${cr[k]} (campaign ${c.id})`);
  const games = [...new Set(["apex-gp", "sundown-city", ...v.manifest.campaigns.flatMap((c) => c.games ?? [])])];
  for (const game of games) {
    const live = ads.active(v.manifest, game), paid = live.reduce((a, c) => a + c.share, 0);
    console.log(`\n${game}: ${live.length} campaign${live.length === 1 ? "" : "s"} running today, ${Math.round(paid * 10) / 10}% sold, ${Math.round((100 - paid) * 10) / 10}% house`);
    for (const n of [8, 11, 20, 120]) {
      const s = ads.shares(ads.allocate(n, live, (v.manifest.house?.creatives ?? HOUSE).map((c) => ({ ...c, campaign: "house" }))));
      console.log(`  ${String(n).padStart(3)} slots: ` + Object.entries(s).map(([k, c]) => `${k} ${c}`).join(", "));
    }
  }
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
  console.log("node tools/ads.mjs check [file] | keygen <private.jwk> | sign <private.jwk> | verify");
}
