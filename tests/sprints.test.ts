import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID, EVENTS, ranchRules } from '../src/data/events';
import { champOf, pointsFor } from '../src/data/championships';
import { eventIn } from '../src/sim/editions';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, estimate, needsRestrictor } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { counts } from '../src/sim/seeding';
import { stepsFor } from './sprints';
import type { GameState } from '../src/sim/types';

const at = (seed: string, event: string, season = 2027) => stepsFor(seed, event, season);
const shrunk = (g: GameState, y: number) => !!eventIn(g, 'wildwest', y).sprint;

describe('the ranch rulebook', () => {
  it('covers the four ranch rounds and nothing else', () => {
    expect(
      EVENTS.filter(ranchRules)
        .map((e) => e.id)
        .sort(),
    ).toEqual(['ranch1', 'ranch2', 'ranch3', 'ranch4']);
  });
  it('lets you go alone, and from memory', () => {
    const { g, e } = at('solo', 'ranch2');
    R.beginRally(g, e);
    R.driveOut(g);
    if (g.rally!.phase === 'tech') {
      g.rally!.techIssues = [];
      g.rally!.mustFix = [];
      R.passTech(g);
    }
    const two = structuredClone(g),
      paired = structuredClone(g);
    two.rally!.late = g.rally!.late = paired.rally!.late = false;
    paired.rally!.codriver = { id: null, name: 'Somebody', notes: 55, chem: 20 };
    R.doRecce(g, 'laps');
    R.doRecce(two, 'twice');
    R.doRecce(paired, 'laps');
    expect(g.rally!.notesQ).toBeGreaterThan(two.rally!.notesQ);
    expect(paired.rally!.notesQ).toBeGreaterThan(g.rally!.notesQ);
    expect(R.workers(g).some((w) => w.id === 'co')).toBe(false);
    for (let i = 0; i < 120 && g.rally!.phase !== 'finish'; i++) {
      const r = g.rally!;
      if (r.phase === 'snag') R.resolveSnag(g, r.snag!.kind === 'stuck' ? 'fix' : 'press');
      else if (r.phase === 'service') R.doService(g);
      else R.drive(g, 'loop');
    }
    expect(g.rally!.phase).toBe('finish');
    expect(g.rally!.log.map((l) => l.t).join(' ')).not.toMatch(/co-driver|undefined/i);
    expect(/Stand-in/.test(JSON.stringify(g.ledger))).toBe(false);
  });
  it('allows two passes and wants a co-driver everywhere else', () => {
    const { g, e } = at('pair', 'mnrs');
    R.beginRally(g, e);
    expect(() => R.driveOut(g)).toThrow(/co-driver/);
    expect(R.reccesAt(EVENT_BY_ID.mnrs)).not.toContain('laps');
    expect(R.reccesAt(EVENT_BY_ID.ranch1)).toContain('laps');
  });
  it('asks for no restrictor at the ranch, and for one at the other rallysprint', () => {
    const { g } = at('small', 'ranch1');
    g.prior = 0;
    const c = { ...g.cars[0], model: 'wrx' };
    expect(needsRestrictor(g, c, EVENT_BY_ID.acre)).toBe(true);
    expect(needsRestrictor(g, c, EVENT_BY_ID.mnrs)).toBe(true);
    expect(needsRestrictor(g, c, EVENT_BY_ID.ranch1)).toBe(false);
  });
  it('keeps every stage between a mile and a half and five miles', () => {
    for (let i = 0; i < 40; i++) {
      const { g, e } = at(`len${i}`, 'ranch3');
      R.beginRally(g, e);
      for (const s of g.rally!.stages) {
        expect(s.miles).toBeLessThanOrEqual(5);
        expect(s.miles).toBeGreaterThanOrEqual(1.5);
      }
    }
  });
  it('feeds one person when one person is going', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'food' });
    expect(estimate(g, addPlan(g, 'ranch2', 2027, 'regional', true)).people).toBe(1);
    expect(estimate(g, addPlan(g, 'mnrs', 2027, 'regional', true)).people).toBe(2);
  });
});

describe('a year as a rallysprint', () => {
  it('happens to the Clearcut some years after 2027, and pays nothing', () => {
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `cc${i}` });
      expect(shrunk(g, 2027)).toBe(false);
      for (let y = 2028; y < 2033; y++) {
        const ev = eventIn(g, 'wildwest', y);
        if (!ev.sprint) {
          expect(champOf(ev, 'regional')).toBe('ara-west');
          continue;
        }
        n++;
        expect(champOf(ev, 'regional')).toBeNull();
        expect(pointsFor(ev, 'regional', 1)).toBe(0);
        expect(counts(ev)).toBe(false);
        expect(ranchRules(ev)).toBe(false);
        expect(ev.regional.miles).toBe(24);
        expect(ev.regional.late).toBeGreaterThan(ev.regional.fee);
      }
    }
    expect(n).toBeGreaterThan(20);
    expect(n).toBeLessThan(85);
  });
  it('runs one road twice each way', () => {
    for (let i = 0; i < 60; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `rev${i}` });
      if (!shrunk(g, 2028)) continue;
      const { g: h, e } = at(`rev${i}`, 'wildwest', 2028);
      R.beginRally(h, e);
      const st = h.rally!.stages,
        road = st[0].name.slice(0, -2);
      expect(st.map((s) => s.name)).toEqual([`${road} 1`, `${road} 2`, `${road} Reverse 1`, `${road} Reverse 2`]);
      expect(new Set(st.map((s) => s.miles))).toEqual(new Set([6]));
      expect(st.map((s) => s.loop)).toEqual([0, 0, 1, 1]);
      return;
    }
    throw new Error('never happened');
  });
  it('leaves seasons an older career has already planned alone', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'old' });
    delete g.shrink;
    g.day = 400;
    expect(migrate(structuredClone(g))!.shrink).toBe(2029);
  });
});
