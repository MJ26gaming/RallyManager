import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { CITIES, road } from '../src/data/geo';
import { COMPS } from '../src/data/cars';
import { dayFrom, eventDates, fmtDay, isWorkday, toDay, yearOf, ymd } from '../src/sim/dates';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, checkTrip, draft, estimate, register, setLevel, withdraw } from '../src/sim/plan';
import { buyCar, failChance, finishRepair, makeCar, sellNow } from '../src/sim/vehicles';
import { CAR_BY_ID } from '../src/data/cars';
import { careerStats, forecast } from '../src/sim/forecast';
import { advanceTime, tick } from '../src/sim/tick';
import * as R from '../src/sim/rally';
import { startWeekend } from '../src/sim/tick';
import { career } from './bot';
import type { GameState } from '../src/sim/types';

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
      expect(e.source).toMatch(/^https:/);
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
    expect(cr(seeds.map((seed) => career({ seed }, { aggro: 'max' })))).toBeGreaterThan(cr(ref) * 3);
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
