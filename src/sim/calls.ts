import { EVERY, type RallyEvent } from '../data/events';
import { mail, post } from './core';
import { eventDates, fmtSpan, yearOf, ymd } from './dates';
import {
  homeIn,
  calledOff,
  COUNT,
  datesIn,
  eventIn,
  fire,
  keyOf,
  LOOK,
  noSnow,
  settle,
  SETTLE,
  shutdown,
  thaw,
  tooFew,
  washout,
} from './editions';
import { cancelRental } from './rental';
import { hash, pick } from './rng';
import type { GameState } from './types';

/** Days before the start when a county decides about fire, and a ranger about permits. */
const FIRE = 6;
const booked = (g: GameState, ev: RallyEvent, season: number) =>
  g.entries.filter((x) => x.event === ev.id && x.season === season && (x.status === 'planned' || x.status === 'entered'));

/** Call a rally off. Entry fees come back in full, and so does a volunteer's petrol money. */
export function callOff(g: GameState, ev: RallyEvent, season: number, why: string, subject: string, text: string) {
  const key = keyOf(ev.id, season);
  (g.off ??= {})[key] = why;
  let told = false;
  for (const e of booked(g, ev, season)) {
    if (e.rental) cancelRental(g, e, true);
    const paid = e.paidDay >= 0;
    e.status = 'cancelled';
    told = true;
    if (paid) post(g, 'Refund', e.fee, `${ev.name}, called off`, { entry: e.id });
    mail(g, ev.name, subject, `${text}${paid ? ' Your entry fee is refunded in full.' : ''}`, 'bad');
  }
  for (const t of g.training.filter((x) => x.kind === 'volunteer' && x.school === key)) {
    g.training = g.training.filter((x) => x !== t);
    post(g, 'Training', t.cost, `${ev.name}, called off`);
    if (!told) mail(g, ev.name, subject, `${text} Thanks for offering to work it.`, 'bad');
  }
}
function shorten(g: GameState, ev: RallyEvent, season: number, text: string) {
  const mine = booked(g, ev, season);
  (g.cut ??= []).push(keyOf(ev.id, season));
  const now = eventIn(g, ev.id, season);
  for (const e of mine) {
    const [a, b] = e.level === 'national' && ev.national ? [ev.national, now.national!] : [ev.regional, now.regional];
    mail(
      g,
      ev.name,
      'The route is shorter',
      `${text} It is now ${b.stages} stages and ${b.miles} miles, down from ${a.miles}. The entry fee has not moved.`,
      'info',
    );
  }
}
/** Mid November, when next year's calendar comes out. Everything about it that is not the same as this year. */
export function newCalendar(g: GameState) {
  const y = yearOf(g.day),
    { m, d } = ymd(g.day);
  if (m !== 10 || d !== 13 || y + 1 < (g.moved ?? 2028)) return;
  const moved: string[] = [],
    news: string[] = [],
    gone: string[] = [],
    rest: string[] = [];
  for (const { id } of EVERY) {
    const a = eventIn(g, id, y),
      b = eventIn(g, id, y + 1);
    if (a.gone && b.gone) continue;
    const both = !a.gone && !b.gone && !b.dark;
    if (a.gone) {
      const { start, end } = eventDates(b, y + 1);
      news.push(`${b.name} joins the calendar, in ${b.town}, ${b.state}, on ${fmtSpan(start, end)}.`);
    } else if (b.gone) gone.push(`${a.name} is finished. The organizers thank everybody and would like their radios back.`);
    else if (b.dark && !a.dark) gone.push(`${a.name} is taking a year off.`);
    else if (homeIn(g, id, y + 1).since === y + 1) moved.push(`${b.name}. ${b.notes![0]}`);
    if (both && a.national && !b.national) rest.push(`${a.name} loses its national round.`);
    if (both && !a.national && b.national) rest.push(`${a.name} becomes a national round.`);
  }
  const say = [...moved, ...news, ...gone, ...rest];
  if (say.length) mail(g, 'Series office', `The ${y + 1} calendar is out`, say.join('\n'), 'info');
}
/** News from organizers: permits, entries, fire, snow and roads. Every draw has its own seed, so the player's luck is untouched. */
export function organizers(g: GameState) {
  newCalendar(g);
  const y = yearOf(g.day);
  for (const season of [y, y + 1])
    for (const { ev, start } of datesIn(g, season)) {
      const left = start - g.day;
      if (left !== SETTLE && left !== COUNT && left !== FIRE && left !== LOOK) continue;
      if (calledOff(g, ev.id, season) || g.entries.some((e) => e.event === ev.id && e.season === season && e.status === 'active')) continue;
      const key = keyOf(ev.id, season),
        varies = season >= (g.vary ?? 2027);
      const burn = left === FIRE ? fire(g, ev, season, start) : null;
      if (burn === 'off') {
        callOff(
          g,
          ev,
          season,
          'Called off because of fire danger.',
          'Called off: fire danger',
          'The county closed the forest roads and there is a fire two valleys over. The organizers have been on the phone for three days and they sound like it.',
        );
        continue;
      }
      if (!varies) continue;
      const whole = !g.cut?.includes(key);
      if (burn && whole)
        shorten(
          g,
          ev,
          season,
          'The forest is dry enough that nobody is allowed in it during the hottest part of the day. They are running the cool ends and dropping the middle.',
        );
      else if (left === FIRE && whole && shutdown(g, ev, season, start))
        shorten(
          g,
          ev,
          season,
          'The federal government has shut down, so the permit for the national forest is not valid and there is nobody at the office to tell. They are running the county roads twice.',
        );
      else if (left === SETTLE && ev.tbc) {
        const how = settle(g, ev.id, season);
        if (how === 'off')
          callOff(
            g,
            ev,
            season,
            'Called off. The permits never came through.',
            'Called off: no permits',
            'The forest service wanted another insurance certificate, then another meeting. There is no time left for either.',
          );
        else if (how === 'short') shorten(g, ev, season, 'The permits came through for most of the roads.');
        else
          for (const e of booked(g, ev, season))
            mail(
              g,
              ev.name,
              'The rally is on',
              `The permits are signed. See you in ${ev.town}.${e.status === 'planned' ? ' You still have to enter.' : ''}`,
              'good',
            );
      } else if (left === COUNT && thaw(g, ev, season, start))
        callOff(
          g,
          ev,
          season,
          'Called off. The thaw wrecked the roads.',
          'Called off: no roads',
          'The snow went all at once and took most of stage three with it. The county has closed the rest until somebody brings gravel.',
        );
      else if (left === COUNT && tooFew(g, ev, season)) {
        const need = Math.round(ev.field * 0.55),
          got = Math.max(4, need - 2 - ((hash(key) >>> 0) % 5));
        callOff(
          g,
          ev,
          season,
          `Called off. Only ${got} teams entered.`,
          'Called off: not enough entries',
          `They needed ${need} entries to break even and had ${got} at the deadline.`,
        );
      } else if (left === LOOK && noSnow(g, ev, season))
        callOff(
          g,
          ev,
          season,
          'Called off for lack of snow.',
          'Called off: no snow',
          'It has been raining for a week and the winter rally is now a mud rally on studs. Nobody wants that road bill.',
        );
      else if (left === LOOK && washout(g, ev, season) && whole)
        shorten(
          g,
          ev,
          season,
          pick({ rng: hash(`${g.seed}|road|${key}`) }, [
            'Heavy rain took out a culvert and the road on top of it.',
            'A logging company has started work early and is not moving the trucks.',
            'The grader went through on Tuesday and left one road worse than it found it.',
          ]),
        );
    }
}
