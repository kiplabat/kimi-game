#!/usr/bin/env node
// Fetches the voice pack's speech model into dist/voice/ (voice.onnx, voice.json, NOTICE.txt). It is 77 MB and is
// not kept in this repository; the desktop builds run this before packaging. With no pack a game still runs and
// shows its lines as captions.
//
//   node tools/voice/fetch.mjs            fetch (skipped when dist/voice/voice.onnx is already the right file)
//
// The model: Piper "en_GB-vctk-medium" (109 British and other English speakers in one file), MIT (Piper), trained
// on the CSTR VCTK corpus, CC BY 4.0. Taken from the sherpa-onnx project's release files, where it is kept with
// its model card, and checked against a known hash.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PACK = {
  name: "en_GB-vctk-medium",
  url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_GB-vctk-medium.tar.bz2",
  dir: "vits-piper-en_GB-vctk-medium",
  model: "en_GB-vctk-medium.onnx",
  sha256: "589b35f4acb05410179f0e46f34c2749634dde801b1e2883717782b100b6e9d5", // of the .onnx
};
const out = join(root, "dist", "voice");
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
mkdirSync(out, { recursive: true });
if (existsSync(join(out, "voice.onnx")) && existsSync(join(out, "voice.json")) && sha(join(out, "voice.onnx")) === PACK.sha256) { console.log("dist/voice: the voice model is already here"); process.exit(0); }

const tmp = mkdtempSync(join(tmpdir(), "kimi-voice-"));
try {
  const tar = join(tmp, "voice.tar.bz2");
  console.log("fetching", PACK.url);
  // curl follows the release's redirect and honours a proxy; it is on the build machines and on every desktop this is run on
  execFileSync("curl", ["-fL", "--retry", "3", "-o", tar, PACK.url], { stdio: "inherit" });
  // tar is run inside the folder and given the archive by its bare name: the tar that Git brings to Windows reads a
  // name with a colon in it ("C:\…") as a file on another computer, and stops
  execFileSync("tar", ["-xjf", "voice.tar.bz2", `${PACK.dir}/${PACK.model}`, `${PACK.dir}/${PACK.model}.json`, `${PACK.dir}/MODEL_CARD`], { stdio: "inherit", cwd: tmp });
  const model = join(tmp, PACK.dir, PACK.model), got = sha(model);
  if (got !== PACK.sha256) { console.error(`the voice model is not the file expected (sha256 ${got})`); process.exit(1); }
  const cfg = JSON.parse(readFileSync(model + ".json", "utf8"));
  // only what the game reads
  writeFileSync(join(out, "voice.json"), JSON.stringify({ pack: PACK.name, audio: cfg.audio, inference: cfg.inference, num_speakers: cfg.num_speakers, speaker_id_map: cfg.speaker_id_map, phoneme_id_map: cfg.phoneme_id_map }));
  copyFileSync(model, join(out, "voice.onnx"));
  writeFileSync(join(out, "NOTICE.txt"), [
    "The voices in this game are computer-generated. No person recorded these lines.",
    "",
    `Speech model: Piper voice "${PACK.name}" (https://github.com/rhasspy/piper, MIT License).`,
    "Trained on the CSTR VCTK Corpus (Yamagishi, Veaux, MacDonald; The Centre for Speech Technology Research,",
    "University of Edinburgh), https://datashare.ed.ac.uk/handle/10283/3443, licensed CC BY 4.0",
    "(https://creativecommons.org/licenses/by/4.0/). The model was finetuned from the U.S. English lessac voice.",
    "",
    "Run with ONNX Runtime Web (https://github.com/microsoft/onnxruntime, MIT License).",
    "Pronunciations were prepared with eSpeak NG at development time; eSpeak NG is not part of this game.",
    "",
    "---- the model's card ----",
    readFileSync(join(tmp, PACK.dir, "MODEL_CARD"), "utf8"),
  ].join("\n"));
  console.log("dist/voice/voice.onnx", (readFileSync(join(out, "voice.onnx")).length / 1048576).toFixed(0), "MB");
} finally { rmSync(tmp, { recursive: true, force: true }); }
