import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { RENTALS } from '../src/data/rentals';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, needsRestrictor } from '../src/sim/plan';
import { bookRental, rentalBlock, returnRental } from '../src/sim/rental';
import { pointsFor } from '../src/data/championships';
import { closeSeason, pointsEarned } from '../src/sim/champ';
import { eventIn } from '../src/sim/editions';
import { buyCar, makeCar, refreshMarket } from '../src/sim/vehicles';
import { askBlock, askIn, askOdds, doorDay, newPrice, open, orderNew, vouchers } from '../src/sim/works';
import type { GameState } from '../src/sim/types';

const start = (seed: string, savings = 60000) => newGame({ ...DEFAULT_SETUP, seed, savings });
const books = (g: GameState) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
const known = (seed: string, id: 'rally3' | 'rally2', savings?: number) => {
  const g = start(seed, savings);
  g.rep = 75;
  g.rivals[0].pal = 80;
  g.rivals[1].pal = 70;
  g.rivals[2].pal = 70;
  for (let i = 0; i < 20 && !open(g, id); i++) {
    g.doorWait = undefined;
    g.rivals[0].pal = 80;
    askIn(g, id);
    g.day = g.door!.day;
    doorDay(g);
  }
  expect(open(g, id)).toBe(true);
  return g;
};
describe('Rally3 and Rally2 cars', () => {
  it('are never advertised to a stranger', () => {
    for (let i = 0; i < 6; i++) {
      const g = start(`no${i}`);
      for (let d = 0; d < 26; d++) {
        g.day += 14;
        refreshMarket(g);
        expect([...g.market, ...g.finds!].some((l) => CAR_BY_ID[l.car.model].works)).toBe(false);
      }
    }
  });
  it('need both a name and a friend', () => {
    const g = start('door', 900000);
    expect(askBlock(g, 'rally3')).toMatch(/heard/);
    g.rep = 40;
    expect(askBlock(g, 'rally3')).toMatch(/introduce/);
    expect(() => askIn(g, 'rally3')).toThrow();
    expect(() => orderNew(g, 'rally3')).toThrow();
    g.rivals[0].pal = 30;
    expect(vouchers(g, 'rally3')).toHaveLength(1);
    expect(vouchers(g, 'rally2')).toHaveLength(0);
    expect(askBlock(g, 'rally3')).toBeUndefined();
    expect(askBlock(g, 'rally2')).toMatch(/heard/);
    askIn(g, 'rally3');
    expect(askBlock(g, 'rally3')).toMatch(/waiting/);
  });
  it('sometimes say no, and make you wait', () => {
    let yes = 0,
      no = 0;
    for (let i = 0; i < 60; i++) {
      const g = start(`an${i}`);
      g.rep = 32;
      g.rivals[0].pal = 30;
      expect(askOdds(g, 'rally3')).toBeLessThan(0.5);
      askIn(g, 'rally3');
      g.day = g.door!.day;
      doorDay(g);
      if (open(g, 'rally3')) {
        yes++;
        expect(g.market.some((l) => l.car.model === 'rally3')).toBe(true);
      } else {
        no++;
        expect(g.doorWait).toBe(g.day + 90);
        expect(askBlock(g, 'rally3')).toMatch(/Give it/);
      }
    }
    expect(yes).toBeGreaterThan(10);
    expect(no).toBeGreaterThan(20);
  });
  it('cost more than most people have', () => {
    const poor = known('poor', 'rally2');
    expect(() => orderNew(poor, 'rally2')).toThrow(/costs more/);
    expect(newPrice('rally2')).toBeGreaterThan(400000);
    expect(newPrice('rally3')).toBeGreaterThan(200000);
    const used = poor.market.find((l) => l.car.model === 'rally2')!;
    expect(used.price).toBeGreaterThan(200000);
    expect(() => buyCar(poor, used.id)).toThrow();
    const rich = known('rich', 'rally3', 900000),
      cash = rich.cash;
    orderNew(rich, 'rally3');
    expect(rich.cash).toBe(cash - newPrice('rally3'));
    expect(rich.cars[0].readyDay).toBeGreaterThan(rich.day + 60);
    expect(Object.values(rich.cars[0].comps).every((c) => c.cond > 95)).toBe(true);
    books(rich);
  });
  it('can be rented, and giving one back whole counts as a friend', () => {
    const g = start('hire', 300000),
      plan = RENTALS.find((p) => p.id === 'rally2')!;
    expect(rentalBlock(g, plan)).toBeDefined();
    g.skills.gravel = 70;
    g.reports = Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, entry: `y${i}`, result: 'finished' }) as never);
    expect(rentalBlock(g, plan)).toBeUndefined();
    const e = addPlan(g, 'acre', 2027, 'national');
    bookRental(g, e, 'rally2');
    const who = e.rental!.who;
    returnRental(g, e);
    expect(vouchers(g, 'rally2')[0].name).toBe(who);
    expect(vouchers(g, 'rally3')[0].name).toBe(who);
  });
  it('follow the novice restrictor rule', () => {
    const g = start('nov'),
      ev = eventIn(g, 'acre', 2027);
    expect(needsRestrictor(g, makeCar(g, CAR_BY_ID.rally3, 90), ev)).toBe(false);
    expect(needsRestrictor(g, makeCar(g, CAR_BY_ID.rally2, 90), ev)).toBe(true);
    expect(needsRestrictor(g, makeCar(g, CAR_BY_ID.wrx, 90), ev)).toBe(true);
  });
  it('score in their own class at regional events too', () => {
    const g = start('rc'),
      ev = eventIn(g, 'acre', 2027);
    g.rounds = [{ event: 'acre', season: 2027, level: 'regional', rows: [['you', 'RC2', false]] } as never];
    const t = pointsEarned(g, { event: 'acre', level: 'regional', season: 2027 }, g.rounds[0]);
    expect(t.find((x) => x.cat === 'RC2')?.pts).toBe(pointsFor(ev, 'regional', 1));
  });
  it('do not make you much of a champion if nobody else turned up', () => {
    const close = (rows: unknown[]) => {
      const g = start('solo');
      g.rep = 30;
      g.rounds = [{ event: 'acre', season: 2027, level: 'regional', rows } as never];
      closeSeason(g, 2027);
      return g;
    };
    const solo = close([['you', 'RC2', false]]);
    expect(solo.milestones.title).toBeUndefined();
    expect(solo.rep).toBe(30);
    expect(solo.mail[0].subject).toMatch(/technically/);
    const g0 = start('solo'),
      other = g0.rivals[0].id,
      real = close([
        ['you', 'RC2', false],
        [other, 'RC2', false],
      ]);
    expect(real.milestones.title).toBeDefined();
    expect(real.rep).toBeGreaterThan(30);
  });
});
