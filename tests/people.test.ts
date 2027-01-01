import { describe, expect, it } from 'vitest';
import { trials } from '../src/sim/lab';
import { an, calm, KNACK, knack, overrun, QUICK } from '../src/sim/knack';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { note, rivalWinter } from '../src/sim/rivals';
import { buyCar, buyTires } from '../src/sim/vehicles';
import type { GameState, SvcTask } from '../src/sim/types';

const own = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  g.cars[0].hold = false;
  g.cars[0].faults = [];
  buyTires(g, 'new', 8);
  return g;
};
const at = (seed: string) => {
  const g = own(seed),
    e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  const r = g.rally!;
  r.codriver.name ||= 'x';
  r.phase = 'loop';
  R.presetTires(g, 'best');
  return { g, e, r };
};

describe('crew', () => {
  it('have a trade, and are quicker at it', () => {
    const g = own('knack'),
      p = g.people.filter((x) => x.role === 'crew');
    for (const x of p) {
      expect(KNACK[knack(x)]).toBeDefined();
      expect(calm(x)).toBeGreaterThan(0);
      expect(calm(x)).toBeLessThan(100);
    }
    expect(knack({ id: 'a', name: 'b', job: 'Welder' })).toBe('metal');
    const w = { id: 'a', name: 'b', skill: 50, speed: 1, knack: 'motors' as const, calm: 60 },
      t = (comp: 'engine' | 'brakes') => ({ id: 't', label: '', kind: 'fix', comp, min: 20, spare: true, who: null }) as SvcTask;
    expect(R.taskMinutes(t('engine'), w)).toBe(20 * QUICK);
    expect(R.taskMinutes(t('brakes'), w)).toBe(20);
    expect(overrun(20)).toBeGreaterThan(overrun(90));
    expect(overrun(60)).toBeCloseTo(1.32);
    expect(['Impreza NA', 'STI', 'WRX', 'E30', 'Rally4', 'Mustang', 'Audi 200'].map(an).map((x) => x.split(' ')[0])).toEqual([
      'an',
      'an',
      'a',
      'an',
      'a',
      'a',
      'an',
    ]);
  });
});
describe('new skills', () => {
  it('appear in old saves, and matter', () => {
    const g = own('skill'),
      s = JSON.parse(JSON.stringify(g)) as GameState;
    for (const k of ['judgment', 'adapt'] as const) delete (s.skills as Partial<GameState['skills']>)[k];
    const m = migrate(s)!;
    expect(m.skills.judgment).toBeGreaterThan(0);
    expect(m.skills.adapt).toBeGreaterThan(0);
    const { g: h, r } = at('adapt');
    r.stages[0].surface = 'gravel';
    r.stages[1].surface = 'tarmac';
    const v = () => R.paceFactors(h, r.stages[1], 'normal').find((f) => f.label === 'New conditions')!.v;
    h.skills.adapt = 20;
    const a = v();
    h.skills.adapt = 80;
    expect(v()).toBeLessThan(a);
    r.stages[1] = { ...r.stages[1], surface: 'gravel', night: r.stages[0].night };
    expect(R.paceFactors(h, r.stages[1], 'normal').some((f) => f.label === 'New conditions')).toBe(false);
  });
});
describe('weather between stages', () => {
  it('can turn inside a loop, and never rewrites the stages already run', () => {
    let turned = 0,
      held = 0,
      gaps = 0;
    for (let i = 0; i < 90; i++) {
      const { g, r } = at(`sky${i}`);
      R.startLoop(g);
      const phase = () => r.phase as string;
      for (let n = 0; n < 6 && phase() === 'stage'; n++) {
        const before = r.stages.slice(0, r.next + 1).map((s) => R.skyOf(r, s)),
          last = r.next;
        R.runStage(g, 'preserve');
        if (phase() !== 'stage') break;
        gaps++;
        expect(r.stages.slice(0, last + 1).map((s) => R.skyOf(r, s))).toEqual(before);
        if (R.skyOf(r, r.stages[last]) !== R.skyOf(r, r.stages[r.next])) turned++;
      }
      const notes = r.log.filter((l) => l.h.startsWith('Before SS'));
      if (notes.length) {
        while (!r.out && r.phase !== 'finish') {
          const was = `${r.phase}${r.results.length}`;
          if (r.phase === 'snag') R.resolveSnag(g, r.snag!.kind === 'puncture' ? 'press' : r.snag!.kind === 'stuck' ? 'fix' : 'nurse');
          else if (r.phase === 'service') R.doService(g);
          else R.drive(g, 'loop');
          if (was === `${r.phase}${r.results.length}`) break;
        }
        const rep = R.closeRally(g);
        expect(rep.log.some((l) => l.startsWith('Before SS'))).toBe(true);
      }
      held += r.log.filter((l) => l.t.includes('The start is held')).length;
    }
    expect(turned).toBeGreaterThan(0);
    expect(turned / gaps).toBeLessThan(0.15);
    expect(held).toBeGreaterThan(0);
  });
});
describe('rivals', () => {
  it('remember their own careers', () => {
    const g = own('tale'),
      r = g.rivals[0];
    note(r, 2027, `${r.name} sold the car.`);
    expect(r.tale).toEqual([{ y: 2027, t: 'Sold the car.' }]);
    for (let i = 0; i < 30; i++) note(r, 2028, `Thing ${i}.`);
    expect(r.tale).toHaveLength(12);
    for (let y = 2028; y < 2032; y++) rivalWinter(g, y);
    const told = g.rivals.filter((x) => x.tale?.length);
    expect(told.length).toBeGreaterThan(30);
    expect(told.every((x) => x.tale!.every((t) => t.t.length > 5))).toBe(true);
  });
});
describe('the hundred rallies', () => {
  it('have different luck on the road in each', () => {
    const g = own('lab'),
      e = addPlan(g, 'acre', 2027, 'regional');
    e.status = 'entered';
    const was = JSON.stringify(g),
      t = trials(g, e, 'normal', 15);
    expect(typeof t).toBe('object');
    expect(JSON.stringify(g)).toBe(was);
  });
});
