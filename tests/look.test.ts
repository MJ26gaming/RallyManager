import { describe, expect, it } from 'vitest';
import { finishBody, orderBody } from '../src/sim/body';
import { PAINT, paintCar } from '../src/sim/build';
import { pitchOdds } from '../src/sim/career';
import { doorNumber, peel, presence, setNumber, splash, wash, wrap } from '../src/sim/look';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { balances } from '../src/sim/records';
import { advanceTime as advance } from '../src/sim/tick';
import { buyCar } from '../src/sim/vehicles';

const start = () => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'look', savings: 40000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  return g;
};
const adds = (g: ReturnType<typeof start>) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
describe('how the car looks', () => {
  it('takes vinyl and a number, and pays for them once', () => {
    const g = start(),
      c = g.cars[0],
      n = doorNumber(c),
      cash = g.cash;
    wrap(g, c.id, 'belt', '#b02a18');
    expect(c.deco).toEqual({ id: 'belt', color: '#b02a18' });
    expect(g.cash).toBeLessThan(cash);
    expect(() => wrap(g, c.id, 'belt', '#b02a18')).toThrow();
    peel(g, c.id);
    expect(c.deco).toBeUndefined();
    setNumber(g, c.id, 412);
    expect(doorNumber(c)).toBe(412);
    expect(n).not.toBe(412);
    for (const bad of [0, 1000, 4.5, NaN]) expect(() => setNumber(g, c.id, bad)).toThrow();
    adds(g);
  });
  it('gets dirtier in the wet, and comes clean', () => {
    const g = start(),
      c = g.cars[0],
      d = structuredClone(c);
    splash(c, 30, true, false);
    splash(d, 30, false, false);
    expect(c.mud!).toBeGreaterThan(d.mud!);
    for (let i = 0; i < 20; i++) splash(c, 30, true, false);
    expect(c.mud).toBe(100);
    wash(g, c.id);
    expect(c.mud).toBeUndefined();
    expect(() => wash(g, c.id)).toThrow();
    adds(g);
  });
  it('wears junkyard panels after a big hit until you paint it, without touching your luck', () => {
    const g = start(),
      c = g.cars[0];
    c.dents = { left: 80, nose: 20 };
    orderBody(g, c.id);
    const rng = g.rng;
    finishBody(g, c);
    expect(g.rng).toBe(rng);
    expect(Object.keys(c.odd!)).toEqual(['left']);
    expect(c.dents).toBeUndefined();
    paintCar(g, c.id, PAINT[0][0]);
    expect(c.odd).toBeUndefined();
  });
  it('matters to a business that wants to be seen', () => {
    const g = start(),
      c = g.cars[0],
      s = g.sponsors[0];
    s.wants = 'exposure';
    g.rep = 40;
    const plain = pitchOdds(g, s).p;
    expect(presence(c)).toBeNull();
    wrap(g, c.id, 'low', '#17211c');
    expect(pitchOdds(g, s).p).toBeGreaterThan(plain);
    c.dents = { nose: 90 };
    expect(pitchOdds(g, s).p).toBeLessThan(plain);
    s.wants = 'results';
    expect(pitchOdds(g, s).reasons.join()).not.toMatch(/wrecked/);
  });
});
describe('what the graphs draw', () => {
  it('ends each day on the real balance', () => {
    const g = start();
    advance(g, 60, false);
    const b = balances(g);
    expect(b[b.length - 1].cash).toBe(g.cash);
    expect(new Set(b.map((p) => p.day)).size).toBe(b.length);
  });
});
