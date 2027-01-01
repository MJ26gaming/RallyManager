import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { closeWhale, crewTable, crowned, given, LEAST, net, volunteerTable, whaleFactor, whaleOf, whaleTable } from '../src/sim/whale';
import type { EventReport, GameState } from '../src/sim/types';
import { career } from './bot';

const rep = (x: Partial<EventReport>) =>
  ({
    season: 2027,
    result: 'finished',
    miles: 100,
    time: 7200,
    worth: 7000,
    carName: '1990 Volkswagen Jetta 8V',
    crew: [],
    ...x,
  }) as unknown as EventReport;
const fresh = (): GameState => ({ ...newGame({ ...DEFAULT_SETUP, seed: 'whale' }), day: 200 });

describe('the Super Champio', () => {
  it('follows the one formula', () => {
    expect(whaleFactor(100, 50, 4000)).toBe(1.25);
    expect(whaleOf(rep({}))!.factor).toBeCloseTo((100 * 50) / (7000 - 3000));
    expect(net(1200)).toBe(LEAST);
  });
  it('guesses for a report from before cars had a worth, or a name', () => {
    expect(whaleOf(rep({ worth: undefined }))!.value).toBe(net(7500));
    expect(whaleOf(rep({ worth: undefined, carName: undefined }))!.value).toBe(net(9000));
  });
  it('adds up a year: all the miles, over all the hours, over the car they were done in', () => {
    const g = fresh();
    g.reports = [rep({}), rep({ miles: 50, time: 3600, worth: 13000, result: 'broke' }), rep({ season: 2026 })];
    const me = whaleTable(g).find((r) => r.you)!;
    expect(me.miles).toBe(150);
    expect(me.mph).toBeCloseTo(50);
    expect(me.value).toBeCloseTo((100 * 4000 + 50 * 10000) / 150);
    expect(me.factor).toBeCloseTo((150 * 50) / 6000);
  });
  it('has nobody in it who has not turned a wheel', () => {
    const g = fresh();
    g.reports = [rep({ miles: 0, time: 0, result: 'dns' })];
    expect(whaleTable(g)).toEqual([]);
  });
  it('favors a cheap car driven a long way over a quick one that cost a house', () => {
    const g = career({ seed: 'w1' }, {}, 2);
    expect(g.whales).toHaveLength(2);
    for (const x of g.whales!) {
      expect(x.of).toBeGreaterThan(60);
      expect(x.car).not.toMatch(/Rally[234]/);
      expect(x.factor).toBeGreaterThan(0.5);
      expect(x.factor).toBeLessThan(200);
    }
  }, 20000);
  it('crowns whoever is highest, and tells you', () => {
    const g = fresh();
    g.day = 365;
    g.reports = [rep({ miles: 900, time: 9 * 7200, worth: 3000 })];
    closeWhale(g, 2027);
    expect(g.whales![0].you).toEqual({ pos: 1, factor: expect.any(Number) });
    expect(crowned(g)).toBe(true);
    expect(g.milestones.champio).toBe(365);
    expect(g.mail[0].subject).toBe('You are the Super Champio');
    g.whales!.push({ ...g.whales![0], season: 2028, you: { pos: 4, factor: 1 } });
    expect(crowned(g)).toBe(false);
  });
});
describe('the other two', () => {
  it('counts the miles your crew kept you going', () => {
    const g = fresh();
    g.reports = [rep({ crew: ['Pat', 'Sam'] }), rep({ crew: ['Pat'], miles: 40 })];
    expect(crewTable(g).map((r) => [r.name, r.n])).toEqual([
      ['Pat', 140],
      ['Sam', 100],
    ]);
  });
  it('counts weekends given away, and only this year', () => {
    const g = fresh();
    g.trainingLog = [1, 30, 60, 90, 120, 150, 400].map((day) => ({ day, text: 'Volunteered at Somewhere: reputation +1' }));
    expect(given(g)).toBe(6);
    expect(volunteerTable(g)[0]).toMatchObject({ n: 6, yours: true });
    const jan = fresh();
    jan.day = 3;
    expect(volunteerTable(jan)).toEqual([]);
  });
  it('gives the same names every time it is asked', () => {
    expect(volunteerTable(fresh())).toEqual(volunteerTable(fresh()));
  });
});
