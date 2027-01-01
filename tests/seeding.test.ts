import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addMarks, counts, factorOf, marksOf, scaleOf, speedOf, startOrder } from '../src/sim/seeding';
import type { Mark } from '../src/sim/types';
import { SENSIBLE, career, step } from './bot';

const nat = EVENTS.find((e) => e.national)!,
  reg = EVENTS.find((e) => !e.national && counts(e) && e.series === 'ARA')!,
  canada = EVENTS.find((e) => !e.national && counts(e) && e.series !== 'ARA')!,
  sprint = EVENTS.find((e) => e.sprint)!;
const fresh = () => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'seeds' });
  for (const r of g.rivals) r.marks = [];
  return g;
};
describe('speed factors people carry with them', () => {
  it('averages the best three national results from three seasons', () => {
    const m: Mark[] = [
      [2024, 'a', 99, 1],
      [2025, 'a', 60, 1],
      [2026, 'a', 50, 1],
      [2026, 'b', 40, 1],
      [2027, 'a', 20, 1],
      [2027, 'c', 90, 0],
    ];
    const s = factorOf(m, 2027);
    expect(s.official).toBeCloseTo(50);
    expect(s.alt).toBeCloseTo((90 + 60 + 50) / 3);
    expect(s.seed).toBe(50);
  });
  it('uses what there is when there are fewer than three', () => {
    expect(factorOf([[2027, 'a', 44.4, 0]], 2027)).toMatchObject({ official: 0, alt: 44.4, seed: 44 });
    expect(factorOf([], 2027).seed).toBe(0);
  });
  it('scales a regional rally by what the seeded drivers had done before, and Canada never upward', () => {
    const g = fresh(),
      [a, b, c] = g.rivals;
    a.marks = [[2027, nat.id, 80, 1]];
    b.marks = [[2027, nat.id, 60, 1]];
    c.marks = [[2027, nat.id, 40, 1]];
    const raw = new Map([
      [a.id, 100],
      [b.id, 50],
      [c.id, 10],
    ]);
    expect(scaleOf(g, reg, raw)).toBeCloseTo((80 / 100 + 60 / 50) / 2);
    expect(scaleOf(g, canada, new Map([[b.id, 30]]))).toBe(1);
    addMarks(g, reg, 2027, new Map([...raw, ['you', 30]]));
    expect(speedOf(g, 'you')).toMatchObject({ official: 0, alt: 30 });
  });
  it('counts for nothing at a rallysprint, or where nobody has a number to measure by', () => {
    const g = fresh(),
      raw = new Map([
        ['you', 70],
        [g.rivals[0].id, 60],
      ]);
    expect(addMarks(g, sprint, 2027, raw)).toBe(0);
    expect(addMarks(g, reg, 2027, raw)).toBe(0);
    expect(marksOf(g, 'you')).toEqual([]);
    expect(addMarks(g, nat, 2027, raw)).toBe(1);
    expect(speedOf(g, 'you').official).toBe(70);
  });
  it('starts the fastest first, and anybody without a number at the back', () => {
    const g = fresh(),
      [a, b, c] = g.rivals;
    a.marks = [[2027, reg.id, 55, 0]];
    b.marks = [[2027, nat.id, 54.9, 1]];
    expect(startOrder(g, ['you', c.id, b.id, a.id], 'x').slice(0, 2)).toEqual([a.id, b.id]);
  });
  it('gives rivals a past that does not change when you look at it', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'seeds' }),
      r = g.rivals[3];
    expect(marksOf(g, r.id)).toEqual(marksOf(g, r.id));
    expect(g.rivals.filter((x) => speedOf(g, x.id).seed > 0).length).toBeGreaterThan(140);
  });
  it('stays where the real numbers are, year after year', () => {
    const g = career({ seed: 'w1' }, {}, 4),
      all = g.rivals
        .filter((r) => !r.away)
        .map((r) => speedOf(g, r.id).official)
        .filter((v) => v)
        .sort((a, b) => a - b);
    expect(all[all.length >> 1]).toBeGreaterThan(38);
    expect(all[all.length >> 1]).toBeLessThan(56);
    expect(all[all.length - 1]).toBeLessThan(125);
  }, 20000);
  it('puts your rallies on your record, and the other entry list in the book', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'w1', savings: 40000 });
    for (let i = 0; i < 2000 && g.day < 720 && !g.over; i++) step(g, SENSIBLE);
    const counted = g.reports.filter((r) => r.speed?.scaled);
    expect(counted.length).toBeGreaterThan(0);
    expect(marksOf(g, 'you').length).toBeGreaterThan(0);
    const keys = g.rounds.map((r) => `${r.event}|${r.level}|${r.season}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of g.rounds.filter((x) => x.rows.some((w) => w[0] === 'you') && EVENTS.find((e) => e.id === x.event)!.national)) {
      const other = g.rounds.find((x) => x.event === r.event && x.season === r.season && x.level !== r.level)!;
      expect(other.rows.filter((w) => r.rows.some((v) => v[0] === w[0]))).toEqual([]);
    }
  }, 20000);
});
