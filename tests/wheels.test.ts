import { describe, expect, it } from 'vitest';
import { PLACES } from '../src/data/workshop';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { buyCar, buyTires } from '../src/sim/vehicles';
import {
  bend,
  buyWheels,
  cornerWear,
  rims,
  STRAIGHTEN,
  straighten,
  swapEnds,
  uneven,
  wantsSwap,
  WHEEL,
  wheelRoom,
} from '../src/sim/wheels';
import { rent, where } from '../src/sim/workshop';

const at = (seed: string, n = 12) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  const c = g.cars[0];
  c.readyDay = 0;
  c.hold = false;
  c.faults = [];
  buyTires(g, 'new', n);
  const e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'entered';
  return { g, c, e };
};

describe('wheels', () => {
  it('cost money, bend, and sometimes come back', () => {
    const { g } = at('buy'),
      cash = g.cash;
    buyWheels(g, 4);
    expect(rims(g)).toEqual({ ok: 12, bent: 0 });
    expect(cash - g.cash).toBe(4 * WHEEL);
    expect(() => straighten(g)).toThrow();
    g.rims = { ok: 4, bent: 40 };
    const was = g.cash;
    for (let i = 0; i < 40; i++) straighten(g);
    expect(was - g.cash).toBe(40 * STRAIGHTEN);
    expect(rims(g).bent).toBe(0);
    expect(rims(g).ok).toBeGreaterThan(24);
    expect(rims(g).ok).toBeLessThan(44);
    expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
    delete g.rims;
    expect(rims(g).ok).toBe(12);
  });
  it('limit what you can bring', () => {
    const { g, e } = at('room');
    g.rims = { ok: 5, bent: 3 };
    g.day = e.depart;
    expect(wheelRoom(g, e)).toBe(5);
    R.beginRally(g, e);
    const r = g.rally!;
    expect(r.taken).toHaveLength(5);
    const out = g.tires.find((t) => !r.taken.includes(t.id))!;
    expect(() => R.toggleTire(g, out.id)).toThrow(/wheels/);
    R.toggleTire(g, r.taken[0]);
    R.toggleTire(g, out.id);
    expect(r.taken).toHaveLength(5);
    const b = at('none');
    b.g.rims = { ok: 3, bent: 0 };
    b.g.day = b.e.depart;
    expect(R.startProblems(b.g, b.e)[0]).toContain('3 straight wheels');
  });
  it('are never lost twice, and a rental team has its own', () => {
    const { g, e } = at('bend');
    g.day = e.depart;
    R.beginRally(g, e);
    const r = g.rally!;
    g.rims = { ok: 2, bent: 0 };
    expect(bend(g, r, e, 4, 1)).toBe(2);
    expect(rims(g)).toEqual({ ok: 0, bent: 2 });
    g.rims = { ok: 8, bent: 0 };
    e.rental = {} as typeof e.rental;
    expect(bend(g, r, e, 4, 1)).toBe(0);
    expect(rims(g).ok).toBe(8);
  });
});
describe('tire rotation', () => {
  it('wears the driven end faster and evens out after a swap', () => {
    for (const m of ['jetta', 'wrx', 'e30'] as const) expect([0, 1, 2, 3].reduce((s, i) => s + cornerWear(m, i), 0)).toBeCloseTo(4);
    const { g, c, e } = at('rot', 8);
    g.day = e.depart;
    R.beginRally(g, e);
    const r = g.rally!;
    r.codriver.name ||= 'x';
    r.phase = 'loop';
    R.presetTires(g, 'best');
    R.startLoop(g);
    const four = [...r.mounted];
    for (let i = 0; i < 3 && (r.phase as string) === 'stage'; i++) R.runStage(g, 'preserve');
    if (r.mounted.every((id, i) => id === four[i])) expect(uneven(g, r)).toBeLessThan(0);
    r.mounted.forEach((id, i) => {
      g.tires.find((t) => t.id === id)!.tread = i < 2 ? 50 : 70;
    });
    expect(wantsSwap(g, r, c.model)).toBe(true);
    swapEnds(r);
    expect(uneven(g, r)).toBe(20);
    expect(wantsSwap(g, r, c.model)).toBe(false);
    expect(new Set(r.mounted).size).toBe(4);
  });
});
it('a bay at a rally shop has everything, for a price', () => {
  const { g } = at('bay');
  rent(g, 'pro');
  expect(where(g).id).toBe('pro');
  expect(PLACES.pro.tools).toHaveLength(5);
  expect(PLACES.pro.rent).toBeGreaterThan(PLACES.unit.rent);
  rent(g, null);
  expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
});
