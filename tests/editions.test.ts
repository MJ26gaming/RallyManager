import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID, EVENTS } from '../src/data/events';
import { organizers } from '../src/sim/calls';
import { champOf } from '../src/data/championships';
import { eventDates, yearOf, ymd } from '../src/sim/dates';
import { calledOff, eventIn, eventsIn, settle, settleDay } from '../src/sim/editions';
import { migrate } from '../src/sim/migrate';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { addPlan, eventOf } from '../src/sim/plan';
import { beginRally } from '../src/sim/rally';
import { buyCar, buyTires } from '../src/sim/vehicles';
import { dailyRounds } from '../src/sim/rivals';

const world = (seed: number) => ({ seed, vary: 2027 });
describe('events change from year to year', () => {
  it('gives the same answer every time, and a different one elsewhere', () => {
    const a = JSON.stringify(eventsIn(world(5), 2030));
    for (let i = 0; i < 60; i++) eventsIn(world(100 + i), 2030);
    expect(JSON.stringify(eventsIn(world(5), 2030))).toBe(a);
    expect(JSON.stringify(eventsIn(world(6), 2030))).not.toBe(a);
    expect(JSON.stringify(eventsIn(world(5), 2031))).not.toBe(a);
  });
  it('keeps every version sensible', () => {
    let n = 0,
      dark = 0,
      moved = 0,
      lost = 0,
      won = 0,
      tbc = 0,
      short = 0;
    for (let s = 1; s <= 60; s++)
      for (let y = 2027; y < 2035; y++) {
        const list = eventsIn(world(s * 7919), y);
        expect(list).toHaveLength(EVENTS.length);
        for (const ev of list) {
          const base = EVENT_BY_ID[ev.id],
            d = eventDates(ev, y),
            b = eventDates(base, y);
          n++;
          for (const r of [ev.regional, ev.national])
            if (r) {
              expect(r.miles / r.stages).toBeLessThan(11.1);
              expect(r.stages).toBeGreaterThanOrEqual(2);
              expect(r.miles).toBeGreaterThanOrEqual(12);
              expect(r.late).toBeGreaterThanOrEqual(r.fee);
            }
          if (ev.national) expect(ev.national.miles).toBeGreaterThanOrEqual(ev.regional.miles);
          expect(yearOf(d.start)).toBe(y);
          expect(yearOf(d.end)).toBe(y);
          expect(ymd(d.start).w).toBe(ymd(b.start).w);
          expect(Math.abs(d.start - b.start) % 7).toBe(0);
          if (y === 2027) {
            expect(d).toEqual(b);
            expect(ev.dark).toBe(false);
            expect(!!ev.national).toBe(!!base.national);
          } else {
            dark += Number(ev.dark);
            moved += Number(d.start !== b.start);
            lost += Number(!!base.national && !ev.national);
            won += Number(!base.national && !!ev.national);
            short += Number(ev.regional.miles < base.regional.miles * 0.8);
          }
          tbc += Number(ev.tbc);
        }
      }
    const later = (n * 7) / 8;
    for (const [x, lo, hi] of [
      [dark, 0.03, 0.12],
      [moved, 0.1, 0.22],
      [short, 0.06, 0.18],
      [lost, 0.01, 0.08],
      [won, 0.005, 0.08],
    ]) {
      expect(x / later).toBeGreaterThan(lo);
      expect(x / later).toBeLessThan(hi);
    }
    expect(tbc / n).toBeGreaterThan(0.06);
    expect(tbc / n).toBeLessThan(0.2);
  });
  it('settles permits 45 days out, and refunds or shortens', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60 && seen.size < 3; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `p${i}` }),
        ev = eventsIn(g, 2027).find((e) => e.tbc && eventDates(e, 2027).start > 80);
      if (!ev) continue;
      const how = settle(g, ev.id, 2027),
        e = addPlan(g, ev.id, 2027, 'regional');
      e.status = 'entered';
      e.fee = 640;
      e.paidDay = 1;
      const cash = g.cash,
        was = eventOf(g, e).regional.miles;
      g.day = settleDay(eventOf(g, e), 2027);
      organizers(g);
      seen.add(how);
      if (how === 'off') {
        expect(e.status).toBe('cancelled');
        expect(g.cash).toBe(cash + 640);
        expect(calledOff(g, ev.id, 2027)).toBe(true);
        expect(() => addPlan(g, ev.id, 2027, 'regional')).toThrow();
        g.day = e.end;
        g.rounds = [];
        dailyRounds(g);
        expect(g.rounds.some((r) => r.event === ev.id)).toBe(false);
      } else {
        expect(e.status).toBe('entered');
        expect(g.cash).toBe(cash);
        expect(eventOf(g, e).regional.miles < was).toBe(how === 'short');
      }
    }
    expect(seen.size).toBe(3);
  });
  it('calls off a believable share of a season', () => {
    let off = 0,
      all = 0;
    for (let i = 0; i < 25; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `s${i}` });
      g.entries = [];
      for (g.day = 0; g.day < 365; g.day++) organizers(g);
      off += Object.keys(g.off ?? {}).filter((k) => k.endsWith('2027')).length;
      all += EVENTS.length;
    }
    expect(off / all).toBeGreaterThan(0.03);
    expect(off / all).toBeLessThan(0.14);
  });
  it('leaves plans in older careers alone', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'old' });
    delete g.vary;
    addPlan(g, 'acre', 2028, 'regional');
    const h = migrate(structuredClone(g))!;
    expect(h.vary).toBe(2029);
    expect(eventIn(h, 'acre', 2028)).toEqual(EVENT_BY_ID.acre);
    expect(migrate(h)!.vary).toBe(2029);
    expect(eventIn(h, 'acre', 2029).notes).toBeDefined();
  });
});
describe('the rallysprint', () => {
  it('runs one road four times, for no points', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'sprint', home: 'Portland|OR', savings: 60000 });
    buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
    buyTires(g, 'new', 8);
    g.cars[0].readyDay = 0;
    g.cars[0].hold = false;
    g.cars[0].totalled = false;
    const e = addPlan(g, 'mnrs', 2027, 'regional');
    e.status = 'entered';
    g.day = e.depart;
    beginRally(g, e);
    const st = g.rally!.stages;
    expect(st).toHaveLength(4);
    expect(new Set(st.map((s) => s.name.replace(/ \d+$/, ''))).size).toBe(1);
    expect(st.map((s) => s.loop)).toEqual([0, 0, 1, 1]);
    expect(st.reduce((a, s) => a + s.miles, 0)).toBeCloseTo(39, 0);
    expect(champOf(EVENT_BY_ID.mnrs, 'regional')).toBeNull();
  });
});
