import { atHome, mail, pay, post, refuse } from './core';
import { fmtDay, yearOf } from './dates';
import { hash } from './rng';
import type { GameState } from './types';

/** What you wear has dates on it too. `helmet` is the last season the sticker is accepted, `fhr` the day the head restraint label runs out. */
export type Worn = 'helmet' | 'fhr';
export const WORN: Record<Worn, { name: string; price: number; years: number; note: string }> = {
  helmet: { name: 'Helmet', price: 520, years: 11, note: 'Old standards drop off the list' },
  fhr: { name: 'Head restraint', price: 480, years: 5, note: 'The label has to be under five years old' },
};
export const WORNS: Worn[] = ['helmet', 'fhr'];
/** Gear from before this was tracked gets dates from the save's own seed, never already out of date in 2027. */
export function dates(g: GameState): Record<Worn, number> {
  const h = hash(`${g.seed}|gear`) >>> 0;
  return g.worn ?? { helmet: 2028 + (h % 6), fhr: 400 + ((h >>> 6) % 1300) };
}
export const dated = (g: GameState, w: Worn, day: number) => (w === 'helmet' ? yearOf(day) > dates(g).helmet : day > dates(g).fhr);
export const goodUntil = (g: GameState, w: Worn) =>
  w === 'helmet' ? `Accepted through ${dates(g).helmet}` : `Good until ${fmtDay(dates(g).fhr)}, ${yearOf(dates(g).fhr)}`;
export const freshGear = (g: GameState) => {
  g.worn = { helmet: yearOf(g.day) + WORN.helmet.years, fhr: g.day + WORN.fhr.years * 365 };
};
function renew(g: GameState, w: Worn) {
  g.worn = { ...dates(g), [w]: w === 'helmet' ? yearOf(g.day) + WORN.helmet.years : g.day + WORN.fhr.years * 365 };
}
export function buyGear(g: GameState, w: Worn) {
  atHome(g);
  if (!g.gear) refuse('The full set is bought with your first entry.');
  pay(g, 'Safety & license', WORN[w].price, `${WORN[w].name}, with a new label`);
  renew(g, w);
}
/** An inspector keeps what is out of date until the rally is over, and a vendor knows it. */
export const MARKUP = 1.3;
export function gearCheck(g: GameState, entry: string): string[] {
  return WORNS.filter((w) => dated(g, w, g.day)).map((w) => {
    const p = Math.round((WORN[w].price * MARKUP) / 10) * 10;
    post(g, 'Safety & license', -p, `${WORN[w].name}, bought at the rally`, { entry });
    renew(g, w);
    return `The inspector turned your ${WORN[w].name.toLowerCase()} over, read the label, and kept it until Sunday. A vendor had one in your size for $${p}.`;
  });
}
export function gearNotice(g: GameState, y: number) {
  if (!g.gear) return;
  const out = WORNS.filter((w) => (w === 'helmet' ? dates(g).helmet < y : yearOf(dates(g).fhr) <= y));
  if (out.length)
    mail(
      g,
      'Rally office',
      'Check the labels on your gear',
      `${out.map((w) => `${WORN[w].name}: ${goodUntil(g, w).toLowerCase()}`).join('. ')}. Replace it at home and it costs less than at the rally.`,
      'info',
    );
}
