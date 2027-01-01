import { describe, expect, it } from 'vitest';
import { checkDeals, pitchOdds, signDeal } from '../src/sim/career';
import { forecast } from '../src/sim/forecast';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan } from '../src/sim/plan';
import { attention, fans, finishPost, startPost, topicBlock } from '../src/sim/posts';
import { commit, imagine } from '../src/sim/slate';
import { advanceTime } from '../src/sim/tick';
import { buyCar } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';

const start = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 40000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  return g;
};
describe('trying out a season', () => {
  it('changes nothing until you say so, and then does what it showed', () => {
    const g = start('im'),
      a = addPlan(g, 'acre', 2027, 'regional'),
      was = JSON.stringify(g),
      m = imagine(g, [a.id], [{ event: 'mor', season: 2027 }]);
    expect(JSON.stringify(g)).toBe(was);
    expect(m.entries.map((e) => e.event)).toEqual(['mor']);
    const shown = forecast(m);
    commit(g, [a.id], [{ event: 'mor', season: 2027 }]);
    const now = forecast(g);
    expect(g.entries.filter((e) => e.status === 'planned').map((e) => e.event)).toEqual(['mor']);
    expect(now.end).toBeCloseTo(shown.end, 0);
    expect(now.ptoEnd).toBeCloseTo(shown.ptoEnd);
  });
  it('forgets a trial rally once its date has gone', () => {
    const g = start('gone');
    g.day = 200;
    const x = [{ event: 'acre', season: 2027 }];
    expect(imagine(g, [], x).entries).toHaveLength(0);
    commit(g, [], x);
    expect(g.entries).toHaveLength(0);
  });
  it('never drops a rally you have entered', () => {
    const g = start('en'),
      a = addPlan(g, 'acre', 2027, 'regional');
    a.status = 'entered';
    a.paidDay = 0;
    commit(g, [a.id], []);
    expect(a.status).toBe('entered');
  });
});
describe('posting about it', () => {
  it('needs something to say, takes an evening, and brings people in', () => {
    const g = start('po');
    expect(topicBlock(g, 'weekend')).toBeTruthy();
    expect(topicBlock(g, 'bill')).toBeTruthy();
    g.cars[0].readyDay = 0;
    const had = fans(g);
    startPost(g, 'garage');
    expect(() => startPost(g, 'garage')).toThrow();
    for (let i = 0; i < 30 && g.posted === undefined; i++) advanceTime(g, 1, false);
    expect(g.posted).toBeDefined();
    expect(fans(g)).toBeGreaterThan(had);
  });
  it('works less well every day than every month', () => {
    const run = (gap: number) => {
      const g = start('gap');
      for (let i = 0; i < 12; i++) {
        g.day += gap;
        finishPost(g, 'garage');
      }
      return fans(g);
    };
    expect(run(30)).toBeGreaterThan(run(1) * 1.3);
    const g = start('at');
    expect(attention(g)).toBe(1);
    finishPost(g, 'garage');
    expect(attention(g)).toBe(0.2);
  });
  it('helps with a business that wants to be seen, which then expects it', () => {
    const g = start('sp'),
      s = g.sponsors[0];
    s.wants = 'exposure';
    const p = pitchOdds(g, s).p;
    g.fans = 4000;
    expect(pitchOdds(g, s).p).toBeGreaterThan(p + 0.05);
    g.fans = 1e7;
    expect(pitchOdds(g, s).p).toBeLessThan(p + 0.13);
    const end = (posts: number) => {
      const h: GameState = structuredClone(g),
        x = h.sponsors[0];
      signDeal(h, x);
      expect(x.deal!.needPosts).toBe(4);
      Object.assign(x.deal!, { events: 2, shows: 1, posts, until: h.day });
      checkDeals(h);
      return !!x.deal;
    };
    expect(end(4)).toBe(true);
    expect(end(1)).toBe(false);
  });
  it('leaves deals from older saves alone', () => {
    const g = start('old'),
      s = g.sponsors[0];
    signDeal(g, s);
    delete s.deal!.needPosts;
    Object.assign(s.deal!, { events: 3, shows: 1, until: g.day });
    checkDeals(g);
    expect(s.deal).not.toBeNull();
  });
});
