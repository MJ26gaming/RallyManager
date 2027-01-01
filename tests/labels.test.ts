import { describe, expect, it } from 'vitest';
import { certify, faultsOf, has } from '../src/sim/tech';
import { choices, labelNotice, labelText, lapse, lapsed, renew, RENEW } from '../src/sim/labels';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { flow, tick } from '../src/sim/tick';
import { buyCar, buyTires } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';

const own = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000, rig: true });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  const c = g.cars[0];
  c.readyDay = 0;
  c.hold = false;
  c.faults = [];
  c.labels = { belts: 2028, ext: 200 };
  buyTires(g, 'new', 8);
  return { g, c };
};
const books = (g: GameState) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);

describe('dates on the car', () => {
  it('run out on the day they say', () => {
    const { c } = own('run');
    expect(lapsed(c, 'ext', 200)).toBe(false);
    expect(lapsed(c, 'ext', 201)).toBe(true);
    expect(lapsed(c, 'belts', 729)).toBe(false);
    expect(lapsed(c, 'belts', 731)).toBe(true);
    lapse(c, 200);
    expect(faultsOf(c)).toHaveLength(0);
    lapse(c, 201);
    lapse(c, 201);
    expect(faultsOf(c)).toEqual([{ id: 'ext', known: true }]);
  });
  it('can be renewed early, cheaply or for longer', () => {
    const { g, c } = own('renew'),
      cash = g.cash;
    expect(choices(g, c, 'belts')).toEqual(['five']);
    c.labels!.belts = 2035;
    expect(choices(g, c, 'belts')).toEqual([]);
    c.labels!.belts = 2027;
    expect(choices(g, c, 'ext')).toEqual(['service']);
    renew(g, c.id, 'service');
    renew(g, c.id, 'two');
    expect(cash - g.cash).toBe(RENEW.service.cost + RENEW.two.cost);
    expect(() => renew(g, c.id, 'five')).toThrow(/already/);
    books(g);
    for (let i = 0; i < 20 && g.tasks.some((t) => t.ref === 'two:belts' || t.ref === 'service:ext'); i++) tick(g);
    expect(c.labels!.belts).toBe(2028);
    expect(c.labels!.ext).toBeGreaterThan(365);
    renew(g, c.id, 'five');
    for (let i = 0; i < 20 && g.tasks.length; i++) tick(g);
    expect(c.labels!.belts).toBe(2031);
    c.labels!.ext = g.day - 1;
    expect(choices(g, c, 'ext')).toEqual(['lapsed']);
    expect(() => renew(g, c.id, 'service')).toThrow();
  });
  it('stop you at the inspection, and a rally vendor sorts it for more', () => {
    const { g, c } = own('tech'),
      e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    c.labels!.belts = 2026;
    c.labels!.ext = 0;
    c.cert = undefined;
    expect(certify(g, c.id)).toBe(false);
    g.day = e.depart;
    let asked = 0;
    for (let i = 0; i < 30; i++) {
      const h = structuredClone(g);
      h.rng = i;
      const x = h.entries.find((y) => y.id === e.id)!;
      R.beginRally(h, x);
      if (!h.rally!.codriver.name) R.hireStandIn(h);
      R.driveOut(h);
      if (h.rally!.mustFix?.includes('belts')) asked++;
    }
    expect(asked).toBeGreaterThan(15);
  });
  it('agree with what is hidden in a used car', () => {
    for (let i = 0; i < 12; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `mk${i}` });
      for (const l of g.market) {
        expect(l.car.labels).toBeDefined();
        expect(lapsed(l.car, 'belts', g.day)).toBe(has(l.car, 'belts'));
        expect(lapsed(l.car, 'ext', g.day)).toBe(has(l.car, 'ext'));
        expect(labelText(l.car, 'belts', g.day)).not.toMatch(/undefined|NaN/);
      }
    }
  });
  it('are given to old saves without a surprise', () => {
    const { g, c } = own('old');
    g.day = 900;
    delete c.labels;
    const s = migrate(JSON.parse(JSON.stringify(g)) as GameState)!;
    expect(lapsed(s.cars[0], 'belts', 900)).toBe(false);
    expect(lapsed(s.cars[0], 'ext', 1000)).toBe(false);
    const again = migrate(JSON.parse(JSON.stringify(s)) as GameState)!;
    expect(again.cars[0].labels).toEqual(s.cars[0].labels);
  });
  it('get a letter in January', () => {
    const { g, c } = own('jan');
    const n = g.mail.length;
    c.labels = { belts: 2030, ext: 2000 };
    labelNotice(g, 2028);
    expect(g.mail.length).toBe(n);
    c.labels.ext = 500;
    labelNotice(g, 2028);
    expect(g.mail.length).toBe(n + 1);
  });
});
describe('month by month', () => {
  it('adds up to the ledger', () => {
    const { g } = own('flow');
    for (let i = 0; i < 200; i++) tick(g);
    const rows = flow(g, 24);
    expect(rows).toHaveLength(7);
    for (const r of rows) expect(r.pay + r.home + r.rally + r.other).toBe(r.net);
    const open = g.ledger.filter((t) => t.cat === 'Opening balance').reduce((s, t) => s + t.amt, 0);
    expect(rows.reduce((s, r) => s + r.net, 0) + open).toBe(g.cash);
    expect(flow(g, 3)).toHaveLength(3);
  });
});
