# Privateer

A browser management sim about running an amateur stage rally team in the US and Canada: a day job, limited time off, a used car, and a long tow.

This is **v0.1**. It runs entirely in the browser, with no server, account or API key.

## Run it

```sh
npm install
npm run dev        # development server
npm run build      # static site in dist/
npm run preview    # serve dist/
npm test           # unit and full-career tests
npm run typecheck
```

`dist/` uses relative paths, so it can be hosted in any folder of a static site.

## Saves

Careers autosave to IndexedDB in the current browser. Each career is its own slot. Use **Save and menu** to export JSON, and the title screen to import it. Importing never overwrites an existing career.

## How the code is organized

| Path | What it holds |
|---|---|
| `src/data` | Rallies, cars, jobs, costs, names, cities and map shapes. Balance numbers live in `constants.ts`. |
| `src/sim` | The simulation. Plain functions over one JSON state (`types.ts`), with no React or browser code. |
| `src/ui` | React screens, the store, and IndexedDB storage. |
| `tests` | Vitest tests, plus `bot.ts`, which plays whole careers automatically. |
| `tools` | `balance.mjs` prints averages over many automated careers. `build-geo.mjs` rebuilds cities and distances. |

- All randomness comes from a seeded generator stored in the save, so the same seed and choices give the same career.
- `post` in `src/sim/core.ts` is the only function that changes cash, and it always writes a ledger entry.
- The UI runs each action on a copy of the state and keeps it only if the action succeeds.

## Real data and estimates

The rallies are real ARA, NRS and CRC events. Dates follow each event's usual weekend, so a given season may differ from the organizer's calendar. Every event links to its source, and the event panel marks game estimates with `*`. Canadian fees are converted to US dollars.

Estimated or invented: car prices, wear and failure rates, pace, stage names and individual stage lengths, competitors, sponsors, crew, and any event field marked `*`. Road distances were precomputed with OSRM from OpenStreetMap data. Map shapes come from Natural Earth.

Check with the organizer before planning a real trip.

## Balance check

```sh
node tools/balance.mjs [runs] [years] [name filter]
node tools/balance.mjs 25 1
```
