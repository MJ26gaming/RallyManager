import { describe, expect, it } from 'vitest';
import { checkDeals, pitch, pitchOdds, resolvePitch, signDeal } from '../src/sim/career';
import { closed, deals, moveName, payPodium, placed, podiumPay, scandal, spotOf } from '../src/sim/decals';
import { CAR_BY_ID } from '../src/data/cars';
import { makeCar } from '../src/sim/vehicles';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import type { GameState, Sponsor } from '../src/sim/types';

const start = (seed: string) => newGame({ ...DEFAULT_SETUP, seed });
const kind = (g: GameState, k: Sponsor['kind'], wants: Sponsor['wants'], not: Sponsor[] = []) => {
  const s = g.sponsors.find((x) => !not.includes(x) && !x.deal)!;
  s.kind = k;
  s.wants = wants;
  return s;
};
describe('sponsors', () => {
  it('mostly say no to a team nobody has heard of', () => {
    for (let i = 0; i < 10; i++) {
      const g = start(`o${i}`);
      g.cars.push(makeCar(g, CAR_BY_ID.jetta, 80));
      g.activeCar = g.cars[0].id;
      g.rep = 15;
      for (const s of g.sponsors) expect(pitchOdds(g, s).p).toBeLessThan(0.12);
      g.rep = 70;
      for (const s of g.sponsors) {
        s.warmth = 70;
        expect(pitchOdds(g, s).p).toBeGreaterThan(0.2);
      }
    }
  });
  it('do not share a car with a competitor, and run out of room', () => {
    const g = start('room'),
      a = kind(g, 'tires', 'results');
    signDeal(g, a);
    const b = kind(g, 'tires', 'results', [a]);
    expect(closed(g, b)).toMatch(/both sell tires/);
    expect(() => pitch(g, b.id)).toThrow(/tires/);
    b.kind = 'cash';
    expect(closed(g, b)).toBeUndefined();
    signDeal(g, b);
    const c = kind(g, 'cash', 'community', [a, b]);
    expect(closed(g, c)).toBeUndefined();
    signDeal(g, c);
    const d = kind(g, 'cash', 'community', [a, b, c]);
    expect(closed(g, d)).toMatch(/no room/);
    const n = g.mail.length;
    resolvePitch(g, d.id);
    expect(d.deal).toBeNull();
    expect(g.mail.length).toBe(n + 1);
    expect(new Set([a, b, c].map((s) => spotOf(g, s))).size).toBe(3);
  });
  it('can be moved around the car without losing anyone', () => {
    const g = start('move'),
      a = kind(g, 'cash', 'community');
    signDeal(g, a);
    const b = kind(g, 'parts', 'exposure', [a]);
    signDeal(g, b);
    expect(spotOf(g, b)).toBe('high');
    const was = spotOf(g, a)!;
    moveName(g, a.id, 'high');
    expect(spotOf(g, a)).toBe('high');
    expect(spotOf(g, b)).toBe(was);
    moveName(g, a.id, 'sill');
    expect(Object.keys(placed(g))).toHaveLength(2);
    expect(spotOf(g, a)).toBe('sill');
    expect(spotOf(g, b)).toBe(was);
  });
  it('find a place for names signed before places existed', () => {
    const g = start('old');
    for (const s of g.sponsors.slice(0, 3)) {
      signDeal(g, s);
      delete s.deal!.spot;
    }
    expect(Object.keys(placed(g))).toHaveLength(3);
  });
  it('pay less for a worse place when they asked for the top', () => {
    const value = (spot: 'high' | 'sill') => {
      const g = start('low'),
        s = kind(g, 'cash', 'exposure');
      g.rep = 40;
      signDeal(g, s);
      moveName(g, s.id, spot);
      Object.assign(s.deal!, { events: 9, shows: 9, posts: 9, until: g.day });
      checkDeals(g);
      return s.deal!;
    };
    expect(value('sill').value).toBeLessThan(value('high').value);
    expect(value('sill').spot).toBe('sill');
  });
  it('pay out on a podium if results are what they wanted, and the books agree', () => {
    const g = start('pod'),
      a = kind(g, 'parts', 'results');
    signDeal(g, a);
    const b = kind(g, 'cash', 'community', [a]);
    signDeal(g, b);
    const cash = g.cash;
    payPodium(g, 'Somewhere');
    expect(podiumPay(a)).toBeGreaterThan(50);
    expect(podiumPay(b)).toBe(0);
    expect(g.cash - cash).toBe(podiumPay(a));
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
  });
  it('sometimes leave when you are caught cheating', () => {
    let left = 0,
      all = 0;
    for (let i = 0; i < 40; i++) {
      const g = start(`c${i}`);
      g.strikes = 1;
      for (const s of g.sponsors.slice(0, 3)) signDeal(g, s);
      const rng = g.rng;
      scandal(g);
      expect(g.rng).toBe(rng);
      all += 3;
      left += 3 - deals(g).length;
    }
    expect(left / all).toBeGreaterThan(0.3);
    expect(left / all).toBeLessThan(0.7);
  });
});
