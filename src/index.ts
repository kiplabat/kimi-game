// kimi/game — a small game engine for models (and people), on three.js and canvas 2D.
//
//   import { game, sprite, ai, sound } from "kimi/game";
//   const g = game({ title: "Space Dodge", mode: "2d" });
//   g.scene("play", (s) => { const ship = s.add(sprite.ship({ at: [400, 540], controls: "arrows" })); … });
//   g.start("play");

import type { EntityOpts } from "./entity";

export { game, Game, VERSION, type GameOpts } from "./game";
export { Scene } from "./scene";
export { Entity, type EntityOpts, type AiFn } from "./entity";
export { Input, type Scheme } from "./input";
export { UI } from "./ui";
export { sound, type Music } from "./sound";
export { ai } from "./ai";
export { rng, clamp, lerp, angleDiff, TAU } from "./math";
export { overlap, raycast, raycast3, type Ray3Hit } from "./physics";
export { addHighScore, highScores, load, save } from "./storage";
export { KITS, PRESETS } from "./render3d";
export { Instances, bake } from "./big";
export { media } from "./media";
export { ads, HOUSE, ADS_URL, type Creative, type Campaign, type Manifest, type AdSlot } from "./ads";
export { stream, PLATFORMS, type Platform, type Destination, type Output } from "./stream";
export { crowd } from "./crowd";
export { voice, level as levelSpeech, type SayOptions, type Caption } from "./voice";
export { phonemes, cardinal, ordinal, words as spokenWords } from "./phonemes";
export { SHAPES_2D } from "./renderer";

const SHAPES = [
  "ship", "rock", "ball", "paddle", "block", "coin", "bullet", "character", "drone", "orb", "crystal",
  "tank", "car", "tree", "building", "boss", "star", "pillar", "wall", "platform",
] as const;
export type ShapeName = (typeof SHAPES)[number];

/** Entity options with a built-in shape: s.add(sprite.rock({ at: [100, 0], speed: 200 })). */
export const sprite = Object.fromEntries(
  SHAPES.map((n) => [n, (o: EntityOpts = {}) => ({ ...o, shape: n })]),
) as Record<ShapeName, (o?: EntityOpts) => EntityOpts>;

// a handle for the browser console and for the tests: kimiGame.stream.status, kimiGame.ads.status()
import { stream as _stream } from "./stream";
import { ads as _ads } from "./ads";
import { VERSION as _version } from "./game";
import { voice as _voice } from "./voice";
try { (globalThis as any).kimiGame = { stream: _stream, ads: _ads, voice: _voice, version: _version }; } catch {}
