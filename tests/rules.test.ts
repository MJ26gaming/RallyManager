import type { FaultId } from '../src/data/faults';
import { eventIn } from '../src/sim/editions';
import {
  certified,
  certify,
  finishFix,
  fixAtRally,
  moveUp,
  nightHours,
  orderFix,
  plead,
  pleadable,
  scrutineer,
  teardown,
  weekendClass,
} from '../src/sim/tech';
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { fieldCar } from '../src/data/entries';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, restricted } from '../src/sim/plan';
import { buyCar, buyTires, makeCar } from '../src/sim/vehicles';
import { CAR_BY_ID } from '../src/data/cars';
import * as R from '../src/sim/rally';
import { startWeekend } from '../src/sim/tick';
import type { Entry, GameState } from '../src/sim/types';
import { YOU } from '../src/sim/champ';
import { migrate } from '../src/sim/migrate';

describe('technical inspection', () => {
  const owner = (ids: FaultId[], known = false, model = 'jetta') => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'tech', savings: 90000 });
    buyCar(g, g.market.find((l) => l.car.model === model)!.id);
    const c = g.cars[0];
    c.readyDay = 0;
    c.cert = undefined;
    c.faults = ids.map((id) => ({ id, known }));
    return { g, c };
  };
  const atTech = (ids: FaultId[], event = 'acre', known = false) => {
    const o = owner(ids, known),
      e = addPlan(o.g, event, 2027, 'regional');
    o.g.rally = { entry: e.id, crew: [], log: [], mustFix: [...ids], results: [] } as unknown as GameState['rally'];
    return { ...o, e, r: o.g.rally! };
  };
  it('certifies a sound car and sends a bad one home with a list', () => {
    const { g, c } = owner([]);
    certify(g, c.id);
    expect(certified(c, 2027)).toBe(true);
    expect(() => certify(g, c.id)).toThrow();
    const b = owner(['belts', 'ext', 'flaps']);
    const cash = b.g.cash;
    b.c.faults!.forEach((f) => {
      f.known = true;
    });
    certify(b.g, b.c.id);
    expect(certified(b.c, 2027)).toBe(false);
    expect(cash - b.g.cash).toBe(140);
    for (const id of ['belts', 'ext', 'flaps'] as const) {
      orderFix(b.g, b.c.id, id);
      expect(() => orderFix(b.g, b.c.id, id)).toThrow();
      finishFix(b.g, b.c, `fix:${id}`);
    }
    const c2 = b.g.cash;
    certify(b.g, b.c.id);
    expect(b.g.cash).toBe(c2);
    expect(certified(b.c, 2027)).toBe(true);
  });
  it('looks harder at bigger events, and at cars with no signature', () => {
    const count = (event: string, level: 'regional' | 'national', cert?: number) => {
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const { g, c } = owner(['seat', 'firewall', 'fuel', 'cage']);
        g.rng += i * 7919;
        c.cert = cert;
        const x = scrutineer(g, { event, level, start: 100 } as Entry, c);
        n += x.must.length;
      }
      return n;
    };
    const small = EVENTS.find((e) => e.series === 'NRS')!.id;
    expect(count('acre', 'national')).toBeGreaterThan(count('acre', 'regional'));
    expect(count('acre', 'regional')).toBeGreaterThan(count(small, 'regional') * 1.5);
    expect(count('acre', 'regional')).toBeGreaterThan(count('acre', 'regional', 2027) * 1.3);
  }, 20000);
  it('lets you fix, promise, or move up a class', () => {
    const a = atTech(['belts', 'cage']);
    expect(() => R.passTech(a.g)).toThrow();
    expect(() => fixAtRally(a.g, 'cage')).toThrow(/service park/);
    fixAtRally(a.g, 'belts');
    expect(a.r.mustFix).toEqual(['cage']);
    expect(nightHours(a.r)).toBe(4);
    let yes = 0;
    for (let i = 0; i < 40; i++) {
      const b = atTech(['cage']);
      b.g.rng += i * 991;
      if (plead(b.g)) {
        yes++;
        expect(b.c.faults![0].due).toBe(true);
        expect(scrutineer(b.g, b.e, b.c).must).toEqual(['cage']);
      } else expect(() => plead(b.g)).toThrow();
    }
    expect(yes).toBeGreaterThan(3);
    expect(yes).toBeLessThan(37);
    const m = atTech(['cams']);
    expect(pleadable(m.g)).toEqual([]);
    moveUp(m.g);
    expect(m.r.mustFix).toEqual([]);
    expect(weekendClass(m.g)).toBe('O2WD');
    expect(teardown(m.g, m.e, m.c, 1)).toBeNull();
  });
  it('catches cheats more often, and punishes them harder, at the top', () => {
    const run = (event: string, level: 'regional' | 'national', known = true, before = 0) => {
      let n = 0,
        rep = 0,
        out = 0,
        paid = 0;
      for (let i = 0; i < 400; i++) {
        const o = atTech(['cams'], event, known);
        o.e.level = level;
        o.e.fee = 1000;
        o.g.strikes = before;
        o.g.rep = 50;
        o.g.rng += i * 7919;
        const cash = o.g.cash;
        if (teardown(o.g, o.e, o.c, 2)) {
          n++;
          rep = 50 - o.g.rep;
          out = o.g.suspended ?? 0;
          paid = cash - o.g.cash;
        }
      }
      return { n, rep, out, paid };
    };
    const small = run(EVENTS.find((e) => e.series === 'NRS')!.id, 'regional'),
      nat = run('acre', 'national'),
      luck = run('acre', 'national', false);
    expect(small.n).toBeLessThan(50);
    expect(nat.n).toBeGreaterThan(small.n * 4);
    expect(nat.rep).toBeGreaterThan(small.rep * 2);
    expect(luck.rep).toBeLessThan(nat.rep);
    expect(nat.paid).toBe(1000);
    expect(luck.paid).toBe(0);
    // First time: excluded. Second: out for the season. Third: two more years.
    expect(nat.out).toBe(0);
    expect(run('acre', 'national', true, 1).out).toBe(364);
    expect(run('acre', 'national', true, 2).out).toBe(365 + 366 + 364);
  }, 20000);
});

describe('2027 rules', () => {
  const own = (model: string, o = {}) => {
    const g = newGame({ ...DEFAULT_SETUP, seed: `r27${model}`, savings: 120000, ...o }),
      c = makeCar(g, CAR_BY_ID[model], 85);
    c.readyDay = 0;
    c.cert = 2027;
    c.faults = [];
    g.passport = 0;
    g.cars.push(c);
    g.activeCar = c.id;
    buyTires(g, 'new', 8);
    return { g, c };
  };
  const at = (model: string, event = 'acre', o = {}) => {
    const x = own(model, o),
      e = addPlan(x.g, event, 2027, 'regional');
    e.status = 'entered';
    x.g.day = e.depart;
    startWeekend(x.g, e);
    R.presetTires(x.g, 'best');
    return { ...x, e };
  };
  it('fits the small restrictor to a novice in a turbo car, at USRA events only', () => {
    const slow = (x: ReturnType<typeof at>) =>
      R.paceFactors(x.g, x.g.rally!.stages[0], 'normal').find((f) => f.label === 'Novice restrictor')!.v;
    expect(slow(at('wrx'))).toBeGreaterThan(0);
    expect(slow(at('jetta'))).toBe(0);
    expect(slow(at('rally4'))).toBe(0);
    expect(slow(at('wrx', 'acre', { driving: 'experienced' }))).toBe(0);
    expect(slow(at('wrx', EVENTS.find((e) => e.series === 'NRS' && e.surface.gravel > 0.5)!.id))).toBe(0);
    const { g } = own('wrx');
    expect(restricted(g)).toBe(true);
    g.reports = Array.from({ length: 4 }, () => ({ result: 'finished', milesTotal: 60 })) as typeof g.reports;
    expect(restricted(g)).toBe(false);
    g.reports[0].milesTotal = 29;
    expect(restricted(g)).toBe(true);
    delete g.prior;
    expect(restricted(g)).toBe(false);
  });
  it('bans cages without windshield braces from 2028', () => {
    const { g, c } = own('jetta');
    c.cert = undefined;
    c.labels = { belts: 2040, ext: 9999 };
    c.faults = [{ id: 'brace', known: true }];
    for (let i = 0; i < 30; i++) {
      g.rng += 7919;
      expect(scrutineer(g, { event: 'acre', level: 'regional', start: 364 } as Entry, c).must).toEqual([]);
    }
    expect(certify(g, c.id)).toBe(true);
    g.day = 370;
    expect(certify(g, c.id)).toBe(false);
    let n = 0;
    for (let i = 0; i < 60; i++) {
      g.rng += 7919;
      if (scrutineer(g, { event: 'acre', level: 'regional', start: 400 } as Entry, c).must.length) n++;
    }
    expect(n).toBeGreaterThan(30);
  });
  it('never runs a stage over 15 miles', () => {
    for (const ev of EVENTS)
      for (let i = 0; i < 4; i++) {
        const { g } = at('jetta', ev.id, { seed: `len${i}` }),
          st = g.rally!.stages;
        expect(Math.max(...st.map((s) => s.miles))).toBeLessThanOrEqual(15);
        expect(Math.abs(st.reduce((a, s) => a + s.miles, 0) - eventIn(g, ev.id, 2027).regional.miles)).toBeLessThan(1.1);
      }
  });
  it('gives waiting cars the slowest time when a stage is stopped', () => {
    let given = 0,
      off = 0;
    for (let i = 0; i < 500 && (!given || !off); i++) {
      const { g } = at('jetta');
      g.rng += i * 7919;
      const r = g.rally!;
      r.phase = 'stage';
      R.runStage(g, 'normal');
      const x = r.results[0];
      if (x.note === 'cancelled') {
        off++;
        expect(r.total).toBe(0);
      }
      if (x.note === 'given') {
        given++;
        expect(r.total).toBe(x.time);
        const ts = r.field.filter((f) => !f.out).map((f) => f.times[0]!);
        expect(ts.filter((t) => t === x.time).length).toBeGreaterThan(0);
        expect(ts.filter((t) => t < x.time!).length).toBeGreaterThan(0);
        r.field.forEach((f) => expect(f.total).toBe(f.times[0] ?? 0));
      }
    }
    expect(given).toBeGreaterThan(0);
  });
  it('moves old turbo cars into Limited 4WD once, and leaves the rest alone', () => {
    const { g } = own('wrx');
    delete g.limited;
    const old = ['WRX', 'STI', 'Evo IX', 'Rally2 car', 'GR Corolla'];
    g.rivals.slice(0, 50).forEach((r, i) => {
      r.cls = 'O4WD';
      r.car = old[i % 5];
    });
    const jetta = g.rivals.find((r) => r.cls === 'L2WD')!;
    g.reports = [
      { event: 'acre', season: 2027, level: 'regional', cls: 'O4WD', carName: '2004 Subaru Impreza WRX', result: 'finished' },
    ] as typeof g.reports;
    g.rounds = [
      {
        event: 'acre',
        season: 2027,
        level: 'regional',
        rows: [
          [YOU, 'O4WD', 0],
          [g.rivals[0].id, 'O4WD', 0],
          [g.rivals[3].id, 'O4WD', 0],
          [jetta.id, 'L2WD', 0],
        ],
      },
    ];
    const n = g.rivals.length;
    expect(migrate(g)).toBe(g);
    expect(g.rivals).toHaveLength(n);
    expect(g.rounds[0].rows.map((r) => r[1])).toEqual(['L4WD', 'L4WD', 'RC2', 'L2WD']);
    expect(g.reports[0].cls).toBe('L4WD');
    for (const r of g.rivals) {
      expect(fieldCar(r.car), r.car).toBeTruthy();
      if (r.car === 'STI') expect(r.cls).toBe('L4WD');
    }
    const snap = JSON.stringify(g);
    migrate(g);
    expect(JSON.stringify(g)).toBe(snap);
  });
});
