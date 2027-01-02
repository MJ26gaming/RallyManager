import { describe, expect, it } from 'vitest';
import { drink, drinkBlock } from '../src/sim/drinks';
import { chestWord, grounded, heartRisk, REST } from '../src/sim/heart';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, register, withdraw } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { outstanding } from '../src/sim/todo';
import { goHome, startWeekend, tick } from '../src/sim/tick';
import { buyCar, buyTires } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';
import { unsound } from './sound';

const fresh = (seed = 'heart', x = {}) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 40000, ...x });
  g.fatigue = 90;
  return g;
};
/** Keep going until something gives. */
function binge(g: GameState) {
  const n = g.heart?.n ?? 0;
  while ((g.heart?.n ?? 0) === n) {
    while (!drinkBlock(g) && (g.heart?.n ?? 0) === n) drink(g);
    if ((g.heart?.n ?? 0) === n) {
      g.buzz = undefined;
      g.fatigue = 90;
      g.nextId++;
    }
  }
}
describe('too many energy drinks', () => {
  it('are harmless up to three a day, and warn you before every one after that', () => {
    for (let i = 0; i < 300; i++) {
      const g = fresh(`h${i}`);
      for (let k = 0; k < 3; k++) {
        expect(chestWord(g)).toBeNull();
        drink(g);
      }
      expect(g.heart).toBeUndefined();
      expect(heartRisk(g)).toBeGreaterThan(0);
      expect(chestWord(g)!.how).toContain('hospital');
    }
  });
  it('catch up with most people who finish the whole machine in a day', () => {
    let n = 0;
    for (let i = 0; i < 300; i++) {
      const g = fresh(`all${i}`);
      while (!drinkBlock(g)) drink(g);
      if (g.heart) n++;
    }
    expect(n / 300).toBeGreaterThan(0.9);
    expect(n).toBeLessThan(300);
  });
  it('get more dangerous by the can, and with a habit', () => {
    const g = fresh(),
      p: number[] = [];
    for (let i = 0; i < 8; i++) {
      g.buzz = { cans: i, off: 0 };
      p.push(heartRisk(g));
    }
    expect([...p].sort((a, b) => a - b)).toEqual(p);
    g.buzz = { cans: 4, off: 0 };
    const once = heartRisk(g);
    g.habit = 20;
    expect(heartRisk(g)).toBeGreaterThan(once * 2);
    for (let i = 0; i < 60; i++) tick(g);
    expect(g.habit).toBeUndefined();
  });
  it('put you in the hospital: a bill, days off, six weeks, and a doctor', () => {
    const g = fresh(),
      cash = g.cash,
      pto = g.pto;
    binge(g);
    expect(g.heart!.n).toBe(1);
    expect(g.over).toBeFalsy();
    expect(cash - g.cash).toBeGreaterThan(3900);
    expect(g.pto).toBe(Math.max(0, pto - 3));
    expect(grounded(g)).toBe(true);
    expect(drinkBlock(g)).toContain('cardiologist');
    expect(g.mail[0].subject).toBe('About your heart attack');
    expect(unsound(g)).toEqual([]);
    for (let i = 0; i < REST; i++) tick(g);
    expect(grounded(g)).toBe(false);
    expect(g.mail.some((m) => m.subject === 'You can race again')).toBe(true);
  });
  it('cost a Canadian the parking', () => {
    const g = fresh('ca', { home: 'Calgary|AB' });
    g.pto = 10;
    binge(g);
    expect(g.ledger.find((t) => t.memo.startsWith('Hospital'))!.amt).toBe(-180);
  });
  const atRally = (seed: string) => {
    const g = fresh(seed, { driving: 'experienced' }),
      e = addPlan(g, 'acre', 2027, 'regional');
    g.gear = true;
    buyCar(g, g.market.filter((l) => !l.car.project?.length && !l.car.totalled && !l.car.hold).sort((a, b) => a.price - b.price)[0].id);
    Object.assign(g.cars[0], { readyDay: 0, hold: undefined, faults: [], cert: 2027 });
    e.car = g.cars[0].id;
    buyTires(g, 'new', 8);
    g.day = e.start - 30;
    register(g, e);
    e.pto = 'approved';
    g.day = e.depart;
    startWeekend(g, e);
    R.hireStandIn(g);
    return { g, e };
  };
  it('end a rally, and the car still gets home', () => {
    const { g, e } = atRally('day');
    R.driveOut(g);
    g.rally!.phase = 'loop';
    binge(g);
    expect(g.rally!.phase).toBe('finish');
    const rep = goHome(g);
    expect(rep.result).toBe('retired');
    expect(rep.why).toContain('Heart attack');
    expect(e.status).not.toBe('active');
    expect(g.rally).toBeNull();
    expect(g.over).toBeFalsy();
    expect(unsound(g)).toEqual([]);
  });
  it('keep you out of the next one until you are cleared', () => {
    const g = fresh(),
      e = addPlan(g, 'acre', 2027, 'regional');
    g.day = e.start - 30;
    register2(g, e);
    buyCar(g, g.market.find((l) => !l.car.project?.length)!.id);
    e.car = g.cars[0].id;
    binge(g);
    expect(outstanding(g).some((t) => t.text.startsWith('Your doctor'))).toBe(true);
    expect(R.startProblems(g, e).some((x) => x.startsWith('Your doctor'))).toBe(true);
    withdraw(g, e);
    expect(outstanding(g).some((t) => t.text.startsWith('Your doctor'))).toBe(false);
  });
  it('end a career the second time, and say so first', () => {
    const g = fresh('two');
    binge(g);
    for (let i = 0; i < REST; i++) tick(g);
    g.decisions = [];
    g.fatigue = 90;
    g.buzz = { cans: 2, off: 0 };
    expect(chestWord(g)!.then).toContain('ends your driving');
    binge(g);
    expect(g.over).toContain('heart attack');
  });
});
function register2(g: GameState, e: ReturnType<typeof addPlan>) {
  e.status = 'entered';
  e.paidDay = g.day;
  e.fee = 500;
}
