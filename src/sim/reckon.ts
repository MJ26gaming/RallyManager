import { COMPS, type CompKey } from '../data/cars';
import { dayRate, laid } from './core';
import { brandOf } from './tires';
import { rigValue, tow, truckOf } from './towing';
import { model } from './vehicles';
import { K } from '../data/constants';
import type { EventReport, GameState, Tire } from './types';

/* What a rally costs beyond what you paid for it. Estimates, and none of it touches your savings. */
export const HOUR = 20;
const worth = (t: Tire) =>
  t.status === 'dead' ? 0 : (t.tread / 100) * (t.kind === 'winter' && t.brand !== 'kitano' ? K.tire.winter : brandOf(t).price);
/** Taken as the trailer is loaded. */
export const shelf = (g: GameState): Record<string, number> =>
  Object.fromEntries(g.tires.filter((t) => !t.loan).map((t) => [t.id, Math.round(worth(t))]));
export const myHour = (g: GameState) => (laid(g) ? HOUR : Math.round(dayRate(g) / 8));
/** Things used up that were bought earlier. Called before the rally is closed. */
export function usedUp(g: GameState, rep: EventReport): NonNullable<EventReport['real']> {
  const r = g.rally!,
    was = r.shelf ?? {},
    own = g.cars.find((c) => c.id === rep.car),
    parts = own && model(own).parts;
  const tires = r.shelf ? g.tires.filter((t) => !t.loan).reduce((s, t) => s + Math.max(0, (was[t.id] ?? t.cost) - worth(t)), 0) : 0;
  const wear = parts ? COMPS.reduce((s, k: CompKey) => s + (Math.max(0, rep.before[k] - rep.after[k]) / 100) * parts[k], 0) : 0;
  const hours = Math.max(0, (g.wrenched ?? 0) - (g.counted ?? 0));
  g.counted = g.wrenched ?? 0;
  const free = r.crew.filter((id) => g.people.find((p) => p.id === id)?.pay !== 'dayrate').length,
    e = g.entries.find((x) => x.id === r.entry)!;
  return {
    tires: Math.round(tires),
    wear: Math.round(wear),
    hours: Math.round(hours),
    mine: Math.round(hours * myHour(g)),
    crew: free * (e.end - e.start + 2) * 8 * HOUR,
    pto: 0,
  };
}
export const realTotal = (r: EventReport) => r.total + (r.real ? r.real.tires + r.real.wear + r.real.mine + r.real.crew + r.real.pto : 0);
/** A season with everything in it. Only counts rallies that were measured. */
export function season(g: GameState, year: number) {
  const reps = g.reports.filter((r) => r.season === year && r.real),
    sum = (f: (r: EventReport) => number) => reps.reduce((s, r) => s + f(r), 0),
    t = tow(g);
  const miles = sum((r) => r.miles),
    total = sum(realTotal);
  return {
    n: reps.length,
    miles,
    paid: sum((r) => r.total),
    tires: sum((r) => r.real!.tires),
    wear: sum((r) => r.real!.wear),
    hours: sum((r) => r.real!.hours),
    mine: sum((r) => r.real!.mine),
    crew: sum((r) => r.real!.crew),
    pto: sum((r) => r.real!.pto),
    total,
    perMile: miles ? total / miles : 0,
    truck: t ? Math.round((rigValue(g) * 0.083 * truckOf(t).price) / (truckOf(t).price + 3000) / 10) * 10 : 0,
  };
}
