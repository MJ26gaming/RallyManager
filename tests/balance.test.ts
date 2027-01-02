import { describe, expect, it } from 'vitest';
import { yearOf } from '../src/sim/dates';
import { careerStats } from '../src/sim/forecast';
import { career } from './bot';
import type { GameState } from '../src/sim/types';

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const seeds = Array.from({ length: 16 }, (_, i) => `t${i}`);

describe('balance targets', () => {
  const ref = seeds.map((seed) => career({ seed }, {}));
  it('reference privateer runs three to five events in year one', () => {
    const n = avg(ref.map((g) => g.reports.length));
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5.2);
  });
  it('an AWD turbo car means fewer events and bigger repair bills', () => {
    const w = seeds.map((seed) => career({ seed }, { car: 'wrx' }));
    expect(avg(w.map((g) => g.reports.length))).toBeLessThan(avg(ref.map((g) => g.reports.length)) - 1);
    const per = (gs: GameState[]) => gs.reduce((s, g) => s + careerStats(g).repairs, 0) / gs.reduce((s, g) => s + g.reports.length, 0);
    expect(per(w)).toBeGreaterThan(per(ref) * 2);
  });
  it('scarce PTO limits starts', () => {
    const few = seeds.map((seed) => career({ seed, pto: 4 }, {})),
      many = seeds.map((seed) => career({ seed, pto: 20 }, {}));
    expect(avg(few.map((g) => g.reports.length))).toBeLessThan(avg(many.map((g) => g.reports.length)) - 1);
  });
  it('geography changes which rallies make sense', () => {
    const fav = (home: string) => new Set(seeds.slice(0, 6).flatMap((seed) => career({ seed, home }, {}).reports.map((r) => r.event)));
    const kc = fav('Kansas City|MO'),
      or = fav('Corvallis|OR'),
      vt = fav('Burlington|VT');
    expect([...kc].filter((x) => or.has(x)).length).toBeLessThan(kc.size / 2);
    expect([...or].filter((x) => vt.has(x)).length).toBeLessThan(or.size / 2);
  });
  it('deferred maintenance ends rallies', () => {
    const fin = (gs: GameState[]) =>
      gs.flatMap((g) => g.reports).filter((r) => r.result === 'finished').length / gs.flatMap((g) => g.reports).length;
    const kept = seeds.map((seed) => career({ seed }, {}, 3)),
      not = seeds.map((seed) => career({ seed }, { maintain: 0 }, 3));
    expect(fin(not)).toBeLessThan(fin(kept) - 0.2);
  }, 20000);
  it('maximum attack crashes far more often than normal', () => {
    const cr = (gs: GameState[]) =>
      gs.flatMap((g) => g.reports).filter((r) => r.result === 'crashed').length / gs.flatMap((g) => g.reports).length;
    // Crashes are rare, so this needs more careers than the other checks.
    const many = Array.from({ length: 100 }, (_, i) => `c${i}`);
    expect(cr(many.map((seed) => career({ seed }, { aggro: 'max' })))).toBeGreaterThan(cr(many.map((seed) => career({ seed }, {}))) * 3);
  }, 20000);
  it('careers go on for many seasons', () => {
    const g = career({ seed: 'long' }, {}, 8);
    expect(yearOf(g.day)).toBe(2035);
    expect(g.seasons).toHaveLength(8);
  });
});
