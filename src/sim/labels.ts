import type { FaultId } from '../data/faults';
import { atHome, car as getCar, mail, pay, refuse, uid } from './core';
import { eventOf } from './plan';
import { fmtDay, yearOf } from './dates';
import { hash } from './rng';
import { clean, faultsOf, has } from './tech';
import type { Car, GameState } from './types';
import { model } from './vehicles';

/** The car has dates on it too. Belts are good through the end of a year, and the bottles need a service every twelve months. */
export type Label = 'belts' | 'ext';
export const LABELS: Label[] = ['belts', 'ext'];
export const LABEL_NAME: Record<Label, string> = { belts: 'Harnesses', ext: 'Fire bottles' };
/** What can be done about each. `ref` is how the work list remembers it. */
export const RENEW = {
  two: { label: 'belts', name: 'Two-year belts', cost: 230, hours: 1, ref: 'two:belts' },
  five: { label: 'belts', name: 'Five-year belts', cost: 340, hours: 1, ref: 'fix:belts' },
  service: { label: 'ext', name: 'Service the bottles', cost: 65, hours: 1, ref: 'service:ext' },
  lapsed: { label: 'ext', name: 'Recertify the bottles', cost: 130, hours: 1, ref: 'fix:ext' },
} as const;
export type Renewal = keyof typeof RENEW;

/** Dates a car arrives with. They come from its id, so they never disturb anything else in the career. */
export function stamp(c: Car, day: number) {
  const h = hash(`${c.id}|${c.model}|${c.year}|labels`) >>> 0,
    y = yearOf(day);
  c.labels ??= { belts: y + (h % 4), ext: day + 150 + ((h >>> 5) % 200) };
  if (has(c, 'belts')) c.labels.belts = Math.min(c.labels.belts, y - 1 - (h % 2));
  if (has(c, 'ext')) c.labels.ext = Math.min(c.labels.ext, day - 30 - (h % 300));
}
export const lapsed = (c: Car, l: Label, day: number) => !!c.labels && (l === 'belts' ? yearOf(day) > c.labels.belts : day > c.labels.ext);
export function labelText(c: Car, l: Label, day: number): string {
  if (!c.labels) return 'No date on it';
  if (!lapsed(c, l, day))
    return has(c, l) && faultsOf(c).find((f) => f.id === l)!.known
      ? l === 'belts'
        ? 'Stretched in a crash. The date no longer matters'
        : 'Used or damaged'
      : l === 'belts'
        ? `Good through ${c.labels.belts}`
        : `Serviced until ${fmtDay(c.labels.ext)}, ${yearOf(c.labels.ext)}`;
  return l === 'belts' ? `Expired at the end of ${c.labels.belts}` : `Service ran out ${fmtDay(c.labels.ext)}, ${yearOf(c.labels.ext)}`;
}
/** Anything out of date on `day` is a problem an inspector can read off the tag. */
export function lapse(c: Car, day: number) {
  if (c.totalled || c.project?.length) return;
  for (const l of LABELS)
    if (lapsed(c, l, day)) {
      const f = faultsOf(c).find((x) => x.id === l);
      if (f) f.known = true;
      else c.faults = [...faultsOf(c), { id: l, known: true }];
    }
}
/** New belts or a fresh sticker. */
export function relabel(c: Car, id: FaultId, day: number, years = id === 'belts' ? 5 : 1) {
  if (id !== 'belts' && id !== 'ext') return;
  clean(c, id);
  stamp(c, day);
  if (id === 'belts') c.labels!.belts = yearOf(day) + years - 1;
  else c.labels!.ext = day + 365 * years;
}
export const onList = (g: GameState, c: Car, l: Label) => g.tasks.some((t) => t.car === c.id && t.ref?.endsWith(`:${l}`));
/** What is on offer for a label now. Belts are only offered when they outlast the ones in the car. Once the bottles have lapsed, a service is not enough. */
export const choices = (g: GameState, c: Car, l: Label): Renewal[] =>
  l === 'belts'
    ? (['two', 'five'] as const).filter((w) => has(c, 'belts') || !c.labels || yearOf(g.day) + (w === 'two' ? 1 : 4) > c.labels.belts)
    : lapsed(c, 'ext', g.day) || has(c, 'ext')
      ? ['lapsed']
      : ['service'];
export function renew(g: GameState, id: string, what: Renewal) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.'),
    w = RENEW[what];
  if (c.readyDay > g.day) refuse('The car has not arrived yet.');
  if (c.totalled) refuse('There is nothing left to strap anybody into.');
  if (c.project?.length) refuse('It is still a street car.');
  if (c.shopUntil > g.day) refuse('The car is still at the shop.');
  if (onList(g, c, w.label)) refuse('That is already on the list.');
  if (!choices(g, c, w.label).includes(what)) refuse('That is not what it needs.');
  pay(g, 'Safety & license', w.cost, `${w.name}, ${model(c).short}`, { car: id });
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'comply',
    title: `${w.name}, ${model(c).short}`,
    hours: w.hours,
    done: 0,
    ready: g.day,
    car: id,
    ref: w.ref,
  });
}
/** January: say what runs out this year. */
export function labelNotice(g: GameState, y: number) {
  const next = g.entries.find((e) => e.status === 'entered');
  for (const c of g.cars) {
    if (!c.labels || c.totalled || c.project?.length) continue;
    const out = LABELS.filter((l) => (l === 'belts' ? c.labels!.belts < y : yearOf(c.labels!.ext) <= y));
    if (out.length)
      mail(
        g,
        'Your garage',
        `Dates on the ${model(c).short}`,
        `${out.map((l) => `${LABEL_NAME[l]}: ${labelText(c, l, g.day).toLowerCase()}`).join('. ')}.${next ? ` Your next start is ${eventOf(g, next).name}.` : ''} Inspectors read the tag, not the webbing.`,
        'info',
      );
  }
}
