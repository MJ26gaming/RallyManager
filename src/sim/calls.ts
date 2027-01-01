import type { RallyEvent } from '../data/events';
import { mail, post } from './core';
import { yearOf, ymd } from './dates';
import { calledOff, COUNT, datesIn, eventIn, keyOf, LOOK, noSnow, settle, SETTLE, tooFew, washout } from './editions';
import { cancelRental } from './rental';
import { hash } from './rng';
import type { GameState } from './types';

const WEST = ['WA', 'OR', 'CA', 'CO', 'AZ', 'BC', 'AB'];
/** Days before the start when a county decides about fire. */
const FIRE = 6;
const onFire = (g: GameState, ev: RallyEvent, start: number, key: string) => {
  const m = ymd(start).m;
  return (
    m >= 4 &&
    m <= 9 &&
    WEST.includes(ev.state) &&
    ev.surface.gravel >= 0.5 &&
    (hash(`${g.seed}|fire|${key}`) >>> 0) % 100 < (m >= 6 && m <= 8 ? 6 : 3)
  );
};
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
/** News from organizers: permits, entries, fire, snow and roads. Every draw has its own seed, so the player's luck is untouched. */
export function organizers(g: GameState) {
  const y = yearOf(g.day);
  for (const season of [y, y + 1])
    for (const { ev, start } of datesIn(g, season)) {
      const left = start - g.day;
      if (left !== SETTLE && left !== COUNT && left !== FIRE && left !== LOOK) continue;
      if (calledOff(g, ev.id, season) || g.entries.some((e) => e.event === ev.id && e.season === season && e.status === 'active')) continue;
      const key = keyOf(ev.id, season),
        varies = season >= (g.vary ?? 2027);
      if (left === FIRE && onFire(g, ev, start, key)) {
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
      if (left === SETTLE && ev.tbc) {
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
      } else if (left === COUNT && tooFew(g, ev, season)) {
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
      else if (left === LOOK && washout(g, ev, season) && !g.cut?.includes(key))
        shorten(g, ev, season, 'Heavy rain took out a culvert and the road on top of it.');
    }
}
