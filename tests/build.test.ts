import { describe, expect, it } from 'vitest';
import { DONOR, STEPS, SWAPS, swapFor, UPS } from '../src/data/builds';
import { SCENARIOS } from '../src/data/scenarios';
import { CAR_BY_ID, CARS } from '../src/data/cars';
import {
  finishBuild,
  fitUpgrade,
  nameCar,
  orderSwap,
  PAINT,
  paintCar,
  spirit,
  startStep,
  swapClass,
  toFinish,
  upsFor,
} from '../src/sim/build';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { settingPace, startProblems } from '../src/sim/rally';
import { certified, certify, faultsOf, illegal } from '../src/sim/tech';
import { tick } from '../src/sim/tick';
import { buyCar, carValue, makeCar, model, newListing, readiness, refreshFinds, reshell } from '../src/sim/vehicles';
import { career } from './bot';
import type { Entry, GameState } from '../src/sim/types';

const fresh = (seed = 'b', o = {}) => newGame({ ...DEFAULT_SETUP, seed, savings: 60000, ...o });
const street = (id: string, seed = 'b') => {
  const g = fresh(seed),
    c = makeCar(g, CAR_BY_ID[id], 60);
  c.readyDay = 0;
  c.project = STEPS.map((s) => s.id);
  g.cars.push(c);
  g.activeCar = c.id;
  return { g, c };
};
const done = (id: string, seed = 'b') => {
  const x = street(id, seed);
  delete x.c.project;
  x.c.faults = [];
  return x;
};
const live = (g: GameState, until: () => boolean, max = 400) => {
  for (let i = 0; i < max && !until(); i++) {
    tick(g);
    g.decisions = [];
  }
};

describe('building a car', () => {
  it('always has street cars on offer, mostly odd ones, each cheaper than a finished car', () => {
    for (let i = 0; i < 20; i++) {
      const g = fresh(`f${i}`),
        all = g.finds!,
        f = all.filter((l) => l.car.project?.length === STEPS.length);
      expect(all).toHaveLength(8);
      expect(all.filter((l) => l.car.totalled)).toHaveLength(1);
      expect(f).toHaveLength(6);
      expect(f.filter((l) => CAR_BY_ID[l.car.model].odd).length).toBeGreaterThanOrEqual(4);
      expect(new Set(f.map((l) => l.car.model)).size).toBe(6);
      for (const l of f) expect(l.price).toBeLessThan(CAR_BY_ID[l.car.model].price * 0.7);
    }
    const old = fresh();
    delete old.finds;
    refreshFinds(old);
    expect(old.finds).toHaveLength(8);
  });
  it('goes in order, and will not start a rally until it is done', () => {
    const { g, c } = street('crownvic');
    expect(readiness(c)).toBe(0);
    expect(() => certify(g, c.id)).toThrow(/street car/);
    expect(() => startStep(g, c.id, 'cage', 'shop')).toThrow(/Strip/);
    startStep(g, c.id, 'strip', 'home');
    expect(() => startStep(g, c.id, 'strip', 'home')).toThrow();
    finishBuild(g, c, 'step:strip:home');
    expect(() => startStep(g, c.id, 'safety', 'new')).toThrow(/cage/);
    expect(
      startProblems(g, {
        event: 'acre',
        car: c.id,
        crew: [],
        start: 300,
        depart: 298,
        back: 303,
        level: 'regional',
      } as unknown as Entry).join(),
    ).toMatch(/still a street car/);
  });
  it('can be finished by living through the days, and comes out with a logbook', () => {
    const g = fresh('whole'),
      ad = g.finds!.find((l) => l.car.project?.length === STEPS.length)!;
    buyCar(g, ad.id);
    const c = g.cars[0];
    expect(g.finds!.some((l) => l.id === ad.id)).toBe(false);
    expect(g.tires).toHaveLength(0);
    live(g, () => c.readyDay <= g.day);
    const from = g.day,
      before = toFinish(g, c);
    for (const s of STEPS) {
      startStep(g, c.id, s.id, s.ways[s.ways.length - 1].id);
      live(g, () => !c.project?.includes(s.id));
    }
    expect(c.project).toBeUndefined();
    expect(c.built).toBe(true);
    expect(g.day - from).toBeGreaterThan(35);
    expect(g.day - from).toBeLessThan(150);
    expect(c.cert === undefined ? faultsOf(c).some((f) => f.known) : true).toBe(true);
    const spent = -g.ledger.filter((t) => t.cat === 'Build').reduce((s, t) => s + t.amt, 0);
    expect(spent).toBeGreaterThan(before.low - 200);
    expect(spent).toBeLessThanOrEqual(before.high * 1.2);
  });
  it('carries a whole career, from a street car to a finished rally', () => {
    const gs = Array.from({ length: 8 }, (_, i) => career({ seed: `own${i}` }, { build: i % 2 ? 'neon' : 'crownvic' }, 2)),
      done = gs.filter((g) => g.milestones.homebuilt !== undefined);
    expect(done.length).toBeGreaterThanOrEqual(5);
    for (const g of done) expect(g.cars.length ? g.cars[0].built : true).toBe(true);
  });
  it('makes a home-welded cage riskier than a bought one', () => {
    const bad = (way: string) => {
      let n = 0;
      for (let i = 0; i < 200; i++) {
        const { g, c } = street('neon');
        g.rng += i * 7919;
        c.project = ['cage'];
        c.faults = [];
        finishBuild(g, c, `step:cage:${way}`);
        if (!certified(c, 2027)) n++;
      }
      return n;
    };
    expect(bad('shop')).toBe(0);
    expect(bad('home')).toBeGreaterThan(10);
    expect(bad('home')).toBeLessThan(100);
  });
  it('does not pay to build cars and flip them', () => {
    for (const id of Object.keys(DONOR)) {
      const { g, c } = street(id);
      const t = toFinish(g, c),
        paid = DONOR[id].price;
      delete c.project;
      c.built = true;
      for (const k of Object.keys(c.comps) as (keyof typeof c.comps)[]) c.comps[k].cond = 72;
      c.twist = 0;
      const gain = carValue(c) * 0.96 - paid - 150 - t.low;
      expect(gain / t.hours, id).toBeLessThan(25);
    }
  });
});

describe('other ways to get a car', () => {
  it('sells projects with something wrong more often than street cars', () => {
    let n = 0;
    for (let i = 0; i < 60; i++) {
      const l = fresh(`u${i}`).finds!.find((x) => x.car.project && x.car.project.length < STEPS.length)!;
      expect(l.car.project!.length).toBeGreaterThan(0);
      expect(l.car.project).not.toContain('cage');
      if (l.car.faults!.length) n++;
    }
    expect(n).toBeGreaterThan(25);
  });
  it('turns a wreck back into a car, without making money on it', () => {
    for (let i = 0; i < 40; i++) {
      const g = fresh(`w${i}`),
        l = g.finds!.find((x) => x.car.totalled)!,
        t = toFinish(g, l.car);
      const c = structuredClone(l.car);
      c.totalled = false;
      c.hold = false;
      c.twist = 0;
      c.comps.chassis.cond = 90;
      expect((carValue(c) * 0.96 - l.price - l.haul - t.low) / t.hours, CAR_BY_ID[c.model].id).toBeLessThan(60);
    }
    const g = fresh('wr'),
      l = g.finds!.find((x) => x.car.totalled)!;
    buyCar(g, l.id);
    const c = g.cars[0];
    live(g, () => c.readyDay <= g.day);
    g.cash += 30000;
    reshell(g, c.id);
    live(g, () => !c.totalled);
    expect(c.totalled).toBe(false);
    expect(c.hold).toBe(false);
    expect(certified(c, 2027)).toBe(true);
  });
  it('takes a name and a coat of paint', () => {
    const { g, c } = done('metro'),
      cash = g.cash;
    nameCar(g, c.id, '  Gerald  ');
    expect(c.nick).toBe('Gerald');
    paintCar(g, c.id, PAINT[6][0]);
    expect(c.paint).toBe(PAINT[6][0]);
    expect(cash - g.cash).toBe(110);
    expect(() => paintCar(g, c.id, PAINT[6][0])).toThrow();
    expect(() => paintCar(g, c.id, 'red')).toThrow();
  });
});
describe('setup', () => {
  it('has no setting that is best everywhere', () => {
    const p = settingPace;
    expect(p('std', 'gravel', 'dry', 5)).toBe(0);
    expect(p('stiff', 'tarmac', 'dry', 3)).toBeLessThan(0);
    expect(p('soft', 'tarmac', 'dry', 3)).toBeGreaterThan(0);
    expect(p('stiff', 'gravel', 'dry', 3)).toBeLessThan(0);
    expect(p('stiff', 'gravel', 'dry', 8)).toBeGreaterThan(0);
    expect(p('soft', 'gravel', 'dry', 8)).toBeLessThan(0);
    expect(p('soft', 'snow', 'snow', 4)).toBeLessThan(0);
    for (const s of ['soft', 'stiff'] as const)
      for (const r of [3, 4, 5, 6, 7, 8])
        for (const [k, w] of [
          ['gravel', 'dry'],
          ['gravel', 'wet'],
          ['tarmac', 'dry'],
          ['snow', 'snow'],
        ] as const)
          expect(Math.abs(p(s, k, w, r))).toBeLessThan(1.7);
  });
});
describe('starting careers', () => {
  it('gives every handcrafted start the pay of its own job', () => {
    for (const s of SCENARIOS)
      if (s.setup.job !== 'engineer')
        for (const k of ['salary', 'takeHome', 'living', 'pto', 'flex'] as const) expect(s.setup[k], `${s.id} ${k}`).toBeDefined();
  });
});
describe('upgrades and swaps', () => {
  it('covers every car, with sane numbers', () => {
    for (const s of SWAPS)
      for (const id of s.cars) {
        const { c } = done(id);
        c.swap = s.id;
        c.kit = upsFor(c).map((u) => u.id);
        const m = model(c);
        for (const v of Object.values(m.pace)) expect(v, `${id} ${s.id}`).toBeGreaterThan(3.5);
        expect(m.frail).toBeLessThan(1.4);
        expect(m.short).not.toBe('');
        expect(swapFor(id)).toBe(s);
      }
    for (const c of CARS.filter((x) => x.odd)) expect(DONOR[c.id], c.id).toBeDefined();
    expect(upsFor(done('wrx').c).some((u) => u.id === 'lsd' || u.id === 'cams')).toBe(false);
    expect(UPS.length).toBeGreaterThan(5);
  });
  it('never changes the catalogue car, so two of a kind stay different', () => {
    const before = JSON.stringify(CARS),
      a = done('volvo').c,
      b = done('volvo').c;
    a.swap = 'v8';
    a.kit = ['lsd', 'rad'];
    expect(model(a).pace.gravel).toBeLessThan(model(b).pace.gravel - 3);
    expect(model(a).cls).toBe('O2WD');
    expect(model(b)).toBe(CAR_BY_ID.volvo);
    expect(JSON.stringify(CARS)).toBe(before);
  });
  it('fits legal parts through the work list', () => {
    const { g, c } = done('jetta'),
      cash = g.cash;
    fitUpgrade(g, c.id, 'lsd');
    expect(g.cash).toBeLessThan(cash - 500);
    expect(() => fitUpgrade(g, c.id, 'lsd')).toThrow();
    live(g, () => !!c.kit?.length);
    expect(c.kit).toEqual(['lsd']);
    expect(model(c).cls).toBe('L2WD');
    expect(illegal(c)).toEqual([]);
    expect(() => fitUpgrade(g, c.id, 'lsd')).toThrow(/already/);
    expect(() => fitUpgrade(done('impreza').g, 'nope', 'rad')).toThrow();
  });
  it('moves a swapped car to the open class, except when the engine belongs to the model', () => {
    for (const [id, cls] of [
      ['jetta', 'O2WD'],
      ['metro', 'O2WD'],
      ['crownvic', 'O2WD'],
      ['focus', 'L2WD'],
      ['outback', 'NA4WD'],
      ['e36', 'O2WD'],
    ] as const) {
      const { g, c } = done(id);
      expect(swapClass(c)).toBe(cls);
      orderSwap(g, c.id, true);
      finishBuild(g, c, g.tasks.at(-1)!.ref!);
      expect(model(c).cls).toBe(cls);
      expect(() => orderSwap(g, c.id, true)).toThrow(/already/);
    }
    // Ported heads break Limited rules. In the open class nobody minds.
    const { c } = done('jetta');
    c.faults = [{ id: 'cams', known: true }];
    expect(illegal(c)).toHaveLength(1);
    c.swap = 'vr6';
    expect(illegal(c)).toHaveLength(0);
  });
  it('needs somewhere to weld for a swap at home', () => {
    const g = fresh('apt', { place: 'apartment' });
    g.place = { home: 'apartment', rent: null, tools: [] };
    g.people = [];
    const c = makeCar(g, CAR_BY_ID.volvo, 70);
    c.readyDay = 0;
    g.cars.push(c);
    expect(() => orderSwap(g, c.id, false)).toThrow(/weld/);
    orderSwap(g, c.id, true);
  });
  it('keeps a half-swapped car at home', () => {
    const { g, c } = done('volvo');
    orderSwap(g, c.id, true);
    const e = { event: 'acre', car: c.id, crew: [], start: 300, depart: 298, back: 303, level: 'regional' } as unknown as Entry;
    expect(startProblems(g, e).join()).not.toMatch(/half finished/);
    g.tasks[0].done = 1;
    expect(startProblems(g, e).join()).toMatch(/upgrade half finished/);
  });
  it('sometimes sells cars with parts already on them', () => {
    const g = fresh();
    let kit = 0,
      sw = 0;
    for (let i = 0; i < 300; i++) {
      const l = newListing(g, CAR_BY_ID.volvo);
      if (l.car.kit) kit++;
      if (l.car.swap) sw++;
    }
    expect(kit).toBeGreaterThan(60);
    expect(kit).toBeLessThan(220);
    expect(sw).toBeGreaterThan(3);
    expect(sw).toBeLessThan(40);
  });
  it('gives the crowd something to cheer', () => {
    const won = (id: string) => {
      let n = 0;
      for (let i = 0; i < 400; i++) {
        const { g, c } = done(id);
        g.rng += i * 7919;
        const r = g.rep;
        spirit(g, c, 'Test');
        if (g.rep > r) n++;
      }
      return n;
    };
    expect(won('civic')).toBe(0);
    expect(won('metro')).toBeGreaterThan(40);
    expect(won('metro')).toBeLessThan(110);
    const { g, c } = done('neon');
    c.built = true;
    spirit(g, c, 'Test');
    expect(g.milestones.homebuilt).toBe(g.day);
  });
});
