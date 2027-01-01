import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import type { Entry, EventReport, GameState } from '../src/sim/types';
import { back, blank, dateKey, refused, see, spend, summary } from '../src/ui/playlog';

const fresh = () => newGame({ ...DEFAULT_SETUP, seed: 'play', driver: 'Zed Quill', team: 'Zebra Motorsport' });
const entry = (id: string, x: Partial<Entry>) => ({ id, status: 'entered', paidDay: 1, ...x }) as Entry;
const rep = (x: Partial<EventReport>) => ({ entry: 'a', result: 'finished', start: 50, ...x }) as EventReport;

describe('playtest notes', () => {
  it('times each first, once', () => {
    const g = fresh();
    g.cars = [];
    let l = see(spend(blank(), 60, 'title', '2027-01-01'), g);
    expect(l.marks).toEqual({ career: 60 });
    g.entries = [entry('a', {})];
    l = see(spend(l, 300, 'map', '2027-01-01'), g);
    expect(l.marks.entered).toBe(360);
    expect(l.marks.car).toBeUndefined();
    l = see(spend(l, 300, 'map', '2027-01-01'), g);
    expect(l.marks.entered).toBe(360);
    expect(l.careers).toHaveLength(1);
  });
  it('counts a rental as having a car, and a DNF as not finishing', () => {
    const g: GameState = fresh();
    g.cars = [];
    g.entries = [entry('a', { rental: { kind: 'spare' } as Entry['rental'] })];
    g.reports = [rep({ result: 'crashed' })];
    const l = see(blank(), g);
    expect(l.marks.car).toBe(0);
    expect(l.marks.started).toBe(0);
    expect(l.marks.finished).toBeUndefined();
    expect(l.far).toMatchObject({ reports: 1, finishes: 0, dnf: 1 });
  });
  it('only counts another rally if they signed up after the first', () => {
    const g = fresh();
    g.reports = [rep({})];
    g.entries = [entry('a', { status: 'done' }), entry('b', { paidDay: 20 })];
    expect(see(blank(), g).marks.again).toBeUndefined();
    g.entries[1].paidDay = 60;
    expect(see(blank(), g).marks.again).toBe(0);
  });
  it('knows the next day from next week, across a month end', () => {
    const on = (...ds: string[]) => ds.reduce((l, d) => spend(l, 5, 'map', d), blank());
    expect(back(on('2027-01-31'))).toBe('Not yet');
    expect(back(on('2027-01-31', '2027-02-01'))).toContain('next day');
    expect(back(on('2027-01-28', '2027-02-04'))).toContain('7 days');
    expect(dateKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
  it('writes a summary with the notes and without the tester', () => {
    const g = fresh();
    let l = refused(refused(see(blank(), g), 'You need a helmet.'), 'You need a helmet.');
    l = { ...l, notes: [{ at: 700, ask: 'word', text: 'recce', screen: 'rally', day: 'Mar 3 2027' }] };
    const t = summary(l, '9.9');
    expect(t).toContain('2 × You need a helmet.');
    expect(t).toContain('12 min, rally, Mar 3 2027. What does this mean? "recce"');
    expect(t).not.toMatch(/Quill|Zebra|Kansas/);
  });
});
