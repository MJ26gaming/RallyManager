import { describe, expect, it } from 'vitest';
import { K } from '../src/data/constants';
import { CAR_BY_ID } from '../src/data/cars';
import { afterTrip, forecast } from '../src/sim/forecast';
import { fell, lessons } from '../src/sim/intro';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { eventsIn } from '../src/sim/editions';
import { dayFrom } from '../src/sim/dates';
import { addPlan, draft, estimate, oneOffs } from '../src/sim/plan';
import { checklist, outstanding } from '../src/sim/todo';
import { slateCost } from '../src/sim/slate';
import { addTires, makeCar } from '../src/sim/vehicles';
import type { EventReport, GameState } from '../src/sim/types';

const start = (seed: string, savings = 20000) => newGame({ ...DEFAULT_SETUP, seed, savings });
describe('one forecast for plans and for maybes', () => {
  it('says the same before and after a rally joins a plan that already has others, for every rally', () => {
    for (const pacts of [false, true]) {
      const g = start('same');
      addPlan(g, 'snodrift', 2027, 'regional');
      addPlan(g, 'percneige', 2027, 'regional');
      if (pacts) {
        const p = g.people.find((x) => x.role === 'codriver')!,
          q = g.people.find((x) => x.role === 'crew')!;
        p.share = 0.5;
        g.pacts = [p, q].map((x) => ({ id: x.id, season: 2027, state: 'yes' as const, day: 0, n: 3 }));
      }
      for (const ev of eventsIn(g, 2027)) {
        const d = draft(g, ev.id, 2027);
        if (d.depart < 1 || g.entries.some((e) => e.event === ev.id)) continue;
        const a = afterTrip(g, d),
          h = structuredClone(g);
        try {
          addPlan(h, ev.id, 2027, 'regional');
        } catch {
          continue;
        }
        const b = afterTrip(
          h,
          h.entries.find((e) => e.event === ev.id)!,
        );
        expect([ev.id, Math.round(b.cash), b.reach, Math.round(b.low.cash)]).toEqual([
          ev.id,
          Math.round(a.cash),
          a.reach,
          Math.round(a.low.cash),
        ]);
        expect(b.pto).toBeCloseTo(a.pto);
      }
    }
  });
  it('never gets cheaper by planning more', () => {
    const g = start('mono', 30000);
    let was = forecast(g).end;
    for (const id of ['acre', 'mor', 'otr', 'mccreary', 'rmr', 'lspr']) {
      addPlan(g, id, 2027, 'regional');
      const now = forecast(g).end;
      expect(now).toBeLessThan(was);
      was = now;
    }
  });
  it('adds up to the same one-time costs on the slate and in the forecast', () => {
    const g = start('once'),
      list = ['acre', 'mor', 'mccreary'].map((id) => {
        const e = addPlan(g, id, 2027, 'regional');
        return { ev: eventsIn(g, 2027).find((x) => x.id === id)!, e };
      });
    const keys = new Map(list.flatMap(({ e }) => oneOffs(g, e)).map((o) => [o.key, o.amt]));
    expect([...keys.keys()].sort()).toEqual(['gear', 'license:ARA:2027', 'license:NRS:2027']);
    const sum =
      list.reduce((s, { e }) => s + estimate(g, e).total - oneOffs(g, e).reduce((a, o) => a + o.amt, 0), 0) +
      [...keys.values()].reduce((a, b) => a + b, 0);
    expect(slateCost(g, list).total).toBe(sum);
    expect(
      -forecast(g)
        .flows.filter((f) => f.kind !== 'income')
        .reduce((s, f) => s + f.amt, 0),
    ).toBe(sum);
  });
  it('counts an entry fee due this year for a rally next year', () => {
    const g = start('next');
    g.day = dayFrom(2027, 9, 1);
    const was = forecast(g).end;
    addPlan(g, 'snodrift', 2028, 'regional');
    const fee = was - forecast(g).end;
    expect(fee).toBeGreaterThan(1000);
    expect(fee).toBeLessThan(estimate(g, g.entries[0]).total);
  });
});
describe('whether you can pay for it', () => {
  it('sorts trips into paid for, on credit and out of reach', () => {
    const at = (cash: number) => {
      const g = start('p');
      g.cash = cash;
      g.job.takeHome = g.job.living;
      return afterTrip(g, draft(g, 'acre', 2027)).reach;
    };
    expect([at(60000), at(200), at(-6000)]).toEqual(['ok', 'credit', 'no']);
  });
  it('notices a dip on the way even when pay covers it by the time you are home', () => {
    const g = start('dip');
    g.day = 204;
    g.cash = 1000;
    g.job.takeHome = g.job.living + 3000;
    const a = afterTrip(g, draft(g, 'lspr', 2027));
    expect(a.cash).toBeGreaterThan(0);
    expect(a.low.cash).toBeLessThan(0);
    expect(a.low.day).toBeLessThan(draft(g, 'lspr', 2027).depart);
    expect(a.reach).toBe('credit');
    expect(a.why).toMatch(/borrow/);
    g.cash = -7000;
    const b = afterTrip(g, draft(g, 'lspr', 2027));
    expect(b.low.cash).toBeLessThan(-K.creditLimit);
    expect(b.reach).toBe('no');
  });
  it("counts days off, and does not blame a rally for somebody else's mess", () => {
    const g = start('pto', 90000);
    g.pto = 0;
    g.job.pto = 0;
    expect(afterTrip(g, draft(g, 'olympus', 2027)).reach).toBe('no');
    expect(afterTrip(g, draft(g, 'olympus', 2027)).why).toMatch(/PTO/);
    // Either rally is affordable alone. Together they are not, and the later one is where it shows.
    const h = start('mess');
    h.gear = true;
    h.job.takeHome = h.job.living + 50;
    h.cash = 5500;
    expect(afterTrip(h, draft(h, 'mccreary', 2027)).reach).toBe('ok');
    addPlan(h, 'lspr', 2027, 'regional');
    const both = afterTrip(h, draft(h, 'mccreary', 2027));
    expect(both.reach).toBe('credit');
    expect(both.low.day).toBeGreaterThan(200);
    // Already broke later on without it: the earlier rally is judged by itself.
    h.cash = 3500;
    expect(afterTrip(h, h.entries[0]).reach).toBe('credit');
    expect(afterTrip(h, draft(h, 'mccreary', 2027)).reach).toBe('ok');
  });
});
describe('after a rally that did not finish', () => {
  it('starts the lessons again from what is really true', () => {
    const g = start('dnf', 90000),
      c = makeCar(g, CAR_BY_ID.jetta, 30, 3, 3);
    g.cars.push(c);
    g.activeCar = c.id;
    for (const k of Object.values(c.comps)) k.known = k.cond = 30;
    c.hold = false;
    c.totalled = false;
    addTires(g, 6, 'gravel', 'new', 100, 0);
    g.reports.push({ result: 'broke', why: 'Cooling on SS4' } as EventReport);
    expect(fell(g)).toBe(true);
    const by = (x: GameState, id: string) => lessons(x).find((l) => l.id === id)!;
    for (const id of ['car', 'plan', 'enter', 'people', 'kit', 'go']) expect([id, by(g, id).done]).toEqual([id, false]);
    expect(by(g, 'car').text).toContain('Cooling on SS4');
    for (const k of Object.values(c.comps)) k.known = k.cond = 75;
    expect(by(g, 'car').done).toBe(true);
    c.hold = true;
    expect(by(g, 'car').text).toMatch(/logbook/);
    c.hold = false;
    addPlan(g, 'olympus', 2027, 'regional');
    expect(by(g, 'plan').done).toBe(true);
    expect(by(g, 'enter').done).toBe(false);
    c.totalled = true;
    expect(by(g, 'car').title).toBe('Replace the shell');
    g.reports.push({ result: 'finished' } as EventReport);
    expect(fell(g)).toBe(false);
  });
});
describe('what a trip still needs', () => {
  it('sorts each part into done, to do and waiting, and agrees with the to do list', () => {
    const g = start('list', 90000),
      e = addPlan(g, 'acre', 2027, 'regional'),
      at = () => Object.fromEntries(checklist(g, e).map((x) => [x.key, x.state]));
    expect(checklist(g, addPlan(g, 'lspr', 2027, 'regional'))[0]).toMatchObject({ key: 'entry', state: 'wait' });
    expect(at()).toEqual({ entry: 'todo', leave: 'todo', codriver: 'todo', crew: 'wait', car: 'todo', tires: 'todo' });
    const c = makeCar(g, CAR_BY_ID.jetta, 30, 3, 3);
    g.cars.push(c);
    g.activeCar = e.car = c.id;
    for (const k of Object.values(c.comps)) k.known = k.cond = 80;
    c.hold = false;
    c.totalled = false;
    addTires(g, 6, 'gravel', 'new', 100, 0);
    e.codriver = g.people.find((p) => p.role === 'codriver')!.id;
    e.status = 'entered';
    e.paidDay = 0;
    e.pto = 'asked';
    expect(at()).toEqual({ entry: 'ok', leave: 'wait', codriver: 'ok', crew: 'wait', car: 'ok', tires: 'ok' });
    c.hold = true;
    expect(at().car).toBe('todo');
    g.day = e.depart - 10;
    e.pto = 'none';
    e.codriver = null;
    const keys = outstanding(g).map((t) => t.about);
    expect(keys).toEqual(expect.arrayContaining([`${e.id}:leave`, `${e.id}:codriver`, `car:${c.id}`]));
  });
});
