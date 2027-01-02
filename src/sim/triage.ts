import { type CompKey, COMPS } from '../data/cars';
import { failChance } from './vehicles';
import type { Car } from './types';

/* What has to be fixed before the next rally, and what only looks as if it does. */

export type Need = 'now' | 'watch' | 'fine';
export interface Road {
  miles: number;
  rough: number;
}
export const USUAL: Road = { miles: 90, rough: 5 };
/** An inspector can see this much rot and bend from across the service park. */
const SHELL = 45;
/** The chance this system gives trouble at some point in a rally this long, going by what you know about it. */
export const tripRisk = (c: Car, k: CompKey, r: Road = USUAL) => 1 - (1 - failChance(c, k, c.comps[k].known, r.rough)) ** (r.miles / 100);
export function need(c: Car, k: CompKey, r: Road = USUAL): Need {
  if (k === 'chassis' && c.comps.chassis.known < SHELL) return 'now';
  const p = tripRisk(c, k, r);
  return p >= 0.13 ? 'now' : p >= 0.06 ? 'watch' : 'fine';
}
export const triage = (c: Car, r: Road = USUAL) => {
  const out: Record<Need, CompKey[]> = { now: [], watch: [], fine: [] };
  for (const k of [...COMPS].sort((a, b) => tripRisk(c, b, r) - tripRisk(c, a, r))) out[need(c, k, r)].push(k);
  return out;
};
