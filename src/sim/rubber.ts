import { clamp } from './rng';
import type { Tire } from './types';

/** Tires go hard from being heated up and cooled down, and from sitting on a shelf. Tread says nothing about it. */
export const YEAR = 365,
  FRESH = 2;
/** Stages a tire has been hot for. Older saves and takeoffs are judged by the tread that is gone. */
export const cycles = (t: Tire) => t.heat ?? Math.round((100 - t.tread) / 6);
export const ageOf = (t: Tire, day: number) => Math.max(0, day - t.bought + (t.origin === 'used' ? 300 : 60)) / YEAR;
/** 0 is soft and new, 1 is a hockey puck. The old snow tires are kept in freezers by people who know. */
export const hardness = (t: Tire, day: number) =>
  t.brand === 'kitano' ? 0 : clamp(Math.max(0, cycles(t) - 4) * 0.022 + Math.max(0, ageOf(t, day) - FRESH) * 0.16, 0, 1);
export const hardWord = (h: number) => (h < 0.12 ? 'Fresh' : h < 0.3 ? 'Broken in' : h < 0.5 ? 'Going hard' : 'Hard as a puck');
const mean = (ts: Tire[], day: number) => ts.reduce((s, t) => s + hardness(t, day), 0) / Math.max(1, ts.length);
/** Pace lost to hard rubber, in percent. Water and cold find it first. */
export const hardPace = (ts: Tire[], day: number, slick: boolean) => mean(ts, day) * (slick ? 3.4 : 1.8);
