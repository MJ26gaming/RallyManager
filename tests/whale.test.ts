import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { closeWhale, crowned, net, sendValue, whaleFactor, whaleOf, whaleSeason } from '../src/sim/whale';
import type { EventReport, GameState } from '../src/sim/types';
import { EVENTS } from '../src/data/events';
import { career } from './bot';

const [A, B] = EVENTS,
  rep = (x: Partial<EventReport>) =>
    ({
      season: 2027,
      event: A.id,
      start: 50,
      result: 'finished',
      miles: 100,
      time: 7200,
      worth: 7000,
      carName: '1990 Volkswagen Jetta 8V',
      codriver: 'Lee',
      crew: [],
      ...x,
    }) as unknown as EventReport;
const fresh = (): GameState => ({ ...newGame({ ...DEFAULT_SETUP, seed: 'whale' }), day: 200, whaleIn: true });

describe('the Super Champio', () => {
  it('follows the one formula', () => {
    expect(whaleFactor(100, 50, 4000)).toBe(1.25);
    expect(whaleOf(rep({}))!.factor).toBeCloseTo((100 * 50) / (7000 - 3000));
    expect([10000, 6000, 5000, 1200].map(net)).toEqual([7000, 3000, 2500, 600]);
    expect(net(0)).toBeGreaterThan(0);
  });
  it('guesses for a report from before cars had a worth, or a name', () => {
    expect(whaleOf(rep({ worth: undefined }))!.value).toBe(net(7500));
    expect(whaleOf(rep({ worth: undefined, carName: undefined }))!.value).toBe(net(9000));
  });
  it('adds up the rallies, each with its own speed and its own car value, home or not', () => {
    const g = fresh();
    g.reports = [rep({}), rep({ event: B.id, miles: 50, time: 3000, worth: 13000, result: 'broke' }), rep({ season: 2026 })];
    const me = whaleSeason(g).drivers.find((r) => r.you)!;
    expect(me.miles).toBe(150);
    expect(me.factor).toBeCloseTo((100 * 50) / 4000 + (50 * 60) / 10000);
  });
  it('leaves you out until you send in a value, then counts what you already did', () => {
    const g = { ...fresh(), whaleIn: undefined };
    g.reports = [rep({ crew: ['Pat'] })];
    expect(whaleSeason(g)).toEqual({ drivers: [], codrivers: [], crew: [], volunteers: [] });
    sendValue(g);
    expect(whaleSeason(g).drivers.map((r) => r.you)).toEqual([true]);
    expect(whaleSeason(g).crew.map((r) => r.name)).toEqual(['Pat']);
    expect(() => sendValue(g)).toThrow();
  });
  it('has nobody in it who has not turned a wheel', () => {
    const g = fresh();
    g.reports = [rep({ miles: 0, time: 0, result: 'dns' })];
    expect(whaleSeason(g).drivers).toEqual([]);
  });
  it('comes out about where the real one does', () => {
    const g = career({ seed: 'w1' }, {}, 2);
    expect(g.whales).toHaveLength(2);
    for (const x of g.whales!) {
      expect(x.of).toBeGreaterThan(80);
      expect(x.of).toBeLessThan(150);
      expect(x.car).not.toMatch(/Rally[234]/);
      expect(x.factor).toBeGreaterThan(2);
      expect(x.factor).toBeLessThan(12);
    }
  }, 20000);
  it('crowns whoever is highest, and tells you', () => {
    const g = fresh();
    g.day = 365;
    g.reports = [rep({ miles: 900, time: 9 * 7200, worth: 3000 })];
    closeWhale(g, 2027);
    expect(g.whales![0].you).toEqual({ pos: 1, factor: expect.any(Number) });
    expect(g.whales![0].co).toEqual({ name: 'Lee', yours: true });
    expect(crowned(g)).toBe(true);
    expect(g.milestones.champio).toBe(365);
    expect(g.mail[0].subject).toBe('You are the Super Champio');
    g.whales!.push({ ...g.whales![0], season: 2028, you: { pos: 4, factor: 1 } });
    expect(crowned(g)).toBe(false);
  });
});
describe('the other three', () => {
  it('gives co-drivers and crew what their car got', () => {
    const g = fresh();
    g.reports = [rep({ crew: ['Pat', 'Sam'] }), rep({ event: B.id, crew: ['Pat'], codriver: 'Kim' })];
    const s = whaleSeason(g);
    expect(s.crew.map((r) => [r.name, r.n, r.factor])).toEqual([
      ['Pat', 2, 2.5],
      ['Sam', 1, 1.25],
    ]);
    expect(s.codrivers.map((r) => [r.name, r.factor])).toEqual([
      ['Lee', 1.25],
      ['Kim', 1.25],
    ]);
  });
  it('gives volunteers the best of the weekend, this year only', () => {
    const g = fresh();
    g.reports = [rep({}), rep({ event: B.id, miles: 40 })];
    g.trainingLog = [
      { day: 60, text: `Volunteered at ${A.name}: reputation +1` },
      { day: 400, text: `Volunteered at ${B.name}: reputation +1` },
    ];
    expect(whaleSeason(g).volunteers.find((v) => v.yours)).toMatchObject({ n: 1, factor: 1.25 });
  });
  it('pays the least of the others for a rally nobody was scored at', () => {
    const g = fresh();
    g.reports = [rep({})];
    g.trainingLog = [{ day: 60, text: `Volunteered at ${B.name}: reputation +1` }];
    expect(whaleSeason(g).volunteers.find((v) => v.yours)!.factor).toBeCloseTo(1.25);
  });
  it('says the same thing every time it is asked', () => {
    const g = career({ seed: 'w1' }, {}, 1);
    expect(whaleSeason(g, 2027)).toEqual(whaleSeason(g, 2027));
  }, 20000);
});
