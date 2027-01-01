import type { ClassKey } from '../data/cars';
import { hash } from './rng';
import type { GameState, Rival } from './types';

/** Other people's money. Rough, but it decides who turns up. */
const START: Record<ClassKey, number> = { L2WD: 1500, O2WD: 1800, NA4WD: 1900, L4WD: 2300, O4WD: 3000, RC2: 9000 };
const unit = (s: string) => (hash(s) >>> 0) / 2 ** 32;
export const bankOf = (r: Rival) => r.bank ?? Math.round(500 + unit(`${r.id}|bank`) * 9000);
export const startCost = (r: Pick<Rival, 'cls'>) => START[r.cls];
/** A weekend comes out of it, and a crash comes out of it twice. */
export function spend(r: Rival, key: string, out: boolean) {
  const u = unit(`${r.id}|${key}`);
  r.bank = Math.max(-9000, Math.round(bankOf(r) - startCost(r) * (0.85 + u * 0.3) - (out ? 500 + u * u * 6500 : 0)));
}
/** Savings for the year ahead. People who plan more starts usually have the job for it. */
export function refill(r: Rival, season: number) {
  r.bank = Math.round(Math.min(22000, bankOf(r) + startCost(r) * r.plan * 0.98 + 900 + (unit(`${r.id}|pay|${season}`) - 0.5) * 7000));
}
export const broke = (r: Rival) => !r.national && bankOf(r) < -1500;
export const bankWord = (r: Rival) =>
  r.national
    ? 'Somebody else pays'
    : bankOf(r) < -1500
      ? 'Broke'
      : bankOf(r) < 1500
        ? 'On the credit card'
        : bankOf(r) < 9000
          ? 'Getting by'
          : 'Comfortable';
/** Somebody you know who needs cash more than tires. */
export const seller = (g: GameState) =>
  g.rivals
    .filter((r) => r.met > 0 && r.away <= 9000 && !r.national && bankOf(r) < 500)
    .sort((a, b) => (b.pal ?? 0) - (a.pal ?? 0) || bankOf(a) - bankOf(b))[0];
