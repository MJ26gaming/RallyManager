import { ranchRules } from '../data/events';
import { COMP, COMPS } from '../data/cars';
import type { Screen } from '../ui/store';
import { car } from './core';
import { fmtDay, fmtShort } from './dates';
import { covers, tripOn } from './linked';
import { dated, WORN, WORNS } from './gear';
import { lapsed, LABELS, onList } from './labels';
import { deadlines, eventOf, nextEntry } from './plan';
import { leaveDays, personOf } from './people';
import { faultsOf } from './tech';
import type { Entry, GameState } from './types';
import { bestTires, model, readiness } from './vehicles';
import { rims } from './wheels';
import { grounded } from './heart';
import { needsWinter, winterTires } from './outlook';

/** `about` names the trip and the part of it, so a screen that already lists that part can leave it out. */
export interface Todo {
  text: string;
  to: Screen;
  plan?: string;
  tab?: string;
  urgent?: boolean;
  about?: string;
}
const count4 = (n: number) => ['no', 'one', 'two', 'three'][n] ?? String(n);
/** Things the player has left undone. Shared by the dashboard, the top bar and the nav badge. */
export function outstanding(g: GameState): Todo[] {
  const out: Todo[] = [],
    c = car(g);
  if (!c) out.push({ text: 'Buy a rally car', to: 'garage', tab: 'market', about: 'car' });
  else if (c.totalled)
    out.push({ text: 'The shell is written off. Replace it or sell it', to: 'garage', urgent: true, about: `car:${c.id}` });
  else if (c.project?.length) {
    if (!g.tasks.some((t) => t.kind === 'build' && t.car === c.id))
      out.push({ text: 'Start the next step of your build', to: 'garage', about: `car:${c.id}` });
  } else if (c.hold)
    out.push({ text: 'Repair the chassis so the logbook can be signed', to: 'garage', urgent: true, about: `car:${c.id}` });
  for (const e of g.entries.filter((x) => x.status === 'planned' || x.status === 'entered')) {
    const ev = eventOf(g, e),
      dl = deadlines(ev, e.start),
      left = e.depart - g.day;
    if (e.status === 'planned' && g.day >= dl.open)
      out.push({
        text: `Enter ${ev.name} by ${fmtShort(g.day < dl.late ? dl.late - 1 : dl.close)}`,
        to: 'calendar',
        plan: e.id,
        urgent: dl.close - g.day < 7,
        about: `${e.id}:entry`,
      });
    if (e.status === 'entered' && left < 75) {
      if (leaveDays(g, e) > 0 && (e.pto === 'none' || e.pto === 'denied'))
        out.push({
          text: `${e.pto === 'denied' ? 'Time off was denied' : 'Request time off'} for ${ev.name}`,
          to: 'calendar',
          plan: e.id,
          urgent: left < 21,
          about: `${e.id}:leave`,
        });
      if (!e.codriver && !ranchRules(ev))
        out.push({ text: `Find a co-driver for ${ev.name}`, to: 'team', plan: e.id, urgent: left < 14, about: `${e.id}:codriver` });
    }
  }
  const near = nextEntry(g),
    next = near?.status === 'entered' ? near : undefined,
    own = next && !next.rental ? (car(g, next.car) ?? c) : undefined;
  if (next && g.gear)
    for (const w of WORNS)
      if (dated(g, w, next.start))
        out.push({ text: `Replace your ${WORN[w].name.toLowerCase()} before ${eventOf(g, next).name}`, to: 'garage' });
  if (next && own && !own.totalled && !own.project?.length) {
    for (const l of LABELS)
      if (!onList(g, own, l) && (lapsed(own, l, next.start) || faultsOf(own).some((f) => f.id === l && f.known)))
        out.push({
          text:
            l === 'belts' ? `New harnesses before ${eventOf(g, next).name}` : `Service the fire bottles before ${eventOf(g, next).name}`,
          to: 'garage',
        });
    const kind = eventOf(g, next).surface.snow > 0.5 ? 'winter' : 'gravel',
      n = bestTires(g, kind, 8).filter((t) => t.tread > 30).length;
    if (n < 6)
      out.push({
        text: `Only ${n} good ${kind} tires for ${eventOf(g, next).name}`,
        to: 'garage',
        tab: 'tires',
        urgent: n < 4,
        about: `${next.id}:tires`,
      });
    if (needsWinter(g, next))
      out.push({
        text: `Snow is possible at ${eventOf(g, next).name}, and you have ${count4(winterTires(g))} winter tires`,
        to: 'garage',
        tab: 'tires',
        urgent: true,
      });
    if (rims(g).ok < 6)
      out.push({
        text: `Only ${rims(g).ok} straight wheels for ${eventOf(g, next).name}`,
        to: 'garage',
        tab: 'tires',
        urgent: rims(g).ok < 4,
      });
    const weak = COMPS.filter((k) => own.comps[k].known < 40);
    if (weak.length) out.push({ text: `Look at the ${weak.map((k) => COMP[k].name.toLowerCase()).join(', ')}`, to: 'garage' });
  }
  if (next && grounded(g, next.depart))
    out.push({
      text: `Your doctor has not cleared you in time for ${eventOf(g, next).name}. Withdraw, or lose the fee`,
      to: 'calendar',
      plan: next.id,
      urgent: true,
    });
  for (const d of covers(g)) {
    const e = tripOn(g, d);
    if (e && e.status !== 'active')
      out.push({
        text: `You promised to work ${fmtDay(d)}, during ${eventOf(g, e).name}`,
        to: 'calendar',
        plan: e.id,
        urgent: d - g.day < 14,
      });
  }
  return out.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}

/** One thing a trip needs. Waiting means it is not up to the player right now, or is theirs to skip. */
export interface Check {
  key: 'entry' | 'leave' | 'codriver' | 'crew' | 'car' | 'tires';
  state: 'ok' | 'todo' | 'wait';
  text: string;
  to: Screen;
  tab?: string;
  action: string;
}
export function checklist(g: GameState, e: Entry): Check[] {
  const ev = eventOf(g, e),
    dl = deadlines(ev, e.start),
    planned = e.status === 'planned',
    own = e.rental ? undefined : (car(g, e.car) ?? car(g)),
    out: Check[] = [];
  out.push({
    key: 'entry',
    to: 'calendar',
    action: 'Enter',
    ...(e.wait
      ? { state: 'wait', text: `Number ${e.wait.place} on the waiting list`, action: 'Open trip' }
      : !planned
        ? { state: 'ok', text: 'entered' }
        : g.day < dl.open
          ? { state: 'wait', text: `Entries open ${fmtShort(dl.open)}`, action: 'Open trip' }
          : { state: 'todo', text: `Not entered. Entries close ${fmtShort(dl.close)}` }),
  });
  out.push({
    key: 'leave',
    to: 'calendar',
    action: 'Ask',
    ...(leaveDays(g, e) <= 0
      ? { state: 'ok', text: 'no time off needed' }
      : e.pto === 'approved'
        ? { state: 'ok', text: 'time off approved' }
        : e.pto === 'unpaid'
          ? { state: 'ok', text: 'unpaid days off' }
          : e.pto === 'asked'
            ? { state: 'wait', text: 'Your manager has not answered about time off', action: 'Open trip' }
            : { state: 'todo', text: e.pto === 'denied' ? 'Time off was denied' : 'Time off not requested' }),
  });
  const co = personOf(g, e.codriver),
    asked = Object.entries(e.invites).some(([id, i]) => i.state === 'asked' && personOf(g, id)?.role === 'codriver');
  out.push({
    key: 'codriver',
    to: 'team',
    action: 'Ask people',
    ...(co
      ? { state: 'ok', text: `${co.name} on notes` }
      : asked
        ? { state: 'wait', text: 'A co-driver is thinking about it', action: 'Open team' }
        : ranchRules(eventOf(g, e))
          ? { state: 'wait', text: 'No co-driver. You can drive alone here' }
          : { state: 'todo', text: 'No co-driver' }),
  });
  out.push({
    key: 'crew',
    to: 'team',
    action: 'Ask people',
    ...(e.crew.length ? { state: 'ok', text: `${e.crew.length} crew` } : { state: 'wait', text: 'No service crew. You can do without' }),
  });
  const r = own ? readiness(own) : 0,
    name = own && g.cars.length > 1 ? `The ${model(own).short}` : 'The car';
  out.push({
    key: 'car',
    to: 'garage',
    action: 'Garage',
    ...(e.rental
      ? { state: 'ok', text: 'car rented' }
      : !own
        ? { state: 'todo', text: 'No car', tab: 'market', action: 'See cars' }
        : r >= 60
          ? { state: 'ok', text: `${name.charAt(0).toLowerCase()}${name.slice(1)} ${r}% ready` }
          : {
              state: 'todo',
              text: r
                ? `${name} is only ${r}% ready`
                : own.totalled
                  ? `${name} is written off`
                  : own.project?.length
                    ? `${name} is still being built`
                    : `${name} needs its chassis repaired before the logbook can be signed`,
            }),
  });
  if (!e.rental) {
    const k = ev.surface.snow > 0.5 ? 'winter' : 'gravel',
      n = bestTires(g, k, 12).filter((t) => t.tread > 30).length;
    out.push({
      key: 'tires',
      to: 'garage',
      tab: 'tires',
      action: 'Tires',
      state: n >= 6 ? 'ok' : 'todo',
      text: n >= 6 ? `${n} good ${k} tires` : `${n ? `Only ${n}` : 'No'} good ${k} tires. Six will do`,
    });
  }
  return out;
}
