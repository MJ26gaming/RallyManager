import { COMPS } from '../../data/cars';
import { canPay, post, refuse } from '../core';
import { relabel } from '../labels';
import { legAt } from '../night';
import { personOf } from '../people';
import { eventOf } from '../plan';
import { chance, clamp, hash, range } from '../rng';
import { faultsOf, siteCost, weekendClass } from '../tech';
import type { GameState, Stage } from '../types';
import { model } from '../vehicles';
import { entryOf, rcar, say } from './base';
import { defaultKind, presetTires } from './fitting';
import { settleStage } from './stage';
import { workers } from './service';

/* Coming back the next day. */

/** Minutes late allowed on each leg before you are out. */
export const MAX_LATE = 30;
/** Which day of the rally a stage belongs to. */
export function legOf(g: GameState, st: Stage) {
  const e = entryOf(g);
  return legAt(eventOf(g, e), e.level, st.loop);
}
/** Chance that a crew who stopped has the car running again by morning. */
export const MEND = 0.48;
/** When a new day starts, some of the cars that stopped yesterday are back, with the same penalties you would get. */
export function comeback(g: GameState, from: number) {
  const r = g.rally!;
  if (!from || legOf(g, r.stages[from]) === legOf(g, r.stages[from - 1])) return;
  const h = { rng: hash(`${g.seed}|mend|${r.entry}|${from}`) },
    names: string[] = [];
  for (const x of r.field) {
    if (!x.out || x.back || x.outAt === undefined) continue;
    const first = x.outAt;
    delete x.outAt;
    if (!chance(h, MEND)) continue;
    for (let i = first; i < from; i++) {
      const best = Math.min(...r.field.filter((y) => y.cls === x.cls && y.times[i] != null).map((y) => y.times[i]!));
      if (!Number.isFinite(best) && r.results[i]?.note === 'cancelled') continue;
      x.total += (Number.isFinite(best) ? best : r.stages[i].base * 1.5) + (i === first ? 600 : 420);
    }
    x.out = false;
    x.back = true;
    names.push(x.name);
  }
  if (names.length)
    say(
      r,
      'Overnight',
      `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length > 1 ? 'are' : 'is'} back after stopping yesterday, a long way down. Their generator ran until four.`,
    );
}
/** People who would do most of a night's work for you. */
const helpers = (g: GameState) => workers(g).filter((w) => !['you', 'co', 'pit', 'shared'].includes(w.id)).length;
/** After retiring on an early leg, you can fix the car overnight and start the next one with a penalty. */
export function rejoinOffer(g: GameState) {
  const r = g.rally!,
    c = rcar(g);
  if (r.phase !== 'finish' || !r.out || r.rejoined || !r.results.length || !['crashed', 'broke', 'retired'].includes(r.out.result))
    return null;
  const last = r.stages[r.results.length - 1],
    leg = legOf(g, last),
    from = r.stages.findIndex((s) => legOf(g, s) > leg);
  if (from < 0 || c.totalled || c.hold) return null;
  const chose = r.out.result === 'retired' && r.results.length < from,
    first = chose ? r.results.length : r.results.length - 1;
  const broken = COMPS.filter((k) => k === r.broke || r.limp[k] || c.comps[k].cond < 30),
    belts = faultsOf(c).some((f) => f.id === 'belts' && f.known),
    cost = Math.round(broken.reduce((s, k) => s + model(c).parts[k] * 0.35, 40 + (belts ? siteCost('belts') : 0)) / 10) * 10;
  const hands = Math.max(...workers(g).map((w) => w.skill)),
    odds = clamp(0.97 - broken.length * 0.13 + (hands - 50) / 180, 0.2, 0.97);
  return { first, from, missed: from - first, minutes: 10 + 7 * (from - first - 1), broken, belts, cost, odds, helpers: helpers(g) };
}
export function rejoin(g: GameState) {
  const o = rejoinOffer(g) ?? refuse('There is no way back into this one.'),
    r = g.rally!,
    c = rcar(g),
    cls = weekendClass(g);
  if (!canPay(g, o.cost)) refuse('You cannot cover the parts.');
  post(g, 'Repairs', -o.cost, 'Overnight repairs at the rally', { entry: r.entry });
  r.rejoined = true;
  delete r.broke;
  g.fatigue = clamp(g.fatigue + (o.helpers ? Math.max(4, 14 - o.helpers * 4) : 24));
  for (const id of r.crew) {
    const p = personOf(g, id);
    if (p) p.rel = clamp(p.rel - 3);
  }
  if (!chance(g, o.odds)) {
    say(r, 'Overnight', 'You worked until three and it still would not move under its own power. That is that.', 'bad');
    return;
  }
  for (const k of o.broken) {
    c.comps[k].cond = Math.max(c.comps[k].cond, range(g, 38, 56));
    c.comps[k].known = c.comps[k].cond;
    c.comps[k].err = 8;
    c.comps[k].quality = Math.min(c.comps[k].quality, 0.75);
    delete r.limp[k];
  }
  if (o.belts) relabel(c, 'belts', g.day);
  for (let i = o.first; i < o.from; i++) {
    if (i < r.results.length) {
      const x = r.results[i];
      if (x.time !== null) r.total -= x.time;
      x.time = null;
      x.pos = 0;
      x.gap = 0;
      x.note = 'missed';
      delete x.place;
      delete x.lost;
    } else {
      r.next = i;
      settleStage(g, null, ['You were not there. The car was on stands.'], r.aggro);
      r.results[i].note = 'missed';
    }
    const best = Math.min(...r.field.filter((x) => x.cls === cls && x.times[i] != null).map((x) => x.times[i]!));
    r.total += (Number.isFinite(best) ? best : r.stages[i].base * 1.5) + (i === o.first ? 600 : 420);
  }
  r.next = o.from;
  comeback(g, o.from);
  r.out = null;
  r.phase = 'loop';
  r.lateMin = 0;
  r.ranFrom = r.results.length;
  delete r.why;
  presetTires(g, defaultKind(g));
  say(
    r,
    'Overnight',
    `Back in. The scrutineer looked it over again and signed. ${o.missed} missed stage${o.missed > 1 ? 's' : ''}, each scored as the class best plus a penalty, ${o.minutes} minutes in all.`,
    'good',
  );
}
