import { describe, expect, it } from 'vitest';
import { DRINKS } from '../src/data/drinks';
import { tick } from '../src/sim/tick';
import { cansToday, crash, drink, drinkBlock, MAX_CANS, shakes } from '../src/sim/drinks';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import type { GameState } from '../src/sim/types';

const home = (fatigue = 50) => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'cans', savings: 20000 });
  g.fatigue = fatigue;
  return g;
};
const copy = (g: GameState) => structuredClone(g);
describe('energy drinks', () => {
  it('take less off each time, and the last ones do nearly nothing', () => {
    const g = home(),
      cash = g.cash,
      left: number[] = [];
    for (let i = 0; i < 3; i++) {
      drink(g);
      left.push(g.fatigue);
    }
    expect(left).toEqual([38, 30, 25]);
    expect(cash - g.cash).toBe(12);
    expect(g.ledger.filter((t) => t.memo.startsWith('Energy drink')).length).toBe(3);
    expect(g.cansBest).toBe(3);
    g.buzz!.cans = MAX_CANS;
    expect(() => drink(g)).toThrow();
    expect(cansToday(g)).toBe(MAX_CANS);
  });
  it('are all the same except for the can, and remember which ones you had', () => {
    const after = DRINKS.map((d) => {
      const g = home();
      drink(g, d.id);
      expect(g.buzz!.had).toEqual([d.id]);
      expect(g.flavors).toEqual([d.id]);
      return [g.fatigue, g.cash, crash(g)].join();
    });
    expect(new Set(after).size).toBe(1);
    const g = home(90);
    for (const id of ['toad', 'toad', 'possum'] as const) drink(g, id);
    expect(g.buzz!.had).toEqual(['toad', 'toad', 'possum']);
    expect(g.flavors).toEqual(['toad', 'possum']);
  });
  it('do nothing for somebody who is awake, or cannot pay', () => {
    expect(drinkBlock(home(10))).toBe('You are not tired');
    const g = home();
    g.cash = -1e6;
    expect(drinkBlock(g)).toBe('You cannot pay for it');
  });
  it('leave you more tired the next day than if you had not', () => {
    const a = home(),
      b = copy(a);
    drink(a);
    drink(a);
    const owed = crash(a);
    tick(a);
    tick(b);
    expect(owed).toBe(25);
    expect(a.fatigue - b.fatigue).toBeGreaterThan(3);
    expect(a.buzz).toBeUndefined();
  });
  it('never hand out more than they take, from any level', () => {
    for (let f = 15; f <= 100; f += 5) {
      const g = home(f);
      while (!drinkBlock(g) && cansToday(g) < 3) drink(g);
      expect(g.fatigue).toBeGreaterThanOrEqual(0);
      expect(g.fatigue + crash(g)).toBeGreaterThan(f);
    }
  });
  it('make your hands shake from the third', () => {
    const g = home(90),
      s: number[] = [];
    for (let i = 0; i < 4; i++) {
      g.buzz = { cans: i + 1, off: 0 };
      s.push(shakes(g));
    }
    expect(s[0]).toBe(1);
    expect(s[1]).toBe(1);
    expect(s[2]).toBeGreaterThan(1);
    expect(s[3]).toBeGreaterThan(s[2]);
  });
});
