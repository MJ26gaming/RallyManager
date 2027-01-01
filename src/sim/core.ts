import { PLACES } from '../data/workshop';
import { K, COST_INDEX } from '../data/constants';
import { cityOf } from '../data/geo';
import type { Car, GameState, LedgerCat, Mail } from './types';

export const uid = (g: GameState, p: string) => `${p}${g.nextId++}`;

/** The only function that may change cash. Every movement becomes a ledger line. */
export function post(g: GameState, cat: LedgerCat, amt: number, memo: string, ref: { entry?: string; car?: string } = {}) {
  const a = Math.round(amt);
  if (a === 0) return;
  g.cash += a;
  g.ledger.push({ id: g.nextId++, day: g.day, cat, memo, amt: a, bal: g.cash, ...ref });
}
export function mail(g: GameState, from: string, subject: string, body: string, tone: Mail['tone'] = 'info') {
  g.mail.unshift({ id: g.nextId++, day: g.day, from, subject, body, read: false, tone });
  if (g.mail.length > 160) g.mail.length = 160;
}
export const country = (g: GameState) => cityOf(g.home).country;
export const costIndex = (g: GameState) => COST_INDEX[cityOf(g.home).state] ?? 1;
export const spendable = (g: GameState) => g.cash + K.creditLimit;
export const canPay = (g: GameState, amt: number) => spendable(g) >= amt;
export const car = (g: GameState, id = g.activeCar): Car | undefined =>
  g.cars.find((c) => c.id === id) ?? (id ? g.entries.find((e) => e.rental?.car.id === id)?.rental!.car : undefined);
/** This month's workshop rent. */
export const rentNow = (g: GameState) => {
  const r = g.place?.rent;
  return r && !boss(g) ? Math.round((PLACES[r].rent * (0.4 + 0.6 * costIndex(g))) / 5) * 5 : 0;
};
/** What you own is a tractor trailer. */
const big = (g: GameState) => g.rig && g.tow?.truck === 'tractor';
export const coverCost = (g: GameState) => (big(g) ? K.semiCover : K.rigCover);
/** An apartment has nowhere to leave a trailer, and no street has room for seventy feet of truck. A rented unit does. */
export const storage = (g: GameState) =>
  big(g)
    ? boss(g) || g.place?.rent === 'unit' || g.place?.rent === 'pro'
      ? 0
      : K.semiStorage
    : g.rig && g.place?.home === 'apartment' && !g.place.rent && !boss(g)
      ? K.storage
      : 0;
export const disposable = (g: GameState) =>
  g.job.takeHome -
  g.job.living -
  rentNow(g) -
  storage(g) -
  (g.loan?.monthly ?? 0) -
  (g.lien?.monthly ?? 0) -
  (g.cover && g.rig ? coverCost(g) : 0);
/** Saturdays you have promised to an employer. */
export const promised = (g: GameState) => [
  ...(g.later ?? []).filter((l) => l.k === 'cover').map((l) => l.day),
  ...(g.duty !== undefined && g.duty >= g.day ? [g.duty] : []),
];
/** The job ended, and so did everything you owed it. */
export function quitPromises(g: GameState) {
  if (g.later) g.later = g.later.filter((l) => l.k !== 'cover');
  delete g.duty;
  g.decisions = g.decisions.filter(
    (d) => !d.choices.some((c) => c.fx.some((f) => f.t === 'standing' || f.t === 'raise' || f.t === 'approve')),
  );
}
export const dayRate = (g: GameState) => Math.round((g.job.takeHome * 12) / 260);
/** True when the player runs their own shop, so nobody approves or pays for days off. */
export const boss = (g: GameState) => g.job.id === 'shop';
/** True between jobs: no pay, no permission needed. */
export const laid = (g: GameState) => g.job.id === 'none';
export class Refusal extends Error {}
export const refuse = (msg: string): never => {
  throw new Refusal(msg);
};
/** Garage work and car deals wait until the team is home. */
export const atHome = (g: GameState) => {
  if (g.rally) refuse('You are at the rally. The garage can wait until you are home.');
};
export function pay(g: GameState, cat: LedgerCat, amt: number, memo: string, ref: { entry?: string; car?: string } = {}) {
  if (!canPay(g, amt)) refuse(`That costs more than your savings and $${K.creditLimit.toLocaleString()} credit line can cover.`);
  post(g, cat, -amt, memo, ref);
}
/** Convert an amount in an event's own currency to US dollars. */
export const toUsd = (amt: number, c: 'US' | 'CA') => (c === 'CA' ? Math.round(amt / K.cadPerUsd) : amt);
export const dealFactor = (g: GameState, kind: 'parts' | 'labor' | 'tires') => {
  const d = g.sponsors.filter((s) => s.kind === kind && s.deal && s.deal.until >= g.day).map((s) => s.deal!.value);
  if (kind === 'labor' && boss(g)) d.push(35);
  return 1 - (d.length ? Math.max(...d) / 100 : 0);
};
