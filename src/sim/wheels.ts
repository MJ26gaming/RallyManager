import { CAR_BY_ID } from '../data/cars';
import { atHome, mail, pay, refuse } from './core';
import { chance, hash } from './rng';
import type { Entry, GameState, Rally } from './types';

/** Every tire that goes to a rally needs a wheel under it, and rocks do not care which one is the spare. Prices are estimates. */
export const WHEEL = 60,
  STRAIGHTEN = 35;
/** What fits in the back seat when the rally car is driven there. */
export const PLATED_TIRES = 6;
/** Careers from before wheels were counted have a garage full of them. */
export const rims = (g: GameState) => g.rims ?? { ok: 12, bent: 0 };
export function buyWheels(g: GameState, n: number) {
  atHome(g);
  pay(g, 'Tires', WHEEL * n, `${n} used wheel${n > 1 ? 's' : ''}`);
  const k = rims(g);
  g.rims = { ...k, ok: k.ok + n };
}
export function straighten(g: GameState) {
  atHome(g);
  const k = rims(g);
  if (!k.bent) refuse('None of them are bent.');
  pay(g, 'Tires', STRAIGHTEN, 'Wheel straightened');
  const fine = chance(g, 0.75);
  g.rims = { ok: k.ok + (fine ? 1 : 0), bent: k.bent - 1 };
  if (!fine)
    mail(g, 'Tire shop', 'That one is round, and cracked', 'It went back into shape and then it split. You can have it as a clock.', 'bad');
}
/** How many tires can go on this trip. A rental team brings its own. */
export const wheelRoom = (g: GameState, e: Entry) => (e.rental ? 99 : Math.min(rims(g).ok, e.transport === 'plated' ? PLATED_TIRES : 99));
/** Bend some. The draw is its own, so nothing else in the rally changes. */
export function bend(g: GameState, r: Rally, e: Entry, n: number, odds: number): number {
  if (e.rental) return 0;
  const h = { rng: hash(`${g.seed}|wheel|${r.entry}|${r.next}|${n}|${odds}`) },
    k = rims(g);
  let hit = 0;
  for (let i = 0; i < n; i++) if (chance(h, odds)) hit++;
  hit = Math.min(hit, k.ok);
  if (hit) g.rims = { ok: k.ok - hit, bent: k.bent + hit };
  return hit;
}
/** How hard each corner works, front pair first. The driven end wears faster, and the four always average one. */
export const cornerWear = (model: string, i: number) => {
  const d = CAR_BY_ID[model].drive,
    front = d === 'FWD' ? 1.2 : d === 'RWD' ? 0.88 : 1.04;
  return i < 2 ? front : 2 - front;
};
const mean = (g: GameState, ids: string[]) =>
  ids.reduce((s, id) => s + (g.tires.find((t) => t.id === id)?.tread ?? 0), 0) / Math.max(1, ids.length);
/** Tread difference between the front pair and the rear pair. Positive when the front has more. */
export const uneven = (g: GameState, r: Rally) =>
  r.mounted.length === 4 ? mean(g, r.mounted.slice(0, 2)) - mean(g, r.mounted.slice(2)) : 0;
/** Whether the harder working end has the more worn pair. */
export const wantsSwap = (g: GameState, r: Rally, model: string) => {
  const u = uneven(g, r);
  return Math.abs(u) > 5 && (cornerWear(model, 0) > 1 ? u < 0 : u > 0);
};
export const swapEnds = (r: Rally) => {
  r.mounted = [...r.mounted.slice(2), ...r.mounted.slice(0, 2)];
};
