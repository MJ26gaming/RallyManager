import { describe, expect, it } from 'vitest';
import { disposable, storage } from '../src/sim/core';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import { realTotal, season } from '../src/sim/reckon';
import * as R from '../src/sim/rally';
import { resolveDecision } from '../src/sim/tick';
import { towTrouble, wearRig } from '../src/sim/towing';
import {
  hubsCost,
  kit,
  newRubber,
  packHubs,
  plateCost,
  pulledOver,
  renewPlate,
  TICKET,
  trailerRisk,
  trailerYear,
  weakSpot,
} from '../src/sim/trailer';
import { buyCar, buyTires } from '../src/sim/vehicles';
import { playRally } from './bot';
import type { Stage } from '../src/sim/types';

const own = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000, rig: true });
  g.passport = 0;
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  g.cars[0].readyDay = 0;
  g.cars[0].hold = false;
  g.cars[0].faults = [];
  buyTires(g, 'new', 8);
  return g;
};
const books = (g: ReturnType<typeof own>) => expect(g.ledger.reduce((s, t) => s + t.amt, 0)).toBe(g.cash);
const gone = (seed: string) => {
  const g = own(seed),
    e = addPlan(g, 'acre', 2027, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  return { g, e };
};

describe('the trailer', () => {
  it('wears with miles and years, and costs money to keep', () => {
    const g = own('tr'),
      base = towTrouble(g, 'owned');
    expect(trailerRisk(g)).toBe(1);
    wearRig(g, 9000);
    const k = kit(g)!;
    expect(k.rub).toBeLessThan(30);
    expect(towTrouble(g, 'owned')).toBeGreaterThan(base * 1.3);
    const cash = g.cash;
    newRubber(g);
    packHubs(g);
    expect(cash - g.cash).toBe(440 + hubsCost(g));
    expect(trailerRisk(g)).toBe(1);
    expect(() => newRubber(g)).toThrow();
    books(g);
  });
  it('has a sticker that runs out, and troopers who read it', () => {
    const g = own('plate');
    expect(() => renewPlate(g, 2027)).toThrow();
    trailerYear(g, 2028);
    expect(kit(g)!.plate).toBe(2027);
    expect(g.mail[0].subject).toContain('registration');
    let hit = 0;
    for (let i = 0; i < 300; i++) {
      const h = structuredClone(g),
        c = h.cash;
      if (pulledOver(h, `e${i}`, 2028)) {
        hit++;
        expect(c - h.cash).toBe(TICKET + plateCost(g));
        expect(kit(h)!.plate).toBe(2028);
      }
    }
    expect(hit).toBeGreaterThan(20);
    expect(hit).toBeLessThan(70);
    renewPlate(g, 2028);
    expect(pulledOver(g, 'x', 2028)).toBeNull();
    books(g);
  });
  it('fails where it is weakest', () => {
    const g = own('weak');
    expect(weakSpot(g)).toBeNull();
    g.tow = { truck: 'gas', trailer: 'open', cond: 80, rub: 80, hubs: 10 };
    expect(weakSpot(g)!.text).toContain('bearing');
    expect(kit(g)!.hubs).toBe(80);
  });
  it('needs somewhere to live', () => {
    const g = own('apt');
    g.place = { home: 'garage', rent: null, tools: [] };
    const a = disposable(g);
    expect(storage(g)).toBe(0);
    g.place.home = 'apartment';
    expect(disposable(g)).toBe(a - storage(g));
    expect(storage(g)).toBeGreaterThan(0);
    g.rig = false;
    expect(storage(g)).toBe(0);
  });
});
describe('what a rally really costs', () => {
  it('counts what was used up without touching the books', () => {
    const { g, e } = gone('real');
    g.wrenched = 30;
    const rep = playRally(g, e, 'normal'),
      x = rep.real!;
    books(g);
    expect(x.tires).toBeGreaterThan(20);
    expect(x.wear).toBeGreaterThan(20);
    expect(x.hours).toBe(30);
    expect(x.mine).toBeGreaterThan(300);
    expect(realTotal(rep)).toBe(rep.total + x.tires + x.wear + x.mine + x.crew + x.pto);
    expect(g.counted).toBe(30);
    const s = season(g, 2027);
    expect(s.n).toBe(1);
    expect(s.total).toBe(realTotal(rep));
    delete rep.real;
    expect(season(g, 2027).n).toBe(0);
    expect(realTotal(rep)).toBe(rep.total);
  });
});
describe('roads and rivals', () => {
  it('ruts gravel on later passes only', () => {
    const s = (name: string, surface: Stage['surface']) => R.ruts({ name, surface } as Stage);
    expect(s('Long Creek 1', 'gravel')).toBe(0);
    expect(s('Long Creek 2', 'gravel')).toBe(1);
    expect(s('Long Creek 5', 'sand')).toBe(2);
    expect(s('Long Creek 2', 'snow')).toBe(0);
    const { g, e } = gone('rut');
    R.beginRally(g, e);
    const r = g.rally!;
    r.codriver.name ||= 'x';
    r.phase = 'loop';
    R.presetTires(g, 'best');
    const a = { ...r.stages[0], surface: 'gravel' as const, name: 'A 1' },
      b = { ...a, name: 'A 2' };
    expect(R.incidentRisk(g, b, 'normal')).toBeGreaterThan(R.incidentRisk(g, a, 'normal'));
    expect(R.mechRisk(g, b, 'normal', 'suspension')).toBeGreaterThan(R.mechRisk(g, a, 'normal', 'suspension'));
    expect(R.mechRisk(g, b, 'normal', 'engine')).toBe(R.mechRisk(g, a, 'normal', 'engine'));
  });
  it('tells you who you are racing, with numbers that add up', () => {
    let told = 0;
    for (let i = 0; i < 12; i++) {
      const { g, e } = gone(`duel${i}`);
      R.beginRally(g, e);
      const r = g.rally!;
      r.codriver.name ||= 'x';
      r.phase = 'loop';
      R.presetTires(g, 'best');
      R.startLoop(g);
      const phase = () => r.phase as string;
      for (let n = 0; n < 4 && phase() === 'stage'; n++) {
        R.runStage(g, 'normal');
        const l = r.results[r.results.length - 1].lines.find((t) => /in class|seconds (out|on)|You lead/.test(t));
        if (!l) continue;
        told++;
        const p = /P(\d+) in class/.exec(l);
        if (p && r.out === null) expect(Number(p[1])).toBeGreaterThan(0);
        expect(l).not.toMatch(/NaN|undefined|-\d/);
      }
    }
    expect(told).toBeGreaterThan(8);
  });
  it('teaches beginners from the best hands there', () => {
    const { g, e } = gone('teach'),
      [a, b] = g.people.filter((p) => p.role === 'crew');
    a.skill = 85;
    b.skill = 30;
    a.reliable = b.reliable = 100;
    e.crew = [a.id, b.id];
    g.skills.mechanic = 20;
    const rep = playRally(g, e, 'preserve');
    if (rep.result !== 'dns') {
      expect(b.skill).toBeGreaterThan(32.5);
      expect(rep.log.some((l) => l.includes(a.name))).toBe(true);
    }
  });
  it('lets a co-driver leave you for a season', () => {
    const { g, e } = gone('away'),
      p = g.people.find((x) => x.role === 'codriver')!;
    e.codriver = p.id;
    g.decisions.push({
      id: 'd',
      day: g.day,
      title: 't',
      body: 'b',
      choices: [{ label: 'x', fx: [{ t: 'away', id: p.id, until: g.day + 200 }] }],
    });
    resolveDecision(g, 'd', 0);
    expect(e.codriver).toBeNull();
    expect(p.blackout).toBe(g.day + 200);
  });
});
