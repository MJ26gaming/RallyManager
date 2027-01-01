import { boss, laid } from './core';
import { clamp } from './rng';
import type { GameState } from './types';

/* What the household earns and spends. The calendar and the forecast both use these, so they cannot disagree. */

export interface Budget {
  takeHome: number;
  living: number;
}
const r5 = (x: number) => Math.round(x / 5) * 5;
/** Some of every raise is spoken for before it arrives. */
export const creep = (more: number) => Math.max(0, more) * 0.35;
/** Living costs on the first of the month. After a change of job that pays less, the household cuts back a little at a time. */
export function trimmed(g: GameState, b: Budget, day: number): number {
  // An expensive life you chose at the start is yours to keep. This is for the one a lost job left behind.
  if (g.jobSince === undefined || laid(g) || b.takeHome <= 0 || (boss(g) && day - g.jobSince < 365) || b.living <= b.takeHome * 0.88)
    return b.living;
  return r5(Math.max(b.takeHome * 0.8, b.living * 0.96));
}
export const raiseFor = (standing: number) => clamp((standing - 40) * 0.0009, 0, 0.05) + 0.006;
/** The same budget after the new year: a raise if somebody employs you, and prices a little higher either way. */
export function nextYear(g: GameState, b: Budget): Budget {
  if (boss(g) || laid(g)) return { takeHome: b.takeHome, living: r5(b.living * 1.022) };
  const takeHome = r5(b.takeHome * (1 + raiseFor(g.standing)));
  return { takeHome, living: r5(b.living * 1.022 + creep(takeHome - b.takeHome * 1.022)) };
}
