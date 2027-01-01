import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import type { Entry, EventReport, GameState } from '../src/sim/types';
import { acted, back, blank, dateKey, refused, scrub, see, spend, summary, timer, type PlayLog } from '../src/ui/playlog';

const fresh = (seed = 'play') => {
  const g = newGame({ ...DEFAULT_SETUP, seed, driver: 'Zed Quill', team: 'Zebra Motorsport' });
  g.cars = [];
  return g;
};
const entry = (id: string, x: Partial<Entry>) => ({ id, status: 'entered', paidDay: 1, ...x }) as Entry;
const rep = (x: Partial<EventReport>) => ({ entry: 'a', result: 'finished', start: 50, ...x }) as EventReport;
const at = (d: string, h = 12) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`);
const wait = (l: PlayLog, secs: number) => spend(l, secs, 'map', at('2027-01-01'), true);

describe('playtest steps', () => {
  it('times each first, once', () => {
    const g = fresh();
    let l = see(wait(blank(), 60), g);
    expect(l.marks).toEqual({ career: 60 });
    g.entries = [entry('a', {})];
    l = see(wait(l, 300), g);
    l = see(wait(l, 300), g);
    expect(l.marks.entered).toBe(360);
  });
  it('counts a rental as a car when it is booked, not when the entry is', () => {
    const g = fresh();
    let l = see(blank(), g);
    g.entries = [entry('a', { status: 'planned', paidDay: -1, rental: { kind: 'team' } as Entry['rental'] })];
    l = see(wait(l, 90), g);
    expect(l.marks.car).toBe(90);
    expect(l.marks.entered).toBeUndefined();
  });
  it('does not call a place on the waiting list an entry', () => {
    const g = fresh();
    let l = see(blank(), g);
    g.entries = [entry('a', { wait: { place: 9, day: 40 } as Entry['wait'] })];
    l = see(l, g);
    expect(l.marks.entered).toBeUndefined();
    delete g.entries[0].wait;
    expect(see(wait(l, 30), g).marks.entered).toBe(30);
  });
  it('has not left until the car is on the road', () => {
    const g = fresh(),
      l = see(blank(), g);
    g.rally = { phase: 'loadout' } as GameState['rally'];
    expect(see(l, g).marks.started).toBeUndefined();
    g.rally = { phase: 'tech' } as GameState['rally'];
    expect(see(l, g).marks.started).toBe(0);
  });
  it('tells signing up again from driving one booked beforehand, even after both are run', () => {
    const g = fresh(),
      l = see(blank(), g);
    g.reports = [rep({}), rep({ entry: 'b', start: 90 })];
    g.entries = [entry('a', { status: 'done' }), entry('b', { status: 'done', paidDay: 20 })];
    const m = see(l, g).marks;
    expect(m.again).toBeUndefined();
    expect(m.second).toBe(0);
    g.entries[1].paidDay = 60;
    expect(see(l, g).marks.again).toBe(0);
  });
  it('does not credit the tester with a career they opened half way', () => {
    const g = fresh();
    g.day = 200;
    g.reports = [rep({})];
    let l = see(wait(blank(), 45), g);
    expect(l.marks).toEqual({});
    expect(summary(l, '1')).toMatch(/Careers started: 0, and 1 opened/);
    g.reports.push(rep({ entry: 'b', start: 180 }));
    l = see(l, g);
    expect(l.marks.second).toBe(45);
    expect(l.marks.finished).toBeUndefined();
  });
  it('says when a career began with a car', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'car' });
    g.cars = [{} as GameState['cars'][0]];
    expect(summary(see(blank(), g), '1')).toContain('Got a car: had one from the start');
  });
  it('reports one career as the furthest, not the best of each', () => {
    const a = fresh('a'),
      b = fresh('b');
    b.id = `${a.id}-b`;
    a.reports = [];
    let l = see(see(blank(), a), b);
    a.reports = [rep({})];
    b.reports = [rep({ result: 'crashed' })];
    l = see(see(l, a), b);
    expect(summary(l, '1')).toContain('Furthest career: 1 rallies, 1 finished, 0 not finished');
  });
});
describe('coming back', () => {
  const sit = (l: PlayLog, when: Date, acts: number) => {
    let x = spend(l, 60, 'map', when, true);
    for (let i = 0; i < acts; i++) x = acted(x, when);
    return x;
  };
  it('needs somebody to play, not just to open it', () => {
    let l = sit(blank(), at('2027-01-31'), 10);
    l = spend(l, 600, 'title', at('2027-02-01'), false);
    expect(back(l)).toBe('Not yet');
    expect(back(sit(l, at('2027-02-01'), 1))).toBe('Not yet');
    expect(back(sit(l, at('2027-02-01'), 5))).toMatch(/^The next day/);
  });
  it('does not count playing past midnight', () => {
    let l = sit(blank(), at('2027-03-05', 23), 10);
    l = sit(l, new Date(at('2027-03-05', 23).getTime() + 2 * 3600 * 1000), 10);
    expect(back(l)).toBe('Not yet');
  });
  it('tells this evening from next week', () => {
    const l = sit(blank(), at('2027-01-28', 9), 5);
    expect(back(sit(l, at('2027-01-28', 20), 5))).toMatch(/^Later the same day/);
    expect(back(sit(l, at('2027-02-04'), 5))).toMatch(/^After 7 days/);
    expect(dateKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
describe('the clock', () => {
  const run = (f: (t: ReturnType<typeof timer>) => void) => {
    let s = 0;
    f(timer(90000, (x) => (s += x)));
    return Math.round(s * 1000) / 1000;
  };
  it('keeps the seconds between screens', () => {
    expect(
      run((t) => {
        t.touch(0);
        for (let i = 1; i <= 15; i++) {
          t.flush(i * 4000);
          t.touch(i * 4000);
        }
      }),
    ).toBe(60);
  });
  it('stops counting when nobody touches it, and does not bill them for the gap', () => {
    expect(
      run((t) => {
        t.touch(0);
        t.flush(5000);
        t.flush(600000);
        t.touch(900000);
        t.flush(910000);
      }),
    ).toBe(100);
  });
  it('counts nothing before the first touch or while hidden', () => {
    expect(run((t) => t.flush(60000))).toBe(0);
    expect(
      run((t) => {
        t.touch(0);
        t.show(false, 10000);
        t.flush(40000);
        t.show(true, 50000);
        t.flush(55000);
      }),
    ).toBe(15);
  });
});
describe('the summary', () => {
  it('carries the notes and leaves out names they typed', () => {
    const g = fresh(),
      said = scrub('Zebra Motorsport cannot enter. Zed Quill needs a helmet.', g);
    let l = refused(refused(see(blank(), g), said), said);
    l = { ...l, notes: [{ at: 700, ask: 'word', text: 'recce', screen: 'rally, recce', day: 'Mar 3 2027' }] };
    const t = summary(l, '9.9');
    expect(t).toContain('2 × … cannot enter. … needs a helmet.');
    expect(t).toContain('12 min, rally, recce, Mar 3 2027. What does this mean? "recce"');
    expect(t).not.toMatch(/Quill|Zebra|Kansas/);
  });
});
