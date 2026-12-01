# makefun-token-radar-01

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/shubings/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/shubings/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's "Build the best token launch radar" bounty (token-radar-01), $1,325 in USDC. Entries close 2026-12-14 18:00 Beijing time.

## What this radar does

There is no live feed here, and that is deliberate. The competition hands every entry the same sealed snapshot: 758 protocols from DefiLlama, fetched 2026-11-14, each with ten fields — TVL, 7-day TVL change, market cap if a token already trades, the day tracking started, and which chains it runs on. Forty of them form the watchlist: big (TVL over $50M), with no token yet, and not a wrapped, staked or bridged product.

This program reads that snapshot and answers one question for each protocol that has no token yet: if it launched one today, what would it plausibly be worth? It writes a ranked board of 200 protocols, a static dashboard to explore it, and a dossier the judge reads. It runs offline, in a sandbox, twice, and both runs must produce identical bytes.

## How the value is estimated (model v2)

A flat multiple would price a lending market and a bridge the same for the same TVL, and the snapshot says that is wrong: live-token protocols that already trade carry very different market-cap-to-TVL ratios by category (lending near 0.13x, dexes near 0.34x, liquid staking near 0.03x, the whole live set at a median near 0.25x). So the model prices each protocol against its own category's traded comps, shrunk toward the overall median so one odd token cannot set its category's price, then adjusts:

- **growth** tapers off: a +11% week earns about +6%, +30% about +15%, and even a +4,448% week caps near +45%;
- **maturity** rises with the years a protocol has run with no token;
- **risk** haircuts single-chain, very young, or thin protocols, down to about 0.69x.

Implied value is TVL x reference x growth x maturity x risk. Every protocol also gets a seven-step farm plan — what to do, why it counts, what it costs, and how long it takes — generated from its category, chains, size and age. The dashboard prints the reference table and the factor breakdown of every row, so the arithmetic can be checked against the snapshot.

## The dashboard

A static page, no framework and no network. It splits the board into the 40 watchlist rows, 160 early finds below the floor, and the 24 live-token protocols set aside (whose mcap/TVL ratios are what price the board). It sorts and filters, and every row opens a drawer with the five-factor breakdown, a waterfall of how the number is built, and the farm plan.

## Run it locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Node 22 or newer, standard library only. Output goes to `out/`: `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/` (the static page), `screenshots/` (board, detail and filtered views), and `dossier.json` (the judge's summary, rebuilt from the same output).

## Layout

- `main.ts` — entrypoint: reads the snapshot, scores the board, writes the outputs.
- `lib/model.ts` — the scoring model (v2) and the farm-plan generator.
- `dashboard/` — the static dashboard: `index.html`, `app.css`, `app.js`. No network, no framework.
- `screenshots/` — the three views the dossier carries.
- `vendor/makefun-board.ts` — the vendored library that builds `dossier.json`.
