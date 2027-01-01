import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID } from '../src/data/events';
import { bent, bodyCost, crunch, hanging, orderBody, SIDES, starved } from '../src/sim/body';
import { disposable } from '../src/sim/core';
import { eventIn, fullDay } from '../src/sim/editions';
import { payRig } from '../src/sim/loan';
import { callIn, LEND, lendHand, neighbor, theyNeed } from '../src/sim/pit';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, refundNow, register } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { hardness, hardPace } from '../src/sim/rubber';
import { buyTruck, clearLien, dropRig, roadCrash, setCover, truckTerms, wearRig } from '../src/sim/towing';
import { addTires, buyCar, buyTires, carValue } from '../src/sim/vehicles';
import { hearList, lineFor } from '../src/sim/waitlist';

const total = (g: ReturnType<typeof newGame>) => g.ledger.reduce((s, t) => s + t.amt, 0);
const own = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  g.cars[0].hold = false;
  buyTires(g, 'new', 8);
  return g;
};
const at = (seed: string) => {
  const g = own(seed),
    e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  return g;
};

describe('rubber', () => {
  it('goes hard with heat and with years, whatever the tread', () => {
    const g = own('rub'),
      [a] = addTires(g, 1, 'gravel', 'new', 100, 0),
      h = (heat: number, years: number) => hardness({ ...a, heat }, a.bought + years * 365);
    expect(h(0, 0)).toBe(0);
    expect(h(30, 0)).toBeGreaterThan(h(12, 0));
    expect(h(4, 6)).toBeGreaterThan(0.4);
    expect(h(99, 20)).toBe(1);
    expect(hardPace([{ ...a, heat: 40 }], g.day, true)).toBeGreaterThan(hardPace([{ ...a, heat: 40 }], g.day, false));
    const old = { ...a, tread: 40 };
    delete old.heat;
    expect(hardness(old, g.day)).toBeGreaterThan(0);
    expect(hardness({ ...a, heat: 60, brand: 'kitano' }, g.day)).toBe(0);
  });
  it('counts a cycle for every stage', () => {
    const g = at('cyc'),
      r = g.rally!;
    r.codriver.name ||= 'Stand-in';
    R.driveOut(g);
    r.techIssues = [];
    r.mustFix = [];
    R.passTech(g);
    R.doRecce(g, 'once');
    R.startLoop(g);
    const ids = [...r.mounted],
      was = ids.map((id) => g.tires.find((t) => t.id === id)!.heat!);
    R.runStage(g, 'preserve');
    expect(ids.map((id) => g.tires.find((t) => t.id === id)!.heat!)).toEqual(was.map((x) => x + 1));
  });
});
describe('bodywork', () => {
  it('dents the side that was hit, costs value, and can be put right', () => {
    const g = own('dent'),
      c = g.cars[0],
      v = carValue(c);
    crunch(g, c, 'front left', 4);
    expect(c.dents!.nose).toBeGreaterThan(20);
    expect(c.dents!.left).toBeGreaterThan(20);
    expect(c.dents!.tail).toBeUndefined();
    expect(carValue(c)).toBeLessThan(v);
    expect(starved(c)).toBeGreaterThan(1);
    for (let i = 0; i < 4; i++) crunch(g, c, 'nose', 4);
    expect(hanging(c)).toContain('nose');
    expect(R.techCheck(g, c).some((x) => x.includes('bodywork'))).toBe(true);
    const cost = bodyCost(c),
      cash = g.cash;
    orderBody(g, c.id);
    expect(g.cash).toBe(cash - cost);
    expect(() => orderBody(g, c.id)).toThrow();
    crunch(g, c, 'nose', 5);
    expect(SIDES.every((s) => c.dents![s]! <= 100)).toBe(true);
    expect(bent(c)).toBeGreaterThan(200);
  });
});
describe('the truck on credit', () => {
  it('takes money down, pays itself off and adds up', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'truck', savings: 30000, rig: false }),
      before = disposable(g),
      t = truckTerms(g, 'gas'),
      cash = g.cash;
    buyTruck(g, 'gas', true);
    expect(g.cash).toBe(cash - t.down);
    expect(disposable(g)).toBe(before - t.monthly - 68);
    expect(() => setCover(g, false)).toThrow();
    expect(() => buyTruck(g, 'diesel')).toThrow();
    let n = 0;
    while (g.lien && n < 60) {
      payRig(g);
      n++;
    }
    expect(n).toBe(48);
    expect(total(g)).toBe(g.cash);
    setCover(g, false);
    expect(disposable(g)).toBe(before);
  });
  it('settles the loan when the rig is sold', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'sell', savings: 30000, rig: false });
    buyTruck(g, 'gas', true);
    dropRig(g, 'x');
    expect(g.lien).toBeUndefined();
    expect(g.cover).toBeUndefined();
    expect(total(g)).toBe(g.cash);
    const h = newGame({ ...DEFAULT_SETUP, seed: 'sell', savings: 60000, rig: false });
    buyTruck(h, 'gas', true);
    clearLien(h);
    expect(h.lien).toBeUndefined();
  });
  it('keeps the truck the same age when a save is reopened', () => {
    const g = own('age');
    g.day = 400;
    wearRig(g, 900);
    const s = JSON.stringify(g),
      h = migrate(JSON.parse(s))!;
    expect(JSON.stringify(h)).toBe(s);
    expect(h.tow!.since).toBe(0);
    delete h.tow!.since;
    expect(migrate(h)!.tow!.since).toBe(400);
  });
  it('makes an accident cheaper with cover', () => {
    const cost = (on: boolean) => {
      const g = own('crash');
      if (on) setCover(g, true);
      const was = g.cash;
      roadCrash(g, g.cars[0], { entry: 'e' });
      expect(bent(g.cars[0])).toBeGreaterThan(0);
      return was - g.cash;
    };
    expect(cost(true)).toBeLessThanOrEqual(500);
    expect(cost(false)).toBeGreaterThanOrEqual(1700);
  });
});
describe('the next service space', () => {
  it('trades minutes for favors', () => {
    let seen = false;
    for (let i = 0; i < 30 && !seen; i++) {
      const g = at(`pit${i}`),
        r = g.rally!;
      expect(r.pit).toBe(neighbor(g, r.field, 'acre'));
      r.svc = { idx: 0, minutes: 30, tasks: [], asked: [], overrun: 'leave' };
      if (!theyNeed(g)) continue;
      seen = true;
      expect(() => callIn(g)).toThrow();
      lendHand(g);
      expect(r.svc.minutes).toBe(30 - LEND);
      expect(() => lendHand(g)).toThrow();
      const n = R.workers(g).length;
      callIn(g);
      expect(R.workers(g)).toHaveLength(n + 1);
      expect(() => callIn(g)).toThrow();
    }
    expect(seen).toBe(true);
  });
});
describe('full entry lists', () => {
  it('puts late entries in line, and refunds the ones that miss out', () => {
    let inn = 0,
      out = 0;
    for (let i = 0; i < 160 && !(inn && out); i++) {
      const g = own(`w${i}`),
        ev = eventIn(g, 'acre', 2027),
        f = fullDay(g, ev, 2027);
      if (f === null) continue;
      const e = addPlan(g, 'acre', 2027, 'regional');
      g.day = f - 1;
      expect(lineFor(g, e)).toBeNull();
      g.day = f + 1;
      const line = lineFor(g, e)!;
      if (line.day <= g.day) continue;
      register(g, e);
      expect(e.wait).toEqual(line);
      expect(refundNow(g, e)).toBe(e.fee);
      const cash = g.cash;
      g.day = line.day;
      hearList(g);
      expect(e.wait).toBeUndefined();
      if (e.status === 'entered') {
        inn++;
        expect(g.cash).toBe(cash);
      } else {
        out++;
        expect(e.status).toBe('cancelled');
        expect(g.cash).toBe(cash + e.fee);
      }
      expect(line.day).toBeLessThan(e.depart);
    }
    expect(inn).toBeGreaterThan(0);
    expect(out).toBeGreaterThan(0);
    expect(EVENT_BY_ID.acre.closeDays).toBeGreaterThan(0);
  });
});
