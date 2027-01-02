import { clamp, hash, int } from './rng';
import { mail, refuse } from './core';
import { eventOf } from './plan';
import { personOf, tripWorkdays } from './people';
import type { Entry, GameState, Person } from './types';
import { nDays } from './words';
import { crewPull } from './press';

/* Somebody who says yes to the whole season, and not one rally at a time. */
export interface Pact {
  id: string;
  season: number;
  state: 'asked' | 'yes' | 'no';
  day: number;
  n: number;
  why?: string;
}
export const PACT_MIN = 2,
  PACT_OFF = 0.1;
const pending = (e: Entry) => e.status === 'planned' || e.status === 'entered';
/** What you would be asking about: everything in the plan that has not started. */
export const seasonTrips = (g: GameState, season: number) => g.entries.filter((e) => e.season === season && pending(e) && e.depart > g.day);
export const pactOf = (g: GameState, id: string | null, season: number) => g.pacts?.find((p) => p.id === id && p.season === season);
export const signed = (g: GameState, id: string | null, season: number) => pactOf(g, id, season)?.state === 'yes';
/** Regulars charge a little less by the day. */
export const regularRate = (g: GameState, p: Person, e: Entry) =>
  p.pay === 'dayrate' && signed(g, p.id, e.season) ? Math.round(p.rate * (1 - PACT_OFF)) : p.rate;

const taken = (g: GameState, p: Person, e: Entry) =>
  g.entries.some(
    (x) =>
      x.id !== e.id && x.status === 'entered' && (x.crew.includes(p.id) || x.codriver === p.id) && x.depart <= e.back && x.back >= e.depart,
  );
const LIFE = [
  'a wedding, and it is mine to be at',
  'my kid has a recital',
  'work has an audit that week',
  'I promised somebody a camping trip',
  "it is my mother's birthday, a round one",
  'I am on call',
];
const roll = (g: GameState, p: Person, e: Entry) => hash(`${g.seed}|pact|${p.id}|${e.event}|${e.season}`) >>> 0;
/** Nobody has every weekend free. Which ones are not is settled by their own calendar, so asking twice changes nothing. */
export const free = (g: GameState, p: Person, e: Entry) =>
  !taken(g, p, e) && p.blackout <= e.depart && roll(g, p, e) % 1000 < (p.pay === 'dayrate' ? 940 : 860 + p.flex);

export function seasonOdds(g: GameState, p: Person, season: number): { p: number; why: string } {
  const trips = seasonTrips(g, season),
    days = trips.reduce((s, e) => s + tripWorkdays(g, e), 0),
    paid = p.pay === 'dayrate';
  if (trips.length && trips.every((e) => p.blackout > e.depart)) return { p: 0, why: 'Not free at the moment' };
  const parts: [string, number][] = [
    ['Does not know you well enough', (p.rel - 48) * 0.011],
    [`${nDays(days)} off work over the season`, -days * (0.034 - p.flex * 0.00028) * (paid ? 0.3 : 1)],
    ['They have read what you say in interviews', crewPull(g)],
    ['That is a lot of weekends', -Math.max(0, trips.length - 6) * (paid ? 0.01 : 0.03)],
    ['Not keen on sleeping in a truck', (-0.16 * trips.filter((e) => e.lodging === 'truck').length) / Math.max(1, trips.length)],
  ];
  const worst = parts.reduce((a, b) => (b[1] < a[1] ? b : a));
  return {
    p: clamp((paid ? 0.74 : 0.66) + parts.reduce((s, x) => s + x[1], 0), 0.02, 0.95),
    why: worst[1] < -0.05 ? worst[0] : 'Likes the sound of it',
  };
}
export function pactBlock(g: GameState, p: Person, season: number): string | undefined {
  const was = pactOf(g, p.id, season),
    n = seasonTrips(g, season).length;
  if (was) return was.state === 'asked' ? 'Thinking about it' : was.state === 'yes' ? 'Signed up' : `Said no. ${was.why}`;
  if (n < PACT_MIN) return `Plan at least ${PACT_MIN} rallies first`;
  const other =
    p.role === 'codriver' && g.pacts?.find((x) => x.season === season && x.state !== 'no' && personOf(g, x.id)?.role === 'codriver');
  return other ? `${personOf(g, other.id)!.name} ${other.state === 'yes' ? 'has the seat' : 'is thinking about it'}` : undefined;
}
export function askSeason(g: GameState, id: string, season: number) {
  const p = personOf(g, id) ?? refuse('Nobody by that name.'),
    no = pactBlock(g, p, season);
  if (no) refuse(`${no}.`);
  p.asks.push(g.day);
  (g.pacts ??= []).push({ id, season, state: 'asked', day: g.day + int(g, 2, 5), n: seasonTrips(g, season).length });
}
/** Put a regular in the car or the van for one trip, if they can make it and there is room. */
function seat(g: GameState, p: Person, e: Entry): 'in' | 'busy' | 'full' {
  if (e.codriver === p.id || e.crew.includes(p.id)) return 'in';
  if (!free(g, p, e)) {
    e.invites[p.id] = { state: 'no', day: g.day, why: 'Cannot make this one' };
    return 'busy';
  }
  if (p.role === 'codriver' ? e.codriver : e.crew.length >= 5) return 'full';
  if (p.role === 'codriver') e.codriver = p.id;
  else e.crew.push(p.id);
  e.invites[p.id] = { state: 'yes', day: g.day };
  return 'in';
}
export function processPacts(g: GameState) {
  for (const x of g.pacts ?? []) {
    if (x.state !== 'asked' || x.day > g.day) continue;
    const p = personOf(g, x.id);
    if (!p) {
      x.state = 'no';
      x.why = 'Moved away';
      continue;
    }
    const o = seasonOdds(g, p, x.season),
      trips = seasonTrips(g, x.season);
    if (int(g, 0, 999) >= o.p * 1000) {
      x.state = 'no';
      x.why = o.why;
      mail(g, p.name, `Re: ${x.season}`, `I cannot promise you a whole season. ${o.why}. Ask me about one at a time and we will see.`);
      continue;
    }
    x.state = 'yes';
    x.n = trips.length;
    const out = trips.map((e) => ({ e, s: seat(g, p, e) })),
      busy = out.filter((t) => t.s === 'busy'),
      held = out.filter((t) => t.s === 'full').length,
      n = out.filter((t) => t.s === 'in').length;
    mail(
      g,
      p.name,
      `Re: ${x.season}`,
      `I am in for the season. ${busy.length ? `I can make ${n} of the ${trips.length}. Not ${busy.map((t) => `${eventOf(g, t.e).name}, ${LIFE[roll(g, p, t.e) % LIFE.length]}`).join('; not ')}.` : `All ${n} are on my calendar, in pen.`}${held ? ` You already have somebody for ${held === 1 ? 'one of them' : `${held} of them`}, so I will stay home for that.` : ''} If you add a rally, I will come to that too, if I can.`,
      'good',
    );
  }
}
/** A plan made later. Regulars come along without being asked. */
export function bringRegulars(g: GameState, e: Entry) {
  for (const x of g.pacts ?? []) {
    const p = x.state === 'yes' && x.season === e.season && personOf(g, x.id);
    if (p) seat(g, p, e);
  }
}
export function endPact(g: GameState, id: string, season: number) {
  const x = pactOf(g, id, season),
    p = personOf(g, id);
  if (!x || x.state !== 'yes' || !p) return refuse('They are not signed up.');
  for (const e of seasonTrips(g, season)) {
    if (e.codriver === id) e.codriver = null;
    e.crew = e.crew.filter((i) => i !== id);
    delete e.invites[id];
  }
  g.pacts = g.pacts!.filter((y) => y !== x);
  p.rel = clamp(p.rel - 14);
  mail(g, p.name, 'About the season', 'I had told people. It is fine. I will find something to do with my weekends.', 'bad');
}
/** January: whether the season you described is the one that happened. */
export function settlePacts(g: GameState, y: number) {
  for (const x of g.pacts ?? []) {
    const p = x.state === 'yes' && x.season < y && personOf(g, x.id);
    if (!p) continue;
    const ran = g.reports.filter(
        (r) => r.season === x.season && (p.role === 'codriver' ? r.codriver === p.name : r.crew.includes(p.name)),
      ).length,
      off = g.entries.filter((e) => e.season === x.season && e.status === 'cancelled').length,
      want = Math.max(1, Math.round((x.n - off) * 0.6));
    if (ran >= want) {
      p.rel = clamp(p.rel + 8);
      g.milestones.regular ??= g.day;
      mail(
        g,
        p.name,
        `That was ${x.season}`,
        `${ran} ${ran === 1 ? 'rally' : 'rallies'}. I have put the next one in my calendar, and I do not even know where it is. Ask me properly when you have a plan.`,
        'good',
      );
    } else {
      p.rel = clamp(p.rel - 8);
      mail(
        g,
        p.name,
        `About ${x.season}`,
        `You said ${x.n} rallies and we did ${ran || 'none'}. I turned down other things. Next time, tell me the real number.`,
        'bad',
      );
    }
  }
  if (g.pacts) {
    g.pacts = g.pacts.filter((x) => x.season >= y);
    if (!g.pacts.length) delete g.pacts;
  }
}
