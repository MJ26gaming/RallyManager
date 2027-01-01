import { FIRST, LAST } from '../data/names';
import { K, type Transport } from '../data/constants';
import { TRAILERS, TRUCKS, type Trailer, type TrailerId, type Truck, type TruckId } from '../data/rigs';
import { atHome, mail, pay, post, refuse, uid } from './core';
import { clamp, hash } from './rng';
import type { Entry, GameState } from './types';

/* ---------- Your own rig ---------- */
type Tow = NonNullable<GameState['tow']>;
const STARTER: Tow = { truck: 'gas', trailer: 'open', cond: 80 };
/** What you tow with. Careers from before rigs had details own an older gas pickup. */
export const tow = (g: GameState): Tow | null => (g.rig ? g.tow ?? STARTER : null);
export const truckOf = (t: Tow): Truck => TRUCKS.find((x) => x.id === t.truck)!;
export const trailerOf = (t: Tow): Trailer => TRAILERS.find((x) => x.id === t.trailer)!;
const worth = (price: number, cond: number) => Math.round((price * 0.7 * (0.55 + 0.0045 * cond)) / 50) * 50;
export function rigValue(g: GameState) { const t = tow(g); return t ? worth(truckOf(t).price, t.cond) + worth(trailerOf(t).price, t.cond) : 0; }
/** Price of a truck after trading in yours. A first truck comes with an open trailer. */
export function truckPrice(g: GameState, id: TruckId) { const t = tow(g), p = TRUCKS.find((x) => x.id === id)!.price; return t ? p - worth(truckOf(t).price, t.cond) : p + TRAILERS[0].price; }
export function trailerPrice(g: GameState, id: TrailerId) { const t = tow(g), p = TRAILERS.find((x) => x.id === id)!.price; return t ? p - worth(trailerOf(t).price, t.cond) : p; }
const settle = (g: GameState, amt: number, memo: string) => (amt > 0 ? pay(g, 'Tow rig', amt, memo) : post(g, 'Tow rig', -amt, memo));
export function buyTruck(g: GameState, id: TruckId) {
  atHome(g);
  const t = tow(g), n = TRUCKS.find((x) => x.id === id)!;
  if (t?.truck === id) refuse('You already have one.');
  if (t?.trailer === 'enclosed' && !n.heavy) refuse('That cannot pull the enclosed trailer.');
  settle(g, truckPrice(g, id), t ? `${n.name}, after trade-in` : `${n.name} and an open trailer`);
  g.rig = true; g.tow = { truck: id, trailer: t?.trailer ?? 'open', cond: 80 };
}
export function buyTrailer(g: GameState, id: TrailerId) {
  atHome(g);
  const t = tow(g), n = TRAILERS.find((x) => x.id === id)!;
  if (!t) return refuse('You need something to pull it with.');
  if (t.trailer === id) refuse('You already have one.');
  if (id === 'enclosed' && !truckOf(t).heavy) refuse(`The ${truckOf(t).name.toLowerCase()} cannot pull that.`);
  settle(g, trailerPrice(g, id), `${n.name}, after trade-in`);
  g.tow = { ...t, trailer: id };
}
export function dropRig(g: GameState, memo: string) {
  post(g, 'Tow rig', rigValue(g), memo); g.rig = false; delete g.tow;
  for (const e of g.entries) if (['planned', 'entered'].includes(e.status) && e.transport === 'owned') e.transport = 'rented';
}
export function sellRig(g: GameState) { atHome(g); if (!g.rig) refuse('You do not own a rig.'); dropRig(g, 'Sold the truck and trailer'); }
export const serviceCost = (g: GameState) => { const t = tow(g); return t ? Math.round((80 + Math.max(0, 92 - t.cond) * 24) / 10) * 10 : 0; };
export function serviceRig(g: GameState) {
  atHome(g); const t = tow(g); if (!t) return refuse('You do not own a rig.');
  if (t.cond >= 88) refuse('It does not need anything.');
  pay(g, 'Towing', serviceCost(g), 'Truck and trailer service'); g.tow = { ...t, cond: 92 };
}
/** Towing miles and bad days wear the rig out. */
export function wearRig(g: GameState, miles: number, extra = 0) { const t = tow(g); if (t) g.tow = { ...t, cond: clamp(t.cond - (miles / 1000) * 2.6 - extra, 5, 100) }; }

/* ---------- How each way of towing behaves ---------- */
export function towMpg(g: GameState, t: Transport) { const r = tow(g); return t === 'owned' && r ? Math.round(truckOf(r).mpg * trailerOf(r).mpg * 10) / 10 : t === 'owned' || t === 'borrowed' || t === 'rented' ? K.towMpg[t] : K.transitMpg; }
export const upkeep = (g: GameState) => { const r = tow(g); return r ? truckOf(r).upkeep : K.rigUpkeepPerMile; };
/** Chance of roadside trouble per 1,000 miles. */
export function towTrouble(g: GameState, t: Transport) { const r = tow(g); return t === 'rented' ? 0.05 : t === 'shared' ? 0.08 : t === 'plated' ? 0.12 : t === 'car' || t === 'hauler' ? 0 : t === 'borrowed' ? 0.16 : r ? truckOf(r).trouble * trailerOf(r).trouble * (1.9 - r.cond * 0.011) : 0.13; }
/** True when sleeping in the rig means a real bunk. */
export function hasBunk(g: GameState, e: Pick<Entry, 'transport'>) { const r = tow(g); return !!r && e.transport === 'owned' && (truckOf(r).bunk || r.trailer === 'enclosed'); }
export const benchMinutes = (g: GameState, e: Pick<Entry, 'transport'>) => (e.transport === 'owned' && tow(g)?.trailer === 'enclosed' ? 4 : 0);

/* ---------- The person who lends you a truck ---------- */
const WHO = ['neighbor', 'coworker', 'brother-in-law', 'landlord'];
const LOAN = 14, FLOOR = 16;
export function lender(g: GameState) {
  const h = hash(`${g.seed}|truck`) >>> 0;
  return g.lender ?? { name: `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`, who: g.scenario === 'student' || g.job.id === 'student' ? 'roommate' : WHO[(h >>> 16) % WHO.length], mood: 60 };
}
export const loans = (g: GameState) => Math.max(0, Math.floor((lender(g).mood - FLOOR) / LOAN));
export const lenderWord = (n: number) => (n >= 74 ? 'Happy to help' : n >= 44 ? 'Fine with it, mostly' : n >= FLOOR + LOAN ? 'Sighs before saying yes' : 'Stopped answering your texts');
export function moodLender(g: GameState, d: number) { const l = lender(g); g.lender = { ...l, mood: clamp(l.mood + d, 0, 90) }; }
export const borrowed = (g: GameState) => moodLender(g, -LOAN);
export function wreckLoan(g: GameState) { const l = lender(g); moodLender(g, -18); mail(g, l.name, 'About my truck', 'It did not make that noise when I lent it to you. You did pay for the repair, so we are still talking. Barely.', 'bad'); }
export function offerFavor(g: GameState) {
  if (g.tasks.some((t) => t.kind === 'favor')) refuse('You already promised to help.');
  const l = lender(g); g.tasks.push({ id: uid(g, 'task'), kind: 'favor', title: `Help ${l.name.split(' ')[0]} move furniture`, hours: 7, done: 0, ready: g.day });
}
export function finishFavor(g: GameState) { const l = lender(g); moodLender(g, 16); g.fatigue = clamp(g.fatigue + 4); mail(g, l.name, 'You are a lifesaver', 'That couch weighed more than your rally car. The truck is yours when you need it.', 'good'); }
