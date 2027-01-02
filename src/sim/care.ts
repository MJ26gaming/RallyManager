import { CARE_BY, SHOPS, type CareId, type CareLevel } from '../data/care';
import { COMP, COMPS, type CompKey } from '../data/cars';
import { K } from '../data/constants';
import { FAULT } from '../data/faults';
import { roadTo } from '../data/geo';
import { eventIn } from './editions';
import { rentalPlan } from '../data/rentals';
import { atHome, canPay, car as getCar, dealFactor, mail, pay, post, refuse } from './core';
import { yearOf } from './dates';
import { lapse, relabel } from './labels';
import { eventOf, route } from './plan';
import { hash, range } from './rng';
import { certified, clean, expose, faultsOf, inForce } from './tech';
import { model, reveal } from './vehicles';
import type { Entry, GameState } from './types';

/* Paying professionals to look after your own car, for a weekend or for the whole season. */
export const shopName = (g: GameState) => SHOPS[(hash(`${g.seed}|prepshop`) >>> 0) % SHOPS.length];
const full = (e: Entry) => !!e.rental && rentalPlan(e.rental.kind).full;
/** The level booked for a trip. A rental team brings its own people, so theirs stay at home. */
export const careOf = (e: Entry): CareLevel | null => (e.care && !full(e) ? CARE_BY[e.care] : null);
export const NOTICE = 7,
  LATE = 14,
  SEASON_OFF = 0.1,
  TURN_UP = 2,
  READY = 3;
const covered = (g: GameState, e: Pick<Entry, 'season'>) => g.care?.season === e.season;
export function carePrice(g: GameState, e: Entry, id: CareId): number {
  const c = CARE_BY[id],
    days = route(eventOf(g, e), e.level).days + 2,
    miles = roadTo(g.home, eventIn(g, e.event, e.season)).miles * 2;
  return Math.round(((c.day * days + c.prep + miles * 0.7) * (covered(g, e) ? 1 - SEASON_OFF : 1)) / 10) * 10;
}
/** They only have so many people. Season customers are never turned away. */
const busy = (g: GameState, e: Entry) =>
  !covered(g, e) && (hash(`${g.seed}|prepbusy|${e.event}|${e.season}`) >>> 0) % 100 < (e.level === 'national' ? 34 : 18);
export function careBlock(g: GameState, e: Entry): string | undefined {
  return full(e)
    ? 'The rental team brings its own mechanics'
    : e.depart - g.day < NOTICE
      ? `They need ${NOTICE} days of notice`
      : busy(g, e)
        ? 'Busy with season customers that weekend'
        : undefined;
}
/** What it costs to call them off now. */
export const careFee = (g: GameState, e: Entry) => {
  const c = careOf(e);
  return c && e.status === 'entered' && e.depart - g.day < LATE ? Math.round(carePrice(g, e, c.id) / 20) * 10 : 0;
};
export function dropCare(g: GameState, e: Entry) {
  const fee = careFee(g, e);
  if (fee) post(g, 'Crew', -fee, `${shopName(g)}, late cancellation`, { entry: e.id });
  delete e.care;
}
/** Who you pay to help on a trip: nobody, half a mechanic, or the shop. */
export function hire(g: GameState, e: Entry, to: 'none' | 'shared' | CareId) {
  if (e.status !== 'planned' && e.status !== 'entered') refuse('The trip is already under way.');
  if (to === 'none' || to === 'shared') {
    if (e.care) dropCare(g, e);
    if (to === 'shared') e.shared = true;
    else delete e.shared;
    return;
  }
  if (to === e.care) return;
  const no = careBlock(g, e);
  if (no) refuse(`${no}.`);
  e.care = to;
  delete e.shared;
}

/* ---------- A whole season ---------- */
const open = (g: GameState, e: Entry) => (e.status === 'planned' || e.status === 'entered') && !full(e) && e.depart - g.day >= NOTICE;
/** Trips a season deal would cover today. */
export const careTrips = (g: GameState, season: number) => g.entries.filter((e) => e.season === season && open(g, e));
export function signCare(g: GameState, id: CareId, season: number) {
  atHome(g);
  const c = CARE_BY[id],
    was = g.care;
  if (was?.season === season && was.level === id) refuse('That is the deal you have.');
  if (was && was.season !== season) refuse(`You have a deal for ${was.season} until the end of that year.`);
  const due = c.deposit - (was?.deposit ?? 0);
  if (due > 0) pay(g, 'Crew', due, `${shopName(g)}, season deposit`);
  else if (due < 0) post(g, 'Crew', -due, `${shopName(g)}, part of the deposit back`);
  g.care = { level: id, season, deposit: c.deposit };
  for (const e of careTrips(g, season)) {
    e.care = id;
    delete e.shared;
  }
  mail(
    g,
    shopName(g),
    `${was ? 'Changed' : 'You are on the board'} for ${season}`,
    `${c.name}, at every rally you enter in ${season}. You get a tenth off, and we will not give your weekend to anybody else. The deposit comes back in January if you bring the car to at least ${TURN_UP} rallies.`,
    'good',
  );
}
export function endCare(g: GameState) {
  atHome(g);
  const d = g.care ?? refuse('You have no deal with them.');
  for (const e of g.entries) if (e.care && e.season === d.season && (e.status === 'planned' || e.status === 'entered')) dropCare(g, e);
  delete g.care;
  mail(g, shopName(g), 'Off the board', `No hard feelings. We kept the $${d.deposit.toLocaleString()} deposit, as agreed.`);
}
/** New plans join the deal by themselves. */
export function joinCare(g: GameState, e: Entry) {
  if (g.care && covered(g, e) && open(g, e)) e.care = g.care.level;
}
export function settleCare(g: GameState, y: number) {
  const d = g.care;
  if (!d || d.season >= y) return;
  const n = g.reports.filter((r) => r.season === d.season && r.hired).length;
  delete g.care;
  if (n >= TURN_UP) {
    post(g, 'Crew', d.deposit, `${shopName(g)}, season deposit returned`);
    mail(
      g,
      shopName(g),
      `Thank you for ${d.season}`,
      `${n} rallies together, and your deposit is back. We are taking bookings for ${y}, on the Team page.`,
      'good',
    );
  } else
    mail(
      g,
      shopName(g),
      `About ${d.season}`,
      `We kept weekends free for you and you used ${n ? 'one' : 'none'} of them. We are keeping the deposit.`,
      'bad',
    );
}

/* ---------- The car ---------- */
const partCost = (g: GameState, k: CompKey, parts: number) => Math.round((parts * 0.55 * dealFactor(g, 'parts')) / 5) * 5;
const WORN = 62;
/** The shop has the car for a few days before you leave. */
export function readyCar(g: GameState, e: Entry) {
  const level = careOf(e);
  if (!level || e.ready) return;
  e.ready = true;
  if (!level.prep) return;
  const c = getCar(g, e.car),
    who = shopName(g),
    name = eventOf(g, e).name;
  if (!c) return;
  if (
    c.totalled ||
    c.project?.length ||
    c.readyDay > g.day ||
    c.shopUntil > g.day ||
    g.tasks.some((t) => t.car === c.id && t.done > 0 && ['repair', 'build', 'reshell'].includes(t.kind))
  ) {
    e.ready = false;
    return;
  }
  const did: string[] = [],
    left: string[] = [],
    ref = { entry: e.id, car: c.id };
  c.prep = 1;
  delete c.mud;
  g.tasks = g.tasks.filter((t) => !(t.kind === 'prep' && t.car === c.id));
  reveal(g, c, 4);
  lapse(c, e.start);
  expose(g, c);
  const listed = (id: string) => g.tasks.some((t) => t.car === c.id && t.ref?.endsWith(`:${id}`));
  if (level.id === 'works' && !e.rental) {
    for (const k of COMPS) {
      const x = c.comps[k];
      if (k === 'chassis' || x.cond >= WORN || g.tasks.some((t) => t.car === c.id && t.comp === k)) continue;
      const cost = partCost(g, k, model(c).parts[k]);
      if (!canPay(g, cost)) {
        left.push(COMP[k].name.toLowerCase());
        continue;
      }
      const was = Math.round(x.cond);
      pay(g, 'Repairs', cost, `${COMP[k].name} parts, fitted by ${who}`, ref);
      x.cond = x.known = range(g, 82, 90);
      x.err = 3;
      x.quality = Math.max(x.quality, 0.98);
      x.miles = 0;
      did.push(`${COMP[k].name.toLowerCase()} from ${was} to ${Math.round(x.cond)}, $${cost.toLocaleString()} in parts`);
    }
    for (const f of [...faultsOf(c)]) {
      const q = FAULT[f.id];
      if (!f.known || q.kind !== 'safety' || !inForce(f.id, e.start) || listed(f.id)) continue;
      if (!canPay(g, q.cost)) {
        left.push(q.name.toLowerCase());
        continue;
      }
      pay(g, 'Repairs', q.cost, `To fix: ${q.name.toLowerCase()}, ${who}`, ref);
      clean(c, f.id);
      relabel(c, f.id, g.day);
      did.push(`${q.name.toLowerCase()}: fixed`);
    }
    if (
      !certified(c, yearOf(e.start)) &&
      yearOf(g.day) === yearOf(e.start) &&
      !faultsOf(c).some((f) => f.known && inForce(f.id, g.day)) &&
      canPay(g, K.certify)
    ) {
      pay(g, 'Safety & license', K.certify, `Annual inspection, ${model(c).short}`, ref);
      c.cert = c.certPaid = yearOf(g.day);
      did.push('logbook signed for the year');
    }
  }
  for (const k of COMPS)
    if (c.comps[k].cond < WORN && !did.some((t) => t.startsWith(COMP[k].name.toLowerCase())) && !left.includes(COMP[k].name.toLowerCase()))
      left.push(`${COMP[k].name.toLowerCase()} at ${Math.round(c.comps[k].cond)}`);
  for (const f of faultsOf(c)) {
    const t = FAULT[f.id].name.toLowerCase();
    if (f.known && inForce(f.id, e.start) && !left.includes(t)) left.push(t);
  }
  c.history.push({ day: g.day, text: `Prepared for ${name} by ${who}.` });
  mail(
    g,
    who,
    `Ready for ${name}`,
    `Every fastener marked, every line checked.${did.length ? ` Done: ${did.join('; ')}.` : ''}${left.length ? ` Still needs you: ${left.join('; ')}.` : ' Nothing else to report.'}`,
    left.length ? 'bad' : 'good',
  );
}
export function careDay(g: GameState) {
  for (const e of g.entries)
    if (e.status === 'entered' && e.care && !e.ready && e.depart - g.day <= READY && e.depart >= g.day) readyCar(g, e);
}
/** The people standing at your car this weekend. */
export const careCrew = (e: Entry) => careOf(e)?.crew.map((x, i) => ({ id: `m${i + 1}`, ...x })) ?? [];
