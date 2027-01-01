import { atHome, mail, pay, post, refuse } from './core';
import { yearOf } from './dates';
import { chance, clamp, hash } from './rng';
import { semi, tow } from './towing';
import type { GameState } from './types';

/* The part of the rig nobody looks at until it is on fire. */
export const TICKET = 165,
  plateCost = (g: GameState) => (semi(g) ? 640 : 48);
export const kit = (g: GameState) => {
  const t = tow(g);
  return t ? { rub: t.rub ?? 70, hubs: t.hubs ?? 75, brk: t.brk ?? 70, plate: t.plate ?? yearOf(g.day) } : null;
};
const edit = (g: GameState, x: Partial<NonNullable<GameState['tow']>>) => {
  const t = tow(g);
  if (t) g.tow = { ...t, ...x };
};
export const rubberCost = (g: GameState) => (semi(g) ? 2900 : tow(g)?.trailer === 'enclosed' ? 620 : 440);
export const hubsCost = (g: GameState) => (semi(g) ? 420 : 95);
export function trailerMiles(g: GameState, miles: number) {
  const k = kit(g);
  if (k)
    edit(g, {
      rub: clamp(k.rub - (miles / 1000) * 5),
      hubs: clamp(k.hubs - (miles / 1000) * 4.2),
      brk: clamp(k.brk - (miles / 1000) * 3.4),
    });
}
/** Years are hard on trailer tires. They sit. */
export function trailerYear(g: GameState, y: number) {
  const k = kit(g);
  if (!k) return;
  const plate = tow(g)!.plate ?? y - 1;
  edit(g, { rub: clamp(k.rub - 5), hubs: clamp(k.hubs - 3), plate });
  if (plate < y)
    mail(
      g,
      'Motor vehicle office',
      'Your trailer registration has run out',
      `It is $${plateCost(g)} to renew, in the garage under Tow rig. State troopers can read the sticker from further away than you would think.`,
      'info',
    );
}
export const brakesCost = (g: GameState) => (semi(g) ? 780 : 165);
/** A trailer that cannot stop itself asks the truck to do it. Multiplies the chance of a highway accident. */
export const brakeRisk = (g: GameState) => {
  const k = kit(g);
  return k ? 1 + Math.max(0, 50 - k.brk) * 0.035 : 1;
};
export function doBrakes(g: GameState) {
  atHome(g);
  const k = kit(g) ?? refuse('You do not own a trailer.');
  if (k.brk > 92) refuse('They already stop straight.');
  pay(g, 'Towing', brakesCost(g), 'Trailer brakes, shoes and magnets');
  edit(g, { brk: 100 });
  g.fatigue = clamp(g.fatigue + 3);
}
/** How much worn tires and dry bearings add to the chance of trouble. */
export const trailerRisk = (g: GameState) => {
  const k = kit(g);
  return k ? 1 + Math.max(0, 45 - k.rub) * 0.022 + Math.max(0, 45 - k.hubs) * 0.022 : 1;
};
export function newRubber(g: GameState) {
  atHome(g);
  const k = kit(g) ?? refuse('You do not own a trailer.');
  if (k.rub > 92) refuse('They are nearly new.');
  pay(g, 'Towing', rubberCost(g), 'Trailer tires, a full set');
  edit(g, { rub: 100 });
}
export function packHubs(g: GameState) {
  atHome(g);
  const k = kit(g) ?? refuse('You do not own a trailer.');
  if (k.hubs > 92) refuse('They are full of fresh grease.');
  pay(g, 'Towing', hubsCost(g), 'Trailer wheel bearings and grease');
  edit(g, { hubs: 100 });
  g.fatigue = clamp(g.fatigue + 2);
}
export function renewPlate(g: GameState, y: number) {
  atHome(g);
  const k = kit(g) ?? refuse('You do not own a trailer.');
  if (k.plate >= y) refuse('The sticker is good for the year.');
  pay(g, 'Towing', plateCost(g), `Trailer registration, ${y}`);
  edit(g, { plate: y });
}
/** Towing on an old sticker. */
export function pulledOver(g: GameState, entry: string, y: number): string | null {
  const k = kit(g);
  if (!k || k.plate >= y || !chance({ rng: hash(`${g.seed}|sticker|${entry}`) }, 0.14)) return null;
  post(g, 'Towing', -TICKET - plateCost(g), 'Ticket for an expired trailer sticker, and a new one', { entry });
  edit(g, { plate: y });
  return `A trooper read the trailer sticker, which expired last year. $${TICKET} for the ticket and $${plateCost(g)} for the sticker.`;
}
/** The roadside story that fits the trailer you have. Null leaves it to chance. */
export function weakSpot(g: GameState): { text: string; cost: number; tired: number } | null {
  const k = kit(g);
  if (!k || Math.min(k.rub, k.hubs) > 32) return null;
  if (k.rub <= k.hubs) {
    edit(g, { rub: clamp(k.rub + 22) });
    return {
      text: 'A trailer tire let go on the interstate. The other three are the same age, and you now drive like you know it.',
      cost: 190,
      tired: 4,
    };
  }
  edit(g, { hubs: 80 });
  return {
    text: 'A trailer wheel bearing ran dry, and the wheel tried to pass you. You found the last parts store open in the county.',
    cost: 290,
    tired: 7,
  };
}
