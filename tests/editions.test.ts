import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID, EVENTS } from '../src/data/events';
import { organizers } from '../src/sim/calls';
import { champOf } from '../src/data/championships';
import { eventDates, fmtShort, yearOf, ymd } from '../src/sim/dates';
import { PAST } from '../src/data/past';
import { calledOff, eventIn, eventsIn, frozen, settle, settleDay, shutdown } from '../src/sim/editions';
import { outlook, skies, skyDay } from '../src/sim/outlook';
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
        if (y === 2027) expect(list.map((e) => e.id)).toEqual(EVENTS.map((e) => e.id));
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
      [dark, 0.008, 0.035],
      [moved, 0.15, 0.36],
      [short, 0.06, 0.18],
      [lost, 0.01, 0.08],
      [won, 0.005, 0.08],
    ]) {
      expect(x / later).toBeGreaterThan(lo);
      expect(x / later).toBeLessThan(hi);
    }
    expect(tbc / n).toBeGreaterThan(0.05);
    expect(tbc / n).toBeLessThan(0.2);
  });
  it('settles permits 45 days out, and refunds or shortens', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400 && seen.size < 3; i++) {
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
  it('calls off about as many rallies as really are', () => {
    // 2006 to 2013: 0 of 113 national rounds, 27 of 292 smaller ones. See docs/SOURCES.md.
    const n = { nat: [0, 0], small: [0, 0], shaky: [0, 0], cup: [0, 0] };
    let cut = 0;
    for (let i = 0; i < 40; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `s${i}` });
      g.entries = [];
      for (g.day = 0; g.day < 365 * 5; g.day++) organizers(g);
      for (const ev of EVENTS)
        for (let y = 2027; y < 2032; y++) {
          const k = n[ev.cup ? 'cup' : ev.national ? 'nat' : ev.shaky ? 'shaky' : 'small'];
          k[0] += Number(calledOff(g, ev.id, y));
          k[1]++;
        }
      cut += g.cut?.length ?? 0;
    }
    const share = (k: number[]) => k[0] / k[1];
    expect(share(n.nat)).toBeLessThan(0.025);
    expect(share(n.cup)).toBeLessThan(0.05);
    expect(share(n.small)).toBeGreaterThan(0.015);
    expect(share(n.small)).toBeLessThan(0.07);
    expect(share(n.shaky)).toBeGreaterThan(0.07);
    expect(share(n.shaky)).toBeLessThan(0.18);
    expect(cut / (40 * 5 * EVENTS.length)).toBeGreaterThan(0.04);
    expect(cut / (40 * 5 * EVENTS.length)).toBeLessThan(0.13);
  });
  it('closes the national forests some Octobers, and not the rest of the country', () => {
    let years = 0;
    for (let s = 0; s < 300; s++) {
      const g = { seed: s, vary: 2027 },
        hit = eventsIn(g, 2028).filter((ev) => shutdown(g, ev, 2028, eventDates(ev, 2028).start));
      if (hit.length) years++;
      for (const ev of hit) {
        expect(ev.country).toBe('US');
        expect(['Oct', 'Nov']).toContain(fmtShort(eventDates(ev, 2028).start).slice(0, 3));
      }
    }
    expect(years / 300).toBeGreaterThan(0.04);
    expect(years / 300).toBeLessThan(0.17);
  });
  it('puts ice on a gravel rally once in a while, and says so first', () => {
    for (let i = 0; i < 400; i++) {
      const g = newGame({ ...DEFAULT_SETUP, seed: `ice${i}` }),
        ev = eventOf(g, { event: 'acre', season: 2027 });
      if (!frozen(g, ev, 2027, eventDates(ev, 2027).start)) continue;
      const e = addPlan(g, 'acre', 2027, 'regional');
      e.status = 'entered';
      expect(skies(g, e).every((w) => w === 'ice' || w === 'snow')).toBe(true);
      g.day = e.start - 5;
      skyDay(g);
      expect(g.mail.some((m) => m.subject.startsWith('Ice storm at'))).toBe(true);
      expect(outlook(g, e)![0].snow).toBeGreaterThan(85);
      return;
    }
    throw new Error('never froze');
  });
  it('has a history for every rally except the ranch', () => {
    for (const ev of EVENTS) expect(!!PAST[ev.id]).toBe(!ev.cup);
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
