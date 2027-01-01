import { COMPS, type CompKey } from '../data/cars';
import { FIRST, LAST, RIVAL_TEAMS } from '../data/names';
import { mail } from './core';
import { fmtShort, yearOf } from './dates';
import { calledOff, datesIn } from './editions';
import { carName, model } from './vehicles';
import { chance, hash, int, pick } from './rng';
import type { Car, EventReport, GameState } from './types';

/* A car's life: who had it before you, what the two of you did, and where it went. None of this changes how it drives. */

const PLACES = [
  'a pole barn',
  'a one-car garage',
  'a rented storage unit',
  'a driveway, over two winters',
  'the back of a body shop',
  'a school auto shop, after hours',
];
const TALES = [
  'Ran out of fuel four miles from the finish. There is a sticker about it.',
  'Third in class once, according to a trophy in the trunk.',
  'Spent a winter under a tarp. Mice got into the seats.',
  'Lent to a friend for one rally. They are no longer friends.',
  'Won its class on a day when three cars started.',
  'Finished a rally in reverse. Nobody has explained the logbook note.',
  'Sat for a year after a divorce.',
  'Changed color at least twice. The door jambs remember.',
  'Used as a course car when somebody forgot to book one.',
];
/** The logbook before you. Dice of its own, so the market stays as it was. */
export function pastOf(g: GameState, c: Car, events: number) {
  const h = { rng: hash(`${g.seed}|${c.id}|past`) },
    who = () => `${pick(h, FIRST)} ${pick(h, LAST)}`,
    years = Math.min(14, Math.max(1, yearOf(g.day) - c.year), Math.max(1, Math.round(events / int(h, 2, 4)))),
    owners = Math.min(4, 1 + Math.floor(years / int(h, 3, 6)));
  const at = (k: number) => c.bought - Math.round(years * 365 * (1 - k)) - int(h, 20, 90),
    add = (day: number, text: string) => c.history.push({ day, text });
  add(at(0), `Built into a rally car by ${who()} in ${pick(h, PLACES)}.`);
  for (let i = 1; i < owners; i++) add(at(i / owners), `Sold to ${who()}.`);
  if (events > 7) add(at(int(h, 15, 85) / 100), pick(h, TALES));
  c.before = { events, owners };
  c.history.sort((a, b) => a.day - b.day);
}
/** How the car was on the day you bought it, as far as you could tell. */
export function remember(c: Car) {
  c.fresh = { ...(Object.fromEntries(COMPS.map((k) => [k, Math.round(c.comps[k].known)])) as Record<CompKey, number>), twist: c.twist };
}
/** Garage hours belong to the car they were spent on. */
export function clockIn(g: GameState, c: Car, hours: number) {
  c.worked ??= { h: 0, from: g.day };
  c.worked.h = Math.round((c.worked.h + hours) * 10) / 10;
}

const MILES = [100, 250, 500, 1000, 2000],
  STARTS = [5, 10, 25, 50];
const AT_MILES: Record<number, string> = {
  100: 'You have stopped apologizing to it.',
  250: 'You can tell what it is doing without looking at the gauges.',
  500: 'There is a groove in the steering wheel where your thumb goes.',
  1000: 'Hardly anything on it is the part it came with. It is still the same car.',
  2000: 'People ask after the car before they ask after you.',
};
export const callIt = (c: Car) => c.nick || `the ${model(c).short}`;
/** After a rally: round numbers, written in the history, with a note for the big ones. */
export function markLife(g: GameState, c: Car, miles: number) {
  const now = c.stageMiles,
    was = now - miles,
    starts = g.reports.filter((r) => r.car === c.id).length + 1;
  for (const m of MILES)
    if (was < m && now >= m) {
      c.history.push({ day: g.day, text: `${m.toLocaleString('en-US')} stage miles with you.` });
      mail(g, g.team, `${m.toLocaleString('en-US')} stage miles in ${callIt(c)}`, AT_MILES[m], 'good');
    }
  if (STARTS.includes(starts)) c.history.push({ day: g.day, text: `Rally number ${starts} with you.` });
}

export interface Life {
  days: number;
  starts: number;
  fins: number;
  crashes: number;
  miles: number;
  into: number;
  paid: number;
  hours?: number;
  since?: number;
  best?: EventReport;
  reports: EventReport[];
}
export function lifeOf(g: GameState, c: Car): Life {
  const reports = g.reports.filter((r) => r.car === c.id),
    f = reports.filter((r) => r.result === 'finished');
  return {
    days: Math.max(0, g.day - c.bought),
    starts: reports.length,
    fins: f.length,
    crashes: c.history.filter((h) => h.day >= c.bought && /^(Major crash|Written off)/.test(h.text)).length,
    miles: c.stageMiles,
    into: -g.ledger.filter((t) => t.car === c.id).reduce((s, t) => s + t.amt, 0),
    paid: c.paid,
    hours: c.worked?.h,
    since: c.worked && c.worked.from > c.bought + 40 && c.stageMiles > 0 ? c.worked.from : undefined,
    best: f.length ? f.reduce((a, r) => (r.pos / r.of < a.pos / a.of ? r : a)) : undefined,
    reports,
  };
}
const n = (x: number, one: string, many = `${one}s`) => `${Math.round(x).toLocaleString('en-US')} ${Math.round(x) === 1 ? one : many}`;
export const spanWord = (days: number) =>
  days < 60
    ? n(days, 'day')
    : days < 700
      ? n(days / 30.4, 'month')
      : `${n(Math.floor(days / 365), 'year')}${days % 365 > 45 ? ` and ${n((days % 365) / 30.4, 'month')}` : ''}`;
/** What you are about to sell. */
export function farewell(g: GameState, c: Car): string {
  const l = lifeOf(g, c),
    bits = [
      l.starts ? n(l.starts, 'rally', 'rallies') : '',
      l.miles >= 1 ? n(l.miles, 'stage mile') : '',
      l.hours && l.hours >= 1 ? `${n(l.hours, 'evening hour')} under it` : '',
    ].filter(Boolean);
  if (!bits.length) return `You have had it ${spanWord(l.days)} and never raced it.`;
  return `${spanWord(l.days)}, ${bits.join(', ')}.${l.best ? ` It took you to P${l.best.pos} of ${l.best.of} at ${l.best.name}.` : l.starts ? ' It never got you to a finish, and it did try.' : ''} The money will be gone by spring.`.replace(
    /^./,
    (x) => x.toUpperCase(),
  );
}
/** A car you sold, kept so you can look back. */
export interface Gone {
  id: string;
  name: string;
  nick: string;
  model: string;
  bought: number;
  sold: number;
  got: number;
  into: number;
  starts: number;
  fins: number;
  miles: number;
  hours?: number;
  best: string;
  to: string;
  seen?: boolean;
  echo?: boolean;
}
export function letGo(g: GameState, c: Car, got: number) {
  const l = lifeOf(g, c),
    h = { rng: hash(`${g.seed}|${c.id}|gone`) };
  (g.gone ??= []).push({
    id: c.id,
    name: carName(c),
    nick: c.nick,
    model: c.model,
    bought: c.bought,
    sold: g.day,
    got,
    into: l.into,
    starts: l.starts,
    fins: l.fins,
    miles: Math.round(l.miles),
    ...(l.hours !== undefined ? { hours: l.hours } : {}),
    best: l.best ? `P${l.best.pos} of ${l.best.of}, ${l.best.name} ${l.best.season}` : '',
    to: `${pick(h, FIRST)} ${pick(h, LAST)}`,
  });
}
/** Somebody else is driving it now. Once for each car you raced, some months after it left. */
export function seenAgain(g: GameState) {
  for (const x of g.gone ?? []) {
    if (x.seen || x.starts < 2 || g.day - x.sold < 90 + ((hash(`${x.id}|when`) >>> 0) % 200)) continue;
    const ran = datesIn(g, yearOf(g.day)).filter(
      (d) => d.end < g.day && d.end > g.day - 21 && d.start > x.sold && !calledOff(g, d.ev.id, yearOf(g.day)),
    );
    if (!ran.length) continue;
    const h = { rng: hash(`${g.seed}|${x.id}|seen`) },
      at = pick(h, ran),
      name = x.nick || `the ${x.name}`,
      pos = int(h, 2, 9);
    x.seen = true;
    const body = chance(h, 0.45)
      ? `${x.to} finished ${at.ev.name} in ${name}, P${pos} in class. They have moved the seat and painted the wheels. It sounded good.`
      : chance(h, 0.5)
        ? `${x.to} retired from ${at.ev.name} in ${name}. They asked whether the noise from the back was always there. You told them which bolt.`
        : `There was a photo of ${name} from ${at.ev.name}, sideways, with somebody else's name on the door. ${x.to} ${pick(h, RIVAL_TEAMS)}, apparently. You looked at it for a while.`;
    mail(g, 'Service park gossip', 'Your old car', body, 'info');
    return;
  }
}
/** Services and inspections are part of the record, not part of the story. */
export const routine = (text: string) =>
  /serviced|one part at a time|annual inspection|^Prepared for|alignment rack|Logbook shows/.test(text);
/** The year a history entry belongs under. */
export const when = (day: number) => `${fmtShort(day)}, ${yearOf(day)}`;
