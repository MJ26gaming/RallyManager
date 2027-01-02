import { EVENT_BY_ID, EVERY, type RallyEvent, type Route } from '../data/events';
import { dayFrom, eventDates, MONTHS, yearOf, ymd } from './dates';
import { chance, hash, int, pick, range, type HasRng } from './rng';
import type { GameState } from './types';
import { LATER } from '../data/later';
import { BACK, HOMES } from '../data/moves';

/**
 * No rally is quite the same two years running. Each season gets its own version of every event, worked out from the
 * career's seed, so it never disturbs the player's luck and always comes out the same.
 */
type World = Pick<GameState, 'seed' | 'vary' | 'shrink' | 'moved' | 'off' | 'cut'>;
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
/**
 * How often a rally does not happen, in any one year. Taken from eight years of published calendars, 2006 to 2013: none of
 * 113 national rounds were called off, and 27 of 292 smaller ones, many of them the same few rallies every time.
 * `off` is the share of unsettled permits that are refused. The rest are chances.
 */
export const odds = (ev: RallyEvent) =>
  ev.cup
    ? { dark: 0.01, tbc: 0.03, off: 10, few: 0.01, snow: 0 }
    : ev.national
      ? { dark: 0.003, tbc: 0.06, off: 5, few: 0, snow: 0.015 }
      : ev.shaky
        ? { dark: 0.05, tbc: ev.sprint ? 0.3 : 0.2, off: 18, few: 0.03, snow: 0.03 }
        : { dark: 0.015, tbc: 0.14, off: 10, few: 0.007, snow: 0.03 };
/** Whether an event runs, and at what level, following on from the year before. */
function standing(g: World, ev: RallyEvent, season: number): { dark: boolean; national: boolean } {
  let dark = false,
    national = !!ev.national;
  for (let y = Math.max(2028, g.vary ?? 2027); y <= season; y++) {
    const h = roll(g, 'year', ev.id, y);
    dark = chance(h, dark ? 0.3 : odds(ev).dark);
    if (ev.series === 'ARA' && !ev.sprint)
      national = chance(h, national ? (ev.national ? 0.93 : 0.6) : ev.national ? 0.4 : ev.regional.miles >= 60 ? 0.05 : 0);
  }
  return { dark, national };
}
/** The first season a rally may have moved, folded or started in. 2027 is the published calendar. */
const turn = (g: World) => Math.max(2028, g.moved ?? 2028);
/** Where a rally has settled: 0 is where it was in 2027. `since` is the season of its last move. */
export function homeIn(g: World, id: string, season: number): { at: number; since: number } {
  const n = HOMES[id]?.length ?? 0;
  let at = 0,
    since = 0;
  if (n)
    for (let y = turn(g); y <= season; y++) {
      const h = roll(g, 'home', id, y);
      // Nobody moves a rally again straight after moving it.
      if (!chance(h, 0.06) || (since && y - since < 3)) continue;
      let to = int(h, 0, n - 1);
      if (to >= at) to++;
      at = to;
      since = y;
    }
  return { at, since };
}
/** Whether a rally exists at all in a season, and when it last started or stopped. */
export function lifeOf(g: World, id: string, season: number): { on: boolean; since: number } {
  const ev = EVENT_BY_ID[id],
    joins = LATER.find((e) => e.id === id)?.joins,
    ends = ev.cup || (ev.national && !joins) ? 0 : joins ? 0.07 : ev.shaky ? 0.025 : 0.005;
  let on = !joins,
    since = 0;
  for (let y = turn(g); y <= season; y++) {
    if (since && y - since < 3) continue;
    if (chance(roll(g, 'life', id, y), on ? ends : since || !joins ? 0.08 : joins)) {
      on = !on;
      since = y;
    }
  }
  return { on, since };
}
/** Whether it has been held in this career before. */
const everBefore = (g: World, id: string, season: number) => {
  for (let y = turn(g); y < season; y++) if (lifeOf(g, id, y).on) return true;
  return false;
};
const monthOf = (ev: RallyEvent, season: number) => MONTHS[ymd(eventDates(ev, season).start).m];
/** The rally as it stands after any moves, and what its page says about them. */
function settled(g: World, base: RallyEvent, season: number): { ev: RallyEvent; say?: string } {
  const { at, since } = homeIn(g, base.id, season);
  if (!since) return { ev: base };
  const fresh = since === season;
  if (!at) {
    const why = pick(roll(g, 'back', base.id, since), BACK);
    return { ev: base, say: fresh ? `${why} The rally is back in ${base.town}, in ${monthOf(base, season)}.` : undefined };
  }
  const { why, weeks = 0, ...place } = HOMES[base.id][at - 1],
    w = eventDates(base, season),
    at2 = { start: w.start + weeks * 7, end: w.end + weeks * 7 },
    ev: RallyEvent = { ...base, ...place, ...(weeks ? { at: at2 } : {}) },
    what = [place.town && `based in ${place.town}, ${place.state}`, weeks && `held in ${monthOf(ev, season)}`]
      .filter(Boolean)
      .join(' and ');
  return { ev, say: fresh ? `${why} The rally is now ${what}.` : `It has been ${what} since ${since}.` };
}
/** The Clearcut ran as a rallysprint for a year in real life, then went back to being a points round. It can happen again. */
const asSprint = (g: World, ev: RallyEvent, season: number) =>
  ev.id === 'wildwest' && season >= Math.max(2028, g.shrink ?? 2028) && chance(roll(g, 'shrink', ev.id, season), 0.25);
function edition(g: World, was: RallyEvent, season: number, level?: boolean): RallyEvent {
  const cut = !!g.cut?.includes(keyOf(was.id, season)),
    life = lifeOf(g, was.id, season);
  if (!life.on) return { ...was, gone: true, dark: true };
  if (season < (g.vary ?? 2027)) return was;
  const { ev: base, say } = settled(g, was, season);
  const h = roll(g, 'edition', base.id, season),
    first = season === 2027,
    notes: string[] = say ? [say] : [],
    { dark, national: earned } = standing(g, base, season),
    national = level ?? earned;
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
  if (life.since === season)
    notes.unshift(
      LATER.some((e) => e.id === base.id) && !everBefore(g, base.id, season)
        ? 'New on the calendar this year.'
        : 'Back on the calendar this year, with new organizers and some of the old signs.',
    );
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
  ev.tbc = !dark && chance(roll(g, 'permit', base.id, season), odds(base).tbc);
  return ev;
}
/** The series will not run a national championship of four rounds, or of fourteen. */
const ROUNDS = [6, 10];
/** Every rally in a season, once the series office has made sure there is a national championship to enter. */
function seasonOf(g: World, season: number): RallyEvent[] {
  const all = EVERY.map((e) => edition(g, e, season));
  if (season < turn(g)) return all;
  const ours = (e: RallyEvent) => e.series === 'ARA' && !e.dark && !e.sprint && !e.cup,
    size = () => all.filter((e) => ours(e) && e.national).length,
    change = (to: boolean, fits: (base: RallyEvent, now: RallyEvent) => boolean) => {
      const pool = all
        .map((now, i) => ({ now, i, n: hash(`${g.seed}|office|${now.id}|${season}`) }))
        .filter((x) => ours(x.now) && fits(EVERY[x.i], x.now))
        .sort((a, b) => a.n - b.n);
      for (const { i } of pool) {
        if (to ? size() >= ROUNDS[0] : size() <= ROUNDS[1]) return;
        all[i] = edition(g, EVERY[i], season, to);
      }
    };
  change(true, (base, now) => !!base.national && !now.national);
  change(false, (base, now) => !base.national && !!now.national);
  return all;
}
interface Book {
  list: RallyEvent[];
  by: Map<string, RallyEvent>;
  dates: { ev: RallyEvent; start: number; end: number }[];
}
const cache = new Map<string, Book>();
function book(g: World, season: number) {
  const key = `${g.seed}|${g.vary ?? 2027}|${g.shrink ?? 2028}|${g.moved ?? 2028}|${season}|${g.cut?.length ? g.cut.filter((x) => x.endsWith(`:${season}`)).join() : ''}`;
  let b = cache.get(key);
  if (!b) {
    const all = seasonOf(g, season),
      list = all.filter((e) => !e.gone);
    b = { list, by: new Map(all.map((e) => [e.id, e])), dates: list.map((ev) => ({ ev, ...eventDates(ev, season) })) };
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
  g.off?.[keyOf(id, season)] ??
  (eventIn(g, id, season).gone
    ? 'It is not on the calendar this year.'
    : eventIn(g, id, season).dark
      ? 'The organizers are taking the year off.'
      : undefined);
export const calledOff = (g: World, id: string, season: number) => offWhy(g, id, season) !== undefined;
/** The day an unsettled rally finds out. */
export const settleDay = (ev: RallyEvent, season: number) => eventDates(ev, season).start - SETTLE;
/** Still waiting on permission to run. */
export const unsettled = (g: World & Pick<GameState, 'day'>, ev: RallyEvent, season: number) =>
  !!ev.tbc && g.day < settleDay(ev, season) && !calledOff(g, ev.id, season);
/** How an unsettled rally turns out. */
export function settle(g: World, id: string, season: number): 'on' | 'short' | 'off' {
  const n = int(roll(g, 'settle', id, season), 1, 100);
  return n <= odds(EVENT_BY_ID[id]).off ? 'off' : n <= 50 ? 'short' : 'on';
}
/** Days before the start when organizers count entries, the snow and the washouts. */
export const COUNT = 13,
  LOOK = 5;
export const tooFew = (g: World, ev: RallyEvent, season: number) =>
  !ev.national && chance(roll(g, 'entries', ev.id, season), odds(EVENT_BY_ID[ev.id]).few);
export const noSnow = (g: World, ev: RallyEvent, season: number) =>
  ev.surface.snow > 0.5 && chance(roll(g, 'snow', ev.id, season), odds(EVENT_BY_ID[ev.id]).snow);
export const washout = (g: World, ev: RallyEvent, season: number) =>
  ev.surface.snow <= 0.5 && chance(roll(g, 'washout', ev.id, season), 0.05);
/** 1 is January. `ymd` counts from 0. */
const month = (day: number) => ymd(day).m + 1;
/** The thaw takes the roads with it. Small rallies in spring, and not often. */
export const thaw = (g: World, ev: RallyEvent, season: number, start: number) =>
  !ev.national &&
  !ev.cup &&
  ev.surface.snow <= 0.5 &&
  ev.temp[0] <= 46 &&
  month(start) >= 3 &&
  month(start) <= 6 &&
  chance(roll(g, 'thaw', ev.id, season), 0.01);
const WEST = ['WA', 'OR', 'CA', 'CO', 'AZ', 'BC', 'AB'];
/** A dry summer out west. Mostly it means shorter days. For a small rally it can mean no rally. */
export function fire(g: World, ev: RallyEvent, season: number, start: number): 'short' | 'off' | null {
  const m = month(start);
  if (m < 5 || m > 10 || !WEST.includes(ev.state) || ev.surface.gravel < 0.5) return null;
  const n = hash(`${g.seed}|fire|${keyOf(ev.id, season)}`) >>> 0;
  if (n % 100 >= (m >= 7 && m <= 9 ? 6 : 3)) return null;
  return (n >>> 8) % (ev.national ? 12 : 3) === 0 ? 'off' : 'short';
}
/** Some Octobers the federal government shuts, and every permit for a national forest stops counting until it opens. */
export function shutdown(g: World, ev: RallyEvent, season: number, start: number): boolean {
  if (ev.country !== 'US' || ev.sprint || ev.surface.gravel < 0.5) return false;
  const h = roll(g, 'shutdown', 'us', season);
  if (!chance(h, 0.1)) return false;
  const first = dayFrom(season, 9, 1);
  return start >= first + 3 && start <= first + int(h, 12, 40);
}
/** A rally that is normally on gravel, and this year is on ice. */
export const frozen = (g: World, ev: RallyEvent, season: number, start: number) =>
  ev.surface.gravel >= 0.5 &&
  ev.surface.snow <= 0.5 &&
  ev.temp[0] <= 36 &&
  (month(start) >= 11 || month(start) <= 4) &&
  chance(roll(g, 'icestorm', ev.id, season), 0.04);
/** The day an entry list fills up, if it does. Small rallies run out of service spaces and big ones run out of daylight. */
export function fullDay(g: World, ev: RallyEvent, season: number): number | null {
  if (season < (g.vary ?? 2027)) return null;
  const h = roll(g, 'full', ev.id, season);
  if (!chance(h, ev.sprint ? 0.5 : ev.national ? 0.3 : ev.field < 45 ? 0.24 : 0.12)) return null;
  return eventDates(ev, season).start - ev.closeDays - int(h, 2, ev.national ? 34 : 20);
}
