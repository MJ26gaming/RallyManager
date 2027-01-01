import { describe, expect, it } from 'vitest';
import { load, over, room, strain, toggleSpare } from '../src/sim/cargo';
import { buyGear, dated, dates, gearCheck, gearNotice } from '../src/sim/gear';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, changeTrip, estimate } from '../src/sim/plan';
import { bankOf, broke, seller, spend } from '../src/sim/purse';
import * as R from '../src/sim/rally';
import { resolveDecision } from '../src/sim/tick';
import { OVER, speedOdds, transitTrouble } from '../src/sim/transit';
import { addTires, buyCar, buyTires } from '../src/sim/vehicles';

const own = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  g.cars[0].hold = false;
  buyTires(g, 'new', 8);
  return g;
};
const at = (seed: string, patch: Parameters<typeof changeTrip>[2] = {}) => {
  const g = own(seed),
    e = addPlan(g, 'acre', 2027, 'regional');
  changeTrip(g, e, patch);
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  g.rally!.codriver.name ||= 'Stand-in';
  return { g, e, r: g.rally! };
};

describe('gear with dates on it', () => {
  it('runs out, costs less at home, and never stops a rally', () => {
    const g = own('gear');
    g.gear = true;
    expect(dated(g, 'helmet', 200)).toBe(false);
    expect(dated(g, 'fhr', 365)).toBe(false);
    g.worn = { helmet: 2026, fhr: 10 };
    g.day = 50;
    gearNotice(g, 2027);
    expect(g.mail.some((m) => m.subject.includes('labels'))).toBe(true);
    const a = g.cash;
    buyGear(g, 'helmet');
    const home = a - g.cash;
    expect(dated(g, 'helmet', g.day)).toBe(false);
    g.worn!.helmet = 2026;
    const b = g.cash;
    expect(gearCheck(g, 'x')).toHaveLength(2);
    expect(b - g.cash).toBeGreaterThan(home);
    expect(gearCheck(g, 'x')).toHaveLength(0);
    delete g.worn;
    expect(dates(g)).toEqual(dates(g));
  });
});
describe('packing', () => {
  it('weighs what you bring, and punishes too much', () => {
    const { g, e, r } = at('pack', { transport: 'owned' });
    expect(room(g, e)).toBe(22);
    g.spares.drivetrain = 2;
    r.spares.drivetrain = 2;
    const a = load(g);
    toggleSpare(g, 'drivetrain');
    expect(r.spares.drivetrain).toBe(0);
    expect(load(g)).toBe(a - 6);
    expect(g.spares.drivetrain).toBe(2);
    toggleSpare(g, 'drivetrain');
    expect(load(g)).toBe(a);
    for (const t of addTires(g, 20, 'gravel', 'used', 60, 0)) r.taken.push(t.id);
    expect(over(g, e)).toBeGreaterThan(0);
    expect(strain(g, e)).toBeGreaterThan(1);
    expect(room(g, { transport: 'car' })).toBeNull();
  });
});
describe('public roads', () => {
  it('has penalties for haste and early time cards', () => {
    const { g, r } = at('road');
    R.driveOut(g);
    r.stages.length;
    const was = speedOdds(g);
    r.lateMin = 12;
    expect(speedOdds(g)).toBeGreaterThan(was);
    let n = 0,
      early = 0;
    const all = 4000;
    for (let i = 0; i < all; i++) {
      g.seed = i;
      r.lateMin = 0;
      r.codriver.notes = 50;
      const x = transitTrouble(g);
      if (x) {
        n++;
        if (x.s === 60 && x.t.includes('time card')) early++;
        else expect(Object.values(OVER)).toContain(x.s);
      }
    }
    expect(n / all).toBeGreaterThan(0.005);
    expect(n / all).toBeLessThan(0.04);
    expect(early).toBeGreaterThan(0);
  });
});
describe('a shared mechanic', () => {
  it('costs a flat fee and is there for most services', () => {
    const g = own('half'),
      e = addPlan(g, 'acre', 2027, 'regional'),
      t = estimate(g, e).total;
    changeTrip(g, e, { shared: true });
    expect(estimate(g, e).total).toBe(t + 160);
    let here = 0;
    for (let i = 0; i < 60; i++) {
      const x = at(`half${i % 3}`, { shared: true });
      x.g.seed = i;
      x.r.svc = { idx: 0, minutes: 30, tasks: [], asked: [], overrun: 'leave' };
      const has = R.workers(x.g).some((w) => w.id === 'shared');
      expect(has).toBe(R.sharedHere(x.g));
      here += Number(has);
    }
    expect(here).toBeGreaterThan(25);
    expect(here).toBeLessThan(55);
  });
});
describe("other people's money", () => {
  it('goes down with starts and crashes, and turns into tires for you', () => {
    const g = own('purse'),
      r = g.rivals.find((x) => !x.national)!;
    r.bank = 3000;
    spend(r, 'a', false);
    const one = 3000 - bankOf(r);
    expect(one).toBeGreaterThan(1000);
    r.bank = 3000;
    spend(r, 'a', true);
    expect(3000 - bankOf(r)).toBeGreaterThan(one);
    r.bank = -5000;
    expect(broke(r)).toBe(true);
    r.met = 3;
    expect(seller(g)).toBeDefined();
    void resolveDecision;
  });
});
