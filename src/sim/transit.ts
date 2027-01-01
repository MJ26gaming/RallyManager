import { chance, clamp, hash, range } from './rng';
import type { GameState } from './types';

/** Public roads between stages. The stopwatch runs there as well, and the penalties come straight from the rulebook. */
export const OVER: Record<number, number> = { 6: 30, 7: 60, 8: 90, 9: 120, 10: 150, 11: 210, 12: 270 };
export const EARLY = 60,
  PARK = 120;
export const speedOdds = (g: GameState) => 0.006 + Math.min(0.03, (g.rally!.lateMin ?? 0) * 0.002) + Math.max(0, g.fatigue - 45) * 0.0002;
/** Checking in on the wrong minute is the co-driver's job to prevent. */
export const clockOdds = (g: GameState) => clamp(0.02 - g.rally!.codriver.notes * 0.00022, 0.001, 0.02);
export function transitTrouble(g: GameState): { t: string; s: number } | null {
  const r = g.rally!,
    h = { rng: hash(`${g.seed}|road|${r.entry}|${r.next}`) };
  if (chance(h, speedOdds(g))) {
    const mph = Math.round(range(h, 6, 11.4)),
      s = OVER[mph];
    return {
      s,
      t: `An observation control caught you ${mph} mph over the limit on the transit. ${s} seconds, which is more than you have gained all day.`,
    };
  }
  if (chance(h, clockOdds(g)))
    return {
      s: EARLY,
      t: `${r.codriver.name || 'Your co-driver'} handed in the time card a minute early. Early costs six times what late does: one minute.`,
    };
  return null;
}
