import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as P from '../src/sim/protest';
import * as R from '../src/sim/rally';
import { eventsIn } from '../src/sim/editions';
import { favorite, fieldFor, rivalWinter, taste, wants } from '../src/sim/rivals';
import { brakeRisk, doBrakes, kit, trailerMiles } from '../src/sim/trailer';
import { buyCar, buyTires } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';

const done = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  const c = g.cars[0];
  c.readyDay = 0;
  c.hold = false;
  c.faults = [];
  buyTires(g, 'new', 8);
  const e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  const r = g.rally!;
  r.total = 4100;
  r.next = r.stages.length;
  r.phase = 'finish';
  r.board = {};
  return { g, r };
};
const books = (g: GameState) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
describe('appealing a penalty', () => {
  it('takes the time off and returns the fee, or does neither, once', () => {
    let won = 0,
      lost = 0,
      seen = { good: [0, 0], bad: [0, 0] };
    for (let i = 0; i < 90; i++) {
      const { g, r } = done(`a${i}`),
        cash = g.cash,
        p = r.penalties;
      r.penalties += 30;
      P.called(g, 'bales', 'SS3', 30);
      const film = P.footage(g, 0),
        ok = P.appeal(g, 0);
      books(g);
      expect(P.canAppeal(g)).toBe(false);
      expect(() => P.appeal(g, 0)).toThrow();
      const row = film.good ? seen.good : seen.bad;
      row[0]++;
      if (ok) row[1]++;
      if (ok) {
        won++;
        expect(r.penalties).toBe(p);
        expect(g.cash).toBe(cash);
      } else {
        lost++;
        expect(r.penalties).toBe(p + 30);
        expect(g.cash).toBe(cash - 100);
      }
    }
    expect(won).toBeGreaterThan(8);
    expect(lost).toBeGreaterThan(won);
    expect(seen.good[1] / seen.good[0]).toBeGreaterThan(0.5);
    expect(seen.bad[1] / seen.bad[0]).toBeLessThan(0.25);
  });
  it('needs a penalty, a finish and somebody to ask', () => {
    const { g, r } = done('none');
    expect(P.canAppeal(g)).toBe(false);
    P.called(g, 'speed', 'service 1', 120);
    expect(P.canAppeal(g)).toBe(true);
    r.phase = 'service';
    expect(P.canAppeal(g)).toBe(false);
  });
});
describe('trailer brakes', () => {
  it('wear with miles, matter when they are gone, and can be done at home', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'brk', savings: 20000 });
    g.rig = true;
    expect(brakeRisk(g)).toBe(1);
    trailerMiles(g, 12000);
    expect(kit(g)!.brk).toBeLessThan(40);
    expect(brakeRisk(g)).toBeGreaterThan(1.3);
    const cash = g.cash;
    doBrakes(g);
    expect(g.cash).toBeLessThan(cash);
    expect(brakeRisk(g)).toBe(1);
    expect(() => doBrakes(g)).toThrow();
    books(g);
  });
});
describe('where rivals go', () => {
  it('follows what they like, and a favorite near home', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'go' }),
      evs = eventsIn(g, 2027),
      snow = evs.find((e) => e.surface.snow > 0.9)!,
      fan = g.rivals.find((r) => taste(r) === 'snow')!,
      not = g.rivals.find((r) => taste(r) === 'tarmac')!;
    expect(wants(g, fan, snow, 2027, null)).toBeGreaterThan(wants(g, not, snow, 2027, null) * 1.5);
    const f = g.rivals.filter((r) => favorite(g, r, 2027));
    expect(f.length).toBeGreaterThan(50);
    let went = 0;
    for (const r of f) {
      const ev = evs.find((e) => e.id === favorite(g, r, 2027))!;
      if (fieldFor(g, { rng: 5 }, ev, 'regional', 2027).includes(r)) went++;
    }
    expect(went / f.length).toBeGreaterThan(0.45);
  });
  it('gets some of them sponsors, who eventually leave', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'bk' });
    rivalWinter(g, 2028);
    const b = g.rivals.filter((r) => r.backer);
    expect(b.length).toBeGreaterThan(1);
    expect(b.length).toBeLessThan(45);
    expect(b.every((r) => r.tale?.some((t) => t.t.includes(r.backer!.name)))).toBe(true);
    const r = b[0],
      until = r.backer!.until;
    for (let y = 2029; y <= until + 1; y++) {
      r.away = 0;
      rivalWinter(g, y);
    }
    expect(r.backer?.until === until).toBe(false);
  });
});
