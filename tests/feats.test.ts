import { describe, expect, it } from 'vitest';
import { earn, FEAT_GROUPS, FEATS, featRows, nearest } from '../src/sim/feats';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { advanceTime } from '../src/sim/tick';
import type { EventReport, GameState } from '../src/sim/types';

const start = (seed: string) => newGame({ ...DEFAULT_SETUP, seed });
const rep = (p: Partial<EventReport>, i = 0): EventReport =>
  ({
    id: `r${i}`,
    entry: `e${i}`,
    event: 'acre',
    name: 'A',
    start: 10 + i,
    season: 2027,
    level: 'regional',
    cls: 'L2WD',
    carName: '1996 Volkswagen Jetta',
    car: 'c',
    codriver: 'Pat',
    crew: [],
    result: 'finished',
    why: '',
    pos: 5,
    of: 9,
    overall: 20,
    overallOf: 30,
    time: 3000,
    penalties: 10,
    miles: 50,
    milesTotal: 50,
    stagesDone: 8,
    stagesTotal: 8,
    costs: [],
    total: 3000,
    standings: [],
    log: [],
    ...p,
  }) as EventReport;
const ids = (g: GameState) => Object.keys(g.feats ?? {});
const has = (rs: Partial<EventReport>[], id: string) => {
  const g = start('h');
  earn(g);
  g.reports = rs.map((r, i) => rep(r, i));
  earn(g);
  return ids(g).includes(id);
};
describe('achievements', () => {
  it('are well formed, and all start out undone', () => {
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length);
    expect(new Set(FEATS.map((f) => f.name)).size).toBe(FEATS.length);
    for (const f of FEATS) {
      expect(FEAT_GROUPS).toContain(f.group);
      expect(f.of).toBeGreaterThan(0);
    }
    const g = start('new');
    expect(earn(g)).toEqual([]);
    expect(g.mail.filter((m) => m.from === 'Scrapbook')).toHaveLength(0);
    for (const r of featRows(g)) {
      expect(Number.isFinite(r.share), r.f.id).toBe(true);
      expect(r.share, r.f.id).toBeLessThan(1);
    }
    expect(nearest(g, 5)).toHaveLength(5);
  });
  it('are written down once and never taken back', () => {
    const g = start('once');
    earn(g);
    g.wrenched = 205;
    expect(earn(g).map((f) => f.id)).toContain('hours');
    expect(g.mail[0].from).toBe('Scrapbook');
    const day = g.feats!.hours;
    g.wrenched = 0;
    g.day += 9;
    expect(earn(g)).toEqual([]);
    expect(g.feats!.hours).toBe(day);
  });
  it('give nothing away but a line of mail', () => {
    const g = start('free');
    earn(g);
    g.reports = [rep({ pos: 1, overall: 1 })];
    const { cash, rep: r, rng } = g,
      l = g.ledger.length;
    expect(earn(g).length).toBeGreaterThan(0);
    expect([g.cash, g.rep, g.rng, g.ledger.length]).toEqual([cash, r, rng, l]);
  });
  it('record an old career together, with the days it remembers', () => {
    const g = start('old');
    g.day = 400;
    g.milestones.finish = 120;
    g.reports = [rep({}), rep({ result: 'broke', stagesDone: 0 }, 1)];
    const got = earn(g);
    expect(got.length).toBeGreaterThan(2);
    expect(g.feats!.finish).toBe(120);
    expect(g.feats!.one).toBe(11);
    expect(g.feats!.broke).toBe(11);
    g.feats = undefined;
    g.wrenched = 300;
    earn(g);
    expect(g.feats!.hours).toBe(-1);
    g.mail = g.mail.slice(1);
    expect(g.mail.filter((m) => m.from === 'Scrapbook')).toHaveLength(1);
  });
  it('notice the right things', () => {
    expect(
      has(
        [
          {
            pos: 1,
            standings: [
              { name: 'You', car: '', time: 100, you: true },
              { name: 'B', car: '', time: 104, you: false },
            ],
          },
        ],
        'photo',
      ),
    ).toBe(true);
    expect(
      has(
        [
          {
            pos: 2,
            standings: [
              { name: 'B', car: '', time: 96, you: false },
              { name: 'You', car: '', time: 100, you: true },
            ],
          },
        ],
        'photo',
      ),
    ).toBe(false);
    expect(has([{ pos: 2 }, { pos: 3 }, { result: 'broke', pos: 0 }, { pos: 1 }], 'hat')).toBe(false);
    expect(has([{ pos: 2 }, { pos: 3 }, { pos: 1 }], 'hat')).toBe(true);
    expect(
      has(
        [
          { pos: 1, of: 3 },
          { pos: 1, of: 3 },
          { pos: 1, of: 3 },
        ],
        'hat',
      ),
    ).toBe(false);
    expect(has([{ pos: 9, of: 9 }], 'last')).toBe(true);
    expect(has([{ pos: 2, of: 2 }], 'last')).toBe(false);
    expect(has([{ result: 'broke' }, { result: 'crashed' }, { result: 'broke' }], 'three')).toBe(true);
    expect(has([{ result: 'dns', stagesDone: 0 }], 'one')).toBe(false);
    expect(has([{ costs: [{ cat: 'Car rental', amt: 900 }] }], 'rent')).toBe(true);
    expect(has([{ cls: 'L2WD' }, { cls: 'O2WD' }, { cls: 'L4WD' }], 'classes')).toBe(true);
    expect(has([{ pos: 2, carName: '2003 Ford Crown Victoria Police Interceptor' }], 'odd')).toBe(true);
  });
  it('are dated to the day while time passes, and only once tracking has begun', () => {
    const g = start('day');
    advanceTime(g, 3, false);
    expect(g.feats).toBeUndefined();
    earn(g);
    g.wrenched = 250;
    const d = g.day;
    g.decisions = [];
    advanceTime(g, 3, false);
    expect(g.feats!.hours).toBe(d + 1);
  });
});
