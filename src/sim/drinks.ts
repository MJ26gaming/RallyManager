import { drinkOf, type DrinkId } from '../data/drinks';
import { canPay, post, refuse } from './core';
import { clamp } from './rng';
import type { GameState } from './types';

/** Energy drinks. They do not rest you, they move the tiredness to tonight and add to it. */
export const CAN = 4;
/** What the first, second, third and fourth can of a day take off. */
const LIFT = [12, 8, 5, 3];
export const MAX_CANS = LIFT.length;
/** What comes back, for everything they took off. */
const INTEREST = 1.25;
/** Below this there is nothing for one to do. */
const AWAKE = 15;

export const cansToday = (g: GameState) => g.buzz?.cans ?? 0;
/** Fatigue that arrives when they wear off. */
export const crash = (g: GameState) => Math.round((g.buzz?.off ?? 0) * INTEREST);
/** What the next one would take off. */
export const nextLift = (g: GameState) => Math.min(g.fatigue, LIFT[cansToday(g)] ?? 0);
/** Your hands shake from the third one on, and the car notices. */
export const shakes = (g: GameState) => 1 + Math.max(0, cansToday(g) - 2) * 0.09;

export function drinkBlock(g: GameState): string | null {
  if (cansToday(g) >= MAX_CANS) return g.rally ? `${g.rally.codriver.name} has taken the rest away` : 'That is enough for one day';
  if (g.rally?.phase === 'finish') return 'The rally is over. Go home and sleep';
  if (g.rally?.phase === 'service' && g.rally.svc?.night) return 'It is night. Go to bed';
  if (g.fatigue < AWAKE) return 'You are not tired';
  if (!canPay(g, CAN)) return 'You cannot pay for it';
  return null;
}
const SAY = [
  'You feel better.',
  'You feel fine. You are talking a little fast.',
  'Your hands are shaking. You would call it focus.',
  'You can hear colors. Nobody will give you another one.',
];
/** Which one is only a matter of taste. */
export function drink(g: GameState, id: DrinkId = 'goose'): string {
  const no = drinkBlock(g);
  if (no) refuse(`${no}.`);
  const d = nextLift(g),
    cans = cansToday(g) + 1,
    it = drinkOf(id);
  post(g, g.rally ? 'Event sundries' : 'Food', -CAN, `Energy drink, ${it.name}`, g.rally ? { entry: g.rally.entry } : {});
  g.fatigue = clamp(g.fatigue - d);
  g.buzz = { cans, off: (g.buzz?.off ?? 0) + d, had: [...(g.buzz?.had ?? []), it.id] };
  if (!g.flavors?.includes(it.id)) g.flavors = [...(g.flavors ?? []), it.id];
  g.cansBest = Math.max(g.cansBest ?? 0, cans);
  return `${it.say} ${SAY[cans - 1]}`;
}
/** The end of the day. Returns how much tiredness came back. */
export function wearOff(g: GameState): number {
  const d = crash(g);
  if (!g.buzz) return 0;
  g.fatigue = clamp(g.fatigue + d);
  delete g.buzz;
  return d;
}
