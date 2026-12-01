# makefun-token-radar-01

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/shubings/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/shubings/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's "Build the best token launch radar" bounty (token-radar-01), $1,325 in USDC. Entries close 2026-12-14 18:00 Beijing time.

## What this radar does

There is no live feed here, and that is deliberate. The competition hands every entry the same sealed snapshot: 758 protocols from DefiLlama, fetched 2026-11-14, each with ten fields — TVL, 7-day TVL change, market cap if a token already trades, the day tracking started, and which chains it runs on. Forty of them form the watchlist: big (TVL over $50M), with no token yet, and not a wrapped, staked or bridged product.

This program reads that snapshot and answers one question for each protocol that has no token yet: if it launched one today, what would it plausibly be worth? It writes a ranked board of 200 protocols, a static dashboard to explore it, and a dossier the judge reads. It runs offline, in a sandbox, twice, and both runs must produce identical bytes.

## How the value is estimated (stage 1)

The first version keeps the house starter's model: implied value starts from TVL, is nudged by the 7-day growth, and is weighted by how long the protocol has been running without a token. Every protocol also gets a six-step farm plan — what to do, what it costs, and how long it takes — generated from its category, chains, size and age. The model, the farm plans and the page are all due to be reworked in stage 2; this version exists to prove the full round trip passes the gate.

## Run it locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Node 22 or newer, standard library only. Output goes to `out/`: `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/` (the static page), `screenshots/` (board, detail and filtered views), and `dossier.json` (the judge's summary, rebuilt from the same output).

## Layout

- `main.ts` — entrypoint: reads the snapshot, scores the board, writes the outputs.
- `lib/model.ts` — the scoring model and the farm-plan generator.
- `dashboard/` — the static dashboard: `index.html`, `app.css`, `app.js`. No network, no framework.
- `screenshots/` — the three views the dossier carries.
- `vendor/makefun-board.ts` — the vendored library that builds `dossier.json`.
