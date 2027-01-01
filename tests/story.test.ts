import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../src/data/cars';
import { yearOf } from '../src/sim/dates';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { asText, review } from '../src/sim/review';
import { farewell, letGo, lifeOf, markLife, routine, seenAgain, spanWord } from '../src/sim/story';
import { advanceTime, rallySpend } from '../src/sim/tick';
import { addTask, buyCar, newListing, sellNow } from '../src/sim/vehicles';
import type { EventReport, GameState } from '../src/sim/types';
import { career, SENSIBLE } from './bot';

const owner = (seed: string) => {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 40000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  return g;
};
const rep = (g: GameState, x: Partial<EventReport>) =>
  ({
    id: `r${g.reports.length}`,
    season: 2027,
    start: 60,
    car: g.cars[0]?.id,
    name: 'Somewhere Rally',
    result: 'finished',
    pos: 2,
    of: 9,
    miles: 60,
    total: 2400,
    cls: 'L2WD',
    codriver: 'Sam Reed',
    crew: [],
    time: 3600,
    pto: 2,
    ...x,
  }) as EventReport;
describe('a car has a life', () => {
  it('has a believable past: built after it was made, in order, and before you', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'past' });
    for (const id of ['jetta', 'brz', 'civic', 'wrx'])
      for (let i = 0; i < 12; i++) {
        const m = CAR_BY_ID[id];
        if (!m) continue;
        const c = newListing(g, m).car,
          d = c.history.map((h) => h.day);
        expect(d).toEqual([...d].sort((a, b) => a - b));
        expect(yearOf(d[0])).toBeGreaterThanOrEqual(c.year - 1);
        expect(Math.max(...d)).toBeLessThanOrEqual(g.day);
        expect(c.before!.owners).toBeGreaterThan(0);
        expect(c.history[0].text).toMatch(/^Built into a rally car/);
      }
  });
  it('does not change the market it is printed on', () => {
    const a = newGame({ ...DEFAULT_SETUP, seed: 'same' }),
      b = newGame({ ...DEFAULT_SETUP, seed: 'same' });
    newListing(a, CAR_BY_ID.jetta);
    newListing(b, CAR_BY_ID.jetta);
    expect(a.rng).toBe(b.rng);
  });
  it('remembers how it was, and counts your hours on it', () => {
    const g = owner('hours'),
      c = g.cars[0];
    expect(c.fresh!.engine).toBe(Math.round(c.comps.engine.known));
    c.readyDay = 0;
    addTask(g, 'inspect');
    for (let i = 0; i < 20 && g.tasks.length; i++) advanceTime(g, 1, false);
    expect(lifeOf(g, c).hours).toBeGreaterThan(1);
    expect(lifeOf(g, c).hours).toBeLessThanOrEqual(g.wrenched!);
    expect(lifeOf(g, c).into).toBeGreaterThan(c.paid);
  });
  it('marks round numbers once', () => {
    const g = owner('miles'),
      c = g.cars[0];
    c.stageMiles = 110;
    markLife(g, c, 40);
    c.stageMiles = 130;
    markLife(g, c, 20);
    expect(c.history.filter((h) => h.text.includes('100 stage miles'))).toHaveLength(1);
    for (let i = 0; i < 4; i++) g.reports.push(rep(g, {}));
    markLife(g, c, 0);
    expect(c.history.some((h) => h.text === 'Rally number 5 with you.')).toBe(true);
  });
  it('says what you are selling, keeps a record, and hears of it once more', () => {
    const g = owner('bye'),
      c = g.cars[0];
    c.nick = 'Dolores';
    expect(farewell(g, c)).toMatch(/never raced/);
    g.reports.push(rep(g, {}), rep(g, { result: 'broke', pos: 0 }));
    c.stageMiles = 97;
    c.readyDay = 0;
    g.day = 200;
    expect(farewell(g, c)).toMatch(/2 rallies, 97 stage miles/);
    expect(farewell(g, c)).toContain('P2 of 9');
    sellNow(g, c.id);
    expect(g.cars).toHaveLength(0);
    expect(g.gone![0]).toMatchObject({ nick: 'Dolores', starts: 2, fins: 1, miles: 97 });
    expect(g.gone![0].got).toBeGreaterThan(0);
    const had = () => g.mail.filter((m) => m.subject === 'Your old car').length;
    for (g.day = 201; g.day < 1400; g.day++) seenAgain(g);
    expect(had()).toBe(1);
    expect(g.mail.find((m) => m.subject === 'Your old car')!.body).toContain('Dolores');
  });
  it('leaves co-owned money to the co-owner in the record', () => {
    const g = owner('co'),
      c = g.cars[0];
    letGo(g, c, 1234);
    expect(g.gone![0].got).toBe(1234);
  });
  it('keeps services out of the story', () => {
    expect(routine('Engine serviced, 40 to 60.')).toBe(true);
    expect(routine('Major crash on SS4, Somewhere.')).toBe(false);
    expect(spanWord(1)).toBe('1 day');
    expect(spanWord(800)).toBe('2 years and 2 months');
  });
  it('gives older saves the hours when there was only ever one car', () => {
    const g = owner('mig');
    g.wrenched = 88;
    delete g.cars[0].worked;
    delete g.cars[0].fresh;
    migrate(g);
    expect(g.cars[0].worked!.h).toBe(88);
    expect(lifeOf(g, g.cars[0]).hours).toBe(88);
  });
});
describe('a season told back', () => {
  it('matches the ledger and the reports', () => {
    const g = owner('rev');
    g.reports.push(
      rep(g, { name: 'A', total: 1500 }),
      rep(g, { name: 'B', result: 'retired', why: 'Cooling on SS3', total: 3100, miles: 20 }),
    );
    g.wrenched = 41;
    g.day = 363;
    g.cars[0].comps.drivetrain.known = 20;
    for (const k of ['engine', 'suspension', 'brakes', 'cooling', 'steering', 'chassis'] as const) g.cars[0].comps[k].known = 80;
    for (let i = 0; i < 20 && !g.seasons.length; i++) {
      g.decisions = [];
      advanceTime(g, 1, false);
    }
    const r = review(g, 2027),
      t = r.text.join(' ');
    expect(r.spend).toBe(rallySpend(g, 2027));
    expect(t).toContain('80 competitive miles');
    expect(t).toContain('finished one rally');
    expect(t).toContain('retired from one');
    expect(t).toMatch(/4\d hours working on the car/);
    expect(t).toContain('a gearbox that probably will not make another event');
    expect(t).toContain('The dearest weekend was B');
    expect(g.review).toBe(2027);
    expect(g.wrenchedAt).toBe(g.wrenched);
    expect(g.mail.find((m) => m.subject === '2027 season in review')!.body).toBe(t);
    expect(asText(g, r)).toContain('B: Cooling on SS3');
  });
  it('has something to say about a year with nothing in it, and a year from an older save', () => {
    const g = owner('none');
    expect(review(g, 2027).text[0]).toMatch(/did not start one/);
    g.reports.push(rep(g, {}));
    g.seasons.push({ year: 2027, cash: 1, events: 1, finishes: 1, spend: 1, miles: 60, best: '' });
    expect(review(g, 2027).text.join(' ')).not.toMatch(/undefined|NaN/);
  });
  it('reads well after real careers', () => {
    const g = career({ seed: 'story' }, SENSIBLE, 2);
    expect(g.seasons.length).toBeGreaterThan(0);
    for (const s of g.seasons) expect(review(g, s.year).text.join(' ')).not.toMatch(/undefined|NaN|  /);
  });
});
