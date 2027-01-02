import { describe, expect, it } from 'vitest';
import { bookTraining, trainingOptions, trainingSlot } from '../src/sim/career';
import { dayFrom } from '../src/sim/dates';
import { forecast } from '../src/sim/forecast';
import { committed, leaveFor, leaveLine, takeLeave, tripUses } from '../src/sim/leave';
import { DEFAULT_SETUP, newGame, type Setup } from '../src/sim/newgame';
import { dueNow, openers } from '../src/sim/opener';
import { addPlan, draft, entryFee, estimate, eventOf, register, setLevel, setupCost, withdraw } from '../src/sim/plan';
import { bookRental, cancelRental, rentalDue } from '../src/sim/rental';
import { resolveDecision, tick } from '../src/sim/tick';
import { triage } from '../src/sim/triage';
import { takeJob } from '../src/sim/work';
import { willing } from '../src/sim/people';
import { lessons } from '../src/sim/intro';
import { career, playRally, type Policy } from './bot';
import { clumsy, unsound } from './sound';
import type { GameState } from '../src/sim/types';

const fresh = (x: Partial<Setup> = {}) => newGame({ ...DEFAULT_SETUP, seed: 'sound', ...x });
const school = (g: GameState) => trainingOptions(g).find((o) => o.kind === 'school' && o.pto === 4)!;

describe('every career, every day', () => {
  const cases: [string, Partial<Setup>, Partial<Policy>, number][] = [
    ['a Jetta in Kansas City', {}, {}, 3],
    ['flat out', { seed: 'max' }, { aggro: 'max' }, 3],
    ['never maintained', { seed: 'rust' }, { maintain: 0 }, 3],
    ['a Civic in Vermont', { home: 'Burlington|VT', seed: 'vt' }, { car: 'civic' }, 3],
    ['a Focus in Calgary', { home: 'Calgary|AB', seed: 'ab' }, { car: 'focus' }, 3],
    ['a shop owner', { wrench: 'experienced', savings: 40000, seed: 'shop' }, { shop: true }, 3],
    ['three days off a year', { pto: 3, seed: 'few' }, {}, 3],
  ];
  it.each(cases)(
    'adds up: %s',
    (_, setup, policy, years) => {
      const wrong = new Set<string>(),
        seen = new Set<number>();
      const g = career(setup, policy, years, (s) => {
        for (const w of unsound(s)) if (wrong.size < 5) wrong.add(w);
        for (const m of s.mail)
          if (!seen.has(m.id)) {
            seen.add(m.id);
            const c = clumsy(`${m.subject}. ${m.body}`);
            if (c) wrong.add(c);
          }
      });
      expect([...wrong]).toEqual([]);
      expect(g.reports.length).toBeGreaterThan(2);
    },
    20000,
  );
  it('goes the same way after being saved and loaded', () => {
    const a = career({ seed: 'twice' }, {}),
      b = JSON.parse(JSON.stringify(a)) as GameState;
    for (let i = 0; i < 90; i++) {
      tick(a);
      tick(b);
    }
    expect(JSON.parse(JSON.stringify(b))).toEqual(JSON.parse(JSON.stringify(a)));
  });
});

describe('days off', () => {
  it('cannot be spent on a course before they are earned', () => {
    const g = fresh(),
      o = school(g);
    expect(g.pto).toBe(3);
    const d = trainingSlot(g, o);
    // Three in January, and a fourth on the first of February.
    expect(d + o.days - 1).toBeGreaterThanOrEqual(dayFrom(2027, 1, 1));
    bookTraining(g, o);
    while (g.training.length) {
      tick(g);
      expect(g.pto).toBeGreaterThanOrEqual(0);
    }
    expect(g.milestones.school).toBeDefined();
  });
  it('already promised to a rally are not free for a course', () => {
    const g = fresh(),
      e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    e.pto = 'approved';
    const need = tripUses(g, e).reduce((s, u) => s + u.days, 0),
      before = leaveFor(g, [{ day: e.depart - 3, days: 4 }], []),
      after = leaveFor(g, [{ day: e.depart - 3, days: 4 }], committed(g));
    expect(before.short).toBe(0);
    expect(need).toBeGreaterThan(0);
    // What is earned between the two trips can cover some of it, but never more than a month or two's worth.
    expect(after.have).toBeLessThan(before.have);
    expect(after.have).toBeGreaterThanOrEqual(before.have - need - 0.01);
  });
  it('are never owed: what is missing goes unpaid', () => {
    const g = fresh();
    g.pto = 1;
    expect(takeLeave(g, 4)).toBe(1);
    expect(g.pto).toBe(0);
    g.decisions.push({ id: 'x', day: 0, title: 'The family reunion', body: '', choices: [{ label: 'Go', fx: [{ t: 'pto', d: -4 }] }] });
    const cash = g.cash;
    resolveDecision(g, 'x', 0);
    expect(g.pto).toBe(0);
    expect(g.cash).toBeLessThan(cash);
  });
  it('survive a new job with a course already booked', () => {
    const g = fresh({ pto: 30 });
    bookTraining(g, school(g));
    takeJob(g, { ...g.job });
    while (g.training.length) tick(g);
    expect(g.pto).toBeGreaterThanOrEqual(0);
  });
  it('are forecast the way the calendar pays them, New Year included', () => {
    const g = fresh({ pto: 24 });
    g.pto = 10;
    const e = addPlan(g, 'acre', 2027, 'regional');
    e.pto = 'approved';
    for (const until of [dayFrom(2027, 5, 15), dayFrom(2028, 0, 1), dayFrom(2028, 3, 2)]) {
      const s = structuredClone(g),
        uses = committed(g),
        said = leaveLine(g, until, uses).end;
      s.entries = [];
      while (s.day < until) {
        tick(s);
        s.decisions = [];
        for (const u of uses) if (u.day === s.day) takeLeave(s, u.days);
      }
      expect(s.pto).toBeCloseTo(said, 1);
    }
    g.entries = [];
    expect(forecast(g, dayFrom(2028, 0, 1)).ptoEnd).toBe(5);
  });
  it('do not count a course that is after the end of the forecast', () => {
    const g = fresh();
    bookTraining(g, school(g));
    expect(forecast(g, 1).ptoEnd).toBe(3);
    expect(forecast(g, 1).ptoShort).toBe(0);
    expect(forecast(g).ptoShort).toBe(0);
  });
});

describe('a rented car', () => {
  const rented = () => {
    const g = fresh({ driving: 'experienced', savings: 30000 });
    g.milestones.school = 0;
    const e = addPlan(g, 'acre', 2027, 'regional');
    bookRental(g, e, 'team');
    return { g, e };
  };
  it('needs its deposit in the forecast, and gives it back', () => {
    const { g, e } = rented(),
      r = e.rental!;
    const f = forecast(g, e.back + 20),
      out = f.flows.find((x) => x.label.endsWith('rental deposit'))!,
      back = f.flows.find((x) => x.label.endsWith('deposit returned'))!;
    expect(out.amt).toBe(-r.deposit);
    expect(back.amt).toBe(r.deposit);
    expect(back.day).toBe(e.back);
    // It costs nothing in the end, but it has to be there on the day.
    const bare = structuredClone(g);
    bare.entries[0].rental!.deposit = 0;
    const b = forecast(bare, e.back + 20);
    expect(f.end).toBe(b.end);
    const on = (x: typeof f) => x.points.filter((p) => p.day <= e.depart).at(-1)!.cash;
    expect(on(b) - on(f)).toBe(r.deposit);
    expect(rentalDue(e)).toBe(r.price - r.paid + r.deposit);
  });
  it('comes back with the books square', () => {
    const { g, e } = rented();
    while (g.day < e.start - 70) tick(g);
    g.decisions = [];
    register(g, e);
    e.pto = 'approved';
    while (g.day < e.depart) tick(g);
    playRally(g, e, 'conservative');
    expect(unsound(g)).toEqual([]);
  });
  it('is priced for one entry level, and stays there until it is cancelled', () => {
    const { g, e } = rented(),
      price = e.rental!.price;
    expect(() => setLevel(g, e, 'national')).toThrow(/Cancel the rental/);
    expect(e.level).toBe('regional');
    cancelRental(g, e);
    setLevel(g, e, 'national');
    bookRental(g, e, 'team');
    expect(e.rental!.price).toBeGreaterThan(price);
    withdraw(g, e);
    expect(unsound(g)).toEqual([]);
  });
});

describe('a first rally', () => {
  it.each(['Kansas City|MO', 'Corvallis|OR', 'Burlington|VT', 'Calgary|AB', 'Phoenix|AZ', 'Atlanta|GA'])(
    'is suggested early, on gravel, and can be paid for: %s',
    (home) => {
      const g = fresh({ home }),
        [o] = openers(g);
      expect(o).toBeDefined();
      expect(o.start).toBeLessThan(dayFrom(2027, 5, 15));
      expect(eventOf(g, { event: o.id, season: o.season }).surface.snow).toBeLessThanOrEqual(0.3);
      expect(lessons(g).find((l) => l.id === 'plan')!.text).toContain(o.name);
    },
  );
  it('is mentioned again to somebody who picked one in July', () => {
    const late = fresh(),
      [o] = openers(late),
      far = openers(late, 20).find((x) => x.start > o.start + 60)!;
    addPlan(late, far.id, far.season, 'regional');
    expect(lessons(late).find((l) => l.id === 'enter')!.text).toContain(o.name);
  });
  it('says what the entry button takes, and why', () => {
    const g = fresh(),
      e = draft(g, 'acre', 2027),
      ls = dueNow(g, e),
      ev = eventOf(g, e);
    expect(ls).toHaveLength(3);
    expect(ls.reduce((s, l) => s + l.amt, 0)).toBe(entryFee(g, ev, e.level, e.start) + setupCost(g, ev, e));
    expect(
      estimate(g, e)
        .lines.filter((l) => l.once)
        .reduce((s, l) => s + l.amt, 0),
    ).toBe(setupCost(g, ev, e));
  });
  it('asks one person for one day', () => {
    const g = fresh(),
      e = draft(g, 'acre', 2027);
    Object.assign(e, { depart: e.start - 1, back: e.start - 1, afterWork: false });
    for (const p of g.people) {
      p.rel = 90;
      p.flex = 0;
      expect(clumsy(willing(g, p, e).why)).toBeUndefined();
    }
  });
});

describe('what to fix first', () => {
  it('puts the worst first and leaves good parts alone', () => {
    const g = career({ seed: 'tri' }, {}),
      c = g.cars[0];
    for (const k of Object.keys(c.comps) as (keyof typeof c.comps)[]) c.comps[k].known = 85;
    expect(triage(c).now).toEqual([]);
    expect(triage(c).fine).toHaveLength(Object.keys(c.comps).length);
    c.comps.brakes.known = 20;
    c.comps.suspension.known = 54;
    c.comps.chassis.known = 42;
    const t = triage(c);
    expect(t.now).toContain('brakes');
    expect(t.now).toContain('chassis');
    expect(t.now).not.toContain('suspension');
  });
});
