import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID, EVENTS, EVERY } from '../src/data/events';
import { CITIES, road, roadTo } from '../src/data/geo';
import { LATER } from '../src/data/later';
import { HOMES } from '../src/data/moves';
import { PAST } from '../src/data/past';
import { newCalendar } from '../src/sim/calls';
import { dayFrom, eventDates, fmtShort, yearOf, ymd } from '../src/sim/dates';
import { eventIn, eventsIn, fire, frozen, homeIn, lifeOf, offWhy, shutdown, thaw } from '../src/sim/editions';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { hash } from '../src/sim/rng';
import { addPlan, towTime } from '../src/sim/plan';

const world = (seed: number) => ({ seed: seed * 7919, vary: 2027, shrink: 2028, moved: 2028 });
const mon = (day: number) => fmtShort(day).slice(0, 3);
/** The first career and season in which something is true. */
const find = (ok: (g: ReturnType<typeof world>, y: number) => boolean) => {
  for (let s = 1; s < 400; s++) for (let y = 2028; y < 2036; y++) if (ok(world(s), y)) return { g: world(s), y };
  throw new Error('never happens');
};
describe('rallies move and stay moved', () => {
  it('starts every career with the published calendar', () => {
    for (let s = 1; s < 40; s++)
      for (const ev of eventsIn(world(s), 2027)) {
        expect(ev.town).toBe(EVENT_BY_ID[ev.id].town);
        expect(eventDates(ev, 2027)).toEqual(eventDates(EVENT_BY_ID[ev.id], 2027));
      }
  });
  it('changes the town, the month, the tow and the weather together', () => {
    const { g, y } = find((w, s) => homeIn(w, 'rmr', s).since === s && homeIn(w, 'rmr', s).at === 1),
      ev = eventIn(g, 'rmr', y),
      d = eventDates(ev, y);
    expect(ev.town).toBe('Invermere');
    expect(['Oct', 'Nov']).toContain(mon(d.start));
    expect(ev.weather.snow).toBeGreaterThan(0.2);
    expect(ev.notes![0]).toMatch(/now based in Invermere, BC and held in (October|November)/);
    expect(roadTo('Calgary|AB', ev).miles).not.toBe(road('Calgary|AB', 'rmr').miles);
    const next = eventIn(g, 'rmr', y + 1);
    expect(next.town).toBe('Invermere');
    if (!next.gone) expect(next.notes![0]).toContain(`since ${y}`);
  });
  it('never makes a date, a distance or a sentence that is not there', () => {
    let moves = 0,
      starts = 0,
      stops = 0;
    const N = 60,
      Y = 10;
    for (let s = 1; s <= N; s++)
      for (let y = 2028; y < 2028 + Y; y++) {
        const g = world(s);
        for (const e of EVERY) {
          moves += Number(homeIn(g, e.id, y).since === y);
          const l = lifeOf(g, e.id, y);
          if (l.since === y) l.on ? starts++ : stops++;
          const ev = eventIn(g, e.id, y),
            d = eventDates(ev, y);
          expect(yearOf(d.start)).toBe(y);
          expect(yearOf(d.end)).toBe(y);
          expect((ev.notes ?? []).join()).not.toContain('undefined');
          expect(roadTo('Denver|CO', ev).miles).toBeGreaterThan(5);
          if (ev.gone) expect(offWhy(g, e.id, y)).toBeDefined();
        }
        const n = eventsIn(g, y).length;
        expect(n).toBeGreaterThan(EVENTS.length - 8);
        expect(n).toBeLessThanOrEqual(EVERY.length);
      }
    // About one of each in a season. Most years most rallies are where you left them.
    expect(moves / N / Y).toBeGreaterThan(0.6);
    expect(moves / N / Y).toBeLessThan(2);
    expect(starts / N / Y).toBeGreaterThan(0.25);
    expect(starts / N / Y).toBeLessThan(1);
    expect(stops / N / Y).toBeGreaterThan(0.1);
    expect(stops / N / Y).toBeLessThan(0.7);
  });
  it('unpacks the road distances without changing any', () => {
    expect(road('Seattle|WA', 'pomeroy')).toEqual({ miles: 277, hours: expect.any(Number) });
    expect(road('Boston|MA', 'newry').miles).toBe(176);
    expect(road('Calgary|AB', 'invermere').miles).toBe(171);
    // Every distance and time as OSRM gave them, before packing.
    expect(hash(JSON.stringify(CITIES.map((c) => [c.id, c.mi, c.min])))).toBe(-832834048);
  });
  it('knows the road to every town', () => {
    for (const c of CITIES)
      for (const p of [...LATER, ...Object.values(HOMES).flat()]) if (p.road) expect(road(c.id, p.road).miles).toBeGreaterThan(0);
    for (const e of LATER) {
      expect(PAST[e.id]).toBeTruthy();
      expect(EVENTS.some((x) => x.id === e.id || x.name === e.name)).toBe(false);
      expect(ymd(eventDates(e, 2027).end).w % 6).toBe(0);
    }
  });
  it('lets you plan a rally that did not exist, and not one that has folded', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'later' });
    for (let i = 0; i < 400; i++) {
      g.seed = i + 1;
      if (!lifeOf(g, 'idaho', 2028).on) {
        expect(() => addPlan(g, 'idaho', 2028, 'regional')).toThrow();
        continue;
      }
      const ev = eventIn(g, 'idaho', 2028);
      if (ev.dark) continue;
      expect(addPlan(g, 'idaho', 2028, 'regional').event).toBe('idaho');
      expect(towTime(g, ev).miles).toBe(road(g.home, 'idahocity').miles);
      return;
    }
    throw new Error('never started');
  });
  it('sends next year\u2019s calendar in November', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'cal' });
    let sent = 0;
    for (let y = 2027; y < 2034; y++) {
      g.day = dayFrom(y, 10, 13);
      expect(mon(g.day)).toBe('Nov');
      newCalendar(g);
      const m = g.mail.find((x) => x.subject.includes(`${y + 1} calendar`));
      if (!m) continue;
      sent++;
      for (const e of EVERY)
        if (homeIn(g, e.id, y + 1).since === y + 1 && !eventIn(g, e.id, y + 1).dark) expect(m.body).toContain(e.name.split(' ')[0]);
    }
    expect(sent).toBeGreaterThan(3);
    // A rally that moves and loses its national round in the same year says both.
    const { g: w, y } = find(
      (x, s) =>
        homeIn(x, 'otr', s).since === s &&
        !!eventIn(x, 'otr', s - 1).national &&
        !eventIn(x, 'otr', s).national &&
        !eventIn(x, 'otr', s).dark,
    );
    Object.assign(g, w, { mail: [], day: dayFrom(y - 1, 10, 13) });
    newCalendar(g);
    expect(g.mail[0].body).toMatch(/Wagon Rut Rally\. /);
    expect(g.mail[0].body).toContain('Wagon Rut Rally loses its national round.');
  });
  it('leaves the seasons already planned in an older career alone', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'old' });
    delete g.moved;
    addPlan(g, 'acre', 2028, 'regional');
    const h = migrate(structuredClone(g))!;
    expect(h.moved).toBe(2029);
    for (const e of EVERY) expect(homeIn(h, e.id, 2028).since).toBe(0);
  });
});
describe('trouble comes in the right months', () => {
  it('fire in summer, thaw in spring, ice in winter and shutdowns in October', () => {
    const seen = { fire: new Set<string>(), thaw: new Set<string>(), ice: new Set<string>(), shut: new Set<string>() };
    const ev = { ...EVENT_BY_ID.acre, national: undefined, state: 'WA' };
    for (let s = 1; s < 1500; s++)
      for (let m = 0; m < 12; m++) {
        const g = world(s),
          day = dayFrom(2028, m, 15),
          x = { ...ev, id: `x${m}` };
        if (fire(g, x, 2028, day)) seen.fire.add(mon(day));
        if (frozen(g, x, 2028, day)) seen.ice.add(mon(day));
        if (shutdown(g, x, 2028, day)) seen.shut.add(mon(day));
      }
    expect([...seen.fire].sort()).toEqual(['Aug', 'Jul', 'Jun', 'May', 'Oct', 'Sep']);
    expect([...seen.ice].sort()).toEqual(['Apr', 'Dec', 'Feb', 'Jan', 'Mar', 'Nov']);
    expect([...seen.shut]).toEqual(['Oct']);
    for (let s = 1; s < 2500; s++)
      for (let m = 0; m < 12; m++) {
        const day = dayFrom(2028, m, 15);
        if (thaw(world(s), { ...EVENT_BY_ID.wildwest }, 2028, day)) seen.thaw.add(mon(day));
      }
    expect([...seen.thaw].sort()).toEqual(['Apr', 'Jun', 'Mar', 'May']);
  });
});
