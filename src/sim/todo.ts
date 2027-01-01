import { COMP, COMPS } from '../data/cars';
import type { Screen } from '../ui/store';
import { car } from './core';
import { fmtShort } from './dates';
import { dated, WORN, WORNS } from './gear';
import { lapsed, LABELS, onList } from './labels';
import { leaveDays } from './people';
import { deadlines, eventOf, nextEntry } from './plan';
import { faultsOf } from './tech';
import type { GameState } from './types';
import { bestTires } from './vehicles';
import { rims } from './wheels';

export interface Todo { text: string; to: Screen; plan?: string; urgent?: boolean }
/** Things the player has left undone. Shared by the dashboard, the top bar and the nav badge. */
export function outstanding(g: GameState): Todo[] {
  const out: Todo[] = [], c = car(g);
  if (!c) out.push({ text: 'Buy a rally car', to: 'garage' });
  else if (c.totalled) out.push({ text: 'The shell is written off. Replace it or sell it', to: 'garage', urgent: true });
  else if (c.project?.length) { if (!g.tasks.some((t) => t.kind === 'build' && t.car === c.id)) out.push({ text: 'Start the next step of your build', to: 'garage' }); }
  else if (c.hold) out.push({ text: 'Repair the chassis so the logbook can be signed', to: 'garage', urgent: true });
  for (const e of g.entries.filter((x) => x.status === 'planned' || x.status === 'entered')) {
    const ev = eventOf(g, e), dl = deadlines(ev, e.start), left = e.depart - g.day;
    if (e.status === 'planned' && g.day >= dl.open) out.push({ text: `Enter ${ev.name} by ${fmtShort(g.day < dl.late ? dl.late - 1 : dl.close)}`, to: 'calendar', plan: e.id, urgent: dl.close - g.day < 7 });
    if (e.status === 'entered' && left < 75) {
      if (leaveDays(g, e) > 0 && (e.pto === 'none' || e.pto === 'denied')) out.push({ text: `${e.pto === 'denied' ? 'Time off was denied' : 'Request time off'} for ${ev.name}`, to: 'calendar', plan: e.id, urgent: left < 21 });
      if (!e.codriver) out.push({ text: `Find a co-driver for ${ev.name}`, to: 'team', plan: e.id, urgent: left < 14 });
    }
  }
  const near = nextEntry(g), next = near?.status === 'entered' ? near : undefined, own = next && !next.rental ? car(g, next.car) ?? c : undefined;
  if (next && g.gear) for (const w of WORNS) if (dated(g, w, next.start)) out.push({ text: `Replace your ${WORN[w].name.toLowerCase()} before ${eventOf(g, next).name}`, to: 'garage' });
  if (next && own && !own.totalled && !own.project?.length) {
    for (const l of LABELS) if (!onList(g, own, l) && (lapsed(own, l, next.start) || faultsOf(own).some((f) => f.id === l && f.known))) out.push({ text: l === 'belts' ? `New harnesses before ${eventOf(g, next).name}` : `Service the fire bottles before ${eventOf(g, next).name}`, to: 'garage' });
    const kind = eventOf(g, next).surface.snow > 0.5 ? 'winter' : 'gravel', n = bestTires(g, kind, 8).filter((t) => t.tread > 30).length;
    if (n < 6) out.push({ text: `Only ${n} good ${kind} tires for ${eventOf(g, next).name}`, to: 'garage', urgent: n < 4 });
    if (rims(g).ok < 6) out.push({ text: `Only ${rims(g).ok} straight wheels for ${eventOf(g, next).name}`, to: 'garage', urgent: rims(g).ok < 4 });
    const weak = COMPS.filter((k) => own.comps[k].known < 40);
    if (weak.length) out.push({ text: `Look at the ${weak.map((k) => COMP[k].name.toLowerCase()).join(', ')}`, to: 'garage' });
  }
  return out.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}
