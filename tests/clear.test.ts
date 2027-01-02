import { describe, expect, it } from 'vitest';
import { K } from '../src/data/constants';
import { afterTrip, forecast } from '../src/sim/forecast';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, changeTrip, draft, estimate, nextEntry, whatIf } from '../src/sim/plan';
import { openTo, planAll } from '../src/sim/slate';
import { buyCar } from '../src/sim/vehicles';
import { outstanding } from '../src/sim/todo';

const start = () => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'clear', savings: 60000 });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  const c = g.cars[0];
  c.readyDay = 0;
  c.hold = false;
  c.faults = [];
  return g;
};
describe('one answer to what is next', () => {
  it('is a rally you entered before one you only planned', () => {
    const g = start(),
      a = addPlan(g, 'acre', 2027, 'regional'),
      b = addPlan(g, 'mor', 2027, 'regional');
    expect(nextEntry(g)).toBe(a);
    b.status = 'entered';
    expect(nextEntry(g)).toBe(b);
    b.status = 'done';
    expect(nextEntry(g)).toBe(a);
  });
  it('judges the car going to that rally, and puts urgent things first', () => {
    const g = start();
    buyCar(g, g.market.find((l) => l.price < 20000)!.id);
    const [one, two] = g.cars;
    two.readyDay = 0;
    two.hold = false;
    two.project = undefined;
    two.totalled = false;
    g.activeCar = one.id;
    const e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    e.car = two.id;
    for (const c of [one, two]) for (const k of Object.values(c.comps)) k.known = 80;
    two.comps.brakes.known = 10;
    g.day = e.depart - 10;
    const list = outstanding(g);
    expect(list.some((t) => /brakes/.test(t.text))).toBe(true);
    two.comps.brakes.known = 80;
    one.comps.brakes.known = 10;
    expect(outstanding(g).some((t) => /brakes/.test(t.text))).toBe(false);
    const u = list.map((t) => !!t.urgent);
    expect(u.indexOf(false)).toBeGreaterThan(0);
    expect(u.lastIndexOf(true)).toBeLessThan(u.indexOf(false));
  });
});
describe('what a choice costs', () => {
  it('matches what happens when you make it', () => {
    const g = start(),
      e = addPlan(g, 'acre', 2027, 'regional');
    for (const p of [
      { lodging: 'camp' as const },
      { lodging: 'hotel' as const },
      { back: e.back + 1 },
      { depart: e.depart - 1, afterWork: true },
      { transport: 'rented' as const },
    ]) {
      const h = structuredClone(g),
        x = h.entries[0],
        was = estimate(h, x),
        d = whatIf(g, e, p);
      changeTrip(h, x, p);
      const now = estimate(h, x);
      expect(now.total - was.total).toBe(d.cost);
      expect(now.ptoDays - was.ptoDays).toBe(d.pto);
    }
    expect(whatIf(g, e, {})).toEqual({ cost: 0, pto: 0 });
  });
  it('says the same whether a trip is planned or only looked at', () => {
    const g = start(),
      d = draft(g, 'acre', 2027),
      a = afterTrip(g, d);
    addPlan(g, 'acre', 2027, 'regional');
    const b = afterTrip(g, g.entries[0]);
    expect(b.cash).toBeCloseTo(a.cash, 0);
    expect(b.pto).toBeCloseTo(a.pto);
  });
  it('charges gear and a license once in the forecast', () => {
    const g = start(),
      ids = openTo(g, 'usrc-central', 2027).map((x) => x.ev.id);
    planAll(g, ids, 'usrc-central', 2027);
    const entry = -forecast(g)
        .flows.filter((f) => f.label.endsWith(': entry'))
        .reduce((s, f) => s + f.amt, 0),
      fees = g.entries.reduce((s, e) => s + estimate(g, e).fee, 0);
    expect(ids.length).toBeGreaterThan(3);
    expect(entry).toBe(fees + K.safetyGear + K.license.ARA);
  });
});
