import { describe, expect, it } from 'vitest';
import { spread } from '../src/sim/slate';
import { nearest } from '../src/ui/spots';

const sheets = import.meta.glob<string>('../src/ui/styles/*.css', { query: '?raw', import: 'default', eager: true }),
  css = Object.values(sheets).join('\n');

describe('the season strip', () => {
  it('keeps every rally apart, in order and on the strip', () => {
    for (let t = 0; t < 400; t++) {
      const n = 1 + (t % 11),
        at = Array.from({ length: n }, (_, i) => ((t * 37 + i * i * 91) % 97) * 3.5).sort((a, b) => a - b),
        out = spread(at, 30, 14, 326);
      expect(out).toHaveLength(n);
      out.forEach((x, i) => {
        expect(x).toBeGreaterThanOrEqual(14 - 1e-6);
        expect(x).toBeLessThanOrEqual(326 + 1e-6);
        if (i) expect(x - out[i - 1]).toBeGreaterThanOrEqual(Math.min(30, 312 / (n - 1)) - 1e-6);
      });
    }
  });
  it('leaves alone what already has room, and splits the difference when two meet', () => {
    expect(spread([50, 100, 200], 30, 14, 326)).toEqual([50, 100, 200]);
    expect(spread([100, 110], 30, 14, 326)).toEqual([90, 120]);
    expect(spread([], 30, 14, 326)).toEqual([]);
  });
});
describe('pressing the car', () => {
  it('finds the part somebody meant, and nothing far from any', () => {
    expect(nearest(150, 112)).toBe('engine');
    expect(nearest(142, 166)).toBe('steering');
    expect(nearest(452, 130)).toBe('suspension');
    expect(nearest(452, 155)).toBe('brakes');
    expect(nearest(380, 20)).toBeNull();
  });
});
describe('the style sheet', () => {
  it('does not use one class name for two things', () => {
    // A rule for the same lone class twice, outside a media query, is how two screens end up sharing a look by accident.
    const plain = css.replace(/\/\*[^]*?\*\//g, ''),
      seen = new Map<string, number>();
    for (const m of plain.matchAll(/^(\.[\w-]+) \{/gm)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
    expect([...seen].filter(([, n]) => n > 1).map(([k]) => k)).toEqual([]);
    expect(seen.size).toBeGreaterThan(50);
  });
});
