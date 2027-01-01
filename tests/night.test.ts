import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { EVENTS } from '../src/data/events';
import { calendar, table, YOU } from '../src/sim/champ';
import { eventIn, eventsIn } from '../src/sim/editions';
import { dismiss, learned, lessons, setTips, teaching } from '../src/sim/intro';
import { drink, drinkBlock } from '../src/sim/drinks';
import { nightAfter, nightMinutes, nightOf, serviceName, serviceWords } from '../src/sim/night';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, estimate } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { rentalOffers } from '../src/sim/rental';
import { openTo } from '../src/sim/slate';
import { simulateRound } from '../src/sim/rivals';
import { addTires, makeCar } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';
import { playRally } from './bot';

const start = (seed: string, event = 'ojibwe', crew = 0, spares = 1) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 200000 }),
    c = makeCar(g, CAR_BY_ID.jetta, 85, 4, 3);
  c.faults = [];
  c.cert = 2027;
  g.cars.push(c);
  g.activeCar = c.id;
  g.gear = true;
  addTires(g, 10, 'gravel', 'new', 100, 0);
  for (const k of Object.keys(g.spares) as (keyof typeof g.spares)[]) g.spares[k] = spares;
  const e = addPlan(g, event, 2027, 'regional', true);
  e.status = 'entered';
  e.pto = 'approved';
  e.crew = g.people
    .filter((p) => p.role === 'crew')
    .slice(0, crew)
    .map((p) => p.id);
  g.day = e.depart;
  return { g, e, c };
};
/** Drive to the night, with the gearbox in trouble when it comes. */
const dusk = (seed: string, crew = 0, spares = 1): ReturnType<typeof start> | null => {
  const x = start(seed, 'ojibwe', crew, spares),
    { g, c } = x;
  R.beginRally(g, x.e);
  if (!g.rally!.codriver.name) R.hireStandIn(g);
  R.driveOut(g);
  g.rally!.mustFix = [];
  g.rally!.techIssues = [];
  if (g.rally!.phase === 'tech') R.passTech(g);
  R.doRecce(g, 'once');
  for (let i = 0; i < 60 && g.rally!.phase !== 'finish'; i++) {
    const r = g.rally!;
    for (const k of Object.values(c.comps)) {
      k.cond = k.known = Math.max(k.cond, 85);
    }
    if (r.phase === 'service') {
      if (r.svc!.night) return x;
      R.doService(g);
    } else if (r.phase === 'loop') R.startLoop(g);
    else if (r.phase === 'stage') {
      if (r.stages[r.next].n === 1) r.limp.drivetrain = 2;
      R.runStage(g, 'preserve');
    } else if (r.phase === 'snag') return null;
  }
  return null;
};
const night = (crew = 0, spares = 1) => {
  for (let i = 0; i < 80; i++) {
    const x = dusk(`dusk${i}`, crew, spares);
    if (x && x.g.rally!.limp.drivetrain && x.g.rally!.crew.length === crew) return x;
  }
  throw new Error('never got to a night');
};

describe('overnight service', () => {
  it('falls between the days of a longer rally, once for each', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'legs' });
    for (const ev of eventsIn(g, 2027))
      for (const lv of ['regional', 'national'] as const) {
        const rt = lv === 'national' ? ev.national : ev.regional;
        if (!rt) continue;
        const n = ev.services.filter((_, i) => nightAfter(ev, lv, i)).length;
        expect(n).toBe(Math.min(rt.days - 1, ev.services.length));
        if (rt.days === 1) expect(serviceWords(ev, lv)).not.toContain('overnight');
      }
    const ev = eventIn(g, 'ojibwe', 2027);
    expect([0, 1, 2].map((i) => serviceName(ev, 'regional', i))).toEqual(['Service 1', 'Overnight', 'Service 2']);
  });
  it('gives time for a full night or a gearbox, and a little more at the service park', () => {
    for (let i = 0; i < 40; i++) {
      const { g, e } = start(`h${i}`),
        n = nightOf(g, e, 1),
        m = nightMinutes(n);
      expect(m / 60).toBeGreaterThan(7);
      expect(m / 60).toBeLessThan(13.5);
      e.lodging = 'camp';
      expect(nightMinutes(nightOf(g, e, 1))).toBeGreaterThan(m);
    }
  });
  it('does big jobs, and takes them out of your sleep when you are alone', () => {
    const { g, c } = night(),
      r = g.rally!,
      s = r.svc!;
    expect(s.tasks.some((t) => t.kind === 'rest')).toBe(false);
    const big = s.tasks.find((t) => t.id === 'big-drivetrain')!;
    expect(R.need(g, big).level).toBe('must');
    R.assign(g, big.id, 'you');
    const plan = R.sleepPlan(g);
    expect(plan.you).toBeLessThan(7);
    expect(plan.co).toBe(8);
    expect(R.sleepFatigue(g, plan.you)).toBeGreaterThan(R.sleepFatigue(g, 8));
    c.comps.drivetrain.cond = c.comps.drivetrain.known = 30;
    const had = r.spares.drivetrain!;
    const was = structuredClone(g);
    let fixed = 0;
    for (let i = 0; i < 40; i++) {
      const h = structuredClone(was);
      h.rng = i * 7919;
      R.doService(h);
      expect(h.rally!.phase).toBe('loop');
      expect(h.rally!.spares.drivetrain).toBe(had - 1);
      expect(h.rally!.slept!.you).toBeLessThan(8);
      const k = h.cars[0].comps.drivetrain;
      if (k.cond >= 80) {
        fixed++;
        expect(h.rally!.limp.drivetrain).toBeUndefined();
      }
    }
    expect(fixed).toBeGreaterThan(20);
  });
  it('lets you sleep when there is a crew, who notice if they do not', () => {
    const { g } = night(2),
      r = g.rally!;
    R.autoAssign(g);
    const t = r.svc!.tasks.find((x) => x.comp === 'drivetrain' && x.who)!;
    expect(r.crew).toContain(t.who);
    expect(R.sleepPlan(g).you).toBe(8);
    const p = g.people.find((x) => x.id === r.crew[0])!,
      h = structuredClone(g);
    for (const x of h.rally!.svc!.tasks) x.who = null;
    for (const id of ['big-drivetrain', 'bolt', 'check']) R.assign(h, id, p.id);
    h.rally!.svc!.minutes = 360;
    const tired = h.fatigue,
      rel = p.rel;
    R.doService(h);
    expect(h.rally!.slept![p.id]).toBeLessThan(5);
    expect(h.people.find((x) => x.id === p.id)!.rel).toBeLessThan(rel);
    expect(h.fatigue).toBeLessThanOrEqual(tired);
    const fresh = structuredClone(h);
    delete fresh.rally!.slept;
    expect(R.workers(h).find((w) => w.id === p.id)!.speed).toBeLessThan(R.workers(fresh).find((w) => w.id === p.id)!.speed);
  });
  it('brings back what the energy drinks were hiding, as the plan said it would', () => {
    const { g } = night();
    g.fatigue = 60;
    const plain = structuredClone(g);
    g.rally!.phase = 'stage';
    for (let i = 0; i < 3; i++) drink(g);
    const st = g.rally!.stages[g.rally!.next],
      same = structuredClone(g);
    same.buzz!.cans = 2;
    expect(R.incidentRisk(g, st, 'normal')).toBeGreaterThan(R.incidentRisk(same, st, 'normal'));
    g.rally!.phase = 'service';
    expect(drinkBlock(g)).toMatch(/Go to bed/);
    for (const x of [g, plain]) for (const t of x.rally!.svc!.tasks) t.who = null;
    const said = g.fatigue + R.sleepFatigue(g, R.sleepPlan(g).you);
    R.doService(g);
    R.doService(plain);
    expect(g.fatigue).toBeCloseTo(said, 0);
    expect(g.fatigue).toBeGreaterThan(plain.fatigue);
    expect(g.buzz).toBeUndefined();
    expect(g.rally!.log.some((l) => /wore off/.test(l.t))).toBe(true);
  });
  it('makes an all-nighter cost you, and the notes too if the co-driver helped', () => {
    const { g } = night(),
      h = structuredClone(g);
    h.rally!.svc!.minutes = 100;
    h.fatigue = 20;
    R.assign(h, 'bolt', 'you');
    R.assign(h, 'check', 'co');
    const q = h.rally!.notesQ;
    R.doService(h);
    expect(h.fatigue).toBeGreaterThan(35);
    expect(h.rally!.notesQ).toBeLessThan(q);
    const a = structuredClone(g);
    a.fatigue = 30;
    for (const t of a.rally!.svc!.tasks) t.who = null;
    R.doService(a);
    expect(a.fatigue).toBeLessThan(30);
  });
  it('can be left to the game', () => {
    for (let i = 0; i < 12; i++) {
      const { g, e } = start(`auto${i}`, 'lspr', i % 3);
      playRally(g, e, 'normal');
      expect(g.rally).toBeNull();
      expect(g.fatigue).toBeLessThanOrEqual(100);
    }
  });
});

describe('the Ranch Cup', () => {
  it('is four rounds over four short courses, in a table of its own', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'ranch', home: 'Austin|TX' }),
      cal = calendar(g, 'ranch', 2027);
    expect(cal).toHaveLength(4);
    expect(EVENTS.filter((e) => e.cup)).toHaveLength(4);
    for (const r of cal) {
      expect(r.ev.regional.stages).toBe(10);
      expect(estimate(g, addPlan(g, r.ev.id, 2027, 'regional', true)).roundTrip).toBeLessThan(200);
    }
    for (let y = 2028; y < 2034; y++)
      for (const r of calendar(g, 'ranch', y)) expect(r.ev.courses!.reduce((a, b) => a + b, 0)).toBe(r.ev.regional.stages);
    g.rounds = cal.map((r) => {
      const x = simulateRound(g, r.ev, 'regional', 2027);
      x.rows.unshift([YOU, 'L2WD', 0]);
      return x;
    });
    const me = table(g, 'ranch', 'L2WD', 2027).find((r) => r.you)!;
    expect(me.pts).toBe(36);
    expect(me.scores.filter((s) => s.counts)).toHaveLength(3);
    expect(table(g, 'ara-central', 'L2WD', 2027)).toHaveLength(0);
    expect(openTo(newGame({ ...DEFAULT_SETUP, seed: 'r2' }), 'ranch', 2027).length).toBe(4);
  });
  it('runs each course several times in a row, and can be finished', () => {
    const { g, e } = start('dust', 'ranch4');
    R.beginRally(g, e);
    const st = g.rally!.stages;
    expect(st.map((s) => s.loop)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3]);
    expect(new Set(st.map((s) => s.name.replace(/ \d+$/, ''))).size).toBe(4);
    expect(st.map((s) => s.name.slice(-1)).join('')).toBe('1231231231');
    expect(st[9].night).toBe(true);
    expect(st[0].night).toBe(false);
    expect(st.reduce((a, s) => a + s.miles, 0)).toBeCloseTo(37.6, 0);
    const x = start('dust2', 'ranch1');
    playRally(x.g, x.e, 'normal');
    expect(x.g.reports).toHaveLength(1);
  });
  it('rents its own car, and only there', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'rent' }),
      at = (event: string) => rentalOffers(g, { event, season: 2027, level: 'regional' }).map((o) => o.plan.id);
    expect(at('ranch2')).toContain('ranch');
    expect(at('ranch2').every((k) => k === 'ranch' || k === 'spare')).toBe(true);
    expect(at('acre')).not.toContain('ranch');
  });
});

describe('first steps', () => {
  const now = (g: GameState) => lessons(g).find((l) => !l.done)!.id;
  it('follows what the player has really done', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'intro', savings: 90000 });
    expect(teaching(g)).toBe(true);
    expect(now(g)).toBe('car');
    const c = makeCar(g, CAR_BY_ID.jetta, 80, 3, 3);
    g.cars.push(c);
    g.activeCar = c.id;
    expect(now(g)).toBe('plan');
    const e = addPlan(g, 'olympus', 2027, 'regional', true);
    expect(now(g)).toBe('enter');
    e.status = 'entered';
    expect(now(g)).toBe('enter');
    e.pto = 'asked';
    expect(now(g)).toBe('people');
    e.codriver = g.people.find((p) => p.role === 'codriver')!.id;
    expect(now(g)).toBe('kit');
    addTires(g, 6, 'gravel', 'new', 100, 0);
    expect(now(g)).toBe('go');
    expect(learned(g)).toBe(false);
  });
  it('can be read, hidden and brought back, and leaves old careers alone', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'tips' });
    dismiss(g, 'map');
    dismiss(g, 'map');
    expect(g.intro!.seen).toEqual(['map']);
    setTips(g, false);
    expect(teaching(g)).toBe(false);
    setTips(g, true);
    expect(g.intro).toEqual({ seen: [] });
    delete g.intro;
    expect(teaching(g)).toBe(false);
    dismiss(g, 'map');
    expect(g.intro).toBeUndefined();
  });
});
