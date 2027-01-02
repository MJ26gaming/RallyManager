import { describe, expect, it } from 'vitest';
import { eventIn, eventsIn } from '../src/sim/editions';
import { letGo } from '../src/sim/layoff';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { cutBack, tick } from '../src/sim/tick';
import { career } from './bot';

const fresh = (x = {}) => newGame({ ...DEFAULT_SETUP, seed: 'long', ...x });

describe('a career that lasts ten years', () => {
  it('lets a household live within a smaller paycheck, slowly', () => {
    const g = fresh();
    g.jobSince = 0;
    g.job.takeHome = 3800;
    g.job.living = 4200;
    cutBack(g);
    expect(g.job.living).toBeGreaterThan(4000);
    expect(g.job.living).toBeLessThan(4200);
    for (let i = 0; i < 12; i++) cutBack(g);
    expect(g.job.living).toBeLessThanOrEqual(3800 * 0.88);
    expect(g.mail.filter((m) => m.subject === 'The household budget')).toHaveLength(1);
  });
  it('leaves an ordinary budget, a layoff and a new shop alone', () => {
    const a = fresh(),
      was = a.job.living;
    cutBack(a);
    expect(a.job.living).toBe(was);
    const b = fresh();
    b.job.living = 4600;
    letGo(b);
    cutBack(b);
    expect(b.job.living).toBe(4600);
    const c = fresh();
    c.job.id = 'shop';
    c.job.living = 4600;
    c.jobSince = 0;
    cutBack(c);
    expect(c.job.living).toBe(4600);
    c.day = 500;
    cutBack(c);
    expect(c.job.living).toBeLessThan(4600);
  });
  it('leaves every region with enough rallies to have a season', () => {
    for (let s = 1; s <= 150; s++)
      for (let y = 2027; y < 2040; y++) {
        const on = eventsIn({ seed: s * 104729, vary: 2027, shrink: 2028, moved: 2028 }, y).filter((e) => !e.dark && !e.sprint);
        for (const r of ['West', 'Central', 'East'])
          expect(on.filter((e) => e.series === 'ARA' && e.region.includes(r)).length).toBeGreaterThan(2);
        // The national championship counts your best six.
        const nat = on.filter((e) => e.series === 'ARA' && e.national).length;
        expect(nat).toBeGreaterThanOrEqual(6);
        expect(nat).toBeLessThanOrEqual(10);
      }
  });
  // Each of these lost a good job, took a smaller one, and used to go broke paying for the old life.
  it.each([
    ['push', {}, { aggro: 'push' as const }],
    ['subaru', { savings: 45000 }, { car: 'wrx' }],
    ['experienced', { driving: 'experienced' as const, wrench: 'experienced' as const }, {}],
  ])(
    'survives a layoff and a smaller job: %s',
    (_, setup, policy) => {
      const g = career({ seed: 'long1-4', ...setup }, policy, 10);
      expect(g.over).toBeFalsy();
      expect(g.seasons).toHaveLength(10);
      expect(g.job.takeHome).toBeGreaterThan(g.job.living);
      // It only means something if the thing it guards against happened.
      expect(g.ledger.some((t) => t.memo.startsWith('Severance'))).toBe(true);
    },
    20000,
  );
  it('charges more for the same rally every few years', () => {
    const avg = (y: number) => {
      let n = 0;
      for (let i = 0; i < 30; i++) n += eventIn(fresh({ seed: `fee${i}` }), 'acre', y).regional.fee;
      return n / 30;
    };
    expect(avg(2036) / avg(2028)).toBeGreaterThan(1.1);
    expect(avg(2036) / avg(2028)).toBeLessThan(1.4);
  });
  it('lets a big name fade a little over the winter, and a small one not at all', () => {
    for (const [rep, want] of [
      [90, 84],
      [20, 20],
    ]) {
      const g = fresh();
      g.rep = rep;
      for (let i = 0; i < 366 && g.day < 365; i++) {
        g.decisions = [];
        g.rep = rep;
        tick(g);
      }
      expect(Math.abs(g.rep - want)).toBeLessThan(3);
    }
  });
});
