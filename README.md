# Privateer

A browser management sim about running an amateur stage rally team in the US and Canada: a day job, limited time off, a used car, and a long tow.

This is **v0.25.1**: sponsors that are hard to get. Most say no, there is room for three names on the car, two businesses in the same trade will not share it, and the ones paying to be seen want the top of the door. v0.24 was achievements, 61 of them, for going well and for going anyway. They pay nothing, and ten are not listed until they happen to you. You can also change your name and the team's whenever you like, in Career or the menu. v0.23 was Rally3 and Rally2 cars, for people with a great deal of money and the right friends. Nobody advertises them, so you need a name and somebody to vouch for you, or you can rent one for a weekend. v0.22 was a season planner you can play with, and a page for people to follow. Tick rallies in and out to see what they do to your savings and days off before you commit. v0.21 was appeals, and rivals with tastes. Contest a marshal's penalty at the finish, keep the trailer brakes alive, and race people who pick rallies they like and answer to sponsors. The garage splits repairs from everything else. v0.20 was graphs of your savings and every rally, and a car that shows its history. It gets muddy, wears your backers' names and comes back from a crash with panels in the wrong color. v0.19 was about seeing what things cost before you choose them. Trip options show the difference in money and days off, with the running total always in view. The dashboard leads with your next rally, a filter finds rallies within reach, and the rally weekend has a timing board. v0.18 was whole seasons at once. Pick a series or region on the event map and plan every rally in it together, with the total cost, days off and clashes shown first. The event list shows each rally's region. v0.17 was wheels. Every tire you bring needs a straight wheel, and punctures and crashes bend them. The driven end of the car wears its tires faster, so the crew swaps front and rear at service. You can rent a bay at a professional rally shop. v0.16 was dates on the car. Harnesses expire at the end of the year on the tag, fire bottles need a service every twelve months, and both can be sorted early at home or late at a rally for more. A hard crash can crack a seat as well. Finances has a month by month table. v0.15 was the people around you. Press a rival's name to see their form, their season and their history with you. Crew have a trade they are quicker at and a temperament when the clock runs. Risk assessment and adaptability are skills. Weather can turn, and starts can be held, in the middle of a loop. v0.14 was what it really costs. Every rally report and the finances screen now show what the ledger leaves out: tires used up, wear, your garage hours, friends who worked for food, and days off. Trailers have tires, bearings, a registration sticker and, if you live in an apartment, a storage bill. Gravel roads get rutted on the second pass. Stage reports say who you are racing and what you gained or lost. Experienced crew teach the others, and quicker teams call your co-driver. v0.13 was the notice board. After the finish the results are provisional. You can protest a car in your class that looks too quick, for the real 2027 fee, and get the money back only if you are right. People you beat can protest you. Times are sometimes typed in wrong, in either direction. False starts, chicanes, speeding in the service park and being towed on a transit cost what the rulebook says. Rally2 cars have a class of their own, RC2. v0.12 was the service park. Your truck only holds so much, so you choose which spares to bring. Helmets and head restraints go out of date. Speeding between stages or a time card handed in early costs real rulebook penalties. You can split a mechanic with another team. Rivals have their own money: they miss seasons when it runs out, and sell you their tires. v0.11 added the rest of life. Long tows can stop at a motel, so you arrive rested. Each system has parts that fail in their own way: you hear the symptom, an inspection names the part, and you can fix just that one. Cars rust, faster where roads are salted. Wet roads, stamina and car setup are skills of their own. Jobs can end, with a rumor first, then severance, benefits and a few weeks of job hunting. Rivals who stop on day one can be back on day two. v0.10 added wear, tear and neighbors. Tires go hard with heat and age, whatever the tread says. Crashes dent the side that was hit, and a caved-in nose starves the radiator. Trucks lose value, can be bought on credit, and can be insured against a bad day on the highway. Popular rallies fill up and start a waiting list. The team in the next service space may need a hand, and remembers who gave one. v0.9 added more ways to get to a rally. Rent a car for the weekend from a competitor or a rental team, with a deposit and a damage bill if you wreck it. Share a trailer, hire a transporter, or drive the rally car there. Rent a house with the crew, or stay with somebody you have raced against. Rallies across the border need a passport. There are bank loans, friends who buy half your car, autocross, ice driving, private coaching, recce practice, two new jobs (established professional and self-employed fabricator), four more cars (Golf Mk3, Mazda2, Integra, Celica), fire cancellations, a fifth off entry fees for volunteers, and more of the small things life does to a rally plan. **Save and menu** has a developer view with the real odds and a button that runs your next rally a hundred times. Rallies also change from year to year: routes get longer or shorter, dates move a week, national rounds come and go, organizers take a year off, and permits, entries, snow, fire or a washout can cancel or shorten one you have entered. There is a new one-road rallysprint in Oregon. v0.8 let you build your own rally car. Street cars turn up at police auctions, estate sales and behind barns: a Crown Victoria, a Fox-body Mustang, a Geo Metro, a pickup, a Volvo wagon and more. Strip one, cage it, and get a logbook. Cars can also take legal upgrades and an engine swap, which may move them to an open class. You can also take over somebody's unfinished project, or move a crashed car into a new shell. Cars can have a name and a rattle can paint job, and springs can be set soft or stiff for each loop. Odd cars win over the crowd, and there is a new start with a retired police car. v0.7 added rally weekends that can run themselves until something needs you, service jobs sorted by need, the 2027 rulebook (a Limited 4WD class, novice restrictors, coming back the next day, a lateness limit, stopped stages, the 2028 roll cage rule), volunteering at rallies, rallysprints, light pods for night stages, and much less scrolling on phones. v0.6 added a choice of where you work on the car (from an apartment lot to a rented unit), tools worth buying, friends who help on Saturdays, a record book, and a layout that works on phones. v0.5 added five tire makers with their own contingency small print, snow tire auctions, technical inspections (and cheating them), and media packages. v0.4 added tow rigs and someone who lends you a truck until they get tired of it. v0.3 added job changes and opening your own fabrication shop. v0.2 added championships, rivals with ongoing careers, four handcrafted starts and the first twelve cars. It runs entirely in the browser, with no server, account or API key.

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
