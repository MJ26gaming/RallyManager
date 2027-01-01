import { FIRST, LAST } from '../data/names';
import { K, type Transport } from '../data/constants';
import { TRAILERS, TRUCKS, type Trailer, type TrailerId, type Truck, type TruckId } from '../data/rigs';
import { yearOf } from './dates';
import { loanPayment, loanRate } from './loan';
import { atHome, disposable, mail, pay, post, refuse, uid } from './core';
import { bodyCost, crunch } from './body';
import { trailerMiles, trailerRisk } from './trailer';
import { clamp, hash, int, pick, range } from './rng';
import type { Car, Entry, GameState } from './types';

/* ---------- Your own rig ---------- */
type Tow = NonNullable<GameState['tow']>;
const STARTER: Tow = { truck: 'gas', trailer: 'open', cond: 80, since: 0 };
/** What you tow with. Careers from before rigs had details own an older gas pickup. */
export const tow = (g: GameState): Tow | null => (g.rig ? (g.tow ?? STARTER) : null);
export const truckOf = (t: Tow): Truck => TRUCKS.find((x) => x.id === t.truck)!;
export const trailerOf = (t: Tow): Trailer => TRAILERS.find((x) => x.id === t.trailer)!;
/** Trucks lose a twelfth of their value each year. Trailers mostly just get rusty. */
const aged = (g: GameState, t: Tow) => 0.917 ** ((g.day - (t.since ?? 0)) / 365);
const worth = (price: number, cond: number, age = 1) => Math.round((price * 0.7 * age * (0.55 + 0.0045 * cond)) / 50) * 50;
export function rigValue(g: GameState) {
  const t = tow(g);
  return t ? worth(truckOf(t).price, t.cond, aged(g, t)) + worth(trailerOf(t).price, t.cond) : 0;
}
/** Seventy feet of it, sold as a pair. It trades against both halves of whatever you have. */
export const semi = (g: GameState) => tow(g)?.truck === 'tractor';
const SEMI = TRAILERS.find((x) => x.id === 'semi')!;
/** Price of a truck after trading in yours. A first truck comes with an open trailer. */
export function truckPrice(g: GameState, id: TruckId) {
  const t = tow(g),
    p = TRUCKS.find((x) => x.id === id)!.price;
  if (id === 'tractor') return p + SEMI.price - rigValue(g);
  if (semi(g)) return p + TRAILERS[0].price - rigValue(g);
  return t ? p - worth(truckOf(t).price, t.cond, aged(g, t)) : p + TRAILERS[0].price;
}
export function trailerPrice(g: GameState, id: TrailerId) {
  const t = tow(g),
    p = TRAILERS.find((x) => x.id === id)!.price;
  return t ? p - worth(trailerOf(t).price, t.cond) : p;
}
const settle = (g: GameState, amt: number, memo: string) => (amt > 0 ? pay(g, 'Tow rig', amt, memo) : post(g, 'Tow rig', -amt, memo));
export const TRUCK_MONTHS = 48,
  DOWN = 0.15;
export const truckRate = (g: GameState) => Math.max(0.079, loanRate(g) - 0.03);
/** What a dealer would want: some money today and the rest every month. */
export function truckTerms(g: GameState, id: TruckId) {
  const p = truckPrice(g, id),
    down = Math.round(p * DOWN);
  return { down, left: p - down, monthly: loanPayment(p - down, truckRate(g), TRUCK_MONTHS) };
}
export function truckLoanBlock(g: GameState, id: TruckId): string | undefined {
  const t = truckTerms(g, id);
  return g.lien
    ? 'Pay off the truck you have first'
    : t.left < 2000
      ? 'Too little to finance'
      : g.cash < 0
        ? 'They saw the credit card balance'
        : t.monthly > disposable(g) * 0.4
          ? 'The payment is too much of what you have left each month'
          : undefined;
}
export function clearLien(g: GameState) {
  const l = g.lien ?? refuse('The truck is paid for.');
  pay(g, 'Loan', l.left, 'Truck loan paid off');
  delete g.lien;
}
export function setCover(g: GameState, on: boolean) {
  if (!g.rig) refuse('You have no rig to insure.');
  if (!on && g.lien) refuse('The lender insists on insurance until the truck is paid for.');
  g.cover = on;
}
export function buyTruck(g: GameState, id: TruckId, credit = false) {
  atHome(g);
  if (g.lien) refuse('Pay off the truck you have first.');
  if (credit) {
    const no = truckLoanBlock(g, id);
    if (no) refuse(`${no}.`);
  }
  const t = tow(g),
    n = TRUCKS.find((x) => x.id === id)!;
  if (t?.truck === id) refuse('You already have one.');
  const pair = id === 'tractor' || semi(g);
  if (t?.trailer === 'enclosed' && !n.heavy) refuse('That cannot pull the enclosed trailer.');
  const memo =
      id === 'tractor'
        ? `${n.name}${t ? ', after trade-in' : ''}`
        : t && !pair
          ? `${n.name}, after trade-in`
          : `${n.name} and an open trailer`,
    terms = truckTerms(g, id);
  settle(g, credit ? terms.down : truckPrice(g, id), credit ? `${memo}, money down` : memo);
  if (credit) {
    g.lien = { left: terms.left, rate: truckRate(g), monthly: terms.monthly };
    g.cover = true;
  }
  g.rig = true;
  if (pair) {
    g.tow = {
      truck: id,
      trailer: id === 'tractor' ? 'semi' : 'open',
      cond: 80,
      since: g.day,
      rub: 84,
      hubs: 84,
      brk: 84,
      plate: yearOf(g.day),
    };
    return;
  }
  g.tow = { ...t, truck: id, trailer: t?.trailer ?? 'open', cond: 80, since: g.day, plate: t?.plate ?? yearOf(g.day) };
}
export function buyTrailer(g: GameState, id: TrailerId) {
  atHome(g);
  const t = tow(g),
    n = TRAILERS.find((x) => x.id === id)!;
  if (!t) return refuse('You need something to pull it with.');
  if (t.trailer === id) refuse('You already have one.');
  if (id === 'semi' || semi(g)) refuse('The tractor and its trailer come and go together.');
  if (id === 'enclosed' && !truckOf(t).heavy) refuse(`The ${truckOf(t).name.toLowerCase()} cannot pull that.`);
  settle(g, trailerPrice(g, id), `${n.name}, after trade-in`);
  g.tow = { ...t, trailer: id, rub: 88, hubs: 88, brk: 88, plate: yearOf(g.day) };
}
export function dropRig(g: GameState, memo: string) {
  post(g, 'Tow rig', rigValue(g), memo);
  g.rig = false;
  delete g.tow;
  delete g.cover;
  if (g.lien) {
    post(g, 'Loan', -g.lien.left, 'Truck loan settled from the sale');
    delete g.lien;
  }
  for (const e of g.entries) if (['planned', 'entered'].includes(e.status) && e.transport === 'owned') e.transport = 'rented';
}
export function sellRig(g: GameState) {
  atHome(g);
  if (!g.rig) refuse('You do not own a rig.');
  dropRig(g, 'Sold the truck and trailer');
}
export const serviceCost = (g: GameState) => {
  const t = tow(g);
  return t ? Math.round(((80 + Math.max(0, 92 - t.cond) * 24) * (semi(g) ? 2.4 : 1)) / 10) * 10 : 0;
};
export function serviceRig(g: GameState) {
  atHome(g);
  const t = tow(g);
  if (!t) return refuse('You do not own a rig.');
  if (t.cond >= 88) refuse('It does not need anything.');
  pay(g, 'Towing', serviceCost(g), 'Truck service');
  g.tow = { ...t, cond: 92 };
}
/** Towing miles and bad days wear the rig out. */
export function wearRig(g: GameState, miles: number, extra = 0) {
  const t = tow(g);
  if (t) g.tow = { ...t, cond: clamp(t.cond - (miles / 1000) * 2.6 - extra, 5, 100) };
  if (miles) trailerMiles(g, miles);
}

/** Chance of a proper accident per 1,000 miles with your own rig. */
export const ROAD = 0.014;
/** Something goes badly wrong on the highway. Returns what to tell the player. */
export function roadCrash(g: GameState, c: Car, ref: { entry: string }): string {
  const own = !g.cars.every((x) => x.id !== c.id);
  wearRig(g, 0, range(g, 12, 26));
  crunch(g, c, pick(g, ['left side', 'right rear']), 3);
  const d = range(g, 3, 9);
  c.comps.chassis.cond = clamp(c.comps.chassis.cond - d, 5);
  c.comps.chassis.err = Math.min(22, c.comps.chassis.err + 6);
  const bill = int(g, 1700, 5200),
    what = pick(g, [
      'A pickup merged into the trailer as if it was not there.',
      'The trailer started to sway downhill and did not stop until the median did.',
      'Black ice on an overpass, and the trailer arrived before the truck.',
    ]);
  if (g.cover) {
    post(g, 'Towing', -K.rigExcess, 'Insurance deductible, highway accident', ref);
    if (own) post(g, 'Refund', bodyCost(c), 'Insurance, for the rally car', ref);
    return `${what} Nobody was hurt. Insurance covered $${bill.toLocaleString()} of it and you paid the $${K.rigExcess} deductible. The rally car took a knock on the trailer.`;
  }
  post(g, 'Towing', -bill, 'Highway accident, no cover for towing a race car', ref);
  return `${what} Nobody was hurt. Your ordinary policy does not cover towing a race car, and the letter explaining that cost $${bill.toLocaleString()}.`;
}

/* ---------- How each way of towing behaves ---------- */
export function towMpg(g: GameState, t: Transport) {
  const r = tow(g);
  return t === 'owned' && r
    ? Math.round(truckOf(r).mpg * trailerOf(r).mpg * 10) / 10
    : t === 'owned' || t === 'borrowed' || t === 'rented'
      ? K.towMpg[t]
      : K.transitMpg;
}
export const upkeep = (g: GameState) => {
  const r = tow(g);
  return r ? truckOf(r).upkeep : K.rigUpkeepPerMile;
};
/** Chance of roadside trouble per 1,000 miles. */
export function towTrouble(g: GameState, t: Transport) {
  const r = tow(g);
  return t === 'rented'
    ? 0.05
    : t === 'shared'
      ? 0.08
      : t === 'plated'
        ? 0.12
        : t === 'car' || t === 'hauler'
          ? 0
          : t === 'borrowed'
            ? 0.16
            : r
              ? truckOf(r).trouble * trailerOf(r).trouble * (1.9 - r.cond * 0.011) * trailerRisk(g)
              : 0.13;
}
/** True when sleeping in the rig means a real bunk. */
export function hasBunk(g: GameState, e: Pick<Entry, 'transport'>) {
  const r = tow(g);
  return !!r && e.transport === 'owned' && (truckOf(r).bunk || r.trailer === 'enclosed');
}
export const benchMinutes = (g: GameState, e: Pick<Entry, 'transport'>) =>
  e.transport !== 'owned' ? 0 : semi(g) ? 6 : tow(g)?.trailer === 'enclosed' ? 4 : 0;

/* ---------- Who drives seventy feet of truck ---------- */
export const CDL = { cost: 4900, hours: 40 },
  DRIVER = { mile: 0.65, day: 90 };
/** True when somebody has to be paid to drive it. */
export const needsDriver = (g: GameState, t: Transport) => t === 'owned' && semi(g) && !g.cdl;
export function studyCdl(g: GameState) {
  atHome(g);
  if (g.cdl) refuse('You have one.');
  if (g.tasks.some((t) => t.kind === 'cdl')) refuse('You are already on the course.');
  pay(g, 'Training', CDL.cost, 'Commercial license course and test');
  g.tasks.push({ id: uid(g, 'task'), kind: 'cdl', title: 'Commercial license course', hours: CDL.hours, done: 0, ready: g.day });
}
export function finishCdl(g: GameState) {
  g.cdl = true;
  mail(
    g,
    'Driving school',
    'You passed',
    'You backed it between the cones on the second try. You can now drive your own truck, and you will never again be polite about people who cut in front of one.',
    'good',
  );
}

/* ---------- The person who lends you a truck ---------- */
const WHO = ['neighbor', 'coworker', 'brother-in-law', 'landlord'];
const LOAN = 14,
  FLOOR = 16;
export function lender(g: GameState) {
  const h = hash(`${g.seed}|truck`) >>> 0;
  return (
    g.lender ?? {
      name: `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`,
      who: g.scenario === 'student' || g.job.id === 'student' ? 'roommate' : WHO[(h >>> 16) % WHO.length],
      mood: 60,
    }
  );
}
export const loans = (g: GameState) => Math.max(0, Math.floor((lender(g).mood - FLOOR) / LOAN));
export const lenderWord = (n: number) =>
  n >= 74
    ? 'Happy to help'
    : n >= 44
      ? 'Fine with it, mostly'
      : n >= FLOOR + LOAN
        ? 'Sighs before saying yes'
        : 'Stopped answering your texts';
export function moodLender(g: GameState, d: number) {
  const l = lender(g);
  g.lender = { ...l, mood: clamp(l.mood + d, 0, 90) };
}
export const borrowed = (g: GameState) => moodLender(g, -LOAN);
export function wreckLoan(g: GameState) {
  const l = lender(g);
  moodLender(g, -18);
  mail(
    g,
    l.name,
    'About my truck',
    'It did not make that noise when I lent it to you. You did pay for the repair, so we are still talking. Barely.',
    'bad',
  );
}
export function offerFavor(g: GameState) {
  if (g.tasks.some((t) => t.kind === 'favor')) refuse('You already promised to help.');
  const l = lender(g);
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'favor',
    title: `Help ${l.name.split(' ')[0]} move furniture`,
    hours: 7,
    done: 0,
    ready: g.day,
  });
}
export function finishFavor(g: GameState) {
  const l = lender(g);
  moodLender(g, 16);
  g.fatigue = clamp(g.fatigue + 4);
  mail(g, l.name, 'You are a lifesaver', 'That couch weighed more than your rally car. The truck is yours when you need it.', 'good');
}
