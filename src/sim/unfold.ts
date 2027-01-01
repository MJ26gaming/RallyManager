import type { Screen } from '../ui/store';
import { boss, laid } from './core';
import { live } from './plan';
import type { GameState } from './types';

/* A first season shows a car, a rally, a job and the people who help. The rest turns up when it starts to matter.
   Careers from before this, and anybody who asks for it, see everything. */

export type Part =
  | 'standings'
  | 'help'
  | 'sponsors'
  | 'upgrades'
  | 'media'
  | 'books'
  | 'whale'
  | 'season'
  | 'protest'
  | 'contingency'
  | 'build'
  | 'jobs'
  | 'works'
  | 'bank';
interface Entry {
  id: Part;
  /** How it is named while it is still to come. */
  name: string;
  title: string;
  why: string;
  to: Screen;
  tab?: string;
  /** Has the player done enough for this to mean anything? */
  when: (g: GameState) => boolean;
  /** It is already happening to them, so it cannot wait its turn. */
  now?: (g: GameState) => boolean;
  /** Announces itself some other way. */
  quiet?: boolean;
}
const ran = (g: GameState) => g.reports.filter((r) => r.result !== 'dns').length;
const fin = (g: GameState) => g.reports.filter((r) => r.result === 'finished').length;
const later = (g: GameState) => fin(g) >= 2 || (g.seasons.length > 0 && ran(g) > 0);

/** In the order they arrive. */
export const PARTS: Entry[] = [
  {
    id: 'standings',
    name: 'standings',
    title: 'Championship standings',
    why: 'You have been to a rally, so you are in a championship, whether you meant to be or not.',
    to: 'standings',
    when: (g) => ran(g) > 0,
  },
  {
    id: 'help',
    name: 'hired help',
    title: 'Hired help at service',
    why: 'Now you know what a service feels like with too few hands. You can pay for more of them from the page of any trip.',
    to: 'calendar',
    when: (g) => ran(g) > 0,
    now: (g) => g.entries.some((e) => live(e) && (!!e.care || !!e.shared)),
  },
  {
    id: 'sponsors',
    name: 'sponsors',
    title: 'Local businesses',
    why: 'You finished one. That is something to show a tire shop. Most will still say no.',
    to: 'career',
    tab: 'work',
    when: (g) => fin(g) > 0,
    now: (g) => g.sponsors.some((s) => s.deal),
  },
  {
    id: 'upgrades',
    name: 'upgrades',
    title: 'Upgrades',
    why: 'You know the car now, and what you would change about it. Fixing it still comes first.',
    to: 'garage',
    tab: 'own',
    when: (g) => ran(g) > 0 && g.cars.length > 0,
  },
  {
    id: 'books',
    name: 'the full accounts',
    title: 'The full accounts',
    why: 'There is enough in the ledger to add up. You may prefer not to look.',
    to: 'finances',
    when: (g) => ran(g) > 0,
  },
  {
    id: 'whale',
    name: 'the MudWhale',
    title: 'MudWhale Super Champio',
    why: 'A championship with no classes, no sanctioning body and no rules. Tell them what your car is worth and you are in it. The less it is worth, the better you do.',
    to: 'standings',
    tab: 'whale',
    when: (g) => ran(g) > 0,
  },
  { id: 'media', name: 'photographers', title: '', why: '', to: 'calendar', quiet: true, when: (g) => ran(g) > 0 },
  {
    id: 'season',
    name: 'season-long deals',
    title: 'Deals for the whole season',
    why: 'You are clearly going to keep doing this. People and prep shops can sign up for all of it at once.',
    to: 'team',
    when: (g) => ran(g) > 1,
    now: (g) => !!g.care || !!g.pacts?.length,
  },
  {
    id: 'contingency',
    name: 'tire contingency',
    title: 'Tire contingency',
    why: 'Tire makers pay people who finish well on their tires. Each has its own small print.',
    to: 'garage',
    tab: 'tires',
    when: (g) => fin(g) > 1,
    now: (g) => g.entries.some((e) => live(e) && e.level === 'national'),
  },
  { id: 'protest', name: 'protests', title: '', why: '', to: 'rally', quiet: true, when: (g) => ran(g) > 0 },
  {
    id: 'build',
    name: 'cars to build',
    title: 'Cars to build',
    why: 'Street cars, unfinished projects and wrecks are listed under the finished cars. It takes a winter, and then another one.',
    to: 'garage',
    tab: 'market',
    when: later,
    now: (g) => g.cars.some((c) => !!c.project?.length),
  },
  {
    id: 'jobs',
    name: 'other jobs',
    title: 'Other jobs',
    why: 'Every rally you enter goes through your job first. A different one could pay more, or care less where you are on a Friday.',
    to: 'career',
    tab: 'work',
    when: later,
    now: (g) => laid(g) || boss(g) || !!g.rumor || g.standing < 45,
  },
  {
    id: 'bank',
    name: 'loans',
    title: "Other people's money",
    why: 'The bank will lend you some, and a friend may buy a share of the car. Both remember.',
    to: 'finances',
    when: later,
    now: (g) => g.cash < 1500 || !!g.loan || g.cars.some((c) => c.totalled || !!c.coOwner),
  },
  {
    id: 'works',
    name: 'cars that are not advertised',
    title: 'Cars that are not advertised',
    why: 'Somebody mentioned a car you will never see in the listings, and then a price you will not repeat at home.',
    to: 'garage',
    tab: 'market',
    when: (g) => fin(g) >= 4,
  },
];
export const partOf = (id: Part) => PARTS.find((p) => p.id === id)!;
export const isOpen = (g: GameState, id: Part) => !g.gradual || g.gradual.open.includes(id);
export const closed = (g: GameState) => PARTS.filter((p) => !isOpen(g, p.id));
/** No rally behind them yet, and everything is new. */
export const green = (g: GameState) => !!g.gradual && !ran(g);

/** Days between arrivals, and how many come together. */
const APART = 10,
  AT_ONCE = 2;
/** Open whatever has started to matter. Nothing ever closes again. */
export function unfold(g: GameState, silent = false) {
  const u = g.gradual;
  if (!u || g.rally) return;
  const add = (p: Entry) => {
    u.open.push(p.id);
    if (!silent && !p.quiet) u.fresh.push(p.id);
  };
  for (const p of closed(g)) if (p.now?.(g) || (p.quiet && p.when(g))) add(p);
  if (g.day - u.day >= APART) {
    const due = closed(g)
      .filter((p) => p.when(g))
      .slice(0, AT_ONCE);
    due.forEach(add);
    if (due.length) u.day = g.day;
  }
  if (u.open.length === PARTS.length && !u.fresh.length) delete g.gradual;
}
export function showAll(g: GameState) {
  delete g.gradual;
}
export function noticed(g: GameState, id?: Part) {
  if (g.gradual) g.gradual.fresh = id ? g.gradual.fresh.filter((x) => x !== id) : [];
}
