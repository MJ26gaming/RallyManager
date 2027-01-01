import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import { migrate } from '../src/sim/migrate';
import * as P from '../src/sim/protest';
import * as R from '../src/sim/rally';
import { weekendClass } from '../src/sim/tech';
import { buyCar, buyTires } from '../src/sim/vehicles';
import { table, YOU } from '../src/sim/champ';
import type { Aggro, GameState, Rally } from '../src/sim/types';

/** At the finish of a regional, a few seconds from the next car. */
const done = (seed: string, level: 'regional' | 'national' = 'regional') => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  const c = g.cars[0];
  c.readyDay = 0;
  c.hold = false;
  c.faults = [];
  buyTires(g, 'new', 8);
  const e = addPlan(g, 'acre', 2027, level);
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  const r = g.rally!;
  r.codriver.name ||= 'Stand-in';
  for (const x of r.field) {
    x.total = 4000 + x.pace * 20;
    x.times = r.stages.map(() => 100);
  }
  r.total = 4100;
  r.results = r.stages.map((s) => ({ n: s.n, time: 4100 / r.stages.length, pos: 1, gap: 0, lines: ['x'], aggro: 'normal' as const }));
  r.next = r.stages.length;
  r.phase = 'finish';
  r.board = {};
  return { g, r, e, c };
};
const inClass = (g: GameState) => g.rally!.field.filter((x) => x.cls === weekendClass(g) && !x.out);
const books = (g: GameState) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);

describe('protesting another car', () => {
  it('pays off only when they are cheating, and only once a rally', () => {
    let won = 0,
      lost = 0;
    for (let i = 0; i < 400 && (!won || !lost); i++) {
      const { g, r } = done(`p${i}`),
        xs = inClass(g),
        x =
          xs.find((y) =>
            P.dirty(
              g,
              g.rivals.find((v) => v.id === y.id)!,
              2027,
            ),
          ) ?? xs[0],
        v = g.rivals.find((y) => y.id === x.id)!,
        bad = P.dirty(g, v, 2027),
        cash = g.cash,
        rep = (g.rep = 20);
      const ok = P.protest(g, x.id);
      books(g);
      expect(() => P.protest(g, xs[1].id)).toThrow();
      expect(v.grudge).toBe(1);
      if (ok) {
        won++;
        expect(bad).toBe(true);
        expect(g.cash).toBe(cash);
        expect(x.out && x.dq).toBe(true);
        expect(R.standings(g, x.cls).find((y) => y.id === x.id)!.time).toBeNull();
        expect(P.dirty(g, v, 2028)).toBe(false);
      } else {
        lost++;
        expect(g.cash).toBe(cash - 100);
        expect(g.rep).toBeLessThan(rep);
        expect(r.field.find((y) => y.id === x.id)!.out).toBe(false);
      }
    }
    expect(won).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });
  it('costs more at a national, and most rivals are legal', () => {
    const { g } = done('nat');
    expect(P.protestFee(g)).toBe(100);
    g.entries[0].level = 'national';
    expect(P.protestFee(g)).toBe(250);
    const n = g.rivals.filter((r) => P.dirty(g, r, 2027)).length;
    expect(n / g.rivals.length).toBeLessThan(0.1);
    expect(n).toBeGreaterThan(0);
  });
});
describe('a protest against you', () => {
  it('goes nowhere with a legal car, and ends the result of an illegal one', () => {
    const { g, r } = done('me'),
      v = inClass(g)[0];
    r.board = { against: { by: v.id, state: 'open' } };
    P.openHood(g);
    expect(r.board.against!.state).toBe('clean');
    expect(r.out).toBeNull();
    expect(P.lookedAt(g)).toBe(true);
    let out = 0;
    for (let i = 0; i < 40; i++) {
      const x = done(`bad${i}`);
      x.c.faults = [{ id: 'cams', known: true }];
      x.r.board = { against: { by: inClass(x.g)[0].id, state: 'open' } };
      const rep = R.buildReport(x.g);
      books(x.g);
      if (rep.result === 'dq') {
        out++;
        expect(x.g.strikes).toBe(1);
      }
    }
    expect(out).toBeGreaterThan(26);
  });
  it('can be dodged at a price', () => {
    const { g, r, c } = done('dodge');
    c.faults = [{ id: 'cams', known: true }];
    g.rep = 20;
    r.board = { against: { by: inClass(g)[0].id, state: 'open' } };
    P.slipAway(g);
    expect(g.strikes).toBeUndefined();
    expect(g.rep).toBe(16);
    expect(R.buildReport(g).result).toBe('dq');
  });
  it('is more likely with something to hide, or a grudge', () => {
    const count = (prep: (x: ReturnType<typeof done>) => void) => {
      let n = 0;
      for (let i = 0; i < 150; i++) {
        const x = done(`c${i}`);
        x.r.total = 3000;
        prep(x);
        delete x.r.board;
        P.openBoard(x.g);
        if (x.r.board!.against) n++;
      }
      return n;
    };
    const legal = count(() => {}),
      hot = count((x) => {
        x.c.faults = [
          { id: 'cams', known: true },
          { id: 'diff', known: true },
        ];
      }),
      sore = count((x) => {
        for (const v of x.g.rivals) v.grudge = 1;
      });
    expect(legal).toBeLessThan(10);
    expect(hot).toBeGreaterThan(legal + 8);
    expect(sore).toBeGreaterThan(legal + 8);
  });
});
describe('mistakes in the times', () => {
  it('can be fixed for free, or protested, and honesty works', () => {
    let fixed = 0,
      voided = 0;
    for (let i = 0; i < 60; i++) {
      const { g, r } = done(`t${i}`);
      r.results[0].time! += 30;
      r.total += 30;
      r.board = { error: { n: 1, secs: 30, state: 'open' } };
      expect(() => P.protestTime(g)).toThrow();
      P.inquire(g);
      if (r.board.error!.state === 'fixed') {
        fixed++;
        expect(r.total).toBe(4100);
      } else {
        voided++;
        P.protestTime(g);
        books(g);
      }
    }
    expect(fixed).toBeGreaterThan(35);
    expect(voided).toBeGreaterThan(2);
    const { g, r } = done('kind');
    g.rep = 10;
    r.total -= 20;
    r.results[0].time! -= 20;
    r.board = { error: { n: 1, secs: -20, state: 'open' } };
    P.inquire(g);
    expect(r.total).toBe(4100);
    expect(g.rep).toBe(11.5);
  });
});
describe('penalties from the 2027 rulebook', () => {
  it('has false starts that get dearer, and chicanes', () => {
    const { g, r } = done('jump');
    r.aggro = 'max';
    const got: number[] = [];
    for (let i = 0; i < 2000 && got.length < 4; i++) {
      const was = r.penalties;
      if (P.jumpStart(g, i)) got.push(r.penalties - was);
    }
    expect(got).toEqual([10, 60, 180, 180]);
    const hits = (a: Aggro) => {
      r.aggro = a;
      let n = 0;
      for (let i = 0; i < 1500; i++) {
        const was = r.penalties,
          t = P.chicane(g, i % 2 ? 'blocks' : 'virtual', i);
        if (t) {
          n++;
          expect([10, 15, 30, 45, 60]).toContain(r.penalties - was);
        }
      }
      return n;
    };
    expect(hits('max')).toBeGreaterThan(hits('preserve') * 3);
  });
  it('tows a dead car to service for ten minutes, or for nothing behind a friend', () => {
    let seen = 0,
      tow = 0;
    for (let i = 0; i < 260 && tow < 5; i++) {
      const { g } = done(`tow${i}`),
        r: Rally = g.rally!;
      r.next = 0;
      r.results = [];
      delete r.board;
      r.phase = 'loop';
      R.presetTires(g, 'best');
      R.startLoop(g);
      r.total = 0;
      const phase = () => r.phase as Rally['phase'];
      const last = r.stages.filter((s) => s.loop === 0).length;
      for (let n = 0; n < 40 && phase() === 'stage'; n++) {
        r.limp = { engine: 3, cooling: 3, brakes: 3 };
        R.runStage(g, 'preserve');
        if (r.snag && r.snag.kind !== 'transit') break;
      }
      if (r.snag?.kind !== 'transit') continue;
      seen++;
      expect(r.next).toBe(last);
      expect(R.snagChoices(g).map((x) => x.id)).toEqual(['fix', 'beg', 'tow', 'retire']);
      const was = r.penalties;
      R.resolveSnag(g, 'tow');
      tow++;
      expect(r.penalties - was).toBeGreaterThanOrEqual(600);
      expect(r.phase).toBe('service');
      expect(r.out).toBeNull();
    }
    expect(seen).toBeGreaterThan(2);
  });
});
describe('RC2', () => {
  it('is its own class, in old saves too', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'rc2' }),
      them = g.rivals.filter((r) => r.car === 'Rally2 car');
    expect(them.length).toBeGreaterThan(0);
    expect(them.every((r) => r.cls === 'RC2')).toBe(true);
    const x = them[0];
    for (const r of them) r.cls = 'O4WD';
    g.limited = true;
    g.rounds = [
      {
        event: 'acre',
        season: 2027,
        level: 'national',
        rows: [
          [x.id, 'O4WD', 0],
          [YOU, 'O4WD', 0],
        ],
      },
    ];
    migrate(g);
    expect(x.cls).toBe('RC2');
    expect(g.rounds[0].rows[0][1]).toBe('RC2');
    expect(table(g, 'ara-nat', 'O4WD', 2027)[0].you).toBe(true);
    expect(table(g, 'ara-nat', 'RC2', 2027)[0].id).toBe(x.id);
  });
});
