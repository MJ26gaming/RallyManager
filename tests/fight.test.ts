import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { addTires, makeCar } from '../src/sim/vehicles';
import type { GameState, Racer } from '../src/sim/types';
import { career } from './bot';

/** Three cars, ten-mile stages, and you in the middle unless told otherwise. */
function rally(mine: (number | null)[], up: number[], down: number[], stages = 6): GameState {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'fight', savings: 40000, rig: true });
  const c = makeCar(g, CAR_BY_ID.jetta, 80, 3, 3);
  g.cars = [c];
  g.activeCar = c.id;
  addTires(g, 8, 'gravel', 'new', 100, 0);
  const e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'active';
  e.car = c.id;
  R.beginRally(g, e);
  const r = g.rally!,
    cls = CAR_BY_ID.jetta.cls,
    who = g.rivals.slice(0, 2);
  who.forEach((v) => Object.assign(v, { met: 0, beat: 0 }));
  r.cls = cls;
  r.mounted = r.taken.slice(0, 4);
  r.stages = r.stages.slice(0, stages).map((s, i) => ({ ...s, n: i + 1, miles: 10, base: 600, loop: 0 }));
  const racer = (i: number, t: number[], pace: number): Racer => ({
    id: who[i].id,
    name: who[i].name,
    car: 'Golf',
    cls,
    total: t.reduce((a, b) => a + b, 0),
    out: false,
    pace,
    reliab: 90,
    skill: 50,
    times: t,
  });
  r.field = [racer(0, up, 1), racer(1, down, 40)];
  r.results = mine.map((t, i) => ({
    n: i + 1,
    time: t,
    pos: 2,
    gap: 1,
    lines: [],
    aggro: 'normal',
    place:
      [up, down].filter(
        (x) => x.slice(0, i + 1).reduce((a, b) => a + b, 0) < mine.slice(0, i + 1).reduce<number>((a, b) => a + (b ?? 0), 0),
      ).length + 1,
  }));
  r.total = mine.reduce<number>((a, b) => a + (b ?? 0), 0);
  r.next = mine.length;
  r.phase = 'stage';
  r.paper = 2;
  return g;
}

describe('the fight', () => {
  it('works out what catching somebody takes', () => {
    const g = rally([600, 600, 600], [590, 595, 595], [700, 700, 700]),
      s = R.stakes(g)!;
    expect(s).toMatchObject({ pos: 2, of: 3, miles: 30, stages: 3 });
    expect(s.up!.gap).toBeCloseTo(20);
    expect(s.up!.need).toBeCloseTo(20 / 30);
    expect(s.up!.trend).toBeCloseTo(-0.5);
    expect(s.down!.word).toMatch(/sandwich/);
  });
  it('says when you are already catching them, and a spin does not hide it', () => {
    const g = rally([590, 590, 690, 590], [600, 600, 600, 600], [800, 800, 800, 800], 20);
    const up = R.stakes(g)!.up!;
    expect(up.trend).toBeCloseTo(1);
    const h = rally([600, 590, 590, 590], [550, 600, 600, 600], [800, 800, 800, 800], 20);
    expect(R.stakes(h)!.up!.word).toMatch(/fast enough/);
  });
  it('warns when somebody is coming', () => {
    const g = rally([600, 620, 620], [500, 500, 500], [645, 600, 600]);
    expect(R.stakes(g)!.down!.word).toMatch(/catch you/);
  });
  it('has nothing to say before the first stage, after the last, or from a ditch', () => {
    expect(R.stakes(rally([], [], []))).toBeNull();
    expect(R.stakes(rally([600, 600], [590, 590], [700, 700], 2))).toBeNull();
    const g = rally([600], [590], [700]);
    g.rally!.out = { result: 'crashed', why: 'Crashed on SS2' };
    expect(R.stakes(g)).toBeNull();
  });
  it('puts seconds on each way of driving, in order', () => {
    const g = rally([600], [590], [700]),
      left = g.rally!.stages.slice(1),
      xs = (['preserve', 'conservative', 'normal', 'push', 'max'] as const).map((a) => R.saves(g, a, left));
    expect(xs[2]).toBe(0);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });
});
describe('the story afterwards', () => {
  const done = (mine: (number | null)[], up: number[], down: number[]) => {
    const g = rally(mine, up, down, mine.length);
    g.rally!.phase = 'finish';
    return g;
  };
  it('blames the stage that cost more than the gap', () => {
    const g = done([600, 620, 600], [600, 600, 610], [700, 700, 700]);
    g.rally!.results[1].lost = 21;
    expect(R.tale(g)[0]).toMatch(/beat you to P1 by 10\.0 seconds\. SS2 alone cost you 21\./);
    g.rally!.results[1].lost = 6;
    expect(R.tale(g)[0]).not.toContain('alone');
  });
  it('blames the penalties when it was the penalties', () => {
    const g = done([600, 600], [600, 605], [700, 700]);
    g.rally!.penalties = 30;
    expect(R.tale(g)[0]).toMatch(/by 25\.0 seconds\. You had 30 in penalties/);
  });
  it('tells a crash by where you were', () => {
    const g = done([600, 600, null], [500, 500, 500], [700, 700, 700]);
    delete g.rally!.results[2].place;
    g.rally!.out = { result: 'crashed', why: 'Crashed on SS3' };
    expect(R.tale(g)[0]).toBe('You were P2 in class after SS2, with 1 to go.');
  });
  it('remembers somebody you had never beaten', () => {
    const g = done([600, 600], [500, 500], [700, 700]),
      v = g.rivals.find((x) => x.id === g.rally!.field[1].id)!;
    Object.assign(v, { met: 3, beat: 3 });
    expect(R.tale(g).some((l) => l.includes(`raced ${v.name} 4 times. This is the first time`))).toBe(true);
    v.beat = 2;
    expect(R.tale(g).some((l) => l.includes('first time'))).toBe(false);
  });
  it('matches the result in every report, over whole careers', () => {
    let seen = 0;
    for (const seed of ['tale1', 'tale2', 'tale3']) {
      const g = career({ seed }, { aggro: 'push' }, 3);
      for (const r of g.reports) {
        if (!r.fight) continue;
        seen++;
        expect(r.fight.rows.length).toBeLessThanOrEqual(r.stagesTotal);
        expect(r.fight.tale.join(' ')).not.toMatch(/NaN|undefined|null|P0/);
        for (const l of r.fight.tale) {
          const m = l.match(/You finished P(\d+)/);
          if (m) expect(Number(m[1])).toBe(r.pos);
        }
        if (r.result === 'finished' && r.of > 1) expect(r.fight.tale.length).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThan(15);
  }, 20000);
});
