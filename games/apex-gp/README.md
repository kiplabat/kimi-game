# Apex Grand Prix

A grand prix racing game made with [kimi/game](../../README.md) on three.js. Twenty-two cars on the real
layouts of the calendar's circuits, whole race weekends (practice, qualifying, sprint weekends, the race),
pit stops, weather, team radio, a career with a team, and a mode where the computer drives every car and
you direct the cameras. Everything is made in code and it runs offline.

**The teams, drivers and liveries are original**, and the sponsors on the cars and around the track are the house brands or the game's own advertisers (see Streaming and adverts). There are eleven invented teams and twenty-two
invented drivers on a grid the size of the current one, racing to the current weekend formats and rules.
The game is not affiliated with Formula 1, the FIA, any team, driver or circuit.

## Play

- In a browser: `npm ci && npm run build` at the repository root, then open `dist/play/apex-gp.html`.
- Desktop (Windows and Linux): see [Desktop app](#desktop-app).
- In KimiLM: it is one of the built-in games.

### Modes

| | |
|---|---|
| **Career** | Sign for one of the eleven teams and take one of its two cars. A 22-round season with both championships, saved between sessions. |
| **Race weekend** | One circuit, the whole weekend. Sprint weekends: practice, sprint qualifying, the sprint, qualifying, the race. Others: three practice sessions, qualifying, the race. |
| **Quick race** | Straight to the grid: choose the circuit, the car, the distance, the weather and where you start. |
| **Time trial** | The track to yourself. |
| **Watch a race** | The computer drives all 22 cars and a director covers the race like a broadcast (below). Take the cameras yourself whenever you like: follow any car, cut between views, listen to its radio, run the race at up to 8×. |
| **Watch a season** | Back to back: the computer plays the whole calendar from the first circuit to the last, every session of every weekend (practice, qualifying, sprint qualifying and the sprint where the weekend has them, the race, the podium), one after another without a key being pressed, with the championship after every round and the next season after the last. Saved after each session. Race distance, speed (real time, 2×, 4×), weather, and whether practice is shown are yours to choose. |

Any session can be simulated instead of driven, and practice can be skipped.

### The broadcast

When nobody is at the wheel, a director (`src/view/director.js`) decides what the picture shows, and it looks at the whole field, not one car:

- before the lights, down the grid row by row; then the start from the helicopter, the middle of the field into the first corners, and the back;
- every close fight up and down the order, with both cars in the picture (and a climbing helicopter for a train of three or more), cutting between the trackside cameras, the helicopter, on board the chasing car and behind it;
- the news as it happens: overtakes, pit stops (always for the front of the race, for the rest when nothing better is going on), yellow flags, retirements, penalties, the fastest lap, the final lap, the chequered flag and then each car to the line;
- in practice and qualifying, the cars on their flying laps and whoever goes fastest;
- a caption for what is on screen (`BATTLE FOR P7 · BEL · LIN +0.4`), live.

A car that has not been on screen for a while climbs the list until it is shown, so all 22 get airtime; the front of the race still gets more than the back. No two races get the same coverage. **V** switches the director off and on; choosing a car or a camera yourself switches it off.

### Controls

| Keyboard | Gamepad | |
|---|---|---|
| W / ↑ | RT | throttle |
| S / ↓ | LT | brake (hold at a standstill to reverse) |
| A D / ← → | left stick | steer |
| Shift | A | deploy the battery (boost) |
| Q | X | ask for a pit stop (or cancel it) |
| T | Y | choose the tyres for the stop |
| C | RB | next camera |
| B | LB | look behind |
| R | | back on the track |
| Enter | B | leave the garage · confirm |
| V | | director on or off (when watching) |
| Tab, [ ] | | watch another car (when watching) |
| + − | | faster, slower (when watching) |
| H | | hide or show the timing |
| Esc / P | Start | pause |

Driving aids (Settings): steering help (off, light, strong), braking help, the racing line on the road,
a pit lane assistant that drives the car from the pit entry to the pit exit, traction control and
anti-lock brakes. Four levels of opponent.

## What is in it

- **Circuits:** the 24 venues of the 2026 calendar as first announced. Two of them were cancelled that
  year; they are left out of a career season (22 rounds) and can be driven on their own. Six are sprint
  weekends. The centre lines are the real layouts, from open map data (see [Credits](#credits)), and each
  lap is within about half a percent of the official length.
- **The rules as they are now:** qualifying in three parts with six cars out in each of the first two;
  sprint qualifying on mediums, mediums and softs; points to the top ten (top eight in a sprint); two
  dry compounds in a dry race; a pit lane speed limit; track limits (three warnings, then five seconds);
  jump starts; blue and yellow flags. The wings open on the marked straights for everyone (straight
  mode), and a car within a second of the one ahead at the line gets overtake mode: more electrical
  power for longer on the next lap.
- **The car:** downforce that grows with speed, a friction circle shared by braking and cornering,
  power-limited acceleration, a battery to deploy and harvest, slipstream, five tyre compounds that warm
  and wear, fuel weight, damage. The computer's drivers use the same car model.
- **The race:** five red lights and a random hold, strategies that differ from car to car, pit stops with
  a crew of twelve (jacks, four wheel guns, tyres off and on, a stop light), double stacking, rain that
  arrives and passes with intermediates and wets, retirements and yellow flags, a classification with
  penalties applied.
- **Team radio:** an engineer who gives the gaps, calls the stops, warns about tyres, weather, flags and
  blue flags, and a driver who answers. Subtitles always; spoken by the system's speech voice where the
  browser has one.
- **Cameras:** chase (near and far), on board, cockpit, nose, front wing, trackside television cameras
  that follow and zoom, a helicopter, an orbit, and a look behind.
- **The podium:** the top three on the steps in their team's overalls, trophies, the spray, confetti,
  the winning team below, an original fanfare.

## Streaming and adverts (0.2.0, 0.3.0)

- **Stream and record** (main menu and pause menu): go live on Twitch, YouTube, Kick, Facebook, TikTok, Restream or any RTMP or WHIP address, on several at once if you like, or record a clip. Sending straight to a service needs the desktop app and [ffmpeg](https://ffmpeg.org) on the computer (Windows: `winget install ffmpeg` · Fedora: `sudo dnf install ffmpeg-free` · Ubuntu: `sudo apt install ffmpeg`); recording and WHIP also work in a browser. With OBS, add the game as a Window Capture. All music and sound is original, so nothing needs muting.
- **Adverts**: the trackside boards, the bridges, the billboards, the banners on buildings and race control, the stand roofs, the podium wall and every car carry Datavera.io, KimiLM, KimiOS and SemaFacts. Online, the game reads [`ads/manifest.json`](../../ads/manifest.json), where advertisers can be given a share of the space ([how](../../ads/README.md)). Settings → Online adverts turns that off. Nothing about the player is sent.
- **0.3.0, streaming**: quality is automatic unless you choose; the stream lowers its own frame rate, and then stops with a message, rather than slow the game or the computer. If a stream fails, the panel's "Details for debugging" shows what happened and opens the log folder.
- **0.3.1, when it goes wrong**: the logs are written by a small program of their own beside the game, so they are there even when the game is not. On Linux they are in `~/.local/state/apex-gp/logs` (the app "Apex Grand Prix logs" opens the folder; `~/.local/share/apex-gp/apex-gp --log` prints them); on Windows in `%APPDATA%\Apex Grand Prix\logs`. `stream.log` is what the stream did, `system.log` is the computer second by second, `last-crash.txt` is the account of a session that did not close properly, and the game shows it the next time it starts. A game that stops answering while streaming has its stream ended after 10 seconds and is closed after 30, so that the computer is not held.
- **0.3.0, adverts**: an advertiser can take particular places (boards, walls, stands, bridges, billboards, buildings, the podium, the results screens, the cars' rear wing, sidepods and nose, the helmets, the tyre sidewalls), be the only one on a place, or take over a team, which then races under its name and colours. Campaigns can be for a region, a language, an hour or a circuit: the computer works that out by itself (Settings → Adverts for my region) and nothing is sent. With no connection, the adverts last fetched stay.
- **Never the same twice**: grids come from a qualifying that can go well or badly for anyone (or start "anywhere", drawn by lot), every new career has its own luck, and the people in each stand, their flags and the crowd at the podium are different every session.
- **Crowds**: the people in the stands move, each on their own; they get livelier at the start, at the flag and when cars pass, flags wave among them, and at night cameras flash.


## 0.3.0

- **No team or driver dominates.** The cars are closer than before, and form moves them: every season the order of the teams is drawn again, a team can start well and fade or grow into the year, each car likes some circuits more than others (fast or slow, street or not), and every team and driver has good and bad weekends. Over forty simulated seasons: 8.5 different winners a season on average (never fewer than 6), the champion wins 28 % of the races on average, nine different champions from six teams, and every team wins races.
- **Change team, and the rest, whenever you like.** In a career's paddock, "Driver and team": your name, three letters, number, helmet colours, race distance, opponents, and a move to any seat in any team, at once. Your points go with you. When a season ends, the next one starts with the team you have or another.
- **Every session goes on exactly where you left it**, in every mode: career, race weekend, quick race, time trial, watching a race, the season broadcast. Leave from the pause menu, close the window, or lose power: the session is kept as it runs (every eight seconds, and at the moment you leave) and resumes from that instant, with every car where it was, its tyres, fuel and damage, the weather, the pit stop in progress and the lights of the start. A driven session waits for you to say "Go on".
- **Nothing is built on the track.** Every building, stand, tower and landmark is tested by its whole footprint against every part of the circuit, pit lane included. Run-off no longer reaches into the pit building.
- **Suzuka's crossover is a bridge** over a cutting, with abutments and parapets; **Monaco has its tunnel**, lit, open to the sea on one side, with the hotel above it. The helicopter and orbit cameras hand over to a chase view inside a tunnel.
- **Landmarks at every circuit** (generic shapes in roughly the right place, no real names or logos): a casino and a swimming pool section at Monaco, a coaster beside the big wheel at Suzuka, the old steel bridge and a hall at Montreal, supertrees and domes at Singapore, a pyramid, a lattice tower and a fountain at Las Vegas, a keep and an old wall at Baku, a jet fountain and a tall mast at Jeddah, and so on.
- **Pit stops line up**: a car is brought onto its marks as it stops, square to the lane, and the crew works round where it stands.

## What it is not

- The scenery captures each place's character: the kind of country, the time of day, night races under
  floodlights, harbours, city blocks, a few generic landmark shapes. It is **not** a survey: buildings,
  stands and trees are not where the real ones are.
- Elevation is approximate. It comes from a few key points per lap, not from measured data.
- Kerbs, run-off and walls are placed by rule from the layout (tight walls on the street circuits, gravel
  or asphalt run-off elsewhere), not copied from the real circuits. Pit lanes are placed beside the
  start straight.
- There is no safety car, no red flag and no formation lap.
- Lap times: the computer's best race laps are within a few percent of real qualifying laps on most
  circuits (see the tests), not a match for them.

## Code

About 4,300 lines. The simulation has no three.js and no DOM, so whole sessions run in node.

| | |
|---|---|
| `src/data/circuits.gen.js` | The centre lines, generated by `tools/circuits.mjs` (10 m samples, scaled to the official length) |
| `src/data/circuits.js` | Laps, time of day, sprint weekends, elevation points, banking, theme, water and landmarks per circuit |
| `src/data/teams.js` | The eleven teams and twenty-two drivers |
| `src/sim/track.js` | A circuit as numbers: heights, banking, walls and run-off, the pit lane, the grid, the racing line (minimum curvature) |
| `src/sim/car.js` | The car, tyres and collisions |
| `src/sim/ai.js` | The speed profile and the computer's drivers |
| `src/sim/session.js` | Practice, qualifying, sprint qualifying, sprint and race: timing, pit stops, weather, flags, penalties, results |
| `src/sim/season.js` | Weekend formats, the calendar, a career, standings |
| `src/sim/radio.js` | Team radio from the session's events |
| `src/view/` | Meshes for the circuit and its scenery, the cars and liveries, people (crews, podium), cameras, HUD, menus, sound, sky and the frame |
| `src/main.js` | The game: sessions, driving, menus |

```sh
npm test                              # includes test/apex-gp.test.mjs: all 24 circuits, races, pit stops, qualifying, rain
node games/apex-gp/tools/circuits.mjs path/to/f1-circuits.geojson   # regenerate the centre lines
```

Useful addresses for looking at things: `apex-gp.html?watch&circuit=monaco&laps=5`,
`?race&circuit=spa&laps=3&wet=wet`, `?quali&circuit=suzuka`.

## Desktop app

```sh
npm ci && npm run build           # at the repository root
cd games/apex-gp/desktop
npm install && npm run dist       # dist/: an installer and a zip (Windows), an AppImage and a tar.gz (Linux)
```

The workflow **Apex Grand Prix desktop** builds both and publishes them as the release `apex-gp-v<version>`
(run it from Actions, or push that tag). On KimiOS, Fedora Silverblue or anywhere without FUSE:

    sh install-linux.sh apex-gp-0.3.1-linux-x64.tar.gz

## Credits

- Circuit centre lines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), © Tomislav Bacinger, MIT licence.
- [three.js](https://threejs.org), MIT licence.
