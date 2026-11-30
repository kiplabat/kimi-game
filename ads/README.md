# Adverts in the games

Every board, billboard, building banner, car sponsor and bus side in the games is a slot. This folder decides what goes in them.

- With no internet, or when nobody has bought space, the slots carry the **house brands**: Datavera.io, KimiLM, KimiOS and SemaFacts, in equal parts. They are built into the engine (`src/ads.ts`), so they always work.
- When the computer is online, each game reads [`manifest.json`](manifest.json) from this folder on GitHub and gives each advertiser the share of the slots that the manifest says. The house brands keep the rest. A change you push here reaches players the next time they start a game (and every 30 minutes while they play).

## Sell a share of the space

1. Add a campaign to `manifest.json` ([`example.json`](example.json) shows two):

   ```json
   {
     "id": "acme-december",
     "advertiser": "Acme Tyres",
     "share": 25,
     "from": "2026-12-01", "until": "2026-12-31",
     "games": ["apex-gp"],
     "creatives": [
       { "brand": "ACME TYRES", "short": "ACME", "tagline": "Grip you can trust",
         "bg": "#101418", "fg": "#ffffff", "accent": "#f0b400",
         "board": "creatives/acme-board.png", "billboard": "creatives/acme-billboard.png" }
     ]
   }
   ```

   | Field | Meaning |
   |---|---|
   | `share` | Percent of the slots, above 0 and up to 100. Several campaigns add up; if they pass 100 they are scaled down together. |
   | `from`, `until` | Optional dates (inclusive). Outside them the campaign is ignored, so you can prepare it early and it ends by itself. |
   | `games` | Optional: `apex-gp`, `sundown-city`. Left out, the campaign runs in every game. |
   | `creatives` | One to eight adverts that take turns in the campaign's slots. |
   | `brand`, `short`, `tagline`, `bg`, `fg`, `accent` | The name and colours. With no artwork the games draw a clean wordmark from these, so a campaign can start before any picture exists. |
   | `mark` | A small logo drawn beside the name. |
   | `board`, `billboard`, `square` | Finished artwork, as PNG or JPEG in `creatives/`: 8:1 for trackside boards (2048×256), 2:1 for billboards (1024×512), 1:1 for squares (512×512). |

2. Check it: `node tools/ads.mjs check`. It prints, per game, how many of 8, 11, 20 and 120 slots each campaign gets.
3. Sign it, if you use signing (below): `node tools/ads.mjs sign ~/kimi-ads-private.jwk`.
4. Commit and push to `main`. That is the release.

To replace a house brand's wordmark with real artwork, add `"house": { "creatives": [ … ] }` to the manifest with all four brands (same fields as above).

## How the slots are shared

Each game asks for a number of slots per group (20 trackside boards, 8 billboards, 11 car sponsors…). For each group the shares are turned into whole slots by largest remainder, so 25 % of 20 boards is 5 boards, and of 8 billboards is 2. An advertiser's slots are spread evenly along the circuit or the city, never bunched. The result is the same on every computer, so you can tell an advertiser exactly what they get.

## Signing (recommended before selling)

Anyone who can push to this repository can change the adverts. Signing means the games only accept a manifest made by the holder of a private key.

```sh
node tools/ads.mjs keygen ~/kimi-ads-private.jwk   # once; the public half is written to ads/key.json
node tools/ads.mjs sign ~/kimi-ads-private.jwk     # after every change; writes ads/manifest.sig
node tools/ads.mjs verify
```

Keep the private file out of the repository. Once `ads/key.json` exists, games built from the repository refuse an unsigned or altered manifest and keep showing what they had. Builds made before the key existed accept unsigned manifests.

## What is measured, and what is not

The games count, on the player's own computer, how long each advertiser was on screen and how many **viewable impressions** that made, by the rule the advertising industry uses for in-game adverts: at least half of the advert on screen, covering at least 1.5 % of the screen, seen at no more than 55°, for one continuous second. `ads.report()` returns those counts.

Nothing is sent anywhere: there is no tracking, no identifier and no advertising network. That keeps the games private and simple, and it means **you do not receive impression numbers from players**. For a first advertiser, sell a share of the space for a period (a sponsorship) rather than a price per impression. If advertisers later ask for delivered-impression reports, the counts in `ads.report()` are ready to be posted to an endpoint of yours, with the player's consent; that would be a deliberate change, and privacy law (consent, a privacy notice) applies from then on.

Inside KimiLM the games run in a sealed frame with no network of their own, so they show the house brands unless KimiLM passes the manifest in (`kimi.ads.get`).
