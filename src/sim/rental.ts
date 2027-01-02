import { CAR_BY_ID, COMPS } from '../data/cars';
import { FIRST, LAST } from '../data/names';
import { RENTALS, rentalPlan, type RentalKind, type RentalPlan } from '../data/rentals';
import { canPay, costIndex, pay, post, refuse } from './core';
import { yearOf } from './dates';
import { eventOf, finishes, restricted, route } from './plan';
import { snowSoon } from './outlook';
import { hash, pick } from './rng';
import { addTires, makeCar, model } from './vehicles';
import type { Entry, GameState } from './types';

/** Why nobody will hand you the keys, if they will not. */
export function rentalBlock(g: GameState, p: RentalPlan): string | undefined {
  const school = !!g.milestones.school,
    done = finishes(g) > 0 || !restricted(g);
  if (p.id === 'rally2') return finishes(g) < 8 || g.skills.gravel < 60 ? p.needs : undefined;
  if (p.id === 'quick' || p.id === 'rally3') return restricted(g) || g.skills.gravel < 45 ? p.needs : undefined;
  return school || done || (p.id === 'spare' && g.rep >= 10) ? undefined : p.needs;
}
export interface RentalOffer {
  plan: RentalPlan;
  model: string;
  who: string;
  price: number;
}
/** The same rally always has the same cars on offer, so looking twice changes nothing. */
export function rentalOffers(g: GameState, e: Pick<Entry, 'event' | 'season' | 'level'>): RentalOffer[] {
  const ev = eventOf(g, e);
  return RENTALS.filter((p) => (ev.cup ? p.id === 'ranch' || p.id === 'spare' : p.id !== 'ranch'))
    .map((plan) => {
      const h = { rng: hash(`${g.seed}|rent|${ev.id}|${e.season}|${plan.id}`) },
        id = pick(h, plan.cars),
        miles = route(ev, e.level).miles;
      const scale = plan.full
        ? 1
        : plan.id === 'ranch'
          ? ({ fiesta: 1, impreza: 1.1, wrx: 1.35 }[id] ?? 1)
          : (0.7 + CAR_BY_ID[id].price / 30000) * (0.75 + miles / 280);
      return {
        plan,
        model: id,
        who:
          plan.id === 'ranch'
            ? 'The ranch'
            : plan.full
              ? pick(h, ['Third Shift Motorsport', 'Gravel Lease', 'Borrowed Time Racing', 'Keys and Waiver'])
              : `${pick(h, FIRST)} ${pick(h, LAST)}`,
        price: Math.round(((e.level === 'national' ? plan.national : plan.regional) * scale) / 50) * 50,
      };
    })
    .filter(
      (o) =>
        !CAR_BY_ID[o.model].works || e.level === 'national' || (hash(`${g.seed}|works|${ev.id}|${e.season}|${o.plan.id}`) >>> 0) % 10 < 4,
    )
    .filter((o) => o.plan.full || o.plan.id === 'ranch' || hash(`${g.seed}|spare|${ev.id}|${e.season}`) % 10 < 7);
}
export const FREE_CANCEL = 14;
export function bookRental(g: GameState, e: Entry, kind: RentalKind) {
  if (e.status !== 'planned' && e.status !== 'entered') refuse('The trip is already under way.');
  if (e.rental) refuse('You already have a car booked for this one.');
  if (e.depart <= g.day) refuse('Nobody rents out a car on departure day.');
  const o = rentalOffers(g, e).find((x) => x.plan.id === kind) ?? refuse('Nobody is offering that here.'),
    no = rentalBlock(g, o.plan);
  if (no) refuse(`They want more experience. ${no}.`);
  const half = Math.round(o.price / 2);
  pay(g, 'Car rental', half, `Half up front, ${o.who}`, { entry: e.id });
  const c = makeCar(g, CAR_BY_ID[o.model], o.plan.full ? 92 : 76, 4, 3);
  for (const k of COMPS) c.comps[k].cond = Math.max(c.comps[k].cond, 64);
  Object.assign(c, {
    twist: 0,
    cert: yearOf(e.start),
    novice: true,
    lights: true,
    faults: [],
    prep: 0.8,
    labels: { belts: yearOf(e.start) + 2, ext: e.start + 200 },
  });
  e.rental = { kind, who: o.who, price: o.price, paid: half, deposit: o.plan.deposit, cap: o.plan.cap, car: c };
  e.car = c.id;
  e.transport = 'car';
}
export const rentalRefund = (g: GameState, e: Entry) => (e.rental && e.depart - g.day > FREE_CANCEL ? e.rental.paid : 0);
export function cancelRental(g: GameState, e: Entry, all = false) {
  const r = e.rental ?? refuse('Nothing is booked.');
  if (e.status !== 'planned' && e.status !== 'entered') refuse('You already have the car. It goes back after the rally.');
  const back = all ? r.paid : rentalRefund(g, e);
  if (back) post(g, 'Refund', back, `${r.who}, rental cancelled`, { entry: e.id });
  delete e.rental;
  e.car = g.activeCar;
  e.transport = g.rig ? 'owned' : 'rented';
}
/** What you still have to find on the day. */
export const rentalDue = (e: Entry) => (e.rental ? e.rental.price - e.rental.paid + e.rental.deposit : 0);
export const rentalShort = (g: GameState, e: Entry) => !!e.rental && !canPay(g, rentalDue(e));
/** The team's tires are stickered to them, so they go home with them too. */
export function rentalTires(g: GameState, e: Entry): string[] | null {
  if (!e.rental || !rentalPlan(e.rental.kind).full) return null;
  const snow = eventOf(g, e).surface.snow > 0.5,
    kind = snow ? 'winter' : 'gravel';
  const t = [...addTires(g, 4, kind, 'new', 100, 0), ...addTires(g, 4, kind, 'used', 62, 0)];
  if (snowSoon(g, e)) t.push(...addTires(g, 4, 'winter', 'used', 70, 0));
  for (const x of t) x.loan = true;
  return t.map((x) => x.id);
}
export function collectRental(g: GameState, e: Entry) {
  const r = e.rental;
  if (!r) return;
  post(g, 'Car rental', -(r.price - r.paid), `The other half, ${r.who}`, { entry: e.id });
  r.paid = r.price;
  post(g, 'Car rental', -r.deposit, 'Damage deposit', { entry: e.id });
}
/** Hand it back. Wear is theirs, damage is yours, up to the limit in the contract. */
export function returnRental(g: GameState, e: Entry): { bill: number; text: string } | null {
  const r = e.rental;
  if (!r) return null;
  const c = r.car,
    raw = c.totalled ? model(c).price * 1.1 : (g.rally?.damage ?? 0) * 1.4 * (0.7 + 0.3 * costIndex(g)),
    bill = Math.min(r.cap, Math.round(raw / 10) * 10);
  post(g, 'Car rental', r.deposit, 'Damage deposit returned', { entry: e.id });
  if (bill) post(g, 'Car rental', -bill, c.totalled ? 'Writing off a car you do not own' : 'Damage to the rental', { entry: e.id });
  if (model(c).works && !c.totalled && bill <= r.deposit * 0.1) (g.hired ??= {})[c.model] = r.who;
  g.tires = g.tires.filter((t) => !t.loan);
  delete e.rental;
  return {
    bill,
    text: !bill
      ? `${r.who} walked around it twice and gave the deposit back. That is the whole goodbye.`
      : c.totalled
        ? `${r.who} looked at what was left and did not say anything for a while. Your limit was $${r.cap.toLocaleString()}. You owe $${bill.toLocaleString()}.`
        : `${r.who} made a list. It comes to $${bill.toLocaleString()}${bill > r.deposit ? ', which is more than the deposit' : ', out of the deposit'}.`,
  };
}
