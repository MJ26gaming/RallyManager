import { drinkOf, type DrinkId } from '../data/drinks';
import { canPay, post, refuse } from './core';
import { grounded, heartRisk, LAST, strain } from './heart';
import { say } from './rally/base';
import { finishOut } from './rally/finish';
import { clamp } from './rng';
import type { GameState } from './types';

/** Energy drinks. They do not rest you, they move the tiredness to tonight and add to it. */
export const CAN = 4;
/** What each can of a day takes off. After the fourth it is mostly belief. */
const LIFT = [12, 8, 5, 3, 2, 1, 1, 1];
/** Where anybody who cares about you steps in. */
export const ENOUGH = 4;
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
  if (g.over) return 'You are done with all that';
  if (grounded(g)) return 'Your cardiologist said no';
  if (cansToday(g) >= MAX_CANS) return 'You have had all of them';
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
  'You can hear colors. Nobody will hand you another one.',
  'You bought this one yourself. Your left arm feels interesting.',
  'You can see your pulse. So can everybody else.',
  'You have been explaining differentials to a trash can.',
  'There are none left. This is the best thing that has happened to you today.',
];
/** Which one is only a matter of taste. */
export function drink(g: GameState, id: DrinkId = 'goose'): string {
  const no = drinkBlock(g);
  if (no) refuse(`${no}.`);
  const p = heartRisk(g),
    d = nextLift(g),
    cans = cansToday(g) + 1,
    it = drinkOf(id);
  post(g, g.rally ? 'Event sundries' : 'Food', -CAN, `Energy drink, ${it.name}`, g.rally ? { entry: g.rally.entry } : {});
  g.fatigue = clamp(g.fatigue - d);
  g.buzz = { cans, off: (g.buzz?.off ?? 0) + d, had: [...(g.buzz?.had ?? []), it.id] };
  if (!g.flavors?.includes(it.id)) g.flavors = [...(g.flavors ?? []), it.id];
  g.cansBest = Math.max(g.cansBest ?? 0, cans);
  g.habit = (g.habit ?? 0) + 1;
  if (strain(g, p)) {
    if (g.rally) {
      const r = g.rally;
      say(
        r,
        'Medical',
        `${r.codriver.name || 'Your co-driver'} noticed first, and called the medical car. You had a heart attack in the driver's seat with the belts still on. The crew packed up without being asked.`,
        'bad',
      );
      finishOut(g, 'retired', 'Heart attack, after an energy drink');
    } else if (g.heart!.n > 1) g.over = LAST;
    return 'That was a heart attack.';
  }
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
