import { atHome, car as getCar, mail, pay, refuse, uid } from './core';
import { clamp, pick, range, type HasRng } from './rng';
import { swapPanels } from './look';
import { jobHours } from './workshop';
import type { Car, GameState, Side } from './types';

export const SIDES: Side[] = ['nose', 'left', 'right', 'tail'];
export const SIDE: Record<Side, string> = { nose: 'Nose', left: 'Left side', right: 'Right side', tail: 'Tail' };
/** What each kind of hit touches. */
export const HIT: Record<string, Side[]> = {
  'front left': ['nose', 'left'],
  'front right': ['nose', 'right'],
  'left side': ['left'],
  'right rear': ['tail', 'right'],
  nose: ['nose'],
};
const BITE: [number, number][] = [
  [0, 0],
  [0, 4],
  [6, 17],
  [17, 36],
  [36, 62],
  [70, 95],
];
export const dent = (c: Car, s: Side) => c.dents?.[s] ?? 0;
export const bent = (c: Car) => SIDES.reduce((a, s) => a + dent(c, s), 0);
export function crunch(g: HasRng, c: Car, where: string, how: number) {
  const sides = how === 5 ? SIDES : (HIT[where] ?? [pick(g, SIDES)]);
  c.dents = { ...c.dents };
  for (const s of sides) c.dents[s] = Math.round(clamp(dent(c, s) + range(g, ...BITE[how]) / (sides.length === 2 ? 1.3 : 1)));
}
export const dentWord = (n: number) => (n < 8 ? 'Straight' : n < 25 ? 'Scuffed' : n < 50 ? 'Crumpled' : n < 75 ? 'Caved in' : 'Gone');
/** Loose panels an inspector will not let onto a stage. */
export const hanging = (c: Car) => SIDES.filter((s) => dent(c, s) >= 70);
/** A pushed-in nose starves the radiator. */
export const starved = (c: Car) => 1 + dent(c, 'nose') / 160;
export const bodyCost = (c: Car) => Math.round((bent(c) * 4.2) / 10) * 10;
export const bodyHours = (g: GameState, c: Car) => jobHours(g, Math.max(1, Math.round(bent(c) / 11)));
export function orderBody(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (c.totalled) refuse('Not even you can hammer that out.');
  if (bent(c) < 8) refuse('It is straight enough.');
  if (c.readyDay > g.day || c.shopUntil > g.day) refuse('The car is not here.');
  if (g.tasks.some((t) => t.car === id && t.ref === 'body:all')) refuse('That is already on the list.');
  pay(g, 'Repairs', bodyCost(c), 'Panels, filler and zip ties', { car: id });
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'comply',
    title: 'Hammer out the bodywork',
    hours: bodyHours(g, c),
    done: 0,
    ready: g.day,
    car: id,
    ref: 'body:all',
  });
}
export function finishBody(g: GameState, c: Car) {
  const odd = swapPanels(g, c);
  delete c.dents;
  mail(
    g,
    'Garage',
    'Body shaped again',
    `${odd.length ? `The ${odd.map((s) => SIDE[s].toLowerCase()).join(' and the ')} came off another car, and it is not the same color. ` : ''}Panels from three other cars and most of a tube of seam sealer. It looks fast from across the road.`,
    'good',
  );
}
