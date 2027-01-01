import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { dayFrom, ymd } from '../src/sim/dates';
import { applyLinked, covers, laterDay, LINKED, linkedNow, offerDeal, runLinked, tripOn } from '../src/sim/linked';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, estimate } from '../src/sim/plan';
import { freeHours, resolveDecision } from '../src/sim/tick';
import { outstanding } from '../src/sim/todo';
import { addTires, makeCar } from '../src/sim/vehicles';
import type { EventReport, GameState } from '../src/sim/types';

const ready = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 40000, rig: true });
  g.decisions = [];
  const c = makeCar(g, CAR_BY_ID.jetta, 75, 3, 3);
  c.bought = 0;
  g.cars.push(c);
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
const rep = (g: GameState, x: Partial<EventReport>) =>
  ({
    id: `r${g.reports.length}`,
    entry: 'x',
    season: 2027,
    start: g.day - 5,
    car: g.cars[0].id,
    name: 'Somewhere Rally',
    result: 'finished',
    why: '',
    pos: 2,
    of: 9,
    miles: 60,
    codriver: '',
    crew: [],
    ...x,
  }) as EventReport;
const pickOne = (g: GameState, re: RegExp) => {
  const d = g.decisions[0],
    i = d.choices.findIndex((c) => re.test(c.label));
  expect(i, `${re} in ${d.choices.map((c) => c.label)}`).toBeGreaterThanOrEqual(0);
  resolveDecision(g, d.id, i);
};

describe('a co-driver drops out', () => {
  it('leaves an empty seat, a stranger with a price, and a cheaper friend afterwards', () => {
    const g = ready('seat'),
      e = entered(g);
    g.day = e.depart - 12;
    expect(linkedNow(g).some((x) => x.x.k === 'seat')).toBe(true);
    const was = e.codriver;
    runLinked(g, story('seat'));
    expect(e.codriver).toBeNull();
    const before = estimate(g, e).total;
    pickOne(g, /stranger/);
    expect(e.codriver).not.toBe(was);
    const p = g.people.find((x) => x.id === e.codriver)!;
    expect(p.rate).toBe(750);
    expect(estimate(g, e).total - before).toBe(750);
    g.reports.push(rep(g, { entry: e.id, codriver: p.name }));
    g.day = e.back + 5;
    laterDay(g);
    expect(p.rate).toBe(220);
    expect(g.later).toHaveLength(0);
    expect(g.mail[0].from).toBe(p.name);
  });
  it('adds nobody when you turn the stranger down', () => {
    const g = ready('seat2'),
      e = entered(g);
    g.day = e.depart - 12;
    runLinked(g, story('seat'));
    const n = g.people.length;
    pickOne(g, /yourself/);
    expect(g.people).toHaveLength(n);
    expect(e.codriver).toBeNull();
    expect(g.later ?? []).toHaveLength(0);
  });
  it('can be told once, then waits', () => {
    const g = ready('seat3'),
      e = entered(g);
    g.day = e.depart - 12;
    runLinked(g, story('seat'));
    e.codriver = g.people.find((p) => p.role === 'codriver')!.id;
    expect(linkedNow(g).some((x) => x.x.k === 'seat')).toBe(false);
  });
});
describe('a transmission for an evening', () => {
  it('costs half if you help, and they remember', () => {
    const g = ready('box');
    g.reports.push(rep(g, {}));
    g.cars[0].comps.drivetrain.known = 40;
    expect(linkedNow(g).some((x) => x.x.k === 'box')).toBe(true);
    const cash = g.cash,
      n = g.spares.drivetrain,
      tired = g.fatigue;
    runLinked(g, story('box'));
    const full = g.decisions[0].choices[1].fx[0];
    pickOne(g, /help/);
    expect(cash - g.cash).toBe(-(full as { amt: number }).amt / 2);
    expect(g.spares.drivetrain).toBe(n + 1);
    expect(g.fatigue).toBeGreaterThan(tired + 10);
    const r = g.rivals.find((x) => (x.pal ?? 0) >= 14)!;
    expect(r).toBeDefined();
    g.day += 80;
    laterDay(g);
    expect(r.pal).toBeGreaterThan(14);
    expect(g.mail[0].from).toBe(r.name);
  });
});
describe('a deal with your manager', () => {
  const deal = () => {
    for (let i = 0; i < 40; i++) {
      const g = ready(`deal${i}`),
        e = entered(g);
      e.pto = 'denied';
      g.day = e.depart - 30;
      if (offerDeal(g, e)) return { g, e };
    }
    throw new Error('never offered');
  };
  it('approves the days now and wants a Saturday later', () => {
    const { g, e } = deal();
    pickOne(g, /Deal/);
    expect(e.pto).toBe('approved');
    const [d] = covers(g);
    expect(ymd(d).w).toBe(6);
    expect(d).toBeGreaterThan(e.back);
    e.status = 'done';
    g.day = d - 1;
    const was = g.standing;
    laterDay(g);
    expect(g.decisions).toHaveLength(1);
    pickOne(g, /Go in/);
    expect(g.standing).toBeGreaterThan(was);
    expect(freeHours(g, d)).toBe(0);
    expect(freeHours(g, d + 1)).toBeGreaterThan(0);
    expect(covers(g)).toHaveLength(0);
  });
  it('warns when a rally is in the way, and costs you one or the other', () => {
    const { g } = deal();
    pickOne(g, /Deal/);
    const [d] = covers(g),
      x = entered(g, 'mor');
    x.start = x.end = d;
    x.depart = d - 1;
    x.back = d + 1;
    expect(tripOn(g, d)?.id).toBe(x.id);
    expect(outstanding(g).some((t) => /promised to work/.test(t.text))).toBe(true);
    g.day = d - 1;
    laterDay(g);
    expect(g.decisions[0].body).toContain('also the weekend of');
    pickOne(g, /Go in/);
    expect(x.status).toBe('withdrawn');
  });
  it('remembers a promise you were not there to keep', () => {
    const { g } = deal();
    pickOne(g, /Deal/);
    const [d] = covers(g),
      was = g.standing;
    g.day = d + 2;
    laterDay(g);
    expect(g.standing).toBeLessThan(was - 10);
    expect(g.decisions).toHaveLength(0);
  });
  it('forgets it if you no longer work there', () => {
    const { g } = deal();
    pickOne(g, /Deal/);
    const [d] = covers(g);
    g.laid = { day: g.day, until: g.day + 60, job: g.job };
    g.day = d;
    const was = g.standing;
    laterDay(g);
    expect(g.standing).toBe(was);
    expect(covers(g)).toHaveLength(0);
  });
});
describe('people and cars that come back', () => {
  it('turns a student into crew, and crew into somebody to race', () => {
    const g = ready('kid');
    g.reports.push(rep(g, {}), rep(g, {}));
    expect(linkedNow(g).some((x) => x.x.k === 'kid')).toBe(true);
    runLinked(g, story('kid'));
    const name = g.decisions[0].body.split(' is in')[0];
    pickOne(g, /broom/);
    const p = g.people.find((x) => x.name === name)!;
    expect(p.role).toBe('crew');
    g.day = g.later![0].day;
    laterDay(g);
    pickOne(g, /license/);
    expect(g.people).not.toContain(p);
    const r = g.rivals.find((x) => x.name === name)!;
    expect(r.pal).toBe(70);
    expect(r.car).toBe('Civic');
    expect(linkedNow(g).some((x) => x.x.k === 'kid')).toBe(false);
  });
  it('parks a wreck outside a sponsor and gives it back', () => {
    const g = ready('window'),
      s = g.sponsors[0];
    s.deal = { since: 0, until: 300, value: 1, events: 0, shows: 0, needEvents: 1, needShows: 1 };
    g.day = 90;
    g.reports.push(rep(g, { result: 'crashed' }));
    expect(linkedNow(g).some((x) => x.x.k === 'window')).toBe(true);
    runLinked(g, story('window'));
    pickOne(g, /Tow it over/);
    expect(g.cars[0].shopUntil).toBe(104);
    expect(s.deal!.shows).toBe(1);
    expect(linkedNow(g).some((x) => x.x.k === 'window')).toBe(false);
  });
  it('offers the engine only when it fits something you own, and only once', () => {
    const g = ready('parts'),
      gone = {
        id: 'z',
        name: '1990 Jetta',
        nick: 'Dolores',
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
      };
    g.gone = [{ ...gone }];
    runLinked(g, story('parts'));
    expect(g.decisions[0].choices).toHaveLength(3);
    pickOne(g, /engine/);
    expect(g.spares.engine).toBe(1);
    expect(linkedNow(g).some((x) => x.x.k === 'parts')).toBe(false);
    g.gone = [{ ...gone, model: 'evo8' }];
    runLinked(g, story('parts'));
    expect(g.decisions[0].choices).toHaveLength(2);
  });
  it('lends the truck, and it comes home one way or another', () => {
    let bad = 0;
    for (let i = 0; i < 30; i++) {
      const g = ready(`loan${i}`);
      g.people[0].rel = 80;
      g.people[0].pay = 'free';
      runLinked(g, story('loan'));
      pickOne(g, /keys/);
      g.day += 9;
      const cash = g.cash;
      laterDay(g);
      if (g.cash < cash) bad++;
      expect(g.later).toHaveLength(0);
    }
    expect(bad).toBeGreaterThan(1);
    expect(bad).toBeLessThan(20);
  });
  it('ignores things that no longer exist', () => {
    const g = ready('gone');
    for (const f of [
      { t: 'approve', entry: 'no' },
      { t: 'pal', id: 'no', d: 1 },
      { t: 'rookie', id: 'no', pal: 1 },
      { t: 'window', car: 'no', until: 1, sponsor: 'no' },
      { t: 'seat', entry: 'no', id: 'no' },
    ] as const)
      expect(() => applyLinked(g, f)).not.toThrow();
    g.later = [
      { k: 'guest', day: 1, id: 'no', entry: 'no' },
      { k: 'loan', day: 1, who: 'no' },
      { k: 'diff', day: 1, id: 'no' },
      { k: 'kid', day: 1, id: 'no' },
    ];
    g.day = dayFrom(2027, 2, 1);
    laterDay(g);
    expect(g.later).toHaveLength(0);
  });
});
