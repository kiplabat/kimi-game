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

## A steady picture, landmarks, new cars, more to hear (0.5.0)

- **The picture no longer trembles.** The simulation moves in steps of 1/60 s and the screen draws when it can, so a car used to move one step in some frames and two in others, and every camera that does not ride on the car showed it as a tremor (most of all the view from above). The cars are now drawn between two steps (`view/between.js`, with the engine's new `g.alpha`), and no camera is tied to the screen's rate any more. Measured in a simulated race at 47 pictures a second: the background's jump from frame to frame went from 6.5 px to 0.6 px in the view from above, and from 17 px to 1.3 px behind the car.
- **The view from above** is held by a point on the ground, a direction and a height that each move smoothly, and turns with the road, not with the car's own heading; it could swing through the point above the car in slow corners and spin the picture. In a town it looks nearly straight down from above the roofs. It cuts (instead of swooping) into and out of a tunnel.
- **Trackside cameras** stay with a car for as long as they have it; the camera on a wire that fills in when none can see the car follows it smoothly (it used to jump along the track every 0.4 s); cameras on a stand or in the air no longer shake with the car.
- **Landmarks**: about 150 across the 24 circuits, with 31 new kinds (`view/landmarks.js`): a chapel and a grand hotel in the harbour town, colonnaded palaces, a bell tower, a memorial of four columns, a playing field in the middle of a city, an airfield's runway, hangars and control tower, a bull leaping through a steel arch, hillsides full of people, a stream under the track, a second pit building, earthworks, rows of palms, ponds with pavilions, a marina that has never seen water, a roof over a stadium, a great bridge in the distance, a flag on a very tall pole, an observation tower with a veil of red tubes, towers outlined in light, houses up a hillside, turbines at sea, a saw-toothed mountain on the horizon. None carries a name or a sign. They are placed by a corner's name (`at: "Casino"`) and before anything else is built, so the stands and the ordinary buildings fit round them; nothing is ever put on the track.
- **Cars**: a new shape (`view/carmodel.js`): a smooth body with an airbox and undercut sidepods, a front wing of four curved elements, a rear wing with a beam wing and swan neck, floor and diffuser, mirrors, a steering wheel in the cockpit view. The livery now has three views (above, right, left), so numbers and sponsors on the sides are read from the side; the paint has a clear coat from High.
- **Wheels carry adverts**: every wheel has a cover in the colours of whoever has taken that team's wheels (placement `wheel`; the house brands by default), with the name round it, and the sidewall carries the compound's stripe and the tyre supplier's name (the cover's, when nobody has taken the tyres). A wheel turning fast is drawn as a blur.
- **It costs less to draw**: a car close up is 10 draw calls (it was about 24) and a car that is small in the picture 3; only the 4 / 6 / 8 / 12 biggest cars in the picture (Low to Ultra) are drawn in full. The big wheel is one mesh (it was 33). With the whole grid in shot: about 260 draw calls where there were 600, and about the same number of triangles.
- **Sound**: Settings has **Cars and circuit** and **Commentators and radio** beside the overall volume. The voices were faint because they went through the same compressor as the engines, which pushed them down; they have their own now, every sentence is brought to the same loudness (the speakers of the voice pack differ a good deal), and the cars are turned down further while somebody speaks.
- **More commentary**: three lines about each of the 24 places, said when it is quiet; gaps that close, a leader getting away, cars off the road, the leader among the backmarkers, tyres that are finished, where a car rejoins after its stop; tyres, top speeds, team-mates in the points and the fights further back when nothing else is happening; more ways of saying the common things. It speaks after 8 quiet seconds (it was 11).

## Voices, replays and incidents (0.4.0)

- **Commentary**: a lead commentator and an expert call the session as it happens: the start, duels and overtakes (with the corner by name), crashes, contact, punctures, broken wings, engine and other failures, yellow flags, the marshals at work, pit stops, penalties given and served, the last lap and the finish. In practice and qualifying they follow the laps: who goes out, who starts a flying lap, purple, green and yellow sectors, who goes fastest, who is in the drop zone, pole. They know the championship, the last race and what has happened so far this weekend. Every line is written for this game.
- **The race engineer and the driver** speak on the radio of the car the camera is on, and an **announcer** reads every menu, result and table and calls the podium. Settings: commentary on or off, one of three commentary teams, radio voices, screens read aloud, captions. Whatever is spoken is also shown as a caption, and the cars are turned down a little while somebody speaks.
- **The voices are computer-generated** and are made inside the game (a speech model run in the page), so they are part of the game's own sound: a stream or a recording carries them. They come with the desktop app as a voice pack (about 90 MB). A copy without the pack, and the game inside KimiLM, shows every line as a caption instead. Credits: `voice/NOTICE.txt` beside the app.
- **Corners have their names**: every turn of every circuit has its number, and its name where it has one (Sainte Devote, Eau Rouge, Parabolica, Copse, 130R…), placed on the lap from the track itself. The name shows as the car arrives and the commentators use it. (`tools/corners.mjs` is where they are written down and checked.) Monaco and Silverstone now start where they really do; Monaco's tunnel, harbour and casino are in their places.
- **Sector timing**: a panel shows the lap of the car on screen, sector by sector: purple for the best of anyone, green for a personal best, yellow for slower.
- **Things go wrong**: a hard hit with the wall spins the car or ends its race, cars that collide can spin, lose a wing or pick up a puncture, a tyre can let go, engines, gearboxes, hydraulics, brakes and suspension fail (with smoke), and pieces are left on the track. The stewards give five seconds for causing a collision; a penalty is served at the next stop.
- **Marshals**: a stranded car is reached by marshals and a recovery vehicle, lifted and taken behind the barrier; debris is swept up. The sector is under yellow until they are done.
- **Replays**: when the game is being watched, crashes, contact, punctures, failures, overtakes at the front, the start and the finish are shown again in slow motion while the race goes on, with the commentators talking over them. When you drive, the pause menu has "Replay" for the last twenty seconds.
- **Cameras**: cameras set into the track that the cars pass over; trackside cameras now stand on the track's side of the fence and are only used when they can see the car, so the picture is never of a wall.
- **Pit lane**: a proper way in and a way out, which the drivers follow; no more turning at the barrier.
- **Team logos** on the cars and beside every name in the tables. An advertiser who takes a team can rename it and supply its logo (`team.logo` in the manifest).
- **After a race or a sprint**: the classification with the points scored, then the drivers' championship (what each scored here, and the total), then the constructors' the same way.
- Not in this version: a safety car and red flags. Incidents are handled under yellow flags.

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
| `src/view/between.js` | The cars as they are drawn: between two steps of the simulation, so the picture is steady at any screen rate |
| `src/view/carmodel.js`, `carview.js` | The car's shape in two levels of detail; its livery (three views), wheels, helmet |
| `src/view/landmarks.js` | The newer kinds of landmark (`scenery.js` has the first set); `src/data/places.js`: what the commentators say about each place |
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

    sh install-linux.sh apex-gp-0.5.0-linux-x64.tar.gz

## Credits

- Circuit centre lines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), © Tomislav Bacinger, MIT licence.
- [three.js](https://threejs.org), MIT licence.
