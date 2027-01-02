import { needsPassport, canCross } from './travel';
import { car } from './core';
import { eventsIn } from './editions';
import { fmtShort, yearOf } from './dates';
import { calledOff, deadlines, draft, entryFee, estimate, live } from './plan';
import { afterTrip } from './forecast';
import type { Entry, GameState } from './types';

/* Which rally should be somebody's first. Soon, close, on gravel, and payable with enough left to fix the car. */

export interface Opener {
  id: string;
  name: string;
  season: number;
  start: number;
  end: number;
  total: number;
  pto: number;
  miles: number;
  rough: number;
}
/** Days to buy a car, sort it out and get an answer about time off. */
const LEAD = { none: 40, have: 25 };
const FAR = 1900;
/** What to keep for a car, if there is not one yet. */
function purse(g: GameState): number {
  if (car(g)) return 800;
  const cheap = Math.min(...g.market.filter((l) => !l.car.project?.length && !l.car.totalled).map((l) => l.price + l.haul));
  return Number.isFinite(cheap) ? cheap + 1500 : 8000;
}
/** Good first rallies, best first. Waiting costs as much as driving: a month is worth about 600 miles of towing. */
export function openers(g: GameState, n = 2): Opener[] {
  const lead = car(g) ? LEAD.have : LEAD.none,
    keep = purse(g),
    y = yearOf(g.day),
    out: { o: Opener; score: number }[] = [];
  const clash = (e: Entry) => g.entries.some((x) => live(x) && x.depart <= e.back && x.back >= e.depart);
  for (const season of [y, y + 1])
    for (const ev of eventsIn(g, season)) {
      if (ev.surface.snow > 0.3 || calledOff(g, ev.id, season)) continue;
      if (g.entries.some((x) => live(x) && x.event === ev.id && x.season === season)) continue;
      const e = draft(g, ev.id, season);
      if (e.depart < g.day + lead || e.start > g.day + 330 || g.day > deadlines(ev, e.start).close || clash(e)) continue;
      if (needsPassport(g, ev) && !canCross(g, e.depart) && e.depart < g.day + 90) continue;
      const x = estimate(g, e);
      if (x.roundTrip > FAR) continue;
      const a = afterTrip(g, e);
      if (a.reach !== 'ok' || a.low.cash < keep) continue;
      out.push({
        o: {
          id: ev.id,
          name: ev.name,
          season,
          start: e.start,
          end: e.end,
          total: x.total,
          pto: x.ptoDays,
          miles: x.roundTrip,
          rough: ev.rough,
        },
        score: e.start - g.day + x.roundTrip / 20 + x.total / 60 + ev.rough * 2,
      });
    }
  return out
    .sort((a, b) => a.score - b.score)
    .slice(0, n)
    .map((x) => x.o);
}
/** The second choice next to the first, saying what is better and worse about it. Dates and figures have to agree with both. */
export function besides(best: Opener, other: Opener): string {
  const on = `${other.name} on ${fmtShort(other.start)}`,
    far = other.miles - best.miles,
    dear = Math.round((other.total - best.total) / 50) * 50;
  if (other.start < best.start) {
    const but = [
      far >= 50 && `it is ${far.toLocaleString('en-US')} miles more driving`,
      dear >= 50 && `${far >= 50 ? '' : 'it '}costs about $${dear.toLocaleString('en-US')} more`,
      !(far >= 50 || dear >= 50) && (other.rough > best.rough ? 'it is harder on the car' : 'it suits you a little less'),
    ].filter(Boolean);
    return `${on} comes sooner, but ${but.join(' and ')}.`;
  }
  const and = [far <= -50 && 'closer', dear <= -50 && 'cheaper'].filter(Boolean);
  return `${on} would do as well${and.length ? `, and is ${and.join(' and ')}` : ''}.`;
}
/** Everything that leaves the account when the entry is sent, one line each. */
export function dueNow(g: GameState, e: Entry): { key: string; label: string; note: string; amt: number }[] {
  const ev = eventsIn(g, e.season).find((x) => x.id === e.event)!,
    once = estimate(g, e).lines.filter((l) => l.key === 'setup' && l.once);
  return [
    { key: 'fee', label: 'Entry fee', note: 'This rally only', amt: entryFee(g, ev, e.level, e.start) },
    ...once.map((l) => ({ key: l.label, label: l.label, note: l.detail, amt: l.amt })),
  ];
}
