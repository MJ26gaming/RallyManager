import { describe, expect, it } from 'vitest';
import { eventsIn } from '../src/sim/editions';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, licensed, register } from '../src/sim/plan';
import { bunch, GROUPS, inGroup, shown } from '../src/sim/slate';
import { buyCar } from '../src/sim/vehicles';

const g = newGame({ ...DEFAULT_SETUP, seed: 'map', savings: 60000 });
const rows = (id: (typeof GROUPS)[number]['id']) =>
  eventsIn(g, 2027)
    .filter((e) => inGroup(e, id))
    .map((e, i) => ({ id: e.id, mine: false, closed: false, miles: 100 + i }));
describe('the event map', () => {
  it('never shows a rally the filters leave out', () => {
    for (const a of GROUPS)
      for (const asked of rows('all')) {
        const list = rows(a.id),
          got = shown(list, asked.id);
        expect(list.some((r) => r.id === got)).toBe(true);
        if (list.some((r) => r.id === asked.id)) expect(got).toBe(asked.id);
      }
    expect(shown([], 'mor')).toBeNull();
  });
  it('draws markers that touch as one, and loses nobody', () => {
    const pins = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37) % 200, y: (i * 53) % 120, i }));
    for (const gap of [1, 12, 30, 80]) {
      const out = bunch(pins, gap);
      expect(out.flatMap((c) => c.of.map((p) => p.i)).sort((a, b) => a - b)).toEqual(pins.map((p) => p.i));
      for (const a of out) for (const b of out) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(gap);
    }
  });
});
describe('the receipt for an entry', () => {
  it('adds up to what left the account, line by line', () => {
    const s = newGame({ ...DEFAULT_SETUP, seed: 'bill', savings: 60000 });
    buyCar(s, s.market[0].id);
    for (const [id, n] of [
      ['mor', 3],
      ['ojibwe', 1],
    ] as const) {
      const e = addPlan(s, id, 2027, 'regional');
      s.day = e.start - 60;
      const was = s.cash;
      register(s, e);
      expect(e.bill!.reduce((t, b) => t + b.amt, 0)).toBe(was - s.cash);
      expect(e.bill).toHaveLength(n);
      expect(
        licensed(
          s,
          eventsIn(s, 2027).find((x) => x.id === id)!,
          e.start,
        ),
      ).toBe(true);
    }
  });
});
