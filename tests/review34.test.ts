import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { cityOf } from '../src/data/geo';
import { bookTraining, trainingOptions } from '../src/sim/career';
import { promised } from '../src/sim/core';
import { forecast } from '../src/sim/forecast';
import { letGo } from '../src/sim/layoff';
import { applyLinked, laterDay, LINKED, offerDeal, runLinked } from '../src/sim/linked';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { addTime } from '../src/sim/rally/stage';
import { history } from '../src/sim/rally/fight';
import { resolveDecision, tick } from '../src/sim/tick';
import { tow } from '../src/sim/towing';
import { addTires, makeCar, orderRepair, ownerName } from '../src/sim/vehicles';
import { openShop, takeJob } from '../src/sim/work';
import type { EventReport, GameState } from '../src/sim/types';
import { career } from './bot';

/* One test for each thing the outside review of v0.34 found. */

const ready = (seed: string): GameState => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 40000, rig: true });
  g.decisions = [];
  const c = makeCar(g, CAR_BY_ID.jetta, 75, 3, 3);
  g.cars = [c];
  g.activeCar = c.id;
  g.gear = true;
  addTires(g, 8, 'gravel', 'new', 100, 0);
  return g;
};
const entered = (g: GameState, id = 'acre') => {
  const e = addPlan(g, id, 2027, 'regional');
  e.status = 'entered';
  e.paidDay = 0;
  e.codriver = g.people.find((p) => p.role === 'codriver')!.id;
  e.pto = 'approved';
  return e;
};
const story = (k: string) => LINKED.find((x) => x.k === k)!;
const pick = (g: GameState, re: RegExp) => {
  const d = g.decisions[0],
    i = d.choices.findIndex((c) => re.test(c.label));
  expect(i).toBeGreaterThanOrEqual(0);
  resolveDecision(g, d.id, i);
};
const racing = (seed: string) => {
  const g = ready(seed),
    e = entered(g);
  e.status = 'active';
  e.car = g.cars[0].id;
  R.beginRally(g, e);
  const r = g.rally!;
  r.mounted = r.taken.slice(0, 4);
  r.phase = 'stage';
  r.cls = CAR_BY_ID.jetta.cls;
  return { g, r };
};

describe('promises at work', () => {
  const deal = () => {
    for (let i = 0; i < 60; i++) {
      const g = ready(`deal${i}`),
        e = entered(g);
      e.pto = 'denied';
      g.day = e.depart - 30;
      if (offerDeal(g, e)) {
        pick(g, /Deal/);
        return { g, e, day: promised(g)[0] };
      }
    }
    throw new Error('never offered');
  };
  it('end with the job, however it ends', () => {
    const a = deal().g;
    takeJob(a, { ...a.job, id: 'tech' });
    expect(promised(a)).toHaveLength(0);
    const b = deal().g;
    b.skills.mechanic = 80;
    b.cash = 50000;
    openShop(b);
    expect(promised(b)).toHaveLength(0);
    const c = deal().g;
    letGo(c);
    expect(promised(c)).toHaveLength(0);
  });
  it('keep training off that Saturday', () => {
    const { g, day } = deal(),
      o = trainingOptions(g).find((x) => x.kind === 'rallycross')!;
    expect(() => bookTraining(g, { ...o, block: undefined, at: day })).toThrow(/promised to work/);
  });
  it('never land on training that is already booked', () => {
    let seen = 0;
    for (let i = 0; i < 60; i++) {
      const g = ready(`busy${i}`),
        e = entered(g);
      e.pto = 'denied';
      g.day = e.depart - 30;
      const clash = { id: 't', kind: 'volunteer' as const, start: e.back + 10, end: e.back + 24, cost: 0, ptoDays: 0, lead: 0 };
      g.training = [clash as GameState['training'][0]];
      if (!offerDeal(g, e)) continue;
      pick(g, /Deal/);
      seen++;
      expect(promised(g)[0]).toBeGreaterThan(clash.end);
    }
    expect(seen).toBeGreaterThan(10);
  });
  it('are settled before you leave, when a trip covers them', () => {
    const { g, day } = deal(),
      x = entered(g, 'mor');
    Object.assign(x, { depart: day - 5, start: day - 3, end: day + 2, back: day + 4 });
    g.day = day - 7;
    laterDay(g);
    expect(g.decisions).toHaveLength(0);
    g.day = day - 6;
    laterDay(g);
    expect(g.decisions[0].title).toMatch(/You promised to work/);
    pick(g, /Go to the rally/);
    expect(x.status).toBe('entered');
    expect(promised(g)).toHaveLength(0);
  });
});
describe('people', () => {
  it('a broken wrist rules out every rally until it heals', () => {
    let hurt = 0;
    for (let i = 0; i < 40; i++) {
      const g = ready(`seat${i}`),
        a = entered(g),
        b = entered(g, 'mor');
      b.codriver = a.codriver;
      b.depart = a.depart + 20;
      g.day = a.depart - 12;
      const p = g.people.find((x) => x.id === a.codriver)!;
      runLinked(g, story('seat'));
      if (p.blackout > g.day) {
        hurt++;
        expect(b.codriver).toBeNull();
        expect(g.decisions[0].body).toContain('rules out');
      } else expect(b.codriver).toBe(p.id);
    }
    expect(hurt).toBeGreaterThan(5);
  });
  it('a student who owns part of your car still owns it, by name, from where you live', () => {
    const g = ready('kid');
    g.reports.push({} as EventReport, {} as EventReport);
    runLinked(g, story('kid'));
    pick(g, /broom/);
    const p = g.people[g.people.length - 1];
    g.cars[0].coOwner = { person: p.id, share: 0.33 };
    applyLinked(g, { t: 'rookie', id: p.id, pal: 50 });
    const r = g.rivals.find((x) => x.name === p.name)!,
      home = cityOf(g.home);
    expect(ownerName(g, g.cars[0])).toBe(p.name);
    expect([r.lat, r.lon]).toEqual([home.lat, home.lon]);
    expect(r.home).toContain(home.name);
    expect([r.met, r.beat]).toEqual([0, 0]);
    expect(history(g, r.id)).toBe('');
  });
  it('the stranger remembers what happened', () => {
    const said = (x: Partial<EventReport>) => {
      const g = ready('guest'),
        p = g.people[0];
      g.reports = [{ entry: 'e', codriver: p.name, stagesDone: 4, ...x } as EventReport];
      g.later = [{ k: 'guest', day: 1, id: p.id, entry: 'e' }];
      g.day = 5;
      laterDay(g);
      return g.mail[0].body;
    };
    expect(said({ result: 'crashed' })).toContain('ditch');
    for (const x of [{ result: 'dns', stagesDone: 0 }, { result: 'broke' }, { result: 'retired' }] as const)
      expect(said(x)).not.toContain('ditch');
    expect(said({ result: 'dns', stagesDone: 0 })).toContain('parking lot');
  });
});
describe('things', () => {
  it('a wreck on display stays a wreck until it comes home', () => {
    const g = ready('show'),
      c = g.cars[0];
    applyLinked(g, { t: 'window', car: c.id, until: g.day + 14, sponsor: 'none' });
    expect(() => orderRepair(g, c.id, 'brakes', 'pro')).toThrow(/on display/);
    for (let i = 0; i < 14; i++) {
      g.decisions = [];
      tick(g);
    }
    expect(() => orderRepair(g, c.id, 'brakes', 'pro')).not.toThrow();
  });
  it('a borrowed truck wears, even one from an old save', () => {
    const g = ready('rig');
    delete g.tow;
    const was = tow(g)!.cond;
    applyLinked(g, { t: 'rigwear', d: 3 });
    expect(tow(g)!.cond).toBeCloseTo(was - 3);
  });
  it('the same old car is never offered for parts twice', () => {
    const g = ready('parts');
    g.gone = [
      {
        id: 'z',
        name: '1990 Jetta',
        model: 'jetta',
        bought: 0,
        sold: 10,
        got: 1,
        into: 1,
        starts: 4,
        fins: 2,
        miles: 200,
        best: '',
        to: 'Sam Reed',
        seen: true,
      },
    ] as GameState['gone'];
    runLinked(g, story('parts'));
    g.decisions = [];
    g.day += 2000;
    expect(story('parts').w(g)).toBe(0);
  });
});
describe('the forecast', () => {
  const both = (g: GameState, days: number) => {
    const until = g.day + days,
      said = forecast(g, until).end;
    g.rumor = undefined;
    g.calm = g.day + 9999;
    const only = g.cash;
    while (g.day < until) {
      tick(g);
      g.decisions = [];
    }
    const pay = g.ledger.filter((t) => t.day > until - days && ['Paycheck', 'Living'].includes(t.cat)).reduce((s, t) => s + t.amt, 0);
    return { said: said - only, pay };
  };
  it('cuts back when the household does, and crosses the new year', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'cut', savings: 20000 });
    g.jobSince = 0;
    g.job.takeHome = 3800;
    g.job.living = 4200;
    const a = both(g, 200);
    expect(Math.abs(a.said - a.pay)).toBeLessThan(5);
    const h = newGame({ ...DEFAULT_SETUP, seed: 'year', savings: 20000 });
    h.day = 330;
    h.standing = 72;
    const b = both(h, 120);
    expect(Math.abs(b.said - b.pay)).toBeLessThan(5);
  });
  it('leaves an expensive life alone if you chose it', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'rich', takeHome: 3800, living: 4200 });
    for (let i = 0; i < 70; i++) {
      g.decisions = [];
      tick(g);
    }
    expect(g.job.living).toBe(4200);
    expect(g.mail.some((m) => m.subject === 'The household budget')).toBe(false);
  });
});
describe('places and times', () => {
  it('moves your place when a repair costs you one, and says so', () => {
    const { g, r } = racing('fix');
    R.runStage(g, 'normal');
    r.snag = null;
    r.out = null;
    const res = r.results[0];
    // In case the stage itself ended in a tree.
    res.time ??= 600;
    res.place ??= R.standings(g, r.cls).findIndex((x) => x.you) + 1;
    const was = R.standings(g, r.cls).findIndex((x) => x.you) + 1;
    expect(res.place).toBe(was);
    const lost = res.lost ?? 0,
      says = addTime(g, 6000);
    const now = R.standings(g, r.cls).findIndex((x) => x.you) + 1;
    expect(res.place).toBe(now);
    expect(res.lost).toBeCloseTo(lost + 6000);
    expect(now > was ? says : 'P').toContain('P');
  });
  it('agrees with the standings on a tie', () => {
    const { g, r } = racing('tie');
    r.field = r.field.filter((x) => x.cls === r.cls).slice(0, 3);
    expect(r.field.length).toBeGreaterThan(0);
    r.total = 500;
    for (const x of r.field) x.total = 500;
    r.results = [{ n: 1, time: 500, pos: 1, gap: 0, lines: [], aggro: 'normal', place: 1 }];
    addTime(g, 0);
    expect(r.results[0].place).toBe(R.standings(g, r.cls).findIndex((x) => x.you) + 1);
  });
  it('quotes the seconds the stage will really give, in the dark and on ice', () => {
    const { g, r } = racing('ice');
    Object.assign(r.stages[0], { base: 600, miles: 10, night: true, sky: 'ice' });
    g.cars[0].lights = false;
    const st = r.stages[0],
      pct = (a: 'normal' | 'max') => R.paceFactors(g, st, a).reduce((s, f) => s + f.v, 0);
    expect(R.saves(g, 'max', [st])).toBeCloseTo((600 * 1.09 * 1.035 * (pct('normal') - pct('max'))) / 100);
  });
  it('does not promise a push will help somebody already flat out', () => {
    const { g, r } = racing('flat');
    r.stages = r.stages.slice(0, 4).map((s, i) => ({ ...s, n: i + 1, miles: 10, base: 600, loop: 0, night: false, sky: 'dry' }));
    const x = { ...r.field[0], cls: r.cls!, out: false, times: [599, 599, 599], total: 1797 };
    r.field = [x];
    r.results = [1, 2, 3].map((n) => ({ n, time: 600, pos: 2, gap: 1, lines: [], aggro: 'max' as const, place: 2 }));
    r.total = 1800;
    r.next = 3;
    expect(R.stakes(g)!.up!.word).toMatch(/Too far/);
    for (const y of r.results) y.aggro = 'normal';
    expect(R.stakes(g)!.up!.word).toMatch(/push|risk/);
  });
  it('never calls two seconds a sandwich', () => {
    const { g, r } = racing('thin');
    r.stages = r.stages.slice(0, 2).map((s, i) => ({ ...s, n: i + 1, miles: 1, base: 60, loop: 0 }));
    r.field = [{ ...r.field[0], cls: r.cls!, out: false, times: [602], total: 602 }];
    r.results = [{ n: 1, time: 600, pos: 1, gap: 0, lines: [], aggro: 'normal', place: 1 }];
    r.total = 600;
    r.next = 1;
    expect(R.stakes(g)!.down!.word).not.toMatch(/sandwich|Safe/);
  });
  it('draws the same place the report gives, in every finish of whole careers', () => {
    let fin = 0,
      all = 0;
    for (const [seed, aggro] of [
      ['p1', 'push'],
      ['p2', 'normal'],
      ['p3', 'max'],
    ] as const)
      for (const r of career({ seed }, { aggro }, 3).reports) {
        if (!r.stagesDone) continue;
        all++;
        expect(r.fight).toBeDefined();
        for (const [t, pos, place] of r.fight!.rows) {
          if (t === null) continue;
          expect(pos).toBeGreaterThan(0);
          expect(place).toBeGreaterThan(0);
          expect(place).toBeLessThanOrEqual(r.of);
        }
        if (r.result !== 'finished') continue;
        fin++;
        expect(r.fight!.rows[r.fight!.rows.length - 1][2]).toBe(r.pos);
      }
    expect(fin).toBeGreaterThan(12);
    expect(all).toBeGreaterThan(fin);
  }, 20000);
});
