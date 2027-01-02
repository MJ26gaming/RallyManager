import { describe, expect, it } from 'vitest';
import { ASK, OUTLET, type Voice } from '../src/data/press';
import { SCHOOLS } from '../src/data/events';
import { pitchOdds } from '../src/sim/career';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { crewPull, image, interest, noticedBy, pressDay, sponsorPull } from '../src/sim/press';
import { resolveDecision } from '../src/sim/tick';
import type { EventReport, GameState } from '../src/sim/types';
import { career, SENSIBLE } from './bot';
import { unsound } from './sound';

const game = (seed = 'press') => newGame({ ...DEFAULT_SETUP, seed });
const report = (g: GameState, x: Partial<EventReport> = {}) => {
  const r = {
    id: `r${g.reports.length}`,
    entry: 'e',
    event: 'x',
    name: 'Sinkhole Rally',
    start: g.day - 1,
    season: 2027,
    level: 'national',
    carName: '1991 Volkswagen Jetta',
    car: 'none',
    codriver: g.people[0].name,
    crew: [g.people[1].name],
    result: 'finished',
    pos: 1,
    of: 9,
    standings: [
      { name: 'You', car: '', time: 1, you: true },
      { name: g.rivals[0].name, car: '', time: 2, you: false },
    ],
    ...x,
  } as unknown as EventReport;
  g.reports.push(r);
  return r;
};
/** Have them call about a rally, and give the answer in that voice. */
function talk(g: GameState, v: Voice, x: Partial<EventReport> = {}) {
  const r = report(g, x);
  (g.press ??= { said: [] }).due = { day: g.day, report: r.id };
  pressDay(g);
  const d = g.decisions[0],
    i = d.choices.findIndex((c) => c.fx[0]?.t === 'press' && c.fx[0].v === v);
  expect(i).toBeGreaterThanOrEqual(0);
  resolveDecision(g, d.id, i);
  return r;
}
describe('interviews', () => {
  it('want winners more than people who came ninth', () => {
    const g = game();
    expect(interest(g, report(g))).toBeGreaterThan(interest(g, report(g, { pos: 7 })) * 2);
    expect(interest(g, report(g, { result: 'dns' }))).toBe(0);
  });
  it('come more easily to people who went to their school', () => {
    const g = game(),
      r = report(g, { pos: 7 }),
      was = interest(g, r);
    expect(SCHOOLS.some((s) => s.name === `${OUTLET} Rally School`)).toBe(true);
    g.trainingLog.unshift({ day: 0, text: `${OUTLET} Rally School: Car control +11.0` });
    expect(interest(g, r)).toBeGreaterThan(was + 0.1);
  });
  it('have an answer for everything, with nothing left unfilled', () => {
    const shapes: Partial<EventReport>[] = [{}, { pos: 3 }, { pos: 7 }, { result: 'crashed' }, { result: 'broke' }, { standings: [] }];
    for (const s of shapes)
      for (let k = 0; k < 12; k++) {
        const g = game(`q${k}`);
        report(g, { pos: 8 });
        const r = report(g, s);
        g.press = { said: [], due: { day: g.day, report: r.id } };
        pressDay(g);
        const d = g.decisions[0];
        expect(d.title).toContain(OUTLET);
        expect(d.choices.length).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < d.choices.length; i++) {
          const c = structuredClone(g);
          resolveDecision(c, d.id, i);
          expect(JSON.stringify([d, c.mail, c.press])).not.toMatch(/\{\w+\}|undefined|NaN/);
          expect(unsound(c)).toEqual([]);
        }
      }
    for (const a of Object.values(ASK)) for (const x of a.a) expect(a.head[x.v].length).toBeGreaterThan(5);
  });
  it('make you known for something, which fades', () => {
    const g = game();
    expect(image(g)).toBeNull();
    for (let i = 0; i < 4; i++) {
      talk(g, 'humble', { result: 'crashed' });
      g.day += 50;
    }
    const s = image(g)!;
    expect(['humble', 'loud']).toContain(s.v);
    g.press!.said = g.press!.said.map((x) => ({ ...x, v: 'humble' }));
    expect(image(g)!.v).toBe('humble');
    expect(crewPull(g)).toBeGreaterThan(0.03);
    g.day += 700;
    expect(image(g)).toBeNull();
    expect(crewPull(g)).toBe(0);
  });
  it('suit some businesses and put others off, and say so', () => {
    const g = game();
    for (let i = 0; i < 4; i++) {
      talk(g, 'loud');
      g.day += 20;
    }
    expect(crewPull(g)).toBeLessThan(0);
    const c = g.sponsors.find((s) => s.wants === 'community')!,
      r = g.sponsors.find((s) => s.wants === 'results')!;
    expect(sponsorPull(g, c)).toBeLessThan(0);
    expect(sponsorPull(g, r)).toBeGreaterThan(0);
    expect(pitchOdds(g, c).reasons.join()).toContain('does not help');
  });
  it('are remembered by the person you were rude about', () => {
    const g = game(),
      had = g.rivals[0].grudge ?? 0;
    talk(g, 'loud');
    expect(g.rivals[0].grudge).toBe(had + 1);
  });
  it('are not for everybody, and not every weekend', () => {
    const g = game();
    g.reports = [];
    for (let i = 0; i < 20; i++) {
      noticedBy(g, report(g));
      g.day += 10;
      pressDay(g);
      g.decisions = [];
    }
    expect(g.press!.last).toBeDefined();
    let n = 0;
    for (const seed of ['a', 'b', 'c']) {
      const c = career({ seed }, SENSIBLE, 3);
      n += c.press?.said.length ?? 0;
      expect(c.press?.said.length ?? 0).toBeLessThanOrEqual(12);
    }
    expect(n).toBeGreaterThan(0);
  });
});
