import { bent, hanging, SIDES } from './body';
import { mine } from './build';
import { atHome, pay, refuse } from './core';
import { clamp, hash, pick } from './rng';
import type { Car, GameState, Side } from './types';

export type DecoId = 'belt' | 'twin' | 'low' | 'slash' | 'nose' | 'tail';
export const DECO: [DecoId, string][] = [
  ['belt', 'One stripe'],
  ['twin', 'Two stripes'],
  ['low', 'Dark below'],
  ['slash', 'Slash'],
  ['nose', 'Painted nose'],
  ['tail', 'Painted tail'],
];
export const VINYL: [string, string][] = [
  ['#17211c', 'Black'],
  ['#f9faf7', 'White'],
  ['#b02a18', 'Red'],
  ['#f2c200', 'Yellow'],
  ['#1f5f8b', 'Blue'],
  ['#c8741f', 'Orange'],
];
export const DECO_COST = 65,
  WASH_COST = 12;
/** Vinyl from a roll, put on with dish soap and a hair dryer. */
export function wrap(g: GameState, carId: string, id: DecoId, color: string) {
  const c = mine(g, carId),
    d = DECO.find((x) => x[0] === id) ?? refuse('No such design.'),
    v = VINYL.find((x) => x[0] === color) ?? refuse('No such color.');
  if (c.deco?.id === id && c.deco.color === color) refuse('It looks like that already.');
  pay(g, 'Build', DECO_COST, `Vinyl, ${d[1].toLowerCase()} in ${v[1].toLowerCase()}`, { car: c.id });
  c.deco = { id, color };
}
export function peel(g: GameState, carId: string) {
  const c = mine(g, carId);
  if (!c.deco) refuse('There is nothing to peel off.');
  delete c.deco;
}
/** Free, and crooked however you do it. */
export function stick(g: GameState, carId: string) {
  const c = mine(g, carId);
  if (c.whale) delete c.whale;
  else c.whale = true;
}
/** The number on the door until you choose one. */
export const doorNumber = (c: Car) => c.num ?? ((c.year * 7 + c.id.length * 31) % 89) + 10;
export function setNumber(g: GameState, carId: string, n: number) {
  const c = mine(g, carId);
  if (!Number.isInteger(n) || n < 1 || n > 999) refuse('Pick a number from 1 to 999.');
  c.num = n;
}
/** Dirt from a stage, 0 to 100. */
export function splash(c: Car, miles: number, wet: boolean, tarmac: boolean) {
  c.mud = Math.round(clamp((c.mud ?? 0) + miles * (wet ? 1.7 : 0.8) * (tarmac ? 0.3 : 1)));
}
export const mudWord = (c: Car) => {
  const m = c.mud ?? 0;
  return m < 8 ? 'Clean' : m < 35 ? 'Dusty' : m < 70 ? 'Dirty' : 'Mostly mud';
};
export function wash(g: GameState, carId: string) {
  atHome(g);
  const c = mine(g, carId);
  if ((c.mud ?? 0) < 8) refuse('It is clean.');
  pay(g, 'Household', WASH_COST, 'Coin wash, twelve dollars of quarters', { car: c.id });
  delete c.mud;
}
const JUNKYARD = ['#e9e9e4', '#8e1f24', '#1f4e9a', '#256b41', '#3a3f42', '#c9a93b', '#6d7f8c'];
/** Badly hurt panels are replaced with whatever the junkyard had, in whatever color it was. */
export function swapPanels(g: GameState, c: Car): Side[] {
  const r = { rng: hash(`panel${g.seed}${c.id}${g.day}`) },
    out = SIDES.filter((s) => (c.dents?.[s] ?? 0) >= 50);
  for (const s of out)
    c.odd = {
      ...c.odd,
      [s]: pick(
        r,
        JUNKYARD.filter((x) => x !== c.paint),
      ),
    };
  return out;
}
/** How the car comes across to somebody deciding whether to put their name on it. */
export function presence(c: Car): { p: number; why: string } | null {
  if (hanging(c).length || bent(c) >= 90) return { p: -0.07, why: 'The car looks wrecked' };
  if (Object.keys(c.odd ?? {}).length > 1) return { p: -0.02, why: 'The car is three colors' };
  return c.deco ? { p: 0.04, why: 'The car looks the part' } : null;
}
