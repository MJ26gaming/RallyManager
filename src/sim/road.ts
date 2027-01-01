import { K } from '../data/constants';
import { pulls } from './travel';
import type { Entry } from './types';

/** Stopping for the night on a long tow, instead of swapping drivers at truck stops. */
export const LONG = 9,
  DETOUR = 1.5,
  RESTED = 0.55;
export interface Leg {
  hours: number;
  slack: number;
  fly: boolean;
  people: number;
}
export const roomBill = (people: number) => K.roadRoom * Math.ceil(people / 2);
/** Why a stop is not possible on the way there, or undefined when it is. */
export function stopBlock(e: Pick<Entry, 'transport' | 'depart' | 'start'>, x: Leg): string | undefined {
  if (!(pulls(e.transport) || e.transport === 'plated' || (e.transport === 'car' && !x.fly)) || x.hours < LONG)
    return 'The drive is short enough to do in one go';
  if (e.start - e.depart < 2 || x.slack < DETOUR) return 'Leave a day earlier to have time for it';
  return undefined;
}
/** True when there is also a night for it on the way home. */
export const stopsBack = (e: Pick<Entry, 'back' | 'end'>, x: Leg, easy: number) => e.back > e.end && easy >= x.hours + DETOUR;
