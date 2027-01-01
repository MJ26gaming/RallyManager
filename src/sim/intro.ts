import type { Screen } from '../ui/store';
import { boss, car } from './core';
import { fmtDay } from './dates';
import { leaveDays } from './people';
import { deadlines, eventOf, live, nextEntry } from './plan';
import type { GameState } from './types';
import { bestTires } from './vehicles';

/** The way to a first rally, read from what the player has really done. New careers only, until the first finish. */
export interface Lesson { id: string; title: string; text: string; done: boolean; to?: Screen; label?: string; tab?: string; plan?: string; wait?: boolean }
export const teaching = (g: GameState) => !!g.intro && !g.intro.off;
export const learned = (g: GameState) => g.reports.some((r) => r.result === 'finished');
export function lessons(g: GameState): Lesson[] {
  const e = nextEntry(g) ?? g.entries.find(live), ev = e && eventOf(g, e), c = car(g), open = e && ev ? deadlines(ev, e.start).open : 0, in_ = !!e && e.status !== 'planned';
  const ride = !!e?.rental || (!!c && !c.totalled && !c.project?.length), leave = !!e && in_ && (boss(g) || leaveDays(g, e) <= 0 || e.pto === 'approved' || e.pto === 'asked');
  const snow = !!ev && ev.surface.snow > 0.5, tires = bestTires(g, snow ? 'winter' : 'gravel', 8).filter((t) => t.tread > 30).length, been = g.reports.length > 0;
  return [
    { id: 'car', title: c?.project?.length ? 'Finish the car' : 'Get a car', done: ride, to: 'garage', tab: c ? 'car' : 'market', label: c ? 'Open the garage' : 'See cars for sale',
      text: c?.project?.length ? 'Yours is not a rally car yet. Start the next step of the build, or rent a car from a rally\'s trip page while you work on it.' : 'Buy something slow, common and already logbooked. It will be cheap to fix, somebody at every rally will have parts for it, and you will learn more in it. Keep at least a third of your savings for tires, entries and repairs.' },
    { id: 'plan', title: 'Pick a rally', done: !!e || been, to: 'map', label: 'Open the event map',
      text: 'Look for one close to home, on gravel, two or three months away. A one-day regional is plenty. Sort the list by total cost if you are not sure. Adding it to your plan is free.' },
    { id: 'enter', title: 'Enter it and ask for time off', done: leave || been, to: 'calendar', label: 'Open the trip', plan: e?.id, wait: !!e && !in_ && g.day < open,
      text: e && !in_ && g.day < open ? `Entries for ${ev!.name} open on ${fmtDay(open)}. Until then you can work on the car. The buttons at the top move time forward.` : in_ ? 'You are entered. Now ask your manager for the days off, before somebody else asks for the same week.' : 'The fee goes up in the last few weeks and entries close soon after, so pay early if you can.' },
    { id: 'people', title: 'Find a co-driver', done: (!!e?.codriver && in_) || been, to: 'team', label: 'Open the team page', plan: e?.id,
      text: 'Somebody has to read the notes. Ask the people you know best first, and give them time to answer. One or two crew members help a lot too, because otherwise you are the crew.' },
    { id: 'kit', title: 'Get the car ready', done: been || !!e?.rental || (ride && !!e && tires >= 6), to: 'garage', tab: 'tires', label: 'Look at tires',
      text: `Bring at least six good ${snow ? 'winter' : 'gravel'} tires. You have ${tires}. Then have the car inspected, and buy a spare or two for whatever looks most worn. Spares are sold under Tow rig and spares.` },
    { id: 'go', title: 'Go, and bring it home', done: false, to: g.rally ? 'rally' : 'calendar', label: g.rally ? 'Back to the rally' : 'Open the trip', plan: e?.id, wait: !g.rally,
      text: been ? 'That one did not reach the finish, which happens to about one car in four. Fix what broke and pick another.' : 'Press Advance at the top and the game stops whenever something needs you, up to the day you leave. At the rally, drive at a pace you can keep up. The goal is a finish.' },
  ];
}
export function dismiss(g: GameState, id: string) { if (g.intro && !g.intro.seen.includes(id)) g.intro.seen.push(id); }
export function setTips(g: GameState, on: boolean) { if (on) g.intro = { seen: [] }; else g.intro = { seen: g.intro?.seen ?? [], off: true }; }
