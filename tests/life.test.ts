import { describe, expect, it } from 'vitest';
import { COMPS } from '../src/data/cars';
import { EVENTS } from '../src/data/events';
import { disposable } from '../src/sim/core';
import { jobWeather, letGo } from '../src/sim/layoff';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { diagnosed, orderRust, PARTS, rustOf, rustYear, symptomOf, verdict, weakPart } from '../src/sim/parts';
import { addPlan, changeTrip, checkTrip, estimate } from '../src/sim/plan';
import { leaveDays } from '../src/sim/people';
import * as R from '../src/sim/rally';
import { tick } from '../src/sim/tick';
import { addTask, buyCar, buyTires, finishRepair, orderRepair, quotes } from '../src/sim/vehicles';
import { apply, hireOdds, openings, payday, takeJob } from '../src/sim/work';

type G = ReturnType<typeof newGame>;
const total = (g: G) => g.ledger.reduce((s, t) => s + t.amt, 0);
const own = (seed: string, more = {}) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000, ...more });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  g.cars[0].hold = false;
  buyTires(g, 'new', 8);
  return g;
};
const at = (seed: string, event = 'acre') => {
  const g = own(seed),
    e = addPlan(g, event, 2027, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  R.beginRally(g, e);
  const r = g.rally!;
  r.codriver.name ||= 'Stand-in';
  R.driveOut(g);
  r.techIssues = [];
  r.mustFix = [];
  R.passTech(g);
  R.doRecce(g, 'once');
  return g;
};

describe('stopping on the way', () => {
  it('costs a room and a little time, and saves energy', () => {
    const g = own('stop');
    let seen = 0;
    for (const id of EVENTS.map((e) => e.id)) {
      let e;
      try {
        e = addPlan(g, id, 2028, 'regional');
      } catch {
        continue;
      }
      changeTrip(g, e, { depart: e.start - 5, back: e.end + 4 });
      const a = checkTrip(g, e),
        cost = estimate(g, e).total;
      if (a.hours < 9) {
        expect(a.stopNo).toContain('short');
        continue;
      }
      seen++;
      expect(a.stopNo).toBeUndefined();
      expect(a.nights).toBe(0);
      changeTrip(g, e, { stop: true });
      const b = checkTrip(g, e);
      expect(b.nights).toBe(2);
      expect(b.fatigueOut).toBeLessThan(a.fatigueOut);
      expect(b.fatigueBack).toBeLessThan(a.fatigueBack);
      expect(b.slack).toBeLessThan(a.slack);
      expect(estimate(g, e).total).toBe(cost + 176);
      changeTrip(g, e, { depart: e.start - 1 });
      expect(checkTrip(g, e).nights).toBe(0);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
describe('parts', () => {
  it('names the part once you have looked, and fixes only that', () => {
    const g = own('part'),
      c = g.cars[0],
      x = c.comps.brakes;
    Object.assign(x, { cond: 40, known: 40, err: 18 });
    expect(diagnosed(c, 'brakes')).toBe(false);
    expect(verdict(c, 'brakes')).toContain('Could be');
    expect(verdict(c, 'brakes')).toContain(weakPart(c, 'brakes').name);
    expect(() => orderRepair(g, c.id, 'brakes', 'part')).toThrow();
    expect(symptomOf(c, 'brakes')).toBe(weakPart(c, 'brakes').worn);
    x.err = 5;
    const q = quotes(g, c, 'brakes'),
      part = q.find((y) => y.method === 'part')!;
    expect(part.label).toContain(weakPart(c, 'brakes').name);
    expect(part.cost).toBeLessThan(q.find((y) => y.method === 'used')!.cost);
    finishRepair(g, c, 'brakes', 'part');
    expect(x.known).toBeGreaterThanOrEqual(62);
    for (const k of COMPS) expect(PARTS[k]).toHaveLength(3);
    x.known = 90;
    expect(quotes(g, c, 'brakes').some((y) => y.method === 'part')).toBe(false);
    expect(quotes(g, c, 'chassis').some((y) => y.method === 'part')).toBe(false);
  });
});
describe('rust', () => {
  it('grows faster where roads are salted, slows work, and can be cut out', () => {
    const a = own('rust', { home: 'Burlington|VT' }),
      b = own('rust', { home: 'Tulsa|OK' });
    a.cars[0].rust = b.cars[0].rust = 20;
    rustYear(a);
    rustYear(b);
    expect(rustOf(a.cars[0])).toBeGreaterThan(rustOf(b.cars[0]));
    expect(rustOf(b.cars[0])).toBeGreaterThan(20);
    const c = a.cars[0],
      h = () => quotes(a, c, 'suspension').find((q) => q.method === 'new')!.hours;
    c.rust = 0;
    const clean = h();
    c.rust = 60;
    expect(h()).toBeGreaterThan(clean);
    a.place!.tools = [];
    a.people = [];
    expect(() => orderRust(a, c.id)).toThrow();
    c.rust = 30;
    orderRust(a, c.id);
    expect(() => orderRust(a, c.id)).toThrow();
    for (let i = 0; i < 40 && a.tasks.length; i++) tick(a);
    expect(rustOf(c)).toBeLessThan(10);
    delete c.rust;
    expect(rustOf(c)).toBe(rustOf(c));
    expect(rustOf(c)).toBeLessThanOrEqual(45);
  });
});
describe('new skills', () => {
  it('reach old saves, and matter', () => {
    const g = own('skill'),
      s = JSON.parse(JSON.stringify(g)) as G;
    for (const k of ['wet', 'stamina', 'setup'] as const) delete (s.skills as Partial<G['skills']>)[k];
    const m = migrate(s)!;
    expect(m.skills.wet).toBeGreaterThan(0);
    expect(m.skills.stamina).toBe(45);
    expect(m.skills.setup).toBeGreaterThan(0);
    const r = at('wet'),
      st = r.rally!.stages[0];
    R.startLoop(r);
    r.rally!.weather[0] = 'wet';
    const v = () => R.paceFactors(r, st, 'normal').reduce((a, f) => a + f.v, 0),
      k = () => R.incidentRisk(r, st, 'normal');
    r.skills.wet = 10;
    const slow = v(),
      risky = k();
    r.skills.wet = 80;
    expect(v()).toBeLessThan(slow);
    expect(k()).toBeLessThan(risky);
    const was = v();
    r.skills.setup += 40;
    expect(v()).toBeLessThan(was);
    const before = g.skills.stamina;
    addTask(g, 'fit');
    for (let i = 0; i < 12; i++) tick(g);
    expect(g.skills.stamina).toBeGreaterThan(before);
  });
});
describe('losing the job', () => {
  it('pays severance, then benefits, then nothing, and frees your days', () => {
    const g = own('axe'),
      e = addPlan(g, 'acre', 2028, 'regional');
    expect(leaveDays(g, e)).toBeGreaterThanOrEqual(0);
    g.day = 400;
    const cash = g.cash,
      trade = g.job.id,
      j = openings().find((x) => x.id === trade)!;
    letGo(g);
    expect(g.cash).toBeGreaterThan(cash);
    expect(total(g)).toBe(g.cash);
    expect(g.job.id).toBe('none');
    expect(leaveDays(g, e)).toBe(0);
    expect(hireOdds(g, j).p).toBeLessThan(0.45);
    expect(hireOdds(g, j).p).toBeGreaterThan(0.2);
    apply(g, trade);
    expect(g.tasks.find((t) => t.kind === 'apply')!.ready).toBeGreaterThan(g.day + 10);
    expect(disposable(g)).toBeLessThan(0);
    const c1 = g.cash;
    payday(g);
    expect(g.cash).toBeGreaterThan(c1);
    g.day = g.laid!.until;
    const c2 = g.cash;
    payday(g);
    payday(g);
    expect(g.cash).toBe(c2);
    takeJob(g, g.laid!.job);
    expect(g.laid).toBeUndefined();
    expect(g.job.id).toBe(trade);
  });
  it('is rare, warned about, and never in the first months', () => {
    let years = 0,
      lost = 0;
    for (let i = 0; i < 400; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `jobs${i}` });
      let heard = false;
      for (let d = 30; d < 365 * 5; d += 30) {
        g.day = d;
        const r = g.rumor;
        jobWeather(g);
        if (g.rumor && !r) heard = true;
        if (d < 240) expect(g.rumor).toBeUndefined();
        if (g.job.id === 'none') {
          expect(heard).toBe(true);
          lost++;
          break;
        }
        years += 30 / 365;
      }
    }
    expect(lost / years).toBeGreaterThan(0.02);
    expect(lost / years).toBeLessThan(0.09);
  });
  it('can be lived through day by day', () => {
    const g = own('live');
    g.day = 300;
    letGo(g);
    for (let i = 0; i < 260; i++) {
      tick(g);
      g.decisions = [];
    }
    expect(total(g)).toBe(g.cash);
    expect(g.job.takeHome).toBe(0);
    expect(g.pto).toBe(0);
  });
});
describe('rivals who come back', () => {
  it('return on day two with penalties, once', () => {
    let back = 0,
      stops = 0;
    for (const id of EVENTS.map((e) => e.id))
      for (let i = 0; i < 2; i++) {
        let g: G;
        try {
          g = at(`mend${i}`, id);
        } catch {
          continue;
        }
        const r = g.rally!;
        if (R.legOf(g, r.stages[r.stages.length - 1]) === 0) continue;
        for (const x of r.field.slice(0, 6)) x.reliab = -900;
        for (let n = 0; n < 200 && r.phase !== 'finish'; n++) {
          if (r.phase === 'loop') {
            R.presetTires(g, 'best');
            try {
              R.startLoop(g);
            } catch {
              break;
            }
          } else if (r.phase === 'stage') R.runStage(g, 'preserve');
          else if (r.phase === 'snag') R.resolveSnag(g, r.snag!.kind === 'puncture' ? 'press' : r.snag!.kind === 'stuck' ? 'fix' : 'nurse');
          else if (r.phase === 'service') {
            R.autoAssign(g);
            R.doService(g);
          } else break;
        }
        for (const x of r.field) {
          if (x.back) {
            back++;
            expect(x.total).toBeGreaterThan(600);
          }
          if (x.out) stops++;
          expect(x.times.length).toBeLessThanOrEqual(r.stages.length);
        }
      }
    expect(back).toBeGreaterThan(0);
    expect(stops).toBeGreaterThan(0);
  });
});
