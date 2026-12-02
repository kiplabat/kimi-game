# Adverts in the games

Every board, billboard, building, bridge, car, tyre, helmet and bus side in the games is ad space. This folder decides what goes on it.

- With no internet, or when nobody has bought space, everything carries the **house brands**: Datavera.io, KimiLM, KimiOS and SemaFacts, in equal parts. They are built into the engine (`src/ads.ts`), so they always work.
- When the computer is online, each game reads [`manifest.json`](manifest.json) from this folder on GitHub and gives each advertiser what the manifest says. The house brands keep the rest. A change you push here reaches players the next time they start a game (and every 30 minutes while they play).
- The adverts last fetched, with their pictures, stay on the player's computer. **With no connection the game goes on showing them until the next time it is online**, and each campaign still ends on its own last day.

## What an advertiser can choose

`node tools/ads.mjs inventory` prints this list from the games themselves.

| Placement | Where | Apex Grand Prix | Sundown City |
|---|---|---|---|
| `board` | Boards standing beside the track | 12 (permanent circuits) | |
| `wall` | On the walls of a circuit | 12 (street circuits) | |
| `stand` | The front of the grandstand roofs | 4 | |
| `bridge` | Bridges over the straights, facing the cars | 4 | |
| `billboard` | Billboards on posts | 5 | 8 |
| `building` | On buildings and race control | 3 | |
| `podium` | The wall behind the podium, after every race | 8 | |
| `screen` | With every classification and championship table | 1 | |
| `car.wing` | Across the rear wing of both cars of a team | 11 teams | |
| `car.sidepod` | The name on both sidepods | 11 teams | |
| `car.nose` | The name on the front wing | 11 teams | |
| `helmet` | The name on both drivers' helmets | 11 teams | |
| `wheel` | The name round the covers of all four wheels of both cars of a team, in the advertiser's colours | 11 teams | The house brands are on them by default |
| `tyre` | The name round the sidewall of every tyre on the grid | 1 supplier | With no supplier, a sidewall carries the name on its wheel's cover |
| `vehicle` | The sides of the minibuses in traffic | | 6 |
| `team` | **A whole team under the advertiser's name and colours** | 11 teams | |

`"car"` in a manifest means all three parts of the car.

## Sell space

Add a campaign to `manifest.json`. [`example.json`](example.json) has one of each kind.

```json
{
  "v": 2,
  "campaigns": [
    {
      "id": "safiri-east-africa",
      "advertiser": "Safiri Mobile",
      "share": 40,
      "placements": ["board", "wall", "billboard", "vehicle", "car.sidepod"],
      "category": "telecom",
      "target": { "regions": ["east-africa"], "languages": ["en", "sw"] },
      "from": "2026-12-01", "until": "2026-12-31",
      "creatives": [
        { "brand": "Safiri Mobile", "short": "SAFIRI", "tagline": "Stay close, wherever you are",
          "bg": "#0a7d4f", "fg": "#ffffff", "accent": "#ffd23f",
          "board": "creatives/safiri-board.png", "billboard": "creatives/safiri-billboard.png" }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `share` | Percent of each placement it runs on, above 0 and up to 100. Campaigns add up; past 100 they are scaled down together. |
| `placements` | Where it runs. Left out, it runs everywhere except whole teams. |
| `shares` | A different percentage for one placement: `{ "board": 30, "podium": 100 }`. |
| `exclusive` | Placements where it is the only advertiser. Nobody else is shown there, not even the house brands. |
| `category`, `excludes` | What it sells, and the categories it will not stand beside. A bank with `"excludes": ["bank"]` never shares a placement with another bank. |
| `priority` | Who goes first when two campaigns cannot both have something. Higher first. Without it: a campaign for a particular audience goes before one for everybody, then the order in the file. |
| `target` | Who sees it (next section). Left out: everybody. |
| `team` | Takes over a team (below). |
| `from`, `until` | Optional dates, inclusive. Prepare a campaign early; it starts and ends by itself. |
| `games` | Optional: `apex-gp`, `sundown-city`. Left out, every game. |
| `creatives` | One to eight adverts that take turns. `brand`, `short`, `tagline`, `bg`, `fg`, `accent` give a clean wordmark with no artwork at all. `mark` is a small logo. `board` (8:1, 2048×256), `billboard` (2:1, 1024×512) and `square` (1:1, 512×512) are finished artwork in `creatives/`, PNG or JPEG. |

A manifest with `"v": 1` and none of the new fields still works as before.

### Who sees it: `target`

```json
"target": { "regions": ["KE", "east-africa"], "notRegions": ["ET"], "languages": ["en", "sw"],
            "scenes": ["monaco"], "hours": [18, 23], "platforms": ["desktop"] }
```

| Part | Matches |
|---|---|
| `regions`, `notRegions` | Countries by two capital letters (`KE`, `DE`, `BR`) and regions: `africa`, `east-africa`, `west-africa`, `north-africa`, `southern-africa`, `central-africa`, `middle-east`, `europe`, `asia`, `north-america`, `south-america`, `latin-america`, `oceania`. |
| `languages` | The language of the player's system: `en`, `sw`, `pt-br`. |
| `scenes` | A place inside the game. In Apex Grand Prix, the circuit: `monaco`, `monza`, `suzuka`… |
| `hours` | Local hours of the day, from and until. `[22, 4]` runs across midnight. |
| `platforms` | `web`, `desktop` (the installed game) or `kimilm`. |

Every part given must match. **The choice is made on the player's computer.** Everybody receives the same manifest; the computer works out its own region from the time zone of its clock (and, where that is not enough, the language of the system) and shows what fits. It asks no server where it is, and it sends nothing. A player can turn this off in Settings ("Adverts for my region"), and then sees only the campaigns meant for everybody.

What this cannot do: age, sex, income or interests. The games do not know them and do not ask.

### A team under the advertiser's name: `team`

```json
{ "id": "northbank-team", "advertiser": "Northbank", "share": 100,
  "placements": ["team", "podium"], "shares": { "podium": 25 },
  "team": { "name": "Northbank Racing", "short": "Northbank", "livery": ["#0b3d91", "#ffffff", "#f2b705"], "logo": "northbank/logo.png" },
  "creatives": [ { "brand": "Northbank", "bg": "#0b3d91", "fg": "#ffffff" } ] }
```

One of the eleven teams races as "Northbank Racing" in those three colours (body, second colour, wings): on both cars, over its garage, in the timing tower, the results and the championship. `logo` (a square picture beside the manifest, optional) is the team's logo on its cars and beside its name in every table; without it the campaign's `mark` is used, and without that an emblem is drawn from the team's colours and initial. Its cars carry the advertiser on the wing, the sidepods, the nose and the helmets. The team keeps its drivers, its pace and its points; only the name and the paint change, and they change back when the campaign ends. `"team": { "id": "kestrel", … }` asks for a particular team (`meridian`, `halcyon`, `northwind`, `kestrel`, `solstice`, `tidewater`, `volta`, `aurora`, `ironbark`, `cinder`, `zenith`); without it the game gives the next free one, from the end of that list.

## Check before publishing

```sh
node tools/ads.mjs check                       # is it valid, what clashes, who gets what in every game
node tools/ads.mjs plan --game apex-gp --zone Africa/Nairobi --lang en-KE --hour 20 --scene monaco --on 2026-12-24
node tools/ads.mjs inventory                   # what there is to sell
```

`check` warns when two campaigns each want a placement to themselves, ask for the same team, will not stand beside each other, or sell more than the whole of a placement. `plan` shows exactly what one player would see: a region, a language, an hour, a circuit, a date.

Then sign it, if you use signing (below), and commit and push to `main`. That is the release.

## How places are shared

Each placement is shared out on its own. The shares become whole places by largest remainder: 40 % of 12 boards is 5 boards. An advertiser's places are spread evenly along the circuit or the city, never bunched. The result is the same on every computer that matches the same campaigns, so you can tell an advertiser what they get.

A placement with a single place (the tyres, the screen) goes to whoever has the largest share of it. Sell those as `exclusive`.

To replace a house brand's wordmark with real artwork, add `"house": { "creatives": [ … ] }` to the manifest with all four brands.

## Ways to package it

- **Title partner of a team**: `team`, with `podium` for the photographs.
- **Official tyre**: `tyre`, exclusive, for a season.
- **Circuit partner**: `bridge`, `stand` and `building`, with `"scenes": ["monaco"]`.
- **A country or a region**: boards, walls and billboards with `regions`. The same boards can be sold again in another region.
- **An evening campaign**: `hours`.
- **Category exclusivity**: `category` with `excludes`, so that a rival is never beside it.

## Signing (recommended before selling)

Anyone who can push to this repository can change the adverts. Signing means the games only accept a manifest made by the holder of a private key.

```sh
node tools/ads.mjs keygen ~/kimi-ads-private.jwk   # once; the public half is written to ads/key.json
node tools/ads.mjs sign ~/kimi-ads-private.jwk     # after every change; writes ads/manifest.sig
node tools/ads.mjs verify
```

Keep the private file out of the repository. Once `ads/key.json` exists, games built from the repository refuse an unsigned or altered manifest and keep showing what they had. Builds made before the key existed accept unsigned manifests.

## What is measured, and what is not

The games count, on the player's own computer, how long each advertiser was on screen and how many **viewable impressions** that made, by the rule the advertising industry uses for in-game adverts: at least half of the advert on screen, covering at least 1.5 % of the screen, seen at no more than 55°, for one continuous second. The counts are kept per advertiser and per placement (`ads.report()`). Adverts on the cars, the tyres, the helmets, the podium and the screen are not counted yet: only the boards, bridges, stands, billboards and buildings are.

Nothing is sent anywhere: there is no tracking, no identifier and no advertising network. That keeps the games private and simple, and it means **you do not receive impression numbers from players**. Sell space for a period (a sponsorship) rather than a price per impression. If advertisers later ask for delivered-impression reports, the counts in `ads.report()` are ready to be posted to an endpoint of yours, with the player's consent; that would be a deliberate change, and privacy law (consent, a privacy notice) applies from then on.

Inside KimiLM the games run in a sealed frame with no network of their own. KimiLM fetches the manifest and its pictures for them (`kimi.ads.get`) and keeps the last copy for when there is no connection.
