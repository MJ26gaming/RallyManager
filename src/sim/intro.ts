import { ranchRules } from '../data/events';
import type { Screen } from '../ui/store';
import { boss, car } from './core';
import { fmtDay, fmtShort } from './dates';
import { nDays } from './words';
import { leaveDays } from './people';
import { besides, openers } from './opener';
import { deadlines, eventOf, live, nextEntry } from './plan';
import type { GameState } from './types';
import { bestTires, readiness } from './vehicles';

/** The way to a first finish, read from what the player has really done. New careers only. */
export interface Lesson {
  id: string;
  title: string;
  text: string;
  done: boolean;
  to?: Screen;
  label?: string;
  tab?: string;
  plan?: string;
  /** An event to have open on the map. */
  event?: { id: string; season: number };
  wait?: boolean;
}
export const teaching = (g: GameState) => !!g.intro && !g.intro.off;
export const learned = (g: GameState) => g.reports.some((r) => r.result === 'finished');
/** They have been to a rally, and it did not reach the finish. */
export const fell = (g: GameState) => g.reports.length > 0 && !learned(g);
/** Good enough to put on a trailer. */
const FIT = 55;
function carLesson(g: GameState): Lesson {
  const c = car(g),
    e = nextEntry(g),
    again = fell(g),
    base = { id: 'car', to: 'garage' as const, tab: c ? 'car' : 'market', label: c ? 'Open the garage' : 'See cars for sale' };
  if (e?.rental) return { ...base, title: 'Rent a car', text: '', done: true };
  if (!c)
    return {
      ...base,
      title: again ? 'Get another car' : 'Get a car',
      done: false,
      text: again
        ? "You need something to drive. Another cheap, common, logbooked car will do, or rent one from a rally's trip page."
        : 'Buy something slow, common and already logbooked. It will be cheap to fix, somebody at every rally will have parts for it, and you will learn more in it. Keep at least a third of your savings for tires, entries and repairs.',
    };
  if (c.totalled)
    return {
      ...base,
      title: 'Replace the shell',
      done: false,
      text: 'This one is finished, but the engine, gearbox and everything bolted to it can move into a new shell. The garage shows what that costs. Selling what is left and buying another car can be cheaper.',
    };
  if (c.project?.length)
    return {
      ...base,
      title: 'Finish the car',
      done: false,
      text: "Yours is not a rally car yet. Start the next step of the build, or rent a car from a rally's trip page while you work on it.",
    };
  if (!again) return { ...base, title: 'Get a car', text: '', done: true };
  const r = readiness(c),
    why = g.reports[g.reports.length - 1].why;
  return {
    ...base,
    title: 'Fix what broke',
    done: !c.hold && r >= FIT,
    text: `${why ? `${why}. ` : ''}It happens to about one car in four, and everybody in the service park has a story like it. ${c.hold ? 'The logbook is on hold, so the chassis has to be repaired and inspected first.' : `The car is ${r}% ready. Start with the shortest bar, and do not chase the rest to perfect.`}`,
  };
}
const usd = (n: number) => `$${n.toLocaleString('en-US')}`;
/** A rally more than this much sooner is worth mentioning to somebody who is waiting for one. */
const SOONER = 50;
export function lessons(g: GameState): Lesson[] {
  const e = nextEntry(g) ?? g.entries.find(live),
    ev = e && eventOf(g, e),
    again = fell(g),
    open = e && ev ? deadlines(ev, e.start).open : 0,
    in_ = !!e && e.status !== 'planned',
    ride = carLesson(g);
  const leave = !!e && in_ && (boss(g) || leaveDays(g, e) <= 0 || e.pto === 'approved' || e.pto === 'asked');
  // Name one, so nobody has to guess what a good first rally looks like, or wait until July to find out.
  const waiting = !!e && !in_ && g.day < open,
    [best, other] = !e || waiting ? openers(g) : [],
    early = waiting && best && e!.start - best.start >= SOONER ? best : undefined;
  const snow = !!ev && ev.surface.snow > 0.5,
    tires = bestTires(g, snow ? 'winter' : 'gravel', 8).filter((t) => t.tread > 30).length;
  return [
    ride,
    {
      id: 'plan',
      title: again ? 'Pick another rally' : 'Pick a rally',
      done: !!e,
      to: 'map',
      label: best && !e ? `Look at ${best.name}` : 'Open the event map',
      event: best && !e ? { id: best.id, season: best.season } : undefined,
      text: again
        ? 'Choose one that leaves you time to fix the car and save up again. Shorter is better. What you learned last time still counts, and so do your license and your helmet.'
        : best
          ? `${best.name} on ${fmtDay(best.start)} is the one that suits you best: on gravel, ${best.miles.toLocaleString('en-US')} miles there and back, ${best.pto ? nDays(best.pto) : 'no days'} off work, about ${usd(Math.round(best.total / 50) * 50)} altogether.${other ? ` ${besides(best, other)}` : ''} Adding one to your plan is free.`
          : 'Look for one close to home, on gravel, two or three months away. A one-day regional is plenty. Sort the list by total cost if you are not sure. Adding it to your plan is free.',
    },
    {
      id: 'enter',
      title: 'Enter it and ask for time off',
      done: leave,
      to: 'calendar',
      label: 'Open the trip',
      plan: e?.id,
      wait: !!e && !in_ && g.day < open,
      text:
        e && !in_ && g.day < open
          ? `Entries for ${ev!.name} open on ${fmtDay(open)}. Until then you can work on the car. The buttons at the top move time forward.${early ? ` If that sounds like a long wait, ${early.name} on ${fmtShort(early.start)} also fits, and a plan can hold both.` : ''}`
          : in_
            ? 'You are entered. Now ask your manager for the days off, before somebody else asks for the same week.'
            : 'The fee goes up in the last few weeks and entries close soon after, so pay early if you can.',
    },
    {
      id: 'people',
      title: 'Find a co-driver',
      done: in_ && (!!e?.codriver || ranchRules(ev!)),
      to: 'team',
      label: 'Open the team page',
      plan: e?.id,
      text: again
        ? 'Somebody you have already sat with reads better notes than a stranger. Ask them first.'
        : 'Somebody has to read the notes. Ask the people you know best first, and give them time to answer. One or two crew members help a lot too, because otherwise you are the crew.',
    },
    {
      id: 'kit',
      title: 'Get the car ready',
      done: !!e?.rental || (ride.done && !!e && tires >= 6),
      to: 'garage',
      tab: 'tires',
      label: 'Look at tires',
      text: `Bring at least six good ${snow ? 'winter' : 'gravel'} tires. You have ${tires}. Then have the car inspected, and buy a spare or two for whatever looks most worn. Spares are sold under Tow rig and spares.`,
    },
    {
      id: 'go',
      title: again ? 'Bring this one home' : 'Go, and bring it home',
      done: false,
      to: g.rally ? 'rally' : 'calendar',
      label: g.rally ? 'Back to the rally' : 'Open the trip',
      plan: e?.id,
      wait: !g.rally,
      text: again
        ? 'Drive one setting slower than last time. Conservative gets most well-prepared cars to the finish, and a slow finish is still a finish.'
        : 'Press Advance at the top and the game stops whenever something needs you, up to the day you leave. At the rally, drive at a pace you can keep up. The goal is a finish.',
    },
  ];
}
export function dismiss(g: GameState, id: string) {
  if (g.intro && !g.intro.seen.includes(id)) g.intro.seen.push(id);
}
export function setTips(g: GameState, on: boolean) {
  if (on) g.intro = { seen: [] };
  else g.intro = { seen: g.intro?.seen ?? [], off: true };
}
