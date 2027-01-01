import { expect, it } from 'vitest';
import { rename } from '../src/sim/names';
import { career } from './bot';

it("changes both names everywhere, and nobody else's", () => {
  const g = career({ seed: 'nm' }, {}, 2),
    old = g.driver,
    rivals = JSON.stringify(g.rivals),
    cash = g.cash;
  expect(g.reports.length).toBeGreaterThan(2);
  expect(JSON.stringify(g.reports)).toContain(old);
  rename(g, '  New   Person ', 'Gravel & Regret');
  expect([g.driver, g.team, g.name]).toEqual(['New Person', 'Gravel & Regret', 'Gravel & Regret']);
  for (const r of g.reports)
    for (const x of r.standings) {
      expect(x.name === 'New Person').toBe(x.you);
      expect(x.name).not.toBe(old);
    }
  for (const t of g.titles) for (const x of t.top) expect(x.name === 'New Person').toBe(x.you);
  expect(JSON.stringify(g.rivals)).toBe(rivals);
  expect(g.cash).toBe(cash);
  expect(() => rename(g, ' ', 'x')).toThrow();
  expect(() => rename(g, 'x', '')).toThrow();
  expect(() => rename(g, g.rivals[0].name, 'x')).toThrow(/already/);
  expect(g.driver).toBe('New Person');
});
