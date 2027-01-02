# kimi/game

A small game engine written for language models first and people second. It is built on **three.js** (r187) for 3D and **canvas 2D** for 2D. It is made for [KimiLM](https://github.com/kiplabat/KimiLM) and [KimiOS](https://github.com/kiplabat/KimiOS).

A model that writes a game on its own also has to write the game loop, the input handling, collisions, cameras, sound, menus and the computer's player, and it can make a mistake in every one of those. With kimi/game, most of a game becomes a few calls to parts that are written and tested once:

- **Shorter:** a complete game in 12–50 lines; the showcase in about 360 (see [Examples](#examples)).
- **Consistent:** every game gets the same:
  - keys, mouse, touch sticks and gamepads;
  - title card, pause, game over and high scores;
  - synthesised sound and music.
- **Checkable:** the engine reports what is happening, so a builder can be told "3 enemy, none moved" instead of only "no errors".

Every call is the same in 2D and 3D: `sprite.ship()` is a vector ship on a canvas or a low-poly ship in three.js.

## Examples

| | Lines | What it shows |
|---|---|---|
| [`space-dodge`](examples/space-dodge/game.js) | 12 | The example from the top of [REFERENCE.md](REFERENCE.md), unchanged |
| [`paddle-duel`](examples/paddle-duel/game.js) | 48 | 2D: mouse or keys, a computer that predicts bounces, particles, first to 7 |
| [`star-arena`](examples/star-arena/game.js) | ~360 | 3D showcase, described below |
| [`games/sundown-city`](games/sundown-city/README.md) | ~5,200 | An open-world third-person action game: a city you can enter, cars and motorbikes, six weapons with a scope, gang and police AI, missions, day and night. Ships as a desktop app (Windows and Linux) and in KimiLM |
| [`games/apex-gp`](games/apex-gp/README.md) | ~4,300 | A grand prix racing game: 22 cars on the real layouts of the calendar's 24 circuits, practice, qualifying, sprint weekends and races, pit stops with a crew, rain, team radio, a career, nine cameras, and a mode to just watch. The simulation runs in node for tests. Original teams and drivers. Ships as a desktop app and in KimiLM |

Star Arena is a twin-stick arena game. It shows:
- swarms that flock;
- hunters that keep their distance and lead their shots;
- snipers run by a state machine;
- a five-move boss;
- bullet time, dash, combos, power-ups and cover;
- music that follows the fight;
- an autopilot (`T`) that plays the game itself, also running behind the title screen.

Play any example without a server: open `dist/play/<name>.html`. Each one is a single file with three.js and the engine inlined.

## Use

```html
<script type="importmap">{ "imports": { "three": "…/three.module.min.js", "kimi/game": "…/kimi-game.js" } }</script>
<script type="module">
  import { game, sprite, ai, sound } from "kimi/game";
  const g = game({ title: "Space Dodge", mode: "2d" });
  g.scene("play", (s) => { /* … */ });
  g.start("play");
</script>
```

[REFERENCE.md](REFERENCE.md) is the whole API, kept under 2,500 tokens so that it fits in a model's prompt.

## What is inside

| Part | |
|---|---|
| game | Fixed 60 Hz step with interpolation; scenes and a title scene that runs behind the title card. Also: pause (P/Esc, and when the window is hidden), game over with the top five scores, seeded random numbers, slow motion with entities that ignore it, hit-stop and screen flash. |
| input | Keys, mouse, gamepads (with rumble) and touch, mapped to one set of actions. Touch shows virtual sticks and only the buttons the game uses. Control schemes: arrows, wasd, mouse, twin-stick, platformer. |
| physics | Circles and boxes on the play plane, a spatial hash, `hit`/`overlap` events by tag, solids (filtered by tag) with bounce, ground detection and raycasts. |
| ai | Steering (seek, flee, arrive, pursue with lead, wander, separation, orbit, kite, patrol) that can be blended. Also: shooters with line of sight, state machines, A*, minimax with alpha-beta, and `ai.ask` for the person's model with a code fallback. |
| 2D | Canvas renderer with 20 shapes drawn in code; camera follow, zoom and shake; particles, beams, rings, starfield and grid backdrops. |
| 3D | Twenty shape kits built from three.js primitives; neon, night, day, dusk and space presets with a shader grid floor; topdown, chase, orbit, first-person and fixed cameras. Also: pooled meshes, GPU particles, bloom, and quality that drops resolution, bloom and shadows when frames are slow. |
| sound | Web Audio effects and a four-layer music sequencer (drive, calm, tense) with intensity and a muffle for bullet time and pause. |
| ui | Score, text, bars, lives, timers, banners, floating popups, vignette and cards, sized for phones and large screens. |
| report | Entities by tag and how many moved, collisions per second, frame and step time, input in use, render stats, warnings and errors. F3 shows it on screen; it is also posted to a parent window as `kimi-game:report`. |
| storage | High scores through KimiLM's `kimi.storage`, then localStorage, then memory. |

## 0.2: for big 3D games

Sundown City needed the engine to step aside where a game wants its own look, and to scale to a whole city:
- **Custom look:** preset `"custom"`, a manual camera, `setPipeline` for your own post-processing, and `onQuality` events.
- **Input:** pointer-lock mouse look (`input.look()`, with a free-look fallback), the wheel, and replaceable bindings. Mouse buttons now use mouse events, so you can click to shoot while holding right-click to aim.
- **3D raycasts:** `s.ray3` against boxes, standing capsules (with head shots) and spheres, through a hash broadphase.
- **Colliders:** invisible colliders (`hidden`), and solids filtered by tag.
- **Static things:** kept in their own hash, so a city of about 1,800 colliders costs little per step.

## 0.3: big worlds that run on integrated graphics

Rendering a city on a laptop's integrated GPU is about drawing less, less often, at the right resolution:
- **`g.three.instances()`:** thousands of copies of one thing in one draw call, culled per copy every frame. Copies within `near` metres stay drawn so their shadows don't vanish behind the camera.
- **`g.three.bake(group)`:** static meshes merged into one mesh per material per ground cell. A street costs a few draw calls, and cells off screen are skipped.
- **Entity `cull`:** meshes past a distance are not drawn (`g.three.cullDistance` sets it for all).
- **Adaptive resolution:** quality now moves down a ladder that lowers the resolution before it drops effects (shadows, bloom). A setting that holds for 20 s is kept for the next start, so a machine measures itself once. `onScale(fn)` gives the scale to a game's own pipeline.
- **Shadows** are redrawn every frame at high quality and every other frame below. `shadowEvery(n)` overrides this.
- **Paused games** redraw five times a second instead of every frame.
- **The report** shows CPU draw time, GPU time (where the browser exposes timer queries), the resolution scale, shadow redraws per second, instances drawn out of the total, and culled entities. Frame time is no longer clamped at 100 ms, so a slow machine shows its real numbers.

## 0.4: templates, generated media, cached shadows

- **Templates** (`templates/<kind>/game.js`): a whole working game of each common kind, in 50–90 lines on the engine:
  - `paddle`, `shooter`, `platformer`, `racer` (3D), `maze` (A*), `board` (minimax), `tower` (tower defence), `sports` and `arena3d` (3D);
  - each is built to `dist/play/template-<kind>.html` to try;
  - each is also built to `dist/templates/<kind>.html`, a KimiLM-ready page;
  - `dist/templates/index.json` lists them.
  
  A model that starts from the closest template only changes what was asked, so it writes a game several times faster than one it starts from nothing. KimiLM's App builder starts every new game this way.
- **`media`** (scope G3):
  - Inside KimiLM, `media.image(prompt)` and `media.music(prompt)` use the person's own image and music models; anywhere else they resolve null, and the game keeps its code-made look.
  - `g.three.texture(url)` and `sound.track(url)` load the results.
- **Cached shadows:** `g.three.shadowEvery(Infinity)` plus `refreshShadows()`. The sun's map is redrawn only when the game asks.
- **WebGPU probe:** the report says whether the browser could draw with WebGPU. The engine still draws with WebGL 2 everywhere.

## 0.5: mouse look that always captures

- `input.lockPointer()` asks again on the next press when the browser refuses a capture (a capture asked for after a long load is refused, because the click that started the game is too old by then), asks for raw mouse movement where the browser offers it, and no longer stays in free look once a capture has succeeded.
- While the mouse is not captured, free look also turns when the cursor rests near an edge of the game, so the view can always go all the way round.
- Apex Grand Prix (`games/apex-gp`) is built on the same pieces as Sundown City: preset `"custom"`, a manual camera, its own pipeline, the engine's input, storage and adaptive quality.

## 0.6: live streaming, adverts that can be sold, crowds that move

- **`stream`** (`src/stream.ts`): record a clip, or go live on one service or several at once. Twitch, YouTube, Kick, Facebook, TikTok, Restream and any other RTMP address go out through the desktop apps (their shell pipes the encoded picture to ffmpeg, one process per destination, so a service that refuses or drops out ends alone); any WHIP address (WebRTC, RFC 9725) works from a browser too. Every destination gets the chosen quality up to what it accepts (from 720p30 at 3 Mbps to 1440p60 at 24 Mbps); a service that takes less gets a copy re-encoded for it. The picture is the whole window with the game's panels. `stream.panel(root)` is the ready-made screen, `stream.badge(root)` the LIVE mark.
- **`ads`** (`src/ads.ts`, `ads/`, `tools/ads.mjs`): every board, billboard and sponsor comes from one place. Offline, and by default, they are the house brands: Datavera.io, KimiLM, KimiOS and SemaFacts. Online, the games read `ads/manifest.json` from this repository, where each campaign has a share of the space in percent, dates, the games it runs in and its artwork; slots are shared out the same way on every machine and the house keeps the rest. A manifest can be signed (ECDSA P-256), the last one is kept for offline play, and viewable impressions are counted on the device by the industry's rule (half the advert on screen, 1.5 % of the screen, within 55°, one second). Nothing about the player is sent. [`ads/README.md`](ads/README.md) is the operator's guide.
- **`crowd`** (`src/crowd.ts`): a crowd on one surface in one draw call, where every figure bobs and sways on its own, a wave runs along the stand, the stand shimmers from far away and camera flashes go off at night; waving flags as one instanced mesh.
- `desktop/shell.cjs` and `desktop/preload.cjs`: the Electron shell both games share (window, network gate, capture of the game's own window without a prompt, the ffmpeg sender, stream keys in the system keychain).
- Sundown City 0.4.0 and Apex Grand Prix 0.2.0 use all three.

## 0.7: streaming that cannot overload the computer, adverts an advertiser can choose

- **`stream`**: the picture is encoded in the page one frame at a time (WebCodecs, in software on Linux), and a frame is dropped the instant the encoder or a service falls behind, so nothing ever queues up. Sound goes as it is and is encoded once per destination. Every two seconds the sender measures itself; if it cannot keep up it lowers the frame rate (to a half, then less), and if that is not enough it stops the stream with a plain message instead of taking the game and the desktop down with it. The shell stops it too if the page goes quiet or memory climbs. Quality is "Automatic" by default, chosen from what the computer manages. Kick's address is completed (`…live-video.net` → `:443/app`). Everything about a stream is written to `logs/stream.log` in the app's data folder (keys masked); the panel shows it under "Details for debugging". `src/mkv.ts` is the small container writer.
- **`ads`** (manifest v2, [ads/README.md](ads/README.md)): an advertiser chooses **placements** (boards, walls, stands, bridges, billboards, buildings, the podium, the screen, the cars' wing, sidepods and nose, helmets, tyre sidewalls, vehicles) with its own share on each, can be **exclusive** on one, can refuse to stand beside a **category**, and can take over **a whole team**, which then races under its name and colours. A campaign can be for **a region or country, a language, hours of the day, a circuit, a platform**: every device gets the same manifest and decides for itself from its clock's time zone and system language; nothing is sent. The manifest and its pictures are kept on the device (IndexedDB), so **offline the adverts last fetched stay until the next connection**. Counts are kept per placement. `tools/ads.mjs` gained `inventory`, `plan` (what one device would show) and conflict warnings in `check`.
- Apex Grand Prix 0.3.0 and Sundown City 0.5.0 use both.

## 0.8: voices

- **`voice`** ([REFERENCE.md](REFERENCE.md)): speech made inside the page, so that it is part of the game's own sound and a stream carries it. `voice.say("Lights out!", { speaker, rate, priority, channel, effect: "radio" })`; one line at a time, the most important first, old news dropped; `voice.speaking` to turn other sounds down; a caption for every line. The speech model (a Piper voice, MIT, trained on the VCTK corpus, CC BY 4.0, run with ONNX Runtime Web, MIT) is a **voice pack** beside the game, `dist/voice/`: `npm run build` makes its worker, `node tools/voice/fetch.mjs` fetches the model (77 MB, not kept in this repository), and the desktop builds put it in the app. Without a pack every line is still shown as a caption for as long as it would have been spoken, so a game is written once. Text becomes sounds without a phonemizer at run time: a game gives the pronunciations of its own words (`tools/voice/lexicon.py` makes the list), numbers and times are read as words, and an unknown word is spelt out by rule. [tools/voice/README.md](tools/voice/README.md).
- **`ads`**: a team an advertiser takes over can have its own logo (`team.logo`); `ads.picture(path)` gives a loaded picture.
- The desktop shell hands the voice pack to the page (`kimiDesktop.voice.read`).
- Apex Grand Prix 0.4.0 uses all of it: commentary, radio, spoken screens, replays, incidents and marshals, corner names. Sundown City 0.5.2 is rebuilt on 0.8.

## 0.9.0

- **`g.alpha`**: how far the picture is between two steps (0..1). A game that draws its own things in a custom pipeline places them between where they were one step ago and where they are now by this much; without it movement stutters on any screen that is not at exactly 60 Hz. The engine's own entities were already drawn this way.
- **`voice`**: every sentence is brought to the same loudness (`levelSpeech(pcm)`), because the speakers of the pack differ a good deal.
- **`ads`**: a placement `wheel` (the wheel covers of a team's cars).
- Apex Grand Prix 0.5.0 uses all three: see [its notes](games/apex-gp/README.md).

## 0.7.1: a black box beside each desktop game

**The crash is found and fixed.** While its window is captured, Electron draws the mouse pointer into the picture itself, in its main process. In Electron 39 on Linux that code (`wm::GetCursorData`, `ui/wm/core/cursor_util.cc`) ends the whole app the first time the mouse moves over the game with one of the system's own pointers showing. That is why a stream died after one second or after a minute: it lasted until the mouse moved. It was found from the kernel's line in the journal (`trap invalid opcode … apex-gp[890c96e…]`), Electron's published symbols, and a reproduction (a stream under Xvfb, a moved pointer: exit by SIGILL every time). A pointer the page supplies as a picture does not take that path, so from just before the window is captured until two seconds after it is let go, every pointer on the page is the game's own (`ownPointers` in `src/stream.ts`). The same reproduction, and the real game with the mouse wandering through live, stop, live again and a recording, now run to the end.

The streams also ended with the whole app gone, and with it the panel that was meant to show why. So the record no longer depends on the game:

- **`desktop/blackbox.cjs`** runs as a process of its own from the moment the app starts. It writes the logs (flushed to the disk line by line, so they survive the power button) and watches from outside. Every second while streaming it notes the load, free memory, swap, memory / processor / disk pressure, each of the game's processes and what it holds, and how long ago the game last answered.
- If the game stops answering while streaming, it ends the stream's senders after 10 seconds; after 30 seconds it closes the game, so that the computer is given back without a forced restart.
- If the game ends without saying goodbye, it leaves `last-crash.txt`. At the next start the game shows it ("The game did not close properly last time"), with Copy and "Open the log folder".
- **The logs are in one folder outside the game**: `~/.local/state/<game>/logs` on Linux (`%APPDATA%\<Game>\logs` on Windows): `stream.log`, `system.log`, `last-crash.txt`, and the last six `crash-….txt`. `<game> --log` prints them without opening the game; the Linux installer adds a "… logs" entry to the apps that opens the folder.
- **Memory**: the shell refuses to go live with under 450 MB free, warns under 1.2 GB, and stops the stream when memory is nearly gone or under heavy pressure, before the system closes the game.
- A quality chosen before this version goes back to **Automatic** once; Automatic has a 480p · 30 fps step for a game drawing fewer than 24 frames a second; a chosen 60 fps is sent as 30 when the game itself draws fewer than 40.

## Kimi Lab

[`apps/kimi-lab`](apps/kimi-lab/README.md) is a virtual test bench that ships with KimiLM beside the games: a wind tunnel, and benches for wind turbines, engines, battery and motor cooling, silencers, rockets, materials, lift in any fluid, radiation, particle accelerators, fusion, machines to take apart, and a whole nuclear plant with its control room, safety systems and surroundings. Open `dist/play/kimi-lab.html` in any browser to use it.

## Build and test

```sh
npm install
npm run build     # dist/kimi-game.js (three external), .min.js, dist/play/*.html
npm run check     # TypeScript
npm test          # physics, AI, scene, culling, bake, adverts and streaming tests (node, no browser)
node tools/ads.mjs check   # validate ads/manifest.json and show who gets how many slots
# templates: open dist/play/template-<kind>.html
npm run serve     # then open http://localhost:8080/examples/star-arena/
```

The engine is TypeScript; games are plain JavaScript. `dist/kimi-game.js` leaves only the bare `three` import to the page's import map, and the post-processing addons are bundled in. This means KimiLM's existing three.js entry is enough.

## Licence

Apache-2.0. three.js is MIT.
