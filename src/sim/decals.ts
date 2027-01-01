import { mail, post, refuse } from './core';
import { chance, clamp, hash } from './rng';
import type { GameState, Sponsor } from './types';

/* Whose name goes where. There are three places a name can go and still be read at speed. */
export type Spot = 'high' | 'mid' | 'sill';
export const SPOTS: Record<Spot, string> = { high: 'Top of the door', mid: 'Middle of the door', sill: 'Sill' };
const ORDER = Object.keys(SPOTS) as Spot[];
export const deals = (g: GameState) => g.sponsors.filter((s) => s.deal);
/** Who is where. Deals from before anybody asked take whatever is free. */
export function placed(g: GameState): Partial<Record<Spot, Sponsor>> {
  const out: Partial<Record<Spot, Sponsor>> = {},
    d = deals(g);
  for (const s of d) if (s.deal!.spot && !out[s.deal!.spot]) out[s.deal!.spot] = s;
  for (const s of d)
    if (!ORDER.some((k) => out[k] === s)) {
      const k = ORDER.find((x) => !out[x]);
      if (k) out[k] = s;
    }
  return out;
}
export const spotOf = (g: GameState, s: Sponsor) => {
  const p = placed(g);
  return ORDER.find((k) => p[k] === s);
};
/** People who pay to be seen want the top of the door. */
export const wantsTop = (s: Sponsor) => s.wants === 'exposure';
/** Move a name. Whoever was there takes the old place. */
export function moveName(g: GameState, id: string, to: Spot) {
  const s = g.sponsors.find((x) => x.id === id);
  if (!s?.deal) return refuse('You do not have a deal with them.');
  const now = placed(g),
    from = ORDER.find((k) => now[k] === s),
    there = now[to];
  for (const k of ORDER) if (now[k]) now[k]!.deal!.spot = k;
  if (there && there !== s) {
    if (from) there.deal!.spot = from;
    else delete there.deal!.spot;
  }
  s.deal.spot = to;
}
const TRADE: Record<Sponsor['kind'], string | null> = { parts: 'parts', labor: 'shop work', tires: 'tires', cash: null };
/** Reasons a business will not hear you out, whatever they think of you. */
export function closed(g: GameState, s: Sponsor): string | undefined {
  const d = deals(g);
  if (d.length >= ORDER.length) return 'There is no room left on the car';
  const rival = TRADE[s.kind] && d.find((x) => x.kind === s.kind);
  return rival ? `You already carry ${rival.name}, and they both sell ${TRADE[s.kind]}` : undefined;
}
/** Shops that care about results put a little on one. */
export const podiumPay = (s: Sponsor) => (s.wants === 'results' ? 50 + Math.round((s.deal!.value * 5) / 25) * 25 : 0);
export function payPodium(g: GameState, where: string) {
  for (const s of deals(g)) {
    const amt = podiumPay(s);
    if (amt) {
      post(g, 'Sponsor', amt, `Class podium at ${where}, ${s.name}`);
      s.warmth = clamp(s.warmth + 4);
    }
  }
}
/** You were caught cheating with their name on the door. */
export function scandal(g: GameState) {
  for (const s of deals(g))
    if (chance({ rng: hash(`${g.seed}|scandal|${s.id}|${g.strikes}`) }, s.wants === 'community' ? 0.6 : 0.35)) {
      s.deal = null;
      s.warmth = 0;
      s.cooldown = g.day + 400;
      mail(
        g,
        s.name,
        'Please take our name off the car',
        "Somebody showed us the stewards' decision. We sell things to people who live here. We would like the decal off by Friday.",
        'bad',
      );
    }
}
