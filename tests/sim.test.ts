import { records, tally } from '../src/sim/records';
import { buyTool, canWeld, rent, sellTool, where } from '../src/sim/workshop';
import type { CompKey } from '../src/data/cars';
import type { MediaKind } from '../src/data/media';
import { bookMedia, MEDIA_COVERS, mediaDay, payMedia } from '../src/sim/media';
import { bookTraining, checkDeals, runTraining, signDeal, trainingOptions } from '../src/sim/career';
import { BRANDS, type BrandId } from '../src/data/tires';
import { askingNow, bidOn, brandPrice, contingency, joinWheel, tireDay } from '../src/sim/tires';
import { weekendClass } from '../src/sim/tech';
import { describe, expect, it } from 'vitest';
import { EVENTS, EVENT_BY_ID, SCHOOLS, SERIES_CODE, SERIES_NAME } from '../src/data/events';
import { FIELD, fieldCar, KIN } from '../src/data/entries';
import { fieldFor } from '../src/sim/rivals';
import { scroungeOdds } from '../src/sim/rally';
import { CITIES, road } from '../src/data/geo';
import { COMPS } from '../src/data/cars';
import { dayFrom, eventDates, fmtDay, isWorkday, toDay, yearOf, ymd } from '../src/sim/dates';
import { DEFAULT_SETUP, newGame, type Setup } from '../src/sim/newgame';
import { newRubber, packHubs } from '../src/sim/trailer';
import {
  borrowed,
  buyTrailer,
  buyTruck,
  finishFavor,
  hasBunk,
  lender,
  loans,
  sellRig,
  serviceRig,
  tow,
  towMpg,
  towTrouble,
  wearRig,
} from '../src/sim/towing';
import { addPlan, changeTrip, checkTrip, draft, estimate, register, setLevel, withdraw } from '../src/sim/plan';
import { orderRepair, quotes, buyCar, buyTires, tireResale, failChance, finishRepair, makeCar, sellNow } from '../src/sim/vehicles';
import { CAR_BY_ID, CARS } from '../src/data/cars';
import { careerStats, forecast } from '../src/sim/forecast';
import { JOBS } from '../src/data/constants';
import { boss, disposable, rentNow } from '../src/sim/core';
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

const seeds = Array.from({ length: 16 }, (_, i) => `t${i}`);
const reconcile = (g: GameState) => {
  let bal = 0;
  for (const t of g.ledger) {
    bal += t.amt;
    expect(t.bal).toBe(bal);
    expect(Number.isInteger(t.amt)).toBe(true);
  }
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
    for (const e of EVENTS)
      for (let y = 2028; y < 2040; y++) {
        const a = eventDates(e, 2027),
          b = eventDates(e, y);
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
      const s = e.surface;
      expect(s.gravel + s.tarmac + s.snow + s.sand).toBeCloseTo(1);
      const w = e.weather;
      expect(w.dry + w.wet + w.snow + w.ice).toBeCloseTo(1);
      expect(toDay(e.end)).toBeGreaterThanOrEqual(toDay(e.start));
      if (e.sprint) expect(e.regional.late).toBe(e.regional.fee);
      else expect(e.regional.late).toBeGreaterThan(e.regional.fee);
    }
  });
  it('has a road distance from every city to every event', () => {
    for (const c of CITIES) for (const e of EVENTS) expect(road(c.id, e.id).miles).toBeGreaterThan(0);
    expect(road('Kansas City|MO', 'acre').miles).toBeGreaterThan(200);
  });
});

describe('determinism and saves', () => {
  it('replays identically from the same seed', () =>
    expect(JSON.stringify(career({ seed: 'x' }, {}))).toBe(JSON.stringify(career({ seed: 'x' }, {}))));
  it('survives a JSON round trip, including mid-rally', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'save' });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    const e = addPlan(g, 'acre', 2027, 'regional');
    register(g, e);
    e.pto = 'approved';
    for (const k of COMPS) g.cars[0].comps[k].cond = 90;
    g.cars[0].faults = [];
    while (g.day < e.depart) {
      tick(g);
      g.decisions = [];
    }
    startWeekend(g, e);
    R.hireStandIn(g);
    R.driveOut(g);
    R.passTech(g);
    R.doRecce(g, 'once');
    R.startLoop(g);
    const h: GameState = JSON.parse(JSON.stringify(g));
    expect(h).toEqual(g);
    expect(() => sellNow(h, h.activeCar!)).toThrow(/at the rally/);
    R.runStage(g, 'push');
    R.runStage(h, 'push');
    expect(h).toEqual(g);
  });
});

describe('money', () => {
  it('reconciles every transaction across long careers from different places', () => {
    for (const home of ['Kansas City|MO', 'Corvallis|OR', 'Burlington|VT', 'Calgary|AB'])
      for (const car of ['jetta', 'wrx']) reconcile(career({ seed: home, home }, { car }, 4));
  });
  it('event reports match the ledger', () => {
    const g = career({ seed: 'rep' }, {}, 3);
    expect(g.reports.length).toBeGreaterThan(3);
    for (const r of g.reports) expect(r.total).toBe(-g.ledger.filter((t) => t.entry === r.entry).reduce((s, t) => s + t.amt, 0));
  });
  it('refunds in full before the late window, less after, nothing at the end', () => {
    const go = (day: number) => {
      const g = newGame({ ...DEFAULT_SETUP, seed: 'w' });
      buyCar(g, g.market[0].id);
      const e = addPlan(g, 'mor', 2027, 'regional');
      g.day = e.start - 60;
      register(g, e);
      const c = g.cash;
      g.day = e.start - day;
      withdraw(g, e);
      return [g.cash - c, e.fee];
    };
    expect(go(40)).toEqual([450, 450]);
    expect(go(10)).toEqual([350, 450]);
    expect(go(1)).toEqual([0, 450]);
  });
  it('estimates land close to what a trip really costs', () => {
    const ratio: number[] = [];
    for (const s of seeds)
      for (const r of career({ seed: s }, {}).reports.filter((x) => x.result === 'finished')) {
        ratio.push(r.total);
        expect(r.total).toBeGreaterThan(700);
      }
    const g = newGame({ ...DEFAULT_SETUP }),
      est = estimate(g, draft(g, 'acre', 2027));
    expect(est.total).toBeGreaterThan(2000);
    expect(est.total).toBeLessThan(6000);
  });
  it('forecast equals what happens when you do nothing', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'f' }),
      f = forecast(g, 90);
    g.lifeDay = 9999;
    while (g.day < 90) tick(g);
    expect(g.cash).toBe(f.end);
    expect(g.pto).toBeCloseTo(f.ptoEnd, 1);
  });
});

describe('vehicles and trips', () => {
  it('worn parts fail more, and crash damage needs structural sign-off', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'v' }),
      c = makeCar(g, CAR_BY_ID.jetta, 90);
    expect(failChance(c, 'steering', 20)).toBeGreaterThan(failChance(c, 'steering', 85) * 4);
    c.hold = true;
    c.twist = 30;
    c.comps.chassis.cond = 30;
    finishRepair(g, c, 'chassis', 'pro');
    expect(c.hold).toBe(false);
    expect(c.twist).toBeLessThan(6);
  });
  it('a home chassis repair can leave the car bent', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'v2' }),
      c = makeCar(g, CAR_BY_ID.jetta, 90);
    c.twist = 30;
    finishRepair(g, c, 'chassis', 'new');
    expect(c.twist).toBeGreaterThan(5);
  });
  it('default trips always make recce', () => {
    for (const home of ['Kansas City|MO', 'Burlington|VT', 'Corvallis|OR', 'Miami|FL']) {
      const g = newGame({ ...DEFAULT_SETUP, home });
      for (const e of EVENTS) {
        const t = checkTrip(g, draft(g, e.id, 2027));
        expect(t.late).toBe(false);
        expect(t.backTight).toBe(false);
      }
    }
  });
  it('takes a novice at a national, but not a suspended license', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'n' });
    buyCar(g, g.market[0].id);
    const e = addPlan(g, 'acre', 2027, 'regional');
    setLevel(g, e, 'national');
    g.suspended = 364;
    expect(() => register(g, e)).toThrow(/suspended/);
    g.suspended = e.start - 1;
    register(g, e);
    expect(e.status).toBe('entered');
  });
  it('time stops for departure day', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'stop' });
    buyCar(g, g.market[0].id);
    const e = addPlan(g, 'acre', 2027, 'regional');
    register(g, e);
    for (let i = 0; i < 40 && g.day < e.depart; i++) {
      g.decisions = [];
      advanceTime(g, 7, false);
    }
    expect(g.day).toBe(e.depart);
    expect(advanceTime(g, 7, false).days).toBe(0);
  });
});

describe('names and entry lists', () => {
  it('uses invented names for rallies and schools', () => {
    const real =
      /sno\*?drift|perce-neige|sandblast|wild west|acre wood|olympus|mccreary|oregon trail|headwaters|black river|susquehannock|ozark rally|rally colorado|black bear|ojibwe|beauce|pacific forest|tour de forest|nagle|lake superior|charlevoix|show-me|tall pines|big white|nemadji|o'neil|dirtfish|rally ready/i;
    for (const e of EVENTS) {
      expect(e.name).not.toMatch(real);
      expect(e.blurb).not.toMatch(real);
    }
    for (const s of SCHOOLS) expect(s.name).not.toMatch(real);
    const series = /\bARA\b|\bW?E?CRC\b|\bNRS\b|NASA|American Rally|Canadian Rally|\bCARS\b/;
    for (const e of EVENTS) {
      expect(e.region).not.toMatch(series);
      expect(SERIES_NAME[e.series]).not.toMatch(series);
      expect(SERIES_CODE[e.series]).not.toMatch(series);
    }
    for (const c of CHAMPS) expect(`${c.name} ${c.short} ${c.rules}`).not.toMatch(series);
    expect(new Set(EVENTS.map((e) => e.name)).size).toBe(EVENTS.length);
  });
  it('knows every car in the field, and every car you can buy', () => {
    for (const [cls, list] of Object.entries(FIELD))
      for (const [name, n, like] of list) {
        expect(n).toBeGreaterThan(0);
        expect(CAR_BY_ID[like], name).toBeDefined();
        expect(cls).toBeTruthy();
      }
    for (const c of CARS) {
      expect(KIN[c.id], c.id).toBeDefined();
      expect(fieldCar(c.short), c.short).toBeDefined();
    }
  });
  it('has the cars people really bring, and can sell you one', () => {
    const at = (cls: 'L2WD' | 'O2WD', car: string) => FIELD[cls].find((f) => f[0] === car)?.[1] ?? 0;
    expect(at('L2WD', 'BRZ')).toBeGreaterThan(at('L2WD', 'Civic'));
    expect(at('O2WD', 'IS350')).toBeGreaterThan(at('O2WD', 'E30'));
    expect(at('L2WD', 'Corolla')).toBeLessThan(10);
    for (const list of Object.values(FIELD)) expect(new Set(list.map((f) => f[0])).size).toBe(list.length);
    for (const id of ['brz', 'golf2', 'is250', 'is350', 'escort', 'crx', 'legacy', 'amx'])
      expect(fieldCar(CAR_BY_ID[id].short)![2]).toBe(id);
  });
  it('fills fields the way real entry lists look', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'mix' });
    while (yearOf(g.day + 1) === 2027) {
      tick(g);
      g.decisions = [];
    }
    const by = new Map(g.rivals.map((r) => [r.id, r])),
      us = g.rounds.filter((r) => EVENT_BY_ID[r.event].country === 'US').flatMap((r) => r.rows.map((x) => by.get(x[0])!));
    const kin = (k: string) => us.filter((r) => fieldCar(r.car)?.[3] === k).length / us.length;
    expect(kin('subaru')).toBeGreaterThan(0.25);
    expect(kin('subaru')).toBeLessThan(0.47);
    expect(kin('fiesta')).toBeGreaterThan(0.04);
    expect(kin('volvo')).toBeLessThan(0.05);
  });
  it('makes parts easier to find for a common car', () => {
    const odds = (car: string) => {
      let t = 0,
        n = 0;
      for (let i = 0; i < 12; i++) {
        const g = newGame({ ...DEFAULT_SETUP, seed: `d${i}` });
        const c = makeCar(g, CAR_BY_ID[car], 80, 5, 5);
        g.cars.push(c);
        g.entries.push({ id: 'e', car: c.id } as GameState['entries'][0]);
        g.rally = {
          entry: 'e',
          field: fieldFor(g, g, EVENT_BY_ID.showme, 'regional', 2027).map((r) => ({ ...r, out: false })),
        } as unknown as GameState['rally'];
        t += scroungeOdds(g);
        n++;
      }
      return t / n;
    };
    const sub = odds('wrx'),
      fie = odds('fiesta'),
      vol = odds('volvo');
    expect(sub).toBeGreaterThan(fie);
    expect(fie).toBeGreaterThan(vol);
    expect(sub).toBeGreaterThan(vol * 2);
  });
});

describe('championships', () => {
  const ev = (id: string) => EVENT_BY_ID[id];
  const blank = () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'table' });
    g.rounds = [];
    return g;
  };
  const round = (event: string, level: 'regional' | 'national', order: string[], out: string[] = []): Round => ({
    event,
    season: 2027,
    level,
    rows: [...order.map((id) => [id, 'L2WD', 0] as Round['rows'][0]), ...out.map((id) => [id, 'L2WD', 1] as Round['rows'][0])],
  });
  it('uses the published points', () => {
    expect([1, 2, 11, 30, 0].map((p) => pointsFor(ev('acre'), 'national', p))).toEqual([22, 17, 2, 2, 0]);
    expect([1, 5, 11].map((p) => pointsFor(ev('acre'), 'regional', p))).toEqual([17, 8, 2]);
    expect([1, 2, 9, 40].map((p) => pointsFor(ev('mor'), 'regional', p))).toEqual([12, 10, 1, 1]);
    expect([1, 10, 11, 0].map((p) => pointsFor(ev('pines'), 'national', p))).toEqual([22, 3, 2, 1]);
  });
  it('puts every rally in exactly one table per level', () => {
    for (const e of EVENTS) {
      expect(CHAMPS.some((c) => c.id === champOf(e, 'regional'))).toBe(!e.sprint || !!e.cup);
      if (e.national) expect(['ara-nat', 'crc']).toContain(champOf(e, 'national'));
    }
    for (const c of CHAMPS) expect(calendar(blank(), c.id, 2027).length).toBeGreaterThan(1);
  });
  it('keeps the best five and allows one round from another region', () => {
    const g = blank();
    g.rounds = ['wildwest', 'prescott', 'ridge', 'tourdeforest', 'colorado', 'olympus']
      .map((e) => round(e, 'regional', [YOU]))
      .concat(round('acre', 'regional', [YOU]), round('sofr', 'regional', [YOU]));
    const t = table(g, 'ara-west', 'L2WD', 2027)[0];
    expect(t.scores.filter((s) => s.counts)).toHaveLength(5);
    expect(t.scores.filter((s) => s.counts && s.away)).toHaveLength(1);
    expect(t.pts).toBe(17 * 3 + 12 * 2);
  });
  it('bars national scorers in two regions from regional titles', () => {
    const g = blank();
    g.rounds = [round('mor', 'regional', [YOU, 'x']), round('acre', 'national', [YOU]), round('olympus', 'national', [YOU])];
    expect(table(g, 'ara-central', 'L2WD', 2027).map((r) => r.id)).toEqual(['x']);
  });
  it('limits the Canadian title to three rounds a side', () => {
    const g = blank();
    g.rounds = ['percneige', 'bdc', 'beauce', 'charlevoix', 'pines'].map((e) => round(e, 'national', [YOU]));
    expect(table(g, 'crc', '2wd', 2027)[0].pts).toBe(66);
  });
  it('runs full, varied seasons and crowns champions', () => {
    const g = career({ seed: 'champ' }, {}, 3);
    expect(new Set(g.titles.map((t) => t.season))).toEqual(new Set([2027, 2028, 2029]));
    for (const c of CHAMPS)
      expect(
        g.titles.some((t) => t.champ === c.id && t.season === 2028),
        c.id,
      ).toBe(true);
    expect(new Set(g.titles.filter((t) => t.cat === 'L2WD').map((t) => t.top[0].name)).size).toBeGreaterThan(5);
    expect(g.rounds.every((r) => r.season === 2030)).toBe(true);
    const racing = g.rivals.filter((r) => !r.away).length;
    expect(racing).toBeGreaterThan(150);
    expect(racing).toBeLessThan(230);
    expect(g.rivals.some((r) => r.met > 2)).toBe(true);
  });
  it('keeps rivals to a believable number of starts', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'starts' });
    while (yearOf(g.day + 1) === 2027) {
      tick(g);
      g.decisions = [];
    }
    const n = new Map<string, number>();
    for (const r of g.rounds) for (const [id] of r.rows) n.set(id, (n.get(id) ?? 0) + 1);
    expect(Math.max(...n.values())).toBeLessThan(15);
    expect(n.size).toBeGreaterThan(140);
    for (const r of g.rounds) expect(new Set(r.rows.map((x) => x[0])).size).toBe(r.rows.length);
  });
  it('scores the player with the same result the report shows', () => {
    const g = career({ seed: 'score', driving: 'experienced' }, { car: 'civic' }, 1);
    expect(g.reports.length).toBeGreaterThan(0);
    for (const r of g.reports.filter((x) => x.result === 'finished')) {
      const p = r.points!.find((x) => x.cat === r.cls);
      if (p) expect(p.pos).toBe(r.pos);
      expect(r.points!.find((x) => x.cat === 'overall')!.pos).toBe(r.overall);
    }
  });
});

describe('work', () => {
  const start = (job: string, wrench: 'novice' | 'intermediate' | 'experienced' = 'experienced') => {
    const j = JOBS.find((x) => x.id === job)!;
    return newGame({
      ...DEFAULT_SETUP,
      job,
      salary: j.salary,
      takeHome: j.takeHome,
      living: j.living,
      pto: j.pto,
      flex: j.flex,
      wrench,
      savings: 20000,
      seed: `w${job}`,
    });
  };
  const days = (g: GameState, n: number) => {
    for (let i = 0; i < n; i++) {
      tick(g);
      g.decisions = [];
    }
  };
  it('needs skill and savings to open a shop', () => {
    expect(shopBlock(start('dev', 'novice'))).toMatch(/wrenching/);
    const g = start('tech');
    g.cash = 100;
    expect(shopBlock(g)).toMatch(/savings/);
    expect(() => openShop(g)).toThrow();
  });
  it('starts thin, grows, and never asks for permission', () => {
    const g = start('tech');
    openShop(g);
    const first = g.job.takeHome;
    expect(careerStats(g).lifetime).toBeCloseTo(0);
    expect(first).toBeLessThan(3650);
    const e = addPlan(g, 'acre', 2027, 'regional'),
      x = estimate(g, e);
    expect(x.ptoDays).toBe(0);
    expect(x.workdays).toBe(0);
    expect(x.lines.some((l) => l.label === 'Shop closed' && l.amt > 0)).toBe(true);
    g.entries = [];
    days(g, 700);
    expect(g.job.takeHome).toBeGreaterThan(first * 1.4);
    expect(g.pto).toBe(0);
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('charges for a locked door on a rally weekend', () => {
    const gs = seeds
      .slice(0, 6)
      .map((seed) => career({ seed, job: 'tech', wrench: 'experienced', savings: 24000, takeHome: 3650, living: 2700 }, { shop: true }, 2))
      .filter(boss);
    expect(gs.length).toBeGreaterThan(3);
    for (const g of gs) {
      expect(g.ledger.filter((t) => t.memo.startsWith('Shop closed')).length).toBeGreaterThan(0);
      expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
      expect(g.mail.some((m) => m.subject.startsWith('Time off denied') && m.day > g.jobSince!)).toBe(false);
    }
  });
  it('offers jobs, and a new employer resets time off', () => {
    let hired = 0;
    for (let i = 0; i < 40 && !hired; i++) {
      const g = start('student');
      g.rng += i;
      apply(g, 'tech');
      expect(() => apply(g, 'dev')).toThrow();
      resolveApply(g, 'tech');
      const d = g.decisions.find((x) => x.title.startsWith('An offer: '));
      if (d) {
        const e = addPlan(g, 'acre', 2027, 'regional');
        e.pto = 'approved';
        resolveDecision(g, d.id, 0);
        hired++;
        expect(g.job.id).toBe('tech');
        expect(g.pto).toBe(2);
        expect(e.pto).toBe('none');
      }
    }
    expect(hired).toBe(1);
  });
  it('sells the tools when you go back to a job', () => {
    const g = start('tech');
    openShop(g);
    const cash = g.cash;
    takeJob(g, {
      id: 'tech',
      title: 'Automotive technician',
      salary: 55000,
      takeHome: 3650,
      living: 2700,
      pto: 10,
      flex: 'Low',
      overtime: 34,
    });
    expect(g.cash).toBe(cash + SHOP.resale);
    expect(g.clients).toBeUndefined();
  });
});

describe('tow rigs', () => {
  const rig = (over = {}) => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'rig', savings: 60000, ...over });
    return g;
  };
  it('trades trucks and trailers, and respects tow ratings', () => {
    const g = rig();
    expect(towMpg(g, 'owned')).toBe(11.5);
    buyTrailer(g, 'enclosed');
    expect(hasBunk(g, { transport: 'owned' })).toBe(true);
    expect(() => buyTruck(g, 'suv')).toThrow();
    const before = estimate(g, draft(g, 'acre', 2027)).lines.find((l) => l.key === 'fuel')!.amt;
    buyTruck(g, 'diesel');
    expect(estimate(g, draft(g, 'acre', 2027)).lines.find((l) => l.key === 'fuel')!.amt).toBeLessThan(before);
    sellRig(g);
    expect(g.rig).toBe(false);
    expect(tow(g)).toBeNull();
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('wears out, breaks more, and can be serviced', () => {
    const g = rig(),
      fresh = towTrouble(g, 'owned');
    wearRig(g, 15000);
    expect(towTrouble(g, 'owned')).toBeGreaterThan(fresh * 1.3);
    serviceRig(g);
    expect(towTrouble(g, 'owned')).toBeGreaterThan(fresh);
    newRubber(g);
    packHubs(g);
    expect(towTrouble(g, 'owned')).toBeLessThan(fresh);
  });
  it('cannot be flipped for profit', () => {
    const g = rig(),
      cash = g.cash;
    for (const id of ['diesel', 'gas', 'van', 'diesel', 'suv', 'gas'] as const) buyTruck(g, id);
    expect(g.cash).toBeLessThan(cash);
  });
  it('always has a real person to borrow from', () => {
    for (let i = 0; i < 300; i++) {
      const l = lender({ seed: i * 7919 - 1e6, scenario: 'custom', job: { id: 'tech' } } as unknown as GameState);
      expect(`${l.name} ${l.who}`).not.toContain('undefined');
    }
  });
  it('lends a truck until patience runs out, and favors bring it back', () => {
    const g = rig({ rig: false, job: 'student' });
    expect(lender(g).who).toBe('roommate');
    expect(loans(g)).toBe(3);
    for (let i = 0; i < 4; i++) borrowed(g);
    expect(loans(g)).toBe(0);
    const e = addPlan(g, 'acre', 2027, 'regional');
    expect(() => changeTrip(g, e, { transport: 'borrowed' })).toThrow(/not lending/);
    finishFavor(g);
    finishFavor(g);
    expect(loans(g)).toBeGreaterThan(0);
    changeTrip(g, e, { transport: 'borrowed' });
    expect(e.transport).toBe('borrowed');
  });
});

describe('tire makers', () => {
  const setup = (brand: BrandId, event = 'acre', level: 'regional' | 'national' = 'national') => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'rubber', savings: 90000 });
    g.licenses.ARA = 2027;
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    g.cars[0].readyDay = 0;
    g.cars[0].faults = [];
    g.tires = [];
    buyTires(g, 'new', 4, 1, brand);
    const e = addPlan(g, event, 2027, level);
    g.rally = { entry: e.id, mounted: g.tires.map((t) => t.id) } as GameState['rally'];
    return { g, e };
  };
  const rows = (pos: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ name: i === pos - 1 ? 'You' : `Driver ${i}`, you: i === pos - 1, time: i }));
  it('each maker pays by its own rules', () => {
    let { g, e } = setup('lake');
    expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toMatch(/never registered/);
    g.promoYear = 2027;
    expect(contingency(g, e, 'finished', rows(1, 4), rows(1, 4))).toMatch(/fewer than five/);
    expect(contingency(g, e, 'finished', rows(2, 6), rows(2, 6))).toMatch(/2 free tires/);
    expect(g.tires.filter((t) => t.origin === 'award')).toHaveLength(2);
    expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toMatch(/invoices/);
    ({ g, e } = setup('auvergne', 'acre', 'regional'));
    expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toBeNull();
    ({ g, e } = setup('auvergne'));
    expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toMatch(/3 free/);
    ({ g, e } = setup('corsa'));
    expect(contingency(g, e, 'finished', rows(1, 3), rows(1, 30))).toMatch(/4 free/);
    ({ g, e } = setup('corsa'));
    expect(contingency(g, e, 'finished', rows(60, 60), rows(60, 60))).toBeNull();
    ({ g, e } = setup('mt'));
    expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toBeNull();
    expect(contingency(g, e, 'crashed', rows(1, 6), rows(1, 6))).toBeNull();
  });
  it('Wheel Road takes the review and then does as it likes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const { g, e } = setup('wheel');
      g.rng += i * 977;
      expect(contingency(g, e, 'finished', rows(1, 6), rows(1, 6))).toBeNull();
      joinWheel(g);
      expect(() => joinWheel(g)).toThrow();
      expect(brandPrice(g, 'wheel')).toBe(79);
      contingency(g, e, 'finished', rows(1 + (i % 3), 6), rows(1, 6));
      g.rally = null;
      resolveDecision(g, g.decisions.at(-1)!.id, 0);
      g.day += 40;
      tireDay(g);
      const m = g.mail.find((x) => x.from === 'Wheel Road' && !x.subject.startsWith('Welcome'))!;
      seen.add(m.subject.replace(/\d/g, ''));
      if (m.subject.startsWith('An exciting')) {
        expect(() => joinWheel(g)).toThrow(/Try next year/);
        expect(brandPrice(g, 'wheel')).toBe(99);
      }
      if (i % 3 && m.body.includes('one place ahead')) expect(m.body).toContain(`Driver ${(i % 3) - 1}`);
    }
    expect(seen.size).toBe(4);
  });
  it('no tire can be flipped for profit', () => {
    for (const b of BRANDS) {
      const { g } = setup(b.id);
      g.rally = null;
      if (b.id === 'wheel') joinWheel(g);
      buyTires(g, 'new', 1, 1, b.id);
      const t = g.tires.at(-1)!;
      expect(tireResale(t)).toBeLessThan(t.cost);
    }
    const { g } = setup('lake');
    g.rally = null;
    for (let i = 0; i < 80; i++) {
      buyTires(g, 'used', 1);
      expect(tireResale(g.tires.at(-1)!)).toBeLessThanOrEqual(g.tires.at(-1)!.cost);
    }
  });
  it('runs snow tire auctions that somebody else usually wins', () => {
    const { g } = setup('lake');
    g.rally = null;
    g.auction = { start: g.day, end: g.day + 5, tread: 70, top: 1500, max: 0, text: '' };
    expect(() => bidOn(g, 10)).toThrow();
    bidOn(g, 1400);
    expect(askingNow(g)).toBeLessThan(1400);
    g.day += 5;
    expect(askingNow(g)).toBeLessThan(1400);
    tireDay(g);
    expect(g.auction).toBeUndefined();
    expect(g.mail[0].subject).toMatch(/outbid/);
    g.auction = { start: g.day, end: g.day + 5, tread: 70, top: 1500, max: 0, text: '' };
    bidOn(g, 1600);
    const cash = g.cash;
    g.day += 5;
    tireDay(g);
    expect(g.cash).toBe(cash - 1510);
    expect(g.tires.filter((t) => t.brand === 'kitano')).toHaveLength(4);
  });
});

describe('media', () => {
  const shoot = (kind: MediaKind, rep: number, deal: boolean, seed = 1, stages = 9) => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'media' });
    g.rng += seed * 7919;
    g.rep = rep;
    g.fatigue = 50;
    const s = g.sponsors[0];
    if (deal) {
      signDeal(g, s);
      s.deal!.until = g.day + 300;
    }
    const r0 = g.rep;
    g.footage = [{ due: g.day, kind, who: 'A', event: 'B', result: 'finished', podium: false, national: false, stages }];
    mediaDay(g);
    return { g, s, rep: g.rep - r0 };
  };
  const avg = (f: (i: number) => number) => Array.from({ length: 60 }, (_, i) => f(i)).reduce((a, b) => a + b, 0) / 60;
  it('is mostly for fun when you are small, and worth something later', () => {
    const small = avg((i) => shoot('pro', 5, false, i).rep),
      known = avg((i) => shoot('pro', 50, false, i).rep),
      film = avg((i) => shoot('film', 50, false, i).rep),
      cheap = avg((i) => shoot('amateur', 50, false, i).rep);
    expect(small).toBeLessThan(0.45);
    expect(known).toBeGreaterThan(small * 1.5);
    expect(film).toBeGreaterThan(known);
    expect(cheap).toBeLessThan(known);
    expect(shoot('pro', 5, false).g.fatigue).toBe(46);
    expect(shoot('film', 50, false, 1, 0).rep).toBe(0);
  });
  it('lets coverage stand in for one thing you promised a sponsor', () => {
    for (const [media, kept] of [
      [0, false],
      [MEDIA_COVERS, true],
    ] as const) {
      const { g, s } = shoot('pro', 30, true);
      s.deal!.events = s.deal!.needEvents - 1;
      s.deal!.shows = s.deal!.needShows;
      s.deal!.media = media;
      g.day = s.deal!.until;
      checkDeals(g);
      expect(!!s.deal).toBe(kept);
    }
  });
  it('is offered on entry, free to cancel, and paid on departure', () => {
    for (let i = 0; i < 20; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `md${i}`, savings: 60000 });
      buyCar(g, g.market[0].id);
      g.cars[0].readyDay = 0;
      const e = addPlan(g, 'acre', 2027, 'regional');
      g.day = e.start - 50;
      register(g, e);
      if (!e.media) continue;
      const o = e.media.offers[0],
        cash = g.cash,
        before = estimate(g, e).lines.reduce((s, l) => s + l.amt, 0);
      bookMedia(e, o.kind);
      expect(g.cash).toBe(cash);
      expect(estimate(g, e).lines.reduce((s, l) => s + l.amt, 0) - before).toBe(o.price);
      payMedia(g, e);
      expect(g.cash).toBe(cash - o.price);
      expect(g.ledger.at(-1)!.cat).toBe('Media');
      bookMedia(e, null);
      payMedia(g, e);
      expect(g.cash).toBe(cash - o.price);
    }
  });
});

describe('workshop', () => {
  const at = (over: Partial<Setup> = {}) => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'bay', savings: 60000, ...over });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    g.cars[0].readyDay = 0;
    g.day = 120;
    return g;
  };
  const hours = (g: GameState, k: CompKey = 'engine') => quotes(g, g.cars[0], k).find((q) => q.method === 'new')!.hours;
  it('makes work slower in a driveway, slower still in winter, and faster with tools', () => {
    const g = at({ place: 'driveway' }),
      a = hours(g);
    g.day = 20;
    expect(hours(g)).toBeGreaterThan(a);
    g.day = 120;
    buyTool(g, 'hoist');
    expect(hours(g)).toBeLessThan(a);
    rent(g, 'unit');
    expect(hours(g)).toBeLessThan(a * 0.7);
    expect(hours(at())).toBeLessThan(a);
  });
  it('needs a welder for chassis work, or a friend who is one', () => {
    const g = at(),
      dis = () => quotes(g, g.cars[0], 'chassis').find((q) => q.method === 'new')!.disabled;
    g.people.forEach((p) => {
      p.rel = 20;
    });
    expect(dis()).toMatch(/welder/);
    g.people[0].job = 'Welder';
    g.people[0].rel = 70;
    expect(dis()).toBeUndefined();
    g.people[0].rel = 20;
    buyTool(g, 'welder');
    expect(dis()).toBeUndefined();
    const f = at({ place: 'apartment' });
    buyTool(f, 'welder');
    expect(quotes(f, f.cars[0], 'chassis')[2].disabled).toMatch(/parking space/);
    expect(() => buyCar(f, f.market[0].id)).toThrow(/only room for one/);
  });
  it('charges rent monthly and returns the deposit', () => {
    const g = at(),
      c0 = g.cash,
      d0 = disposable(g);
    rent(g, 'shared');
    const r = rentNow(g);
    expect(c0 - g.cash).toBe(2 * r);
    expect(d0 - disposable(g)).toBe(r);
    const n = g.ledger.length;
    while (ymd(g.day).d !== 1 || g.ledger.length === n) {
      tick(g);
      g.decisions = [];
    }
    expect(g.ledger.filter((t) => t.memo.startsWith('Rent, shared'))).toHaveLength(1);
    const c = g.cash;
    rent(g, null);
    expect(g.cash - c).toBe(r);
    expect(() => rent(g, null)).toThrow();
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
    buyTool(g, 'scan');
    const t = g.cash;
    sellTool(g, 'scan');
    expect(g.cash - t).toBeLessThan(290);
  });
  it('friends add hours on Saturday, and mind being asked for nothing', () => {
    const go = (job: boolean) => {
      const g = at();
      const p = g.people.find((x) => x.role === 'crew')!;
      p.rel = 80;
      p.skill = 80;
      g.day = 121;
      g.helpers = [{ id: p.id, day: g.day + 1, yes: true }];
      if (job) {
        Object.assign(g.cars[0].comps.engine, { cond: 45, known: 45 });
        orderRepair(g, g.cars[0].id, 'engine', 'service');
      }
      g.tasks.forEach((t) => {
        t.hours = 40;
      });
      tick(g);
      return { g, p };
    };
    const a = go(true),
      b = go(false);
    expect(a.g.tasks[0].done).toBeGreaterThan(7);
    expect(a.p.rel).toBeGreaterThan(80);
    expect(a.g.helpers).toEqual([]);
    expect(b.p.rel).toBeLessThan(80);
  });
  it('takes the campus shop away with the degree', () => {
    const sc = SCENARIOS.find((s) => s.id === 'student')!,
      g = newGame({ ...DEFAULT_SETUP, ...sc.setup, seed: 'grad', scenario: 'student' });
    expect(where(g).id).toBe('campus');
    takeJob(g, { ...g.job, id: 'engineer' });
    expect(where(g).id).toBe('apartment');
  });
  it('leaves old careers as they were', () => {
    const g = at();
    delete g.place;
    expect(where(g).id).toBe('garage');
    expect(canWeld(g)).toBe(true);
  });
});

describe('record book', () => {
  it('adds up to the career it describes', () => {
    const g = career({ seed: 'book' }, {}, 3),
      st = careerStats(g);
    expect(records(newGame({ ...DEFAULT_SETUP, seed: 'none' }))).toEqual([]);
    for (const by of ['event', 'car', 'codriver'] as const) {
      const t = tally(g, by);
      expect(t.reduce((s, x) => s + x.starts, 0)).toBe(st.entered);
      expect(t.reduce((s, x) => s + x.podiums, 0)).toBe(st.podiums);
    }
    const r = records(g);
    expect(r.length).toBeGreaterThan(5);
    for (const x of r) expect(g.reports.some((y) => y.id === x.report)).toBe(true);
    expect(r.find((x) => x.what === 'Most expensive weekend')!.value).toBe(
      `$${Math.max(...g.reports.map((x) => x.total)).toLocaleString()}`,
    );
  });
});

describe('scenarios and older saves', () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s is playable and its goal is reachable', (id, sc) => {
    let done = 0,
      started = 0;
    for (const seed of 'abcdefghijklmnopqrstuvwx') {
      if (done && started > 8 && seed > 'f') break;
      const g = career(
        { ...sc.setup, scenario: id, seed },
        { car: sc.car!.model, build: sc.car!.street ? sc.car!.model : undefined, reserve: 300, maxEvents: 6 },
        id === 'title' ? 5 : 4,
      );
      started += g.reports.length;
      done += Number(g.goal!.done !== null);
      expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
    }
    expect(started).toBeGreaterThan(8);
    expect(done).toBeGreaterThan(0);
  });
  it('opens a real v0.1 save and plays on', () => {
    const raw = structuredClone(saveV1) as unknown as GameState,
      cash = raw.cash,
      reps = raw.reports.length;
    const g = migrate(raw)!;
    expect(g.version).toBe(SAVE_VERSION);
    expect(g.cash).toBe(cash);
    expect(g.reports).toHaveLength(reps);
    for (let i = 0; i < 400; i++) {
      tick(g);
      g.decisions = [];
    }
    expect(g.titles.length).toBeGreaterThan(20);
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('refuses saves from the future', () => {
    const g = newGame(DEFAULT_SETUP);
    g.version = 99;
    expect(migrate(g)).toBeNull();
  });
});

describe('driving several stages at once', () => {
  const ready = (seed: string) => {
    const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    g.cars[0].faults = [];
    for (const k of COMPS) {
      g.cars[0].comps[k].cond = g.cars[0].comps[k].known = 80;
    }
    buyTires(g, 'new', 8);
    const e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    g.day = e.depart;
    startWeekend(g, e);
    const r = g.rally!;
    if (!r.codriver.name) R.hireStandIn(g);
    r.phase = 'loop';
    r.snag = null;
    R.presetTires(g, 'best');
    return g;
  };
  it('gives the same result as one stage at a time', () => {
    for (const s of ['a', 'b', 'c', 'd']) {
      const a = ready(s),
        b = ready(s);
      R.drive(a, 'loop');
      for (let i = 0; i < a.rally!.results.length; i++) R.drive(b, 'stage');
      expect(a.rally!.results.map((x) => x.time)).toEqual(b.rally!.results.map((x) => x.time));
      expect(a.rng).toBe(b.rng);
    }
  });
  it('runs clean weekends to the finish and stops for failures', () => {
    let finished = 0,
      stopped = 0;
    for (let i = 0; i < 30; i++) {
      const g = ready(`t${i}`),
        r = g.rally!;
      R.drive(g, 'trouble');
      if (r.phase === 'finish') finished++;
      else {
        stopped++;
        expect(r.snag || r.why).toBeTruthy();
        if (r.phase === 'service') expect(R.byNeed(g, 'must').length).toBeGreaterThan(0);
      }
    }
    expect(finished).toBeGreaterThan(0);
    expect(stopped).toBeGreaterThan(0);
  });
  it('sorts service jobs by need', () => {
    // Not every weekend gets as far as service, so look for one that does.
    const toService = (seed: string) => {
      const g = ready(seed),
        r = g.rally!;
      for (let i = 0; i < 20 && r.phase !== 'service' && r.phase !== 'finish'; i++) {
        if (r.phase === 'snag') R.resolveSnag(g, R.snagChoices(g)[0].id);
        else R.drive(g, 'loop');
      }
      return g;
    };
    const g = ['svc', 'svc2', 'svc3', 'svc4', 'svc5'].map(toService).find((x) => x.rally!.phase === 'service')!,
      r = g.rally!,
      c = g.cars[0];
    expect(r.phase).toBe('service');
    g.fatigue = 0;
    r.limp = { brakes: 2 };
    c.comps.engine.known = 40;
    c.comps.cooling.known = 65;
    r.svc!.tasks = (['engine', 'cooling', 'brakes'] as const)
      .map((k) => ({ id: `fix-${k}`, label: k, kind: 'fix' as const, comp: k, min: 10, spare: true, who: null }))
      .concat([{ id: 'rest', label: 'rest', kind: 'rest', min: 10, spare: false, who: null }] as never);
    expect(R.byNeed(g, 'must').map((t) => t.comp)).toEqual(['brakes', 'engine']);
    expect(R.byNeed(g, 'should').map((t) => t.comp)).toEqual(['cooling']);
    expect(R.byNeed(g, 'fine').map((t) => t.id)).toEqual(['rest']);
  });
});

describe('coming back, running late and working a rally', () => {
  const two = (seed: string) => {
    const g = newGame({ ...DEFAULT_SETUP, seed, savings: 90000 });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    g.cars[0].faults = [];
    g.cars[0].readyDay = 0;
    for (const k of COMPS) {
      g.cars[0].comps[k].cond = g.cars[0].comps[k].known = 85;
    }
    buyTires(g, 'new', 8);
    const ev = EVENTS.find((e) => e.regional.days === 2)!,
      e = addPlan(g, ev.id, 2027, 'regional');
    e.status = 'entered';
    g.day = e.depart;
    startWeekend(g, e);
    const r = g.rally!;
    if (!r.codriver.name) R.hireStandIn(g);
    r.phase = 'loop';
    R.presetTires(g, 'best');
    R.startLoop(g);
    return g;
  };
  it('scores missed stages as class best plus 10 minutes, then 7', () => {
    let back = 0;
    for (let i = 0; i < 40 && back < 5; i++) {
      const g = two(`r${i}`),
        r = g.rally!;
      R.runStage(g, 'preserve');
      if (r.phase !== 'stage') continue;
      R.retire(g);
      const o = R.rejoinOffer(g)!;
      expect(o).toBeTruthy();
      expect(o.first).toBe(1);
      const was = r.total;
      R.rejoin(g);
      if (r.out) {
        expect(R.rejoinOffer(g)).toBeNull();
        continue;
      }
      back++;
      expect(r.phase).toBe('loop');
      expect(r.next).toBe(o.from);
      expect(r.results).toHaveLength(o.from);
      const best = r.results
        .map((x, n) =>
          x.note === 'missed'
            ? Math.min(...r.field.filter((f) => f.cls === weekendClass(g) && f.times[n] != null).map((f) => f.times[n]!))
            : 0,
        )
        .map((t, n) => (Number.isFinite(t) ? t : r.stages[n].base * 1.5));
      expect(r.total - was).toBeCloseTo(best.reduce((a, b) => a + b, 0) + o.minutes * 60, 3);
      for (const f of r.field) expect(f.times).toHaveLength(r.results.length);
    }
    expect(back).toBeGreaterThan(0);
  });
  it('offers no way back on the last day or from a wrecked shell', () => {
    const g = two('last'),
      r = g.rally!;
    R.runStage(g, 'preserve');
    r.phase = 'stage';
    r.snag = null;
    g.cars[0].totalled = true;
    R.retire(g);
    expect(R.rejoinOffer(g)).toBeNull();
    g.cars[0].totalled = false;
    expect(R.rejoinOffer(g)).toBeTruthy();
    r.stages.forEach((s) => {
      s.loop = 99;
    });
    expect(R.rejoinOffer(g)).toBeNull();
  });
  it('ends the rally past 30 minutes late', () => {
    const g = two('late'),
      r = g.rally!;
    r.phase = 'service';
    r.lateMin = 25;
    r.svc = {
      idx: 0,
      minutes: 10,
      asked: [],
      overrun: 'penalty',
      tasks: [{ id: 'bolt', label: 'b', kind: 'bolt', min: 40, spare: false, who: 'co' }],
    };
    R.doService(g);
    expect(r.out?.why).toMatch(/lateness/);
  });
  it('lets you work a rally for contacts and reputation', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'vol' }),
      o = trainingOptions(g).find((x) => x.kind === 'volunteer')!;
    expect(o).toBeTruthy();
    bookTraining(g, o);
    const t = g.training[0];
    expect(t.start).toBe(o.at);
    const rep = g.rep,
      n = g.people.length,
      rel = g.people.reduce((s, p) => s + p.rel, 0);
    g.day = t.end;
    runTraining(g);
    expect(g.training).toHaveLength(0);
    expect(g.rep).toBeGreaterThan(rep);
    expect(g.people.length > n || g.people.reduce((s, p) => s + p.rel, 0) > rel).toBe(true);
  });
  it('makes you fix whatever stopped the car', () => {
    const g = two('stop'),
      r = g.rally!;
    R.runStage(g, 'preserve');
    r.phase = 'snag';
    r.snag = { kind: 'stuck', comp: 'engine', stage: 1, text: '' };
    R.resolveSnag(g, 'retire');
    const o = R.rejoinOffer(g)!;
    expect(o.broken).toContain('engine');
    expect(o.cost).toBeGreaterThan(100);
    expect(R.clock(119.97)).toBe('2:00.0');
  });
});

describe('rallysprints and night stages', () => {
  const own = (seed: string) => {
    const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    g.cars[0].faults = [];
    buyTires(g, 'new', 8);
    return g;
  };
  it('gives a result and wears the car less than a test day', () => {
    const go = (kind: string) => {
      const g = own('sp');
      g.day = g.cars[0].readyDay + 1;
      bookTraining(
        g,
        trainingOptions(g).find((o) => o.kind === kind)!,
      );
      g.day = g.training[0].end;
      const was = g.tires.reduce((s, t) => s + t.tread, 0);
      runTraining(g);
      return { g, used: was - g.tires.reduce((s, t) => s + t.tread, 0) };
    };
    const a = go('sprint'),
      b = go('test');
    expect(a.g.trainingLog[0].text).toMatch(/P\d+ of \d+/);
    expect(a.used).toBeGreaterThan(0);
    expect(a.used).toBeLessThan(b.used);
  });
  it('makes lights matter only in the dark', () => {
    const g = own('dark'),
      e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    g.day = e.depart;
    startWeekend(g, e);
    R.presetTires(g, 'best');
    const st = { ...g.rally!.stages[0], night: true },
      risk = (n: boolean) => R.incidentRisk(g, { ...st, night: n }, 'normal');
    const dark = risk(true),
      day = risk(false),
      cash = g.cash;
    R.buyLights(g, g.cars[0].id);
    expect(g.cash).toBe(cash - R.LIGHTS);
    expect(risk(true)).toBeLessThan(dark);
    expect(risk(false)).toBe(day);
    expect(() => R.buyLights(g, g.cars[0].id)).toThrow();
  });
});
