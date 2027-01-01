import { describe, expect, it } from 'vitest';
import { CARE } from '../src/data/care';
import { CAR_BY_ID } from '../src/data/cars';
import { room } from '../src/sim/cargo';
import { careBlock, careDay, careFee, careOf, carePrice, endCare, hire, settleCare, signCare } from '../src/sim/care';
import { coverCost, storage } from '../src/sim/core';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { askSeason, endPact, pactBlock, pactOf, processPacts, seasonOdds, seasonTrips, settlePacts } from '../src/sim/pact';
import { addPlan, checkTrip, estimate, withdraw } from '../src/sim/plan';
import { autoAssign, beginRally, workers } from '../src/sim/rally';
import { certified, faultsOf } from '../src/sim/tech';
import {
  benchMinutes,
  buyTrailer,
  buyTruck,
  finishCdl,
  hasBunk,
  needsDriver,
  rigValue,
  semi,
  sellRig,
  studyCdl,
  tow,
} from '../src/sim/towing';
import { addTires, makeCar } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';
import { playRally } from './bot';

const rich = (seed = 'care') => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 900000 });
  const c = makeCar(g, CAR_BY_ID.jetta, 70, 4, 3);
  c.faults = [];
  g.cars.push(c);
  g.activeCar = c.id;
  g.gear = true;
  addTires(g, 8, 'gravel', 'new', 100, 0);
  g.passport = 0;
  return g;
};
const plan = (g: GameState, ids: string[]) => ids.map((id) => addPlan(g, id, 2027, 'regional', true));
const sum = (g: GameState) => g.ledger.reduce((s, t) => s + t.amt, 0);
const YEAR = ['acre', 'oregon', 'nemadji', 'southern', 'olympus', 'tour'];
const some = (g: GameState, n: number) => {
  const out = [];
  for (const id of [...YEAR, ...['lspr', 'newengland', 'ojibwe', 'headwaters', 'pines', 'missouri', 'idaho', 'boone']]) {
    if (out.length >= n) break;
    try {
      out.push(...plan(g, [id]));
    } catch {
      /* not running this year */
    }
  }
  return out;
};

describe('people for a whole season', () => {
  const yes = (role: 'codriver' | 'crew') => {
    for (let i = 0; i < 60; i++) {
      const g = rich(`pact${i}`),
        es = some(g, 3);
      if (es.length < 3) continue;
      const p = g.people.find((x) => x.role === role)!;
      p.rel = 95;
      p.flex = 95;
      askSeason(g, p.id, 2027);
      g.day += 6;
      processPacts(g);
      if (pactOf(g, p.id, 2027)!.state === 'yes' && es.some((e) => e.codriver === p.id || e.crew.includes(p.id))) return { g, p, es };
    }
    throw new Error('nobody ever said yes');
  };
  it('needs a season to talk about', () => {
    const g = rich(),
      p = g.people.find((x) => x.role === 'codriver')!;
    expect(() => askSeason(g, p.id, 2027)).toThrow(/Plan at least/);
    some(g, 1);
    expect(() => askSeason(g, p.id, 2027)).toThrow(/Plan at least/);
  });
  it('seats a co-driver in every rally they can make, and the ones added later', () => {
    const { g, p, es } = yes('codriver');
    for (const e of es) expect(e.codriver === p.id || e.invites[p.id]?.state === 'no').toBe(true);
    expect(p.asks.length).toBe(1);
    const other = g.people.find((x) => x.role === 'codriver' && x !== p)!;
    expect(pactBlock(g, other, 2027)).toContain(p.name);
    const more = some(g, 2);
    for (const e of more) expect(e.codriver === p.id || e.invites[p.id]?.state === 'no').toBe(true);
    endPact(g, p.id, 2027);
    expect(seasonTrips(g, 2027).every((e) => e.codriver !== p.id)).toBe(true);
    expect(p.rel).toBe(81);
  });
  it('works for crew, beside each other', () => {
    const { g, p, es } = yes('crew');
    expect(es.some((e) => e.crew.includes(p.id))).toBe(true);
    expect(
      pactBlock(
        g,
        g.people.find((x) => x.role === 'crew' && x !== p)!,
        2027,
      ),
    ).toBeUndefined();
  });
  it('never pushes out somebody you already have', () => {
    const g = rich('held'),
      es = some(g, 3),
      [a, b] = g.people.filter((x) => x.role === 'codriver');
    es[0].codriver = b.id;
    g.pacts = [{ id: a.id, season: 2027, state: 'yes', day: 0, n: 3 }];
    some(g, 1);
    expect(es[0].codriver).toBe(b.id);
  });
  it('is easier with a friend and a shorter season', () => {
    const g = rich(),
      p = g.people.find((x) => x.role === 'codriver' && x.pay !== 'dayrate')!;
    some(g, 2);
    p.rel = 90;
    const few = seasonOdds(g, p, 2027).p;
    p.rel = 45;
    expect(seasonOdds(g, p, 2027).p).toBeLessThan(few);
    p.rel = 90;
    some(g, 6);
    expect(seasonOdds(g, p, 2027).p).toBeLessThan(few);
  });
  it('remembers in January whether you meant it', () => {
    const { g, p } = yes('codriver'),
      was = p.rel;
    const h = structuredClone(g),
      q = h.people.find((x) => x.id === p.id)!;
    settlePacts(h, 2028);
    expect(q.rel).toBeLessThan(was);
    expect(h.pacts).toBeUndefined();
  });
});

describe('the prep shop', () => {
  const open = () => {
    for (let i = 0; i < 40; i++) {
      const g = rich(`shop${i}`),
        [e] = some(g, 1);
      if (e && !careBlock(g, e)) return { g, e };
    }
    throw new Error('always busy');
  };
  it('costs more for more, and shows in the estimate', () => {
    const { g, e } = open(),
      p = CARE.map((c) => carePrice(g, e, c.id));
    expect(p[0]).toBeGreaterThan(1000);
    expect(p[1]).toBeGreaterThan(p[0]);
    expect(p[2]).toBeGreaterThan(p[1]);
    expect(p[2]).toBeLessThan(14000);
    const before = estimate(g, e).total;
    hire(g, e, 'care');
    expect(estimate(g, e).total).toBe(before + p[1]);
    hire(g, e, 'shared');
    expect(e.care).toBeUndefined();
    hire(g, e, 'works');
    expect(e.shared).toBeUndefined();
    hire(g, e, 'none');
    expect(estimate(g, e).total).toBe(before);
  });
  it('charges half to cancel late, and nothing early', () => {
    const { g, e } = open();
    hire(g, e, 'hands');
    e.status = 'entered';
    expect(careFee(g, e)).toBe(0);
    g.day = e.depart - 8;
    const fee = careFee(g, e),
      cash = g.cash;
    expect(fee).toBeGreaterThan(400);
    hire(g, e, 'none');
    expect(g.cash).toBe(cash - fee);
    expect(() => {
      g.day = e.depart - 3;
      hire(g, e, 'hands');
    }).toThrow(/notice/);
  });
  it('gets the car ready at the top level, and only reports at the middle one', () => {
    for (const level of ['care', 'works'] as const) {
      const { g, e } = open(),
        c = g.cars[0];
      c.comps.brakes.cond = 30;
      c.comps.brakes.known = 70;
      c.comps.brakes.err = 20;
      c.faults = [{ id: 'kill', known: false }];
      delete c.cert;
      c.labels = { belts: 2031, ext: 900 };
      hire(g, e, level);
      e.status = 'entered';
      g.day = e.depart - 4;
      careDay(g);
      expect(c.prep).toBe(0);
      g.day++;
      careDay(g);
      expect(c.prep).toBe(1);
      expect(c.comps.brakes.cond > 80).toBe(level === 'works');
      expect(Math.abs(c.comps.brakes.known - c.comps.brakes.cond)).toBeLessThanOrEqual(4.01);
      if (level === 'works') {
        expect(faultsOf(c).some((f) => f.id === 'kill' && f.known)).toBe(false);
        if (!faultsOf(c).length) expect(certified(c, 2027)).toBe(true);
      }
      const cash = g.cash;
      careDay(g);
      expect(g.cash).toBe(cash);
      expect(sum(g)).toBe(g.cash);
    }
  });
  it('puts its people to work at service and bills once', () => {
    const { g, e } = open();
    hire(g, e, 'works');
    e.status = 'entered';
    e.pto = 'approved';
    g.day = e.depart;
    const price = carePrice(g, e, 'works'),
      h = structuredClone(g);
    beginRally(h, h.entries[0]);
    expect(h.rally!.hands).toBe(3);
    expect(workers(h).filter((w) => w.id.startsWith('m')).length).toBe(3);
    void autoAssign;
    const r = playRally(g, e, 'conservative');
    expect(r.hired).toBe('works');
    expect(
      -g.ledger.filter((t) => t.entry === e.id && t.cat === 'Crew' && t.memo.includes('they look after')).reduce((s, t) => s + t.amt, 0),
    ).toBe(price);
    expect(sum(g)).toBe(g.cash);
  });
  it('signs for a season, covers new plans, and returns the deposit', () => {
    const { g, e } = open(),
      full = carePrice(g, e, 'care'),
      cash = g.cash;
    signCare(g, 'care', 2027);
    expect(g.cash).toBe(cash - 2000);
    expect(e.care).toBe('care');
    expect(carePrice(g, e, 'care')).toBeLessThan(full);
    const [n] = some(g, 1);
    expect(careOf(n)?.id).toBe('care');
    signCare(g, 'works', 2027);
    expect(g.cash).toBe(cash - 4000);
    expect(e.care).toBe('works');
    signCare(g, 'hands', 2027);
    expect(g.cash).toBe(cash - 1000);
    const h = structuredClone(g);
    endCare(h);
    expect(h.entries.every((x) => !x.care)).toBe(true);
    expect(h.cash).toBe(cash - 1000);
    settleCare(g, 2028);
    expect(g.care).toBeUndefined();
    expect(g.cash).toBe(cash - 1000);
    withdraw(g, n);
  });
});

describe('a tractor trailer', () => {
  it('comes as a pair and trades back as one', () => {
    const g = rich(),
      cash = g.cash;
    buyTruck(g, 'tractor');
    expect(semi(g)).toBe(true);
    expect(tow(g)!.trailer).toBe('semi');
    expect(cash - g.cash).toBeGreaterThan(90000);
    expect(() => buyTrailer(g, 'enclosed')).toThrow();
    expect(hasBunk(g, { transport: 'owned' })).toBe(true);
    expect(benchMinutes(g, { transport: 'owned' })).toBe(6);
    buyTruck(g, 'diesel');
    expect(tow(g)!.trailer).toBe('open');
    expect(() => buyTrailer(g, 'semi')).toThrow();
    expect(g.cash).toBeLessThan(cash);
    buyTruck(g, 'tractor');
    const v = rigValue(g);
    expect(v).toBeGreaterThan(50000);
    sellRig(g);
    expect(g.cash).toBeLessThan(cash);
    expect(sum(g)).toBe(g.cash);
  });
  it('carries far more, and costs more to keep', () => {
    const g = rich();
    buyTruck(g, 'diesel');
    const was = room(g, { transport: 'owned' })!,
      s = storage(g),
      c = coverCost(g);
    buyTruck(g, 'tractor');
    expect(room(g, { transport: 'owned' })!).toBeGreaterThan(was * 3);
    expect(storage(g)).toBeGreaterThan(s);
    expect(coverCost(g)).toBeGreaterThan(c);
  });
  it('needs a driver until you pass the test', () => {
    const g = rich(),
      [e] = some(g, 1);
    buyTruck(g, 'tractor');
    e.transport = 'owned';
    expect(needsDriver(g, 'owned')).toBe(true);
    const paid = estimate(g, e),
      easy = checkTrip(g, e).fatigueOut;
    expect(paid.lines.find((l) => l.key === 'rig')!.label).toContain('driver');
    studyCdl(g);
    expect(() => studyCdl(g)).toThrow();
    finishCdl(g);
    expect(estimate(g, e).total).toBeLessThan(paid.total);
    expect(checkTrip(g, e).drivers).toBe(1);
    expect(checkTrip(g, e).fatigueOut).toBeGreaterThan(easy);
  });
});
