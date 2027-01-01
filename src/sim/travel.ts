import { K, type Lodging, type Transport } from '../data/constants';
import { crow, cityOf, road } from '../data/geo';
import type { RallyEvent } from '../data/events';
import { country, pay, refuse } from './core';
import { hash, int, pick } from './rng';
import type { Entry, GameState, Rival } from './types';

/** Going without a trailer: your own car if it is near enough, a plane if it is not. */
export function carTrip(g: GameState, ev: RallyEvent, people = 2) {
  const r = road(g.home, ev.id),
    fly = r.miles > 850,
    home = country(g);
  const gas = ev.country === home ? K.fuel[home] : (K.fuel.US + K.fuel.CA) / 2;
  return {
    fly,
    hours: fly ? 9 : r.hours * 1.05,
    cost: Math.round(
      fly ? people * (330 + r.miles * 0.06) + 260 * Math.ceil(people / 4) : ((r.miles * 2) / 27) * gas * Math.ceil(people / 4),
    ),
  };
}
export const PLATED_MAX = 300;
export const pulls = (t: Transport) => t === 'owned' || t === 'borrowed' || t === 'rented' || t === 'shared';
/** Another local team with half a trailer free. They have to know who you are. */
export function haulMate(g: GameState, e: Pick<Entry, 'event' | 'season'>, ev: RallyEvent): Rival | null {
  const h = cityOf(g.home),
    near = g.rivals.filter((r) => !r.away && (r.met > 0 || g.rep >= 15) && crow(h.lat, h.lon, r.lat, r.lon) < 170);
  const s = { rng: hash(`${g.seed}|haul|${ev.id}|${e.season}`) };
  return near.length && int(s, 0, 99) < 45 + g.rep / 2 ? pick(s, near) : null;
}
/** Somebody you have raced against who lives close to the rally and has a spare room. */
export function host(g: GameState, ev: RallyEvent): Rival | null {
  return (
    [...g.rivals]
      .filter((r) => r.met > (g.rep >= 40 ? 0 : 1) && crow(ev.lat, ev.lon, r.lat, r.lon) < 110)
      .sort((a, b) => b.met - a.met)[0] ?? null
  );
}
export const HOUSE_LEAD = 21;
export function lodgingBlock(g: GameState, e: Entry, ev: RallyEvent, l: Lodging): string | undefined {
  if (l === 'friends' && !host(g, ev)) return 'You do not know anybody near there yet';
  if (l === 'house' && e.lodging !== 'house' && e.depart - g.day < HOUSE_LEAD) return 'Every house is taken this close to the rally';
  if (l === 'truck' && !['owned', 'borrowed', 'rented'].includes(e.transport)) return 'You are not bringing a truck';
  return undefined;
}
export function transportBlock(g: GameState, e: Entry, ev: RallyEvent, t: Transport): string | undefined {
  if (e.rental) return t === 'car' ? undefined : 'The rental comes to you';
  if (t === 'car') return 'Something has to carry the rally car';
  if (t === 'owned' && !g.rig) return 'You do not own a truck and trailer';
  if (t === 'plated' && road(g.home, ev.id).miles > PLATED_MAX)
    return `Too far. Nobody wants to do more than ${PLATED_MAX} miles in a caged car`;
  if (t === 'shared' && !haulMate(g, e, ev)) return 'No local team you know has room';
  return undefined;
}
/** Small-town rooms go up as the rally gets close. Booking fixes the price. */
export const roomSurge = (lead: number) => (lead < 10 ? 1.35 : lead < 21 ? 1.2 : lead < 45 ? 1.08 : 1);
const TOLLED = ['NY', 'PA', 'NJ', 'OH', 'IN', 'IL', 'ME', 'NH', 'MA', 'MD', 'DE', 'WV', 'OK', 'KS', 'FL', 'TX', 'VA'];
/** A rough figure for a truck and trailer. Three or more axles pay more than a car. */
export function tolls(g: GameState, ev: RallyEvent, t: Transport) {
  const r = road(g.home, ev.id),
    n = [cityOf(g.home).state, ev.state].filter((s, i, a) => TOLLED.includes(s) && a.indexOf(s) === i).length;
  return n && r.miles > 120
    ? Math.round(n * (t === 'owned' && g.tow?.truck === 'tractor' ? 64 : pulls(t) ? 26 : 11) * Math.min(2, 0.5 + r.miles / 500))
    : 0;
}

/* ---------- Passports ---------- */
export const PASSPORT = { cost: { US: 165, CA: 118 }, rush: { US: 60, CA: 80 } };
export const needsPassport = (g: GameState, ev: RallyEvent) => ev.country !== country(g);
/** Good to cross on this day. */
export const canCross = (g: GameState, day: number) => g.passport !== undefined && g.passport !== null && g.passport <= day;
export function applyPassport(g: GameState, rush: boolean) {
  if (g.passport != null) refuse(g.passport <= g.day ? 'You have a passport.' : 'It is already in the mail.');
  const c = country(g);
  pay(g, 'Household', PASSPORT.cost[c] + (rush ? PASSPORT.rush[c] : 0), `Passport${rush ? ', expedited' : ''}`);
  // Processing plus a week or two in the mail each way.
  g.passport = g.day + (rush ? int(g, 25, 42) : int(g, 45, 68));
}
