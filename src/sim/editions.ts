import { EVENTS, type RallyEvent, type Route } from '../data/events';
import { eventDates, yearOf } from './dates';
import { chance, hash, int, pick, range, type HasRng } from './rng';
import type { GameState } from './types';

/**
 * No rally is quite the same two years running. Each season gets its own version of every event, worked out from the
 * career's seed, so it never disturbs the player's luck and always comes out the same.
 */
type World = Pick<GameState, 'seed' | 'vary' | 'shrink' | 'off' | 'cut'>;
/** Days before the start when an unsettled rally finds out. */
export const SETTLE = 45;
/** What a rally that loses a road has left. */
export const CUT = 0.75;
export const keyOf = (id: string, season: number) => `${id}:${season}`;
const near5 = (n: number, to = 25) => Math.round(n / to) * to;
const roll = (g: World, what: string, id: string, season: number): HasRng => ({ rng: hash(`${g.seed}|${what}|${id}|${season}`) });

/** Keeps stages a sensible length when the mileage changes. */
function resize(r: Route, f: number): Route {
  const each = r.miles / r.stages,
    miles = Math.max(12, Math.round(r.miles * f));
  return { ...r, miles, stages: Math.max(2, Math.round(miles / each), Math.ceil(miles / 11)) };
}
/** Whether an event runs, and at what level, following on from the year before. */
function standing(g: World, ev: RallyEvent, season: number): { dark: boolean; national: boolean } {
  let dark = false,
    national = !!ev.national;
  for (let y = Math.max(2028, g.vary ?? 2027); y <= season; y++) {
    const h = roll(g, 'year', ev.id, y);
    dark = chance(h, dark ? 0.35 : ev.national ? 0.015 : ev.field < 45 ? 0.09 : 0.06);
    if (ev.series === 'ARA' && !ev.sprint)
      national = chance(h, national ? (ev.national ? 0.93 : 0.6) : ev.national ? 0.4 : ev.regional.miles >= 60 ? 0.05 : 0);
  }
  return { dark, national };
}
/** The Clearcut ran as a rallysprint for a year in real life, then went back to being a points round. It can happen again. */
const asSprint = (g: World, ev: RallyEvent, season: number) =>
  ev.id === 'wildwest' && season >= Math.max(2028, g.shrink ?? 2028) && chance(roll(g, 'shrink', ev.id, season), 0.25);
function edition(g: World, base: RallyEvent, season: number): RallyEvent {
  const cut = !!g.cut?.includes(keyOf(base.id, season));
  if (season < (g.vary ?? 2027)) return base;
  const h = roll(g, 'edition', base.id, season),
    first = season === 2027,
    notes: string[] = [],
    { dark, national } = standing(g, base, season);
  let ev: RallyEvent = { ...base, field: Math.round(base.field * range(h, first ? 0.94 : 0.85, first ? 1.06 : 1.15)) };
  if (base.cup) {
    // Same ranch, same four courses. Which ones get the extra passes changes.
    if (!first) {
      const courses = pick(h, [
          [3, 3, 3, 1],
          [3, 3, 2, 1],
          [2, 3, 3, 2],
          [3, 2, 3, 2],
          [4, 3, 3, 1],
        ]),
        stages = courses.reduce((a, b) => a + b, 0);
      ev.courses = courses;
      ev.regional = { ...base.regional, stages, miles: Math.round(base.regional.miles * (stages / 10) * range(h, 0.94, 1.06) * 10) / 10 };
      if (chance(h, 0.5)) notes.push('Two of the courses run backwards this year.');
    }
  } else if (base.sprint) {
    // One road, run over and over. Some years it is the long way, some years they get fewer passes.
    const runs = first ? 4 : pick(h, [3, 4, 4, 4, 5]),
      each = (base.regional.miles / base.regional.stages) * (first ? 1 : range(h, 0.8, 1.06));
    ev.regional = { ...base.regional, stages: runs, miles: Math.round(runs * each) };
    if (!first) notes.push(`${runs} passes this year, ${chance(h, 0.5) ? 'run in the reverse direction' : 'run in the usual direction'}.`);
  } else if (asSprint(g, base, season)) {
    ev = { ...ev, name: 'Clearcut Rallysprint', region: 'USRA West, no points', sprint: true, both: true, courses: [2, 2], services: [45] };
    ev.field = Math.round(ev.field * 0.75);
    Object.assign(ev, { lateDays: 12, closeDays: 7, refundDays: 7, refundFee: 100, transit: 76, est: [] });
    ev.regional = { miles: 24, stages: 4, days: 1, fee: 435, late: 600 };
    ev.blurb = 'One six-mile logging road, twice in each direction. Everything else is a small regional rally, apart from the points.';
    notes.push('A rallysprint this year, on one road. It scores no points.');
  } else {
    const lean = !first && chance(h, 0.12),
      f = lean ? range(h, 0.6, 0.78) : first ? range(h, 0.95, 1.05) : range(h, 0.88, 1.12);
    ev.regional = resize(base.regional, f);
    if (base.national) ev.national = resize(base.national, f);
    if (ev.national && ev.national.miles < ev.regional.miles)
      ev.national = { ...ev.national, miles: ev.regional.miles, stages: Math.max(ev.national.stages, ev.regional.stages) };
    if (lean)
      notes.push(
        pick(h, [
          'A logging company is working in half the forest, so the route is short this year.',
          'They could not get permits for the usual roads, so the route is short this year.',
          'Not enough volunteers for the long route, so it is a short one this year.',
        ]),
      );
  }
  if (!ev.both) ev.transit = Math.round(base.transit * (0.4 + (0.6 * ev.regional.miles) / base.regional.miles));
  if (!first) {
    const fee = range(h, 0.95, 1.08) * 1.025 ** Math.max(0, season - 2027),
      price = (r: Route): Route => ({ ...r, fee: near5(r.fee * fee), late: near5(r.late * fee) });
    ev.regional = price(ev.regional);
    if (ev.national) ev.national = price(ev.national);
    if (chance(h, 0.18)) {
      const w = eventDates(base, season),
        by = chance(h, 0.5) ? 7 : -7;
      if (w.start + by > 2 && yearOf(w.start + by) === season && yearOf(w.end + by) === season) {
        ev.at = { start: w.start + by, end: w.end + by };
        notes.push(`A week ${by > 0 ? 'later' : 'earlier'} than usual.`);
      }
    }
    if (base.national && !national) {
      ev.national = undefined;
      ev.region = base.region.replace('National / ', '');
      notes.push('Lost its national round this year. Regional entries only.');
    } else if (!base.national && national) {
      const r = ev.regional;
      ev.national = {
        ...r,
        miles: Math.round(r.miles * 1.08),
        stages: Math.max(r.stages, Math.ceil((r.miles * 1.08) / 11)),
        fee: near5(r.fee * 1.5),
        late: near5(r.late * 1.5),
      };
      ev.region = base.region.replace('USRA ', 'USRA National / ');
      ev.field = Math.round(ev.field * 1.3);
      notes.push('A national round this year, with the crowds and the inspectors to match.');
    }
  }
  if (cut) {
    ev.regional = resize(ev.regional, CUT);
    if (ev.national) ev.national = resize(ev.national, CUT);
    notes.push('A road was lost, so the route has been shortened.');
  }
  ev.notes = notes;
  ev.dark = dark;
  ev.tbc = !dark && chance(roll(g, 'permit', base.id, season), base.cup ? 0.03 : base.sprint ? 0.35 : base.national ? 0.06 : 0.16);
  return ev;
}
interface Book {
  list: RallyEvent[];
  by: Map<string, RallyEvent>;
  dates: { ev: RallyEvent; start: number; end: number }[];
}
const cache = new Map<string, Book>();
function book(g: World, season: number) {
  const key = `${g.seed}|${g.vary ?? 2027}|${g.shrink ?? 2028}|${season}|${g.cut?.length ? g.cut.filter((x) => x.endsWith(`:${season}`)).join() : ''}`;
  let b = cache.get(key);
  if (!b) {
    const list = EVENTS.map((e) => edition(g, e, season));
    b = { list, by: new Map(list.map((e) => [e.id, e])), dates: list.map((ev) => ({ ev, ...eventDates(ev, season) })) };
    if (cache.size > 40) cache.clear();
    cache.set(key, b);
  }
  return b;
}
/** Every rally as it stands in one season, including ones taking the year off. */
export const eventsIn = (g: World, season: number) => book(g, season).list;
/** The same list with its dates worked out, for anything that looks every day. */
export const datesIn = (g: World, season: number) => book(g, season).dates;
export const eventIn = (g: World, id: string, season: number) => book(g, season).by.get(id)!;
/** Why a rally is not happening, or undefined when it is. */
export const offWhy = (g: World, id: string, season: number): string | undefined =>
  g.off?.[keyOf(id, season)] ?? (eventIn(g, id, season).dark ? 'The organizers are taking the year off.' : undefined);
export const calledOff = (g: World, id: string, season: number) => offWhy(g, id, season) !== undefined;
/** The day an unsettled rally finds out. */
export const settleDay = (ev: RallyEvent, season: number) => eventDates(ev, season).start - SETTLE;
/** Still waiting on permission to run. */
export const unsettled = (g: World & Pick<GameState, 'day'>, ev: RallyEvent, season: number) =>
  !!ev.tbc && g.day < settleDay(ev, season) && !calledOff(g, ev.id, season);
/** How an unsettled rally turns out. */
export function settle(g: World, id: string, season: number): 'on' | 'short' | 'off' {
  const n = int(roll(g, 'settle', id, season), 1, 100);
  return n <= 30 ? 'off' : n <= 60 ? 'short' : 'on';
}
/** Days before the start when organizers count entries, the snow and the washouts. */
export const COUNT = 13,
  LOOK = 5;
export const tooFew = (g: World, ev: RallyEvent, season: number) =>
  !ev.national && ev.field < 45 && chance(roll(g, 'entries', ev.id, season), ev.sprint ? 0.1 : 0.045);
export const noSnow = (g: World, ev: RallyEvent, season: number) => ev.surface.snow > 0.5 && chance(roll(g, 'snow', ev.id, season), 0.06);
export const washout = (g: World, ev: RallyEvent, season: number) =>
  ev.surface.snow <= 0.5 && chance(roll(g, 'washout', ev.id, season), 0.05);
/** The day an entry list fills up, if it does. Small rallies run out of service spaces and big ones run out of daylight. */
export function fullDay(g: World, ev: RallyEvent, season: number): number | null {
  if (season < (g.vary ?? 2027)) return null;
  const h = roll(g, 'full', ev.id, season);
  if (!chance(h, ev.sprint ? 0.5 : ev.national ? 0.3 : ev.field < 45 ? 0.24 : 0.12)) return null;
  return eventDates(ev, season).start - ev.closeDays - int(h, 2, ev.national ? 34 : 20);
}
