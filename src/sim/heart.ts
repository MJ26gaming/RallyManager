import { boss, country, dayRate, laid, mail, post } from './core';
import { takeLeave } from './leave';
import { chance, clamp, hash } from './rng';
import { lockUp } from './work';
import type { GameState } from './types';

/* What happens to people who think the fifth can is a good idea. It is survivable once. */

/** Chance from the first, second, third can of a day and so on. */
const ODDS = [0, 0, 0, 0.03, 0.12, 0.25, 0.4, 0.6];
/** After the first one it takes less. */
const SCARRED = [0, 0.04, 0.12, 0.25, 0.4, 0.6, 0.8, 0.9];
/** Days before a doctor signs the form again. */
export const REST = 42;
const AWAY = 3;
/** The chance that the next one is the one. Weeks of them add up. */
export function heartRisk(g: GameState): number {
  const n = g.buzz?.cans ?? 0,
    p = (g.heart ? SCARRED : ODDS)[n] ?? 0.9;
  return Math.min(0.95, p * (1 + (g.habit ?? 0) / 15));
}
/** The warning, and what it would mean. */
export function chestWord(g: GameState): { how: string; then: string } | null {
  const p = heartRisk(g);
  if (!p) return null;
  const how =
    p < 0.08
      ? 'Your chest is starting to have opinions. Another one probably will not put you in the hospital.'
      : p < 0.2
        ? 'Another one could put you in the hospital.'
        : p < 0.45
          ? 'There is a real chance that another one puts you in the hospital.'
          : 'Another one will probably put you in the hospital.';
  return {
    how,
    then: g.heart
      ? 'You have had one heart attack. A second one ends your driving.'
      : 'That would be the end of any rally you are at, a bill, and six weeks before a doctor lets you race.',
  };
}
/** Not cleared to race until this day. */
export const grounded = (g: GameState, day = g.day) => !!g.heart && g.heart.ok > day;

/** Returns true if that was the one. Its own dice, so it changes nothing else. */
export function strain(g: GameState, p: number): boolean {
  if (!p || !chance({ rng: hash(`${g.seed}|heart|${g.nextId}`) }, p)) return false;
  const n = (g.heart?.n ?? 0) + 1,
    ca = country(g) === 'CA',
    bill = ca ? 180 : laid(g) ? 7400 : 3900;
  g.heart = { day: g.day, n, ok: g.day + REST };
  post(
    g,
    'Household',
    -bill,
    ca ? 'Hospital parking and a rented television' : laid(g) ? 'Hospital, without insurance' : 'Hospital, after the deductible',
  );
  if (boss(g)) lockUp(g, AWAY, 'Shop closed, owner in the hospital');
  else if (!laid(g)) {
    const gap = AWAY - takeLeave(g, AWAY);
    if (gap > 0.01) post(g, 'Household', -dayRate(g) * gap, 'Unpaid days off, in the hospital');
  }
  delete g.buzz;
  g.fatigue = clamp(Math.max(g.fatigue, 55));
  g.milestones.heart ??= g.day;
  if (n > 1) {
    mail(
      g,
      'Your cardiologist',
      'We talked about this',
      'You will be fine, as long as you never do any of it again. That includes the cans, the four hours of sleep and the driving. I have written to the sanctioning body.',
      'bad',
    );
    return true;
  }
  mail(
    g,
    'Your cardiologist',
    'About your heart attack',
    `It was a small one, and you were lucky. I asked what you had that day and you listed it like a wine menu. No racing for six weeks, no energy drinks until I see you again, and please stop calling it "a misfire".`,
    'bad',
  );
  return true;
}
export const LAST = 'A second heart attack ended your driving. You are fine. You work the radio at stage starts now, and you drink water.';
