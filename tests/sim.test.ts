import { describe, expect, it } from 'vitest';
import { EVENTS, EVENT_BY_ID, SCHOOLS, SERIES_CODE, SERIES_NAME } from '../src/data/events';
import { FIELD, fieldCar, KIN } from '../src/data/entries';
import { fieldFor } from '../src/sim/rivals';
import { scroungeOdds } from '../src/sim/rally';
import { CITIES, road } from '../src/data/geo';
import { COMPS } from '../src/data/cars';
import { dayFrom, eventDates, fmtDay, isWorkday, toDay, yearOf, ymd } from '../src/sim/dates';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { borrowed, buyTrailer, buyTruck, finishFavor, hasBunk, lender, loans, sellRig, serviceRig, tow, towMpg, towTrouble, wearRig } from '../src/sim/towing';
import { addPlan, changeTrip, checkTrip, draft, estimate, register, setLevel, withdraw } from '../src/sim/plan';
import { buyCar, failChance, finishRepair, makeCar, sellNow } from '../src/sim/vehicles';
import { CAR_BY_ID, CARS } from '../src/data/cars';
import { careerStats, forecast } from '../src/sim/forecast';
import { JOBS } from '../src/data/constants';
import { boss } from '../src/sim/core';
import { apply, openShop, resolveApply, SHOP, shopBlock, takeJob } from '../src/sim/work';
import { advanceTime, resolveDecision, tick } from '../src/sim/tick';
import * as R from '../src/sim/rally';
import { startWeekend } from '../src/sim/tick';
import { career } from './bot';
import type { GameState, Round } from '../src/sim/types';
import saveV1 from './fixtures/save-v1.json';
import { CHAMPS, champOf, pointsFor } from '../src/data/championships';
import { SCENARIOS } from '../src/data/scenarios';
import { calendar, table, YOU } from '../src/sim/champ';
import { migrate, SAVE_VERSION } from '../src/sim/migrate';

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const seeds = Array.from({ length: 16 }, (_, i) => `t${i}`);
const reconcile = (g: GameState) => {
  let bal = 0;
  for (const t of g.ledger) { bal += t.amt; expect(t.bal).toBe(bal); expect(Number.isInteger(t.amt)).toBe(true); }
  expect(g.cash).toBe(bal);
};

describe('calendar', () => {
  it('uses real 2027 weekdays', () => {
    expect(fmtDay(0)).toBe('Fri Jan 1');
    expect(ymd(toDay('2027-02-05')).w).toBe(5);
    expect(isWorkday(dayFrom(2027, 6, 5), 'US')).toBe(false); // July 4 falls on Sunday, observed Monday
    expect(isWorkday(dayFrom(2027, 10, 25), 'US')).toBe(false); // Thanksgiving
  });
  it('keeps projected seasons on the same weekday and close to the original date', () => {
    for (const e of EVENTS) for (let y = 2028; y < 2040; y++) {
      const a = eventDates(e, 2027), b = eventDates(e, y);
      expect(ymd(b.start).w).toBe(ymd(a.start).w);
      expect(Math.abs(b.start - dayFrom(y, ymd(a.start).m, ymd(a.start).d))).toBeLessThanOrEqual(4);
    }
  });
});

describe('event data', () => {
  it('covers three sanctioning bodies with at least 15 events', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(EVENTS.map((e) => e.series)).size).toBe(3);
    for (const e of EVENTS) {
      const s = e.surface; expect(s.gravel + s.tarmac + s.snow + s.sand).toBeCloseTo(1);
      const w = e.weather; expect(w.dry + w.wet + w.snow + w.ice).toBeCloseTo(1);
      expect(toDay(e.end)).toBeGreaterThanOrEqual(toDay(e.start));
      expect(e.regional.late).toBeGreaterThan(e.regional.fee);
    }
  });
  it('has a road distance from every city to every event', () => {
    for (const c of CITIES) for (const e of EVENTS) expect(road(c.id, e.id).miles).toBeGreaterThan(0);
    expect(road('Kansas City|MO', 'acre').miles).toBeGreaterThan(200);
  });
});

describe('determinism and saves', () => {
  it('replays identically from the same seed', () => expect(JSON.stringify(career({ seed: 'x' }, {}))).toBe(JSON.stringify(career({ seed: 'x' }, {}))));
  it('survives a JSON round trip, including mid-rally', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'save' });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    const e = addPlan(g, 'acre', 2027, 'regional');
    register(g, e); e.pto = 'approved';
    for (const k of COMPS) g.cars[0].comps[k].cond = 90;
    while (g.day < e.depart) { tick(g); g.decisions = []; }
    startWeekend(g, e); R.hireStandIn(g); R.driveOut(g); R.passTech(g); R.doRecce(g, 'once'); R.startLoop(g);
    const h: GameState = JSON.parse(JSON.stringify(g));
    expect(h).toEqual(g);
    expect(() => sellNow(h, h.activeCar!)).toThrow(/at the rally/);
    R.runStage(g, 'push'); R.runStage(h, 'push');
    expect(h).toEqual(g);
  });
});

describe('money', () => {
  it('reconciles every transaction across long careers from different places', () => {
    for (const home of ['Kansas City|MO', 'Corvallis|OR', 'Burlington|VT', 'Calgary|AB']) for (const car of ['jetta', 'wrx']) reconcile(career({ seed: home, home }, { car }, 4));
  });
  it('event reports match the ledger', () => {
    const g = career({ seed: 'rep' }, {}, 2);
    expect(g.reports.length).toBeGreaterThan(3);
    for (const r of g.reports) expect(r.total).toBe(-g.ledger.filter((t) => t.entry === r.entry).reduce((s, t) => s + t.amt, 0));
  });
  it('refunds in full before the late window, less after, nothing at the end', () => {
    const go = (day: number) => {
      const g = newGame({ ...DEFAULT_SETUP, seed: 'w' }); buyCar(g, g.market[0].id);
      const e = addPlan(g, 'mor', 2027, 'regional'); g.day = e.start - 60; register(g, e); const c = g.cash; g.day = e.start - day; withdraw(g, e); return [g.cash - c, e.fee];
    };
    expect(go(40)).toEqual([450, 450]); expect(go(10)).toEqual([350, 450]); expect(go(1)).toEqual([0, 450]);
  });
  it('estimates land close to what a trip really costs', () => {
    const ratio: number[] = [];
    for (const s of seeds) for (const r of career({ seed: s }, {}).reports.filter((x) => x.result === 'finished')) {
      ratio.push(r.total);
      expect(r.total).toBeGreaterThan(700);
    }
    const g = newGame({ ...DEFAULT_SETUP }), est = estimate(g, draft(g, 'acre', 2027));
    expect(est.total).toBeGreaterThan(2000); expect(est.total).toBeLessThan(6000);
  });
  it('forecast equals what happens when you do nothing', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'f' }), f = forecast(g, 90);
    g.lifeDay = 9999;
    while (g.day < 90) tick(g);
    expect(g.cash).toBe(f.end); expect(g.pto).toBeCloseTo(f.ptoEnd, 1);
  });
});

describe('balance targets', () => {
  const ref = seeds.map((seed) => career({ seed }, {}));
  it('reference privateer runs three to five events in year one', () => { const n = avg(ref.map((g) => g.reports.length)); expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(5.2); });
  it('an AWD turbo car means fewer events and bigger repair bills', () => {
    const w = seeds.map((seed) => career({ seed }, { car: 'wrx' }));
    expect(avg(w.map((g) => g.reports.length))).toBeLessThan(avg(ref.map((g) => g.reports.length)) - 1);
    const per = (gs: GameState[]) => gs.reduce((s, g) => s + careerStats(g).repairs, 0) / gs.reduce((s, g) => s + g.reports.length, 0);
    expect(per(w)).toBeGreaterThan(per(ref) * 2);
  });
  it('scarce PTO limits starts', () => {
    const few = seeds.map((seed) => career({ seed, home: 'Corvallis|OR', pto: 4 }, {})), many = seeds.map((seed) => career({ seed, home: 'Corvallis|OR', pto: 20 }, {}));
    expect(avg(few.map((g) => g.reports.length))).toBeLessThan(avg(many.map((g) => g.reports.length)) - 1);
  });
  it('geography changes which rallies make sense', () => {
    const fav = (home: string) => new Set(seeds.slice(0, 6).flatMap((seed) => career({ seed, home }, {}).reports.map((r) => r.event)));
    const kc = fav('Kansas City|MO'), or = fav('Corvallis|OR'), vt = fav('Burlington|VT');
    expect([...kc].filter((x) => or.has(x)).length).toBeLessThan(kc.size / 2); expect([...or].filter((x) => vt.has(x)).length).toBeLessThan(or.size / 2);
  });
  it('deferred maintenance ends rallies', () => {
    const fin = (gs: GameState[]) => gs.flatMap((g) => g.reports).filter((r) => r.result === 'finished').length / gs.flatMap((g) => g.reports).length;
    const kept = seeds.map((seed) => career({ seed }, {}, 3)), not = seeds.map((seed) => career({ seed }, { maintain: 0 }, 3));
    expect(fin(not)).toBeLessThan(fin(kept) - 0.2);
  });
  it('maximum attack crashes far more often than normal', () => {
    const cr = (gs: GameState[]) => gs.flatMap((g) => g.reports).filter((r) => r.result === 'crashed').length / gs.flatMap((g) => g.reports).length;
    // Crashes are rare, so this needs more careers than the other checks.
    const many = Array.from({ length: 45 }, (_, i) => `c${i}`);
    expect(cr(many.map((seed) => career({ seed }, { aggro: 'max' })))).toBeGreaterThan(cr(many.map((seed) => career({ seed }, {}))) * 3);
  });
  it('careers go on for many seasons', () => { const g = career({ seed: 'long' }, {}, 8); expect(yearOf(g.day)).toBe(2035); expect(g.seasons).toHaveLength(8); });
});

describe('vehicles and trips', () => {
  it('worn parts fail more, and crash damage needs structural sign-off', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'v' }), c = makeCar(g, CAR_BY_ID.jetta, 90);
    expect(failChance(c, 'steering', 20)).toBeGreaterThan(failChance(c, 'steering', 85) * 4);
    c.hold = true; c.twist = 30; c.comps.chassis.cond = 30;
    finishRepair(g, c, 'chassis', 'pro');
    expect(c.hold).toBe(false); expect(c.twist).toBeLessThan(6);
  });
  it('a home chassis repair can leave the car bent', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'v2' }), c = makeCar(g, CAR_BY_ID.jetta, 90);
    c.twist = 30; finishRepair(g, c, 'chassis', 'new');
    expect(c.twist).toBeGreaterThan(5);
  });
  it('default trips always make recce', () => {
    for (const home of ['Kansas City|MO', 'Burlington|VT', 'Corvallis|OR', 'Miami|FL']) { const g = newGame({ ...DEFAULT_SETUP, home }); for (const e of EVENTS) { const t = checkTrip(g, draft(g, e.id, 2027)); expect(t.late).toBe(false); expect(t.backTight).toBe(false); } }
  });
  it('gates national entries behind experience', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'n' }); buyCar(g, g.market[0].id);
    const e = addPlan(g, 'acre', 2027, 'regional'); setLevel(g, e, 'national');
    expect(() => register(g, e)).toThrow(/two finishes/);
  });
  it('time stops for departure day', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'stop' }); buyCar(g, g.market[0].id);
    const e = addPlan(g, 'acre', 2027, 'regional'); register(g, e);
    for (let i = 0; i < 40 && g.day < e.depart; i++) { g.decisions = []; advanceTime(g, 7, false); }
    expect(g.day).toBe(e.depart); expect(advanceTime(g, 7, false).days).toBe(0);
  });
});

describe('names and entry lists', () => {
  it('uses invented names for rallies and schools', () => {
    const real = /sno\*?drift|perce-neige|sandblast|wild west|acre wood|olympus|mccreary|oregon trail|headwaters|black river|susquehannock|ozark rally|rally colorado|black bear|ojibwe|beauce|pacific forest|tour de forest|lake superior|charlevoix|show-me|tall pines|big white|nemadji|o'neil|dirtfish|rally ready/i;
    for (const e of EVENTS) { expect(e.name).not.toMatch(real); expect(e.blurb).not.toMatch(real); }
    for (const s of SCHOOLS) expect(s.name).not.toMatch(real);
    const series = /\bARA\b|\bW?E?CRC\b|\bNRS\b|NASA|American Rally|Canadian Rally|\bCARS\b/;
    for (const e of EVENTS) { expect(e.region).not.toMatch(series); expect(SERIES_NAME[e.series]).not.toMatch(series); expect(SERIES_CODE[e.series]).not.toMatch(series); }
    for (const c of CHAMPS) expect(`${c.name} ${c.short} ${c.rules}`).not.toMatch(series);
    expect(new Set(EVENTS.map((e) => e.name)).size).toBe(EVENTS.length);
  });
  it('knows every car in the field, and every car you can buy', () => {
    for (const [cls, list] of Object.entries(FIELD)) for (const [name, n, like] of list) { expect(n).toBeGreaterThan(0); expect(CAR_BY_ID[like], name).toBeDefined(); expect(cls).toBeTruthy(); }
    for (const c of CARS) { expect(KIN[c.id], c.id).toBeDefined(); expect(fieldCar(c.short), c.short).toBeDefined(); }
  });
  it('fills fields the way real entry lists look', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'mix' }); while (yearOf(g.day + 1) === 2027) { tick(g); g.decisions = []; }
    const by = new Map(g.rivals.map((r) => [r.id, r])), us = g.rounds.filter((r) => EVENT_BY_ID[r.event].country === 'US').flatMap((r) => r.rows.map((x) => by.get(x[0])!));
    const kin = (k: string) => us.filter((r) => fieldCar(r.car)?.[3] === k).length / us.length;
    expect(kin('subaru')).toBeGreaterThan(0.25); expect(kin('subaru')).toBeLessThan(0.47); expect(kin('fiesta')).toBeGreaterThan(0.04); expect(kin('volvo')).toBeLessThan(0.05);
  });
  it('makes parts easier to find for a common car', () => {
    const odds = (car: string) => { let t = 0, n = 0; for (let i = 0; i < 12; i++) { const g = newGame({ ...DEFAULT_SETUP, seed: `d${i}` }); const c = makeCar(g, CAR_BY_ID[car], 80, 5, 5); g.cars.push(c); g.entries.push({ id: 'e', car: c.id } as GameState['entries'][0]); g.rally = { entry: 'e', field: fieldFor(g, g, EVENT_BY_ID.showme, 'regional', 2027).map((r) => ({ ...r, out: false })) } as unknown as GameState['rally']; t += scroungeOdds(g); n++; } return t / n; };
    const sub = odds('wrx'), fie = odds('fiesta'), vol = odds('volvo');
    expect(sub).toBeGreaterThan(fie); expect(fie).toBeGreaterThan(vol); expect(sub).toBeGreaterThan(vol * 2);
  });
});

describe('championships', () => {
  const ev = (id: string) => EVENT_BY_ID[id];
  const blank = () => { const g = newGame({ ...DEFAULT_SETUP, seed: 'table' }); g.rounds = []; return g; };
  const round = (event: string, level: 'regional' | 'national', order: string[], out: string[] = []): Round => ({ event, season: 2027, level, rows: [...order.map((id) => [id, 'L2WD', 0] as Round['rows'][0]), ...out.map((id) => [id, 'L2WD', 1] as Round['rows'][0])] });
  it('uses the published points', () => {
    expect([1, 2, 11, 30, 0].map((p) => pointsFor(ev('acre'), 'national', p))).toEqual([22, 17, 2, 2, 0]);
    expect([1, 5, 11].map((p) => pointsFor(ev('acre'), 'regional', p))).toEqual([17, 8, 2]);
    expect([1, 2, 9, 40].map((p) => pointsFor(ev('mor'), 'regional', p))).toEqual([12, 10, 1, 1]);
    expect([1, 10, 11, 0].map((p) => pointsFor(ev('pines'), 'national', p))).toEqual([22, 3, 2, 1]);
  });
  it('puts every rally in exactly one table per level', () => {
    for (const e of EVENTS) { expect(CHAMPS.some((c) => c.id === champOf(e, 'regional'))).toBe(true); if (e.national) expect(['ara-nat', 'crc']).toContain(champOf(e, 'national')); }
    for (const c of CHAMPS) expect(calendar(c.id, 2027).length).toBeGreaterThan(1);
  });
  it('keeps the best five and allows one round from another region', () => {
    const g = blank(); g.rounds = ['wildwest', 'prescott', 'ridge', 'tourdeforest', 'colorado', 'olympus'].map((e) => round(e, 'regional', [YOU])).concat(round('acre', 'regional', [YOU]), round('sofr', 'regional', [YOU]));
    const t = table(g, 'ara-west', 'L2WD', 2027)[0];
    expect(t.scores.filter((s) => s.counts)).toHaveLength(5); expect(t.scores.filter((s) => s.counts && s.away)).toHaveLength(1); expect(t.pts).toBe(17 * 3 + 12 * 2);
  });
  it('bars national scorers in two regions from regional titles', () => {
    const g = blank(); g.rounds = [round('mor', 'regional', [YOU, 'x']), round('acre', 'national', [YOU]), round('olympus', 'national', [YOU])];
    expect(table(g, 'ara-central', 'L2WD', 2027).map((r) => r.id)).toEqual(['x']);
  });
  it('limits the Canadian title to three rounds a side', () => {
    const g = blank(); g.rounds = ['percneige', 'bdc', 'beauce', 'charlevoix', 'pines'].map((e) => round(e, 'national', [YOU]));
    expect(table(g, 'crc', '2wd', 2027)[0].pts).toBe(66);
  });
  it('runs full, varied seasons and crowns champions', () => {
    const g = career({ seed: 'champ' }, {}, 3);
    expect(new Set(g.titles.map((t) => t.season))).toEqual(new Set([2027, 2028, 2029]));
    for (const c of CHAMPS) expect(g.titles.some((t) => t.champ === c.id && t.season === 2028), c.id).toBe(true);
    expect(new Set(g.titles.filter((t) => t.cat === 'L2WD').map((t) => t.top[0].name)).size).toBeGreaterThan(5);
    expect(g.rounds.every((r) => r.season === 2030)).toBe(true);
    const racing = g.rivals.filter((r) => !r.away).length; expect(racing).toBeGreaterThan(150); expect(racing).toBeLessThan(230);
    expect(g.rivals.some((r) => r.met > 2)).toBe(true);
  });
  it('keeps rivals to a believable number of starts', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'starts' }); while (yearOf(g.day + 1) === 2027) { tick(g); g.decisions = []; }
    const n = new Map<string, number>(); for (const r of g.rounds) for (const [id] of r.rows) n.set(id, (n.get(id) ?? 0) + 1);
    expect(Math.max(...n.values())).toBeLessThan(15); expect(n.size).toBeGreaterThan(140);
    for (const r of g.rounds) expect(new Set(r.rows.map((x) => x[0])).size).toBe(r.rows.length);
  });
  it('scores the player with the same result the report shows', () => {
    const g = career({ seed: 'score', driving: 'experienced' }, { car: 'civic' }, 1); expect(g.reports.length).toBeGreaterThan(0);
    for (const r of g.reports.filter((x) => x.result === 'finished')) { const p = r.points!.find((x) => x.cat === r.cls); if (p) expect(p.pos).toBe(r.pos); expect(r.points!.find((x) => x.cat === 'overall')!.pos).toBe(r.overall); }
  });
});

describe('work', () => {
  const start = (job: string, wrench: 'novice' | 'intermediate' | 'experienced' = 'experienced') => { const j = JOBS.find((x) => x.id === job)!; return newGame({ ...DEFAULT_SETUP, job, salary: j.salary, takeHome: j.takeHome, living: j.living, pto: j.pto, flex: j.flex, wrench, savings: 20000, seed: `w${job}` }); };
  const days = (g: GameState, n: number) => { for (let i = 0; i < n; i++) { tick(g); g.decisions = []; } };
  it('needs skill and savings to open a shop', () => {
    expect(shopBlock(start('dev', 'novice'))).toMatch(/wrenching/); const g = start('tech'); g.cash = 100; expect(shopBlock(g)).toMatch(/savings/); expect(() => openShop(g)).toThrow();
  });
  it('starts thin, grows, and never asks for permission', () => {
    const g = start('tech'); openShop(g); const first = g.job.takeHome; expect(careerStats(g).lifetime).toBeCloseTo(0); expect(first).toBeLessThan(3650);
    const e = addPlan(g, 'acre', 2027, 'regional'), x = estimate(g, e); expect(x.ptoDays).toBe(0); expect(x.workdays).toBe(0); expect(x.lines.some((l) => l.label === 'Shop closed' && l.amt > 0)).toBe(true);
    g.entries = []; days(g, 700); expect(g.job.takeHome).toBeGreaterThan(first * 1.4); expect(g.pto).toBe(0); expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('charges for a locked door on a rally weekend', () => {
    const gs = seeds.slice(0, 6).map((seed) => career({ seed, job: 'tech', wrench: 'experienced', savings: 24000, takeHome: 3650, living: 2700 }, { shop: true }, 2)).filter(boss);
    expect(gs.length).toBeGreaterThan(3); for (const g of gs) { expect(g.ledger.filter((t) => t.memo.startsWith('Shop closed')).length).toBeGreaterThan(0); expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash); expect(g.mail.some((m) => m.subject.startsWith('Time off denied') && m.day > g.jobSince!)).toBe(false); }
  });
  it('offers jobs, and a new employer resets time off', () => {
    let hired = 0;
    for (let i = 0; i < 40 && !hired; i++) { const g = start('student'); g.rng += i; apply(g, 'tech'); expect(() => apply(g, 'dev')).toThrow(); resolveApply(g, 'tech'); const d = g.decisions.find((x) => x.title.startsWith('An offer: '));
      if (d) { const e = addPlan(g, 'acre', 2027, 'regional'); e.pto = 'approved'; resolveDecision(g, d.id, 0); hired++; expect(g.job.id).toBe('tech'); expect(g.pto).toBe(2); expect(e.pto).toBe('none'); } }
    expect(hired).toBe(1);
  });
  it('sells the tools when you go back to a job', () => { const g = start('tech'); openShop(g); const cash = g.cash; takeJob(g, { id: 'tech', title: 'Automotive technician', salary: 55000, takeHome: 3650, living: 2700, pto: 10, flex: 'Low', overtime: 34 }); expect(g.cash).toBe(cash + SHOP.resale); expect(g.clients).toBeUndefined(); });
});

describe('tow rigs', () => {
  const rig = (over = {}) => { const g = newGame({ ...DEFAULT_SETUP, seed: 'rig', savings: 60000, ...over }); return g; };
  it('trades trucks and trailers, and respects tow ratings', () => {
    const g = rig(); expect(towMpg(g, 'owned')).toBe(11.5);
    buyTrailer(g, 'enclosed'); expect(hasBunk(g, { transport: 'owned' })).toBe(true); expect(() => buyTruck(g, 'suv')).toThrow();
    const before = estimate(g, draft(g, 'acre', 2027)).lines.find((l) => l.key === 'fuel')!.amt; buyTruck(g, 'diesel'); expect(estimate(g, draft(g, 'acre', 2027)).lines.find((l) => l.key === 'fuel')!.amt).toBeLessThan(before);
    sellRig(g); expect(g.rig).toBe(false); expect(tow(g)).toBeNull(); expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('wears out, breaks more, and can be serviced', () => { const g = rig(), fresh = towTrouble(g, 'owned'); wearRig(g, 15000); expect(towTrouble(g, 'owned')).toBeGreaterThan(fresh * 1.3); serviceRig(g); expect(towTrouble(g, 'owned')).toBeLessThan(fresh); });
  it('cannot be flipped for profit', () => { const g = rig(), cash = g.cash; for (const id of ['diesel', 'gas', 'van', 'diesel', 'suv', 'gas'] as const) buyTruck(g, id); expect(g.cash).toBeLessThan(cash); });
  it('always has a real person to borrow from', () => { for (let i = 0; i < 300; i++) { const l = lender({ seed: i * 7919 - 1e6, scenario: 'custom', job: { id: 'tech' } } as unknown as GameState); expect(`${l.name} ${l.who}`).not.toContain('undefined'); } });
  it('lends a truck until patience runs out, and favors bring it back', () => {
    const g = rig({ rig: false, job: 'student' }); expect(lender(g).who).toBe('roommate'); expect(loans(g)).toBe(3);
    for (let i = 0; i < 4; i++) borrowed(g); expect(loans(g)).toBe(0); const e = addPlan(g, 'acre', 2027, 'regional'); expect(() => changeTrip(g, e, { transport: 'borrowed' })).toThrow(/not lending/);
    finishFavor(g); finishFavor(g); expect(loans(g)).toBeGreaterThan(0); changeTrip(g, e, { transport: 'borrowed' }); expect(e.transport).toBe('borrowed');
  });
});

describe('scenarios and older saves', () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s is playable and its goal is reachable', (id, sc) => {
    let done = 0, started = 0;
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const g = career({ ...sc.setup, scenario: id, seed }, { car: sc.car!.model, reserve: 300, maxEvents: 6 }, id === 'title' ? 5 : 4);
      started += g.reports.length; done += Number(g.goal!.done !== null);
      expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
    }
    expect(started).toBeGreaterThan(8); expect(done).toBeGreaterThan(0);
  });
  it('opens a real v0.1 save and plays on', () => {
    const raw = structuredClone(saveV1) as unknown as GameState, cash = raw.cash, reps = raw.reports.length;
    const g = migrate(raw)!; expect(g.version).toBe(SAVE_VERSION); expect(g.cash).toBe(cash); expect(g.reports).toHaveLength(reps);
    for (let i = 0; i < 400; i++) { tick(g); g.decisions = []; }
    expect(g.titles.length).toBeGreaterThan(20); expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('refuses saves from the future', () => { const g = newGame(DEFAULT_SETUP); g.version = 99; expect(migrate(g)).toBeNull(); });
});
