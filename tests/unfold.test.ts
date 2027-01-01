import { describe, expect, it } from 'vitest';
import { signDeal } from '../src/sim/career';
import { letGo } from '../src/sim/layoff';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { closed, isOpen, noticed, PARTS, showAll, unfold } from '../src/sim/unfold';
import type { EventReport } from '../src/sim/types';
import { career } from './bot';

const fresh = (seed = 'grad', x = {}) => newGame({ ...DEFAULT_SETUP, seed, gradual: true, ...x });
const rep = (result: string) => ({ result, season: 2027 }) as EventReport;

describe('things turning up as they matter', () => {
  it('leaves careers alone that never asked for it', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'old' });
    unfold(g);
    expect(g.gradual).toBeUndefined();
    expect(PARTS.every((p) => isOpen(g, p.id))).toBe(true);
  });
  it('starts a new career with none of it, and says nothing', () => {
    const g = fresh();
    expect(g.gradual).toEqual({ open: [], fresh: [], day: -99 });
  });
  it('brings two at a time, ten days apart, and never closes one', () => {
    const g = fresh();
    g.day = 70;
    g.reports = [rep('finished')];
    unfold(g);
    expect(g.gradual!.fresh).toEqual(['standings', 'help']);
    unfold(g);
    g.day += 9;
    unfold(g);
    expect(g.gradual!.fresh).toHaveLength(2);
    g.day++;
    unfold(g);
    expect(g.gradual!.fresh).toEqual(['standings', 'help', 'sponsors', 'books']);
    g.reports = [];
    unfold(g);
    expect(isOpen(g, 'sponsors')).toBe(true);
    noticed(g, 'help');
    expect(g.gradual!.fresh).not.toContain('help');
    noticed(g);
    expect(g.gradual!.fresh).toEqual([]);
  });
  it('does not count a rally nobody started', () => {
    const g = fresh();
    g.reports = [rep('dns')];
    unfold(g);
    expect(g.gradual!.open).toEqual([]);
  });
  it('does not make anybody wait for what they need today', () => {
    const a = fresh();
    letGo(a);
    unfold(a);
    expect(isOpen(a, 'jobs')).toBe(true);
    const b = fresh();
    b.cash = 400;
    unfold(b);
    expect(isOpen(b, 'bank')).toBe(true);
    const c = fresh();
    signDeal(c, c.sponsors[0]);
    unfold(c);
    expect(isOpen(c, 'sponsors')).toBe(true);
  });
  it('shows everything when asked', () => {
    const g = fresh();
    showAll(g);
    expect(closed(g)).toHaveLength(0);
  });
  it('sends nobody offering photos before the first rally', () => {
    const photos = (gradual: boolean) =>
      ['g1', 'g2', 'g3'].reduce((n, seed) => {
        const g = career({ seed, gradual }, {}, 1),
          first = g.reports.find((r) => r.result !== 'dns')?.start ?? 9999;
        return n + g.mail.filter((m) => m.day < first && m.subject.startsWith('Photos at')).length;
      }, 0);
    expect(photos(false)).toBeGreaterThan(0);
    expect(photos(true)).toBe(0);
  }, 20000);
  it('gets to everything that matters within three seasons', () => {
    for (const seed of ['g1', 'g2', 'g3']) {
      const left = closed(career({ seed, gradual: true }, {}, 3)).map((p) => p.id);
      for (const id of ['standings', 'help', 'sponsors', 'upgrades', 'books', 'season', 'jobs', 'build'] as const)
        expect(left).not.toContain(id);
    }
  }, 20000);
});
