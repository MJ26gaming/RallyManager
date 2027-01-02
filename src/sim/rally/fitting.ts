import { rentalPlan } from '../../data/rentals';
import { refuse } from '../core';
import { eventOf } from '../plan';
import { atRally } from '../tires';
import type { GameState, Rally, Tire } from '../types';
import { bestTires, buyTires, tireScore } from '../vehicles';
import { entryOf } from './base';
import { legOf } from './rejoin';

/* Tires on the car, and the ones you carry. */

export const loopOf = (r: Rally) => r.stages[Math.min(r.next, r.stages.length - 1)].loop;
export const loopStages = (r: Rally, l = loopOf(r)) => r.stages.filter((s) => s.loop === l);
export const takenTires = (g: GameState): Tire[] => g.rally!.taken.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
export type Preset = 'best' | 'worn' | 'winter';
export function defaultKind(g: GameState): Preset {
  const f = g.rally!.forecast[loopOf(g.rally!)],
    white = eventOf(g, entryOf(g)).surface.snow > 0.5 || (f?.snow ?? 0) + (f?.ice ?? 0) >= 50;
  return white && bestTires(g, 'winter', 4, takenTires(g)).length >= 4 ? 'winter' : 'best';
}
export function presetTires(g: GameState, p: Preset) {
  const r = g.rally!,
    pool = takenTires(g);
  const ok = pool.filter((t) => t.status === 'ok' && t.tread > 3);
  const want = ok
    .filter((t) => t.kind === (p === 'winter' ? 'winter' : 'gravel'))
    .sort((a, b) => (p === 'worn' ? (a.tread < 25 ? 200 : a.tread) - (b.tread < 25 ? 200 : b.tread) : tireScore(b) - tireScore(a)));
  const rest = ok.filter((t) => !want.includes(t)).sort((a, b) => b.tread - a.tread);
  const list = [...want, ...rest];
  r.mounted = list.slice(0, 4).map((t) => t.id);
  r.carried = list
    .slice(4)
    .sort((a, b) => a.tread - b.tread)
    .filter((t) => t.tread > 15)
    .slice(0, 2)
    .map((t) => t.id);
}
export function mountTire(g: GameState, id: string) {
  const r = g.rally!;
  if (r.mounted.includes(id)) {
    r.mounted = r.mounted.filter((x) => x !== id);
    return;
  }
  r.carried = r.carried.filter((x) => x !== id);
  if (r.mounted.length >= 4) {
    const out = r.mounted.shift()!;
    if (r.carried.length < 2) r.carried.push(out);
  }
  r.mounted.push(id);
}
export function carryTire(g: GameState, id: string) {
  const r = g.rally!;
  if (r.carried.includes(id)) {
    r.carried = r.carried.filter((x) => x !== id);
    return;
  }
  if (r.mounted.includes(id)) refuse('That one is on the car.');
  if (r.carried.length >= 2) r.carried.shift();
  r.carried.push(id);
}
export function buyAtEvent(g: GameState, k: 'new' | 'used' | 'winter') {
  buyTires(g, k, 1, 1.12, atRally(g));
  g.rally!.taken.push(g.tires[g.tires.length - 1].id);
}
export function startLoop(g: GameState) {
  const r = g.rally!;
  if (r.mounted.length !== 4) refuse('Fit four tires.');
  if (
    r.mounted.some((id) => {
      const t = g.tires.find((x) => x.id === id);
      return !t || t.status !== 'ok' || t.tread < 1;
    })
  )
    refuse('One of those tires is not usable.');
  const at = r.stages[r.next];
  if (r.next && legOf(g, at) !== legOf(g, r.stages[r.next - 1])) r.lateMin = 0;
  r.phase = 'stage';
}
export const theirSpares = (g: GameState) => {
  const x = entryOf(g).rental;
  return !!x && rentalPlan(x.kind).full;
};
