import { COMPS, type CompKey } from '../data/cars';
import { refuse } from './core';
import { semi, tow, trailerOf, truckOf } from './towing';
import type { Entry, GameState } from './types';

/** Room and weight, counted in tires. A gearbox takes the space of three and rides where your feet should go. */
export const BULK: Record<CompKey, number> = { engine: 2, drivetrain: 3, suspension: 2, brakes: 1, cooling: 1, steering: 1, chassis: 1 };
const TRUCK: Record<string, number> = { suv: 17, gas: 22, van: 25, diesel: 26 },
  TOOLS = 4,
  BAG = 1;
/** Null when somebody else does the packing. */
export function room(g: GameState, e: Pick<Entry, 'transport'>): number | null {
  const t = tow(g);
  if (e.transport === 'owned' && t && semi(g)) return 104;
  if (e.transport === 'owned' && t) return TRUCK[truckOf(t).id] + (trailerOf(t).id === 'enclosed' ? 14 : 0);
  return e.transport === 'borrowed' || e.transport === 'owned'
    ? 20
    : e.transport === 'rented'
      ? 22
      : e.transport === 'shared'
        ? 17
        : e.transport === 'hauler'
          ? 24
          : null;
}
export function load(g: GameState) {
  const r = g.rally!,
    sp = COMPS.reduce((s, k) => s + (r.spares[k] ?? 0) * BULK[k], 0);
  return TOOLS + r.taken.length + sp + (2 + r.crew.length) * BAG;
}
/** How far over, as a share of what it should carry. */
export const over = (g: GameState, e: Pick<Entry, 'transport'>) => {
  const c = room(g, e);
  return c === null ? 0 : Math.max(0, load(g) / c - 1);
};
/** Extra chance of roadside trouble for an overloaded rig. */
export const strain = (g: GameState, e: Pick<Entry, 'transport'>) => 1 + over(g, e) * 4;
export function toggleSpare(g: GameState, k: CompKey) {
  const r = g.rally!,
    e = g.entries.find((x) => x.id === r.entry)!;
  if (r.phase !== 'loadout' || e.rental || e.transport === 'plated') refuse('The packing is done.');
  if (!g.spares[k]) refuse('You have none of those.');
  r.spares[k] = r.spares[k] ? 0 : g.spares[k];
}
