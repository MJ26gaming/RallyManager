import { mail, post } from './core';
import { fullDay } from './editions';
import { deadlines, eventOf } from './plan';
import { cancelRental } from './rental';
import { chance, hash } from './rng';
import type { Entry, GameState } from './types';

/** Your place in line if you entered today, or null while there is room. */
export function lineFor(g: GameState, e: Entry): { place: number; day: number } | null {
  const ev = eventOf(g, e),
    f = fullDay(g, ev, e.season);
  if (f === null || g.day < f) return null;
  return {
    place: 1 + ((hash(`${g.seed}|line|${ev.id}|${e.season}`) >>> 0) % 3) + Math.floor((g.day - f) / 3),
    day: Math.min(deadlines(ev, e.start).close, e.depart - 2),
  };
}
export const waitOdds = (place: number) => Math.max(0.1, 0.94 - place * 0.09);
export const waitWord = (place: number) =>
  waitOdds(place) > 0.7
    ? 'You will probably get in'
    : waitOdds(place) > 0.45
      ? 'It could go either way'
      : 'Do not book anything you cannot cancel';
/** Organizers settle the list just before the route books are printed. */
export function hearList(g: GameState) {
  for (const e of g.entries) {
    if (!e.wait || e.status !== 'entered' || g.day < e.wait.day) continue;
    const ev = eventOf(g, e),
      place = e.wait.place;
    delete e.wait;
    if (chance(g, waitOdds(place))) {
      mail(g, ev.name, 'You are in', 'Somebody blew an engine on a test day, and their bad luck is your start number.', 'good');
      continue;
    }
    if (e.rental) cancelRental(g, e, true);
    e.status = 'cancelled';
    post(g, 'Refund', e.fee, `${ev.name}, no space`, { entry: e.id });
    mail(
      g,
      ev.name,
      'No space this time',
      `You were number ${place} on the waiting list and it did not move far enough. Your entry fee is refunded. Entering early next year would help.`,
      'bad',
    );
  }
}
