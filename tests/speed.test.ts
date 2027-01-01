import { describe, expect, it } from 'vitest';
import { eventFactor, sf, speedFactors, stageFactors } from '../src/sim/rally';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { SENSIBLE, step } from './bot';

const run = (...ts: (number | null)[]) => stageFactors(ts.map((time, i) => ({ id: String(i), time })));
describe('speed factor', () => {
  it('is 50 for the average, and 25 for every standard deviation', () => {
    const f = run(300, 320, 340);
    const sd = 20;
    expect(f.get('1')).toBeCloseTo(50);
    expect(f.get('0')).toBeCloseTo(50 + (20 / sd) * 25);
    expect(f.get('2')).toBeCloseTo(50 - (20 / sd) * 25);
  });
  it('counts for nobody on a stage anybody did in under two minutes', () => {
    expect([...run(119, 300, 320).values()]).toEqual([0, 0, 0]);
    expect(run(120, 300, 320).get('0')).toBeGreaterThan(50);
  });
  it('counts for nobody when more than a quarter of them were given the same time', () => {
    expect([...run(300, 310, 320, 330, 340, 360, 360).values()].every((v) => v === 0)).toBe(true);
    expect(run(300, 310, 320, 330, 340, 350, 360, 360).get('0')).toBeGreaterThan(50);
  });
  it('drops whoever had a problem, then works it out again without them', () => {
    const ts = [300, 302, 304, 306, 308, 310, 312, 314],
      clean = run(...ts),
      with_ = run(...ts, 900);
    expect(with_.get('8')).toBe(0);
    expect(with_.get('0')).toBeCloseTo(clean.get('0')!);
  });
  it('leaves out whoever did not finish', () => {
    expect(run(300, null, 320).has('1')).toBe(false);
  });
  it('averages the best three quarters, rounded down, and needs four that count', () => {
    expect(eventFactor([60, 50, 40])).toBe(0);
    expect(eventFactor([60, 50, 40, 0])).toBe(0);
    expect(eventFactor([60, 50, 40, 30])).toBe(50);
    expect(eventFactor([60, 50, 40, 30, 20, 10])).toBe(45);
    expect(eventFactor([60, 50, 40, 30, 0, 0, 0, 0])).toBe(50);
  });
  it('never writes 0 for a stage that counted', () => {
    expect(sf(0.03)).toBe('0.1');
    expect(sf(0)).toBe('0');
    expect(sf(12.34)).toBe('12.3');
  });
  it('is in the report, for you and for the class', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'w1', savings: 40000 });
    for (let i = 0; i < 1500 && g.reports.filter((r) => r.result === 'finished').length < 2; i++) step(g, SENSIBLE);
    const r = g.reports.find((x) => x.result === 'finished' && x.stagesDone >= 6)!;
    expect(r.speed!.stages).toHaveLength(r.fight!.rows.length);
    expect(r.speed!.event).toBeCloseTo(eventFactor(r.speed!.stages.filter((x): x is number => x !== null)), 0);
    expect(r.standings.find((x) => x.you)!.sf).toBe(r.speed!.event);
    expect(speedFactors).toBeTypeOf('function');
  }, 20000);
});
