import { describe, expect, it } from 'vitest';
import { besides, openers, type Opener } from '../src/sim/opener';
import { lessons } from '../src/sim/intro';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, draft, estimate, register } from '../src/sim/plan';
import { moved } from '../src/sim/rally';
import { buyCar } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';

type Run = Parameters<typeof moved>[0];
const run = (places: (number | undefined)[], ranFrom?: number) =>
  ({ results: places.map((place, i) => ({ n: i + 1, place })), ranFrom }) as unknown as Run;
describe('places gained', () => {
  it('only calls the first stage the first stage', () => {
    expect(moved(run([5])).word).toBe('After the first stage');
    expect(moved(run([5], 0)).word).toBe('After the first stage');
    for (let n = 2; n < 9; n++)
      for (let from = 0; from < n; from++)
        for (const blank of [false, true]) expect(moved(run(Array(n).fill(blank ? undefined : 4), from)).word).not.toContain('first stage');
  });
  it('compares a whole loop driven in one go with its first stage', () => {
    expect(moved(run([7, 6, 6, 4], 0))).toEqual({ up: 3, word: '▲ Up 3 since SS1' });
    expect(moved(run([7, 6, 6, 8], 2))).toEqual({ up: -2, word: '▼ Down 2 since SS2' });
    expect(moved(run([undefined, undefined, undefined, 8], 0)).word).toBe('After 4 stages');
  });
});
describe('what a trip costs', () => {
  it('stays the same when you pay for part of it', () => {
    let dear = 0;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
      buyCar(g, g.market[0].id);
      for (const id of ['mor', 'ojibwe']) {
        const e = addPlan(g, id, 2027, 'regional');
        g.day = Math.max(g.day, e.start - 60);
        const was = estimate(g, e),
          cash = g.cash;
        register(g, e);
        const now = estimate(g, e);
        expect(now.total).toBe(was.total);
        expect(was.cash - now.cash).toBe(cash - g.cash);
        expect(now.lines.reduce((s, l) => s + l.amt, 0)).toBe(now.total);
        if (e.bill!.length === 3) dear++;
      }
    }
    expect(dear).toBe(4);
  });
  it('does not charge the next trip for a license you hold', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'two', savings: 60000 });
    buyCar(g, g.market[0].id);
    const e = addPlan(g, 'mor', 2027, 'regional');
    g.day = e.start - 60;
    register(g, e);
    expect(estimate(g, draft(g, 'ojibwe', 2027)).lines.some((l) => l.once)).toBe(false);
  });
});
describe('the first rally', () => {
  const of = (x: Partial<Opener>): Opener => ({
    id: 'x',
    name: 'X',
    season: 2027,
    start: 70,
    end: 71,
    total: 3000,
    pto: 1,
    miles: 400,
    rough: 4,
    ...x,
  });
  it('says so when the second choice comes sooner, and why it is second', () => {
    expect(besides(of({}), of({ name: 'Y', start: 50, miles: 900, total: 3400 }))).toBe(
      'Y on Feb 20 comes sooner, but it is 500 miles more driving and costs about $400 more.',
    );
    expect(besides(of({}), of({ name: 'Y', start: 90, miles: 200 }))).toBe('Y on Apr 1 would do as well, and is closer.');
  });
  it('never calls a rally the soonest when it then names a sooner one', () => {
    let sooner = 0;
    for (const home of ['minneapolis', 'seattle', 'atlanta', 'denver', 'boston', 'chicago', 'toronto', 'phoenix', DEFAULT_SETUP.home]) {
      let g: GameState;
      try {
        g = newGame({ ...DEFAULT_SETUP, seed: home, savings: 25000, home });
      } catch {
        continue;
      }
      const [a, b] = openers(g),
        text = lessons(g).find((l) => l.id === 'plan')!.text;
      expect(text).not.toMatch(/soonest|earliest/);
      if (!a || !b) continue;
      if (b.start < a.start) {
        sooner++;
        expect(text).toContain('comes sooner, but ');
      } else expect(text).toContain('would do as well');
    }
    expect(sooner).toBeGreaterThan(0);
  });
});
