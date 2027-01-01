# Privateer

A browser management sim about running an amateur stage rally team in the US and Canada: a day job, limited time off, a used car, and a long tow.

This is **v0.35**: somebody else checked the work. An outside review of v0.34 found 23 mistakes and this fixes them. The fight card no longer promises that pushing will catch somebody when you have been pushing all day, and its seconds now count weather and darkness. A roadside repair moves you down the results when it should. The cash forecast knows about raises, prices and the household cutting back. A Saturday promised to an old job ends with the job, a co-driver with a broken wrist misses every rally until it heals, and a wreck on display cannot be repaired while it is out there. Playtest mode counts time, returns and second entries properly. It runs entirely in the browser, with no server, account or API key. Earlier versions are in [CHANGELOG.md](CHANGELOG.md).

To have somebody test it, send them the address with `?playtest` on the end. `docs/PLAYTEST.md` explains the rest.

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

## Deploy

The live game is at https://privateer.mj26gaming.workers.dev, served as static files by a Cloudflare Worker named `privateer`. With the `cf` CLI signed in:

```sh
npm run typecheck && npm test && npm run build && cf deploy ./dist
```

This uploads only `dist/`. The Worker takes its name from `package.json`.

## Saves

Careers autosave to IndexedDB in the current browser. Each career is its own slot. Use **Save and menu** to export JSON, and the title screen to import it. Importing never overwrites an existing career. Saves from v0.1 are upgraded when opened (`src/sim/migrate.ts`): results and standings for the current season are filled in, and earlier seasons have no champions listed.

## How the code is organized

| Path | What it holds |
|---|---|
| `src/data` | Rallies, championships, starting scenarios, cars, jobs, costs, names, cities and map shapes. Balance numbers live in `constants.ts`. |
| `src/sim` | The simulation. Plain functions over one JSON state (`types.ts`), with no React or browser code. |
| `src/ui` | React screens, the store, and IndexedDB storage. |
| `tests` | Vitest tests, plus `bot.ts`, which plays whole careers automatically. |
| `docs` | `SOURCES.md` lists the real event behind each fictional one. |
| `tools` | `balance.mjs` prints averages over many automated careers. `build-geo.mjs` rebuilds cities and distances. |

- All randomness comes from a seeded generator stored in the save, so the same seed and choices give the same career.
- `post` in `src/sim/core.ts` is the only function that changes cash, and it always writes a ledger entry.
- The UI runs each action on a copy of the state and keeps it only if the action succeeds.

## Real data and estimates

The rallies, rally schools and series are fictional. Their dates, routes, fees and service times are modelled on real events, listed in `docs/SOURCES.md`. Dates follow each event's usual weekend. The event panel marks game estimates with `*`, and Canadian fees are converted to US dollars.

What people drive comes from real 2026 results: 707 starts at 15 American rally weekends, published by [Rally Racing News](https://rallyracingnews.com/ara/). Only totals are kept (`src/data/entries.ts`). Driving a common car pays off: other teams at the event can sell you parts at service, and used parts turn up sooner at home.

Estimated or invented: wheel prices and how often they bend, belt and bottle prices, crew trades and temperaments, how often weather turns or a start is held, what judgment and adaptability are worth, trailer tire and bearing life and prices, registration and storage costs, what an hour of anybody's time is worth, how much worse a road gets with each pass, how fast crew learn, how many rivals cheat and what that is worth, how often inspectors or other teams notice, how often times are wrong, the odds of a false start or a chicane hit, which stages have chicanes, how often a limping car stops on a transit, truck load limits, how long a helmet standard stays accepted, how often crews are caught speeding on transits, rivals' finances, rust rates, part repair costs, how often jobs end and how long the next one takes to find, how many rivals repair overnight, how fast tires go hard, body repair costs, truck loan and insurance terms, highway accident odds, when entry lists fill and how far waiting lists move, how much each rally changes from year to year and how often one is called off, the price of renting a competitor's spare car, damage limits, transporter and house prices, tolls, loan rates, how often fire cancels a rally, what each kind of practice gains you, build steps, hours and prices, upgrade and engine swap effects, how much a crowd likes a car, what suspension settings do, workshop rents, tool prices and work speeds, how often stages are cancelled, the odds of an overnight repair, what volunteering and rallysprints gain you, light pod prices and effects, inspection faults and how often they turn up, cheating penalties, media prices, how tires differ on the road, car and tow rig prices, wear and failure rates, pace, stage names and individual stage lengths, competitors, sponsors, crew, and any event field marked `*`. Road distances were precomputed with OSRM from OpenStreetMap data. Map shapes come from Natural Earth.

The three series are fictional too. Their points follow real published rules where I found them, linked in `docs/SOURCES.md`. Power stage points and the minimum spread of regions are left out, and estimated tables are marked with `*`.

## Balance check

```sh
node tools/balance.mjs [runs] [years] [name filter]
node tools/balance.mjs 25 1
```
