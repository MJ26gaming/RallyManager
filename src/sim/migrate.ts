import { EVENTS } from '../data/events';
import { eventDates, yearOf } from './dates';
import { carFor, record, simulateRound } from './rivals';
import { clamp, hash, int } from './rng';
import type { GameState } from './types';
import { YOU } from './champ';

export const SAVE_VERSION = 2;
/** Bring an older save up to date in place. Returns null when it is from a newer or unknown version. */
export function migrate(g: GameState): GameState | null {
  if (g.version === SAVE_VERSION) return g;
  if (g.version !== 1) return null;
  const h = { rng: hash(`${g.seed}|v2`) }, season = yearOf(g.day);
  g.rounds = []; g.titles = []; g.scenario = 'custom'; g.goal = null;
  for (const r of g.rivals) { r.car = carFor(h, r.cls, r.national); r.plan = r.national ? int(h, 5, 9) : int(h, 2, 7); r.away = 0; r.since = 2027; r.met = 0; r.beat = 0; r.events = 0; r.wins = 0; }
  // Fill in this season's results so far, with the player where their reports say they finished.
  const past = EVENTS.map((ev) => ({ ev, end: eventDates(ev, season).end })).filter((x) => x.end <= g.day).sort((a, b) => a.end - b.end);
  const at = g.rally && g.entries.find((e) => e.id === g.rally!.entry);
  for (const { ev } of past) for (const level of ['national', 'regional'] as const) {
    if ((level === 'national' && !ev.national) || (at && at.event === ev.id && at.level === level)) continue;
    const round = simulateRound(g, ev, level, season), rep = g.reports.find((r) => r.event === ev.id && r.season === season && r.level === level);
    if (rep && rep.result !== 'dns') {
      const fin = rep.result === 'finished'; let n = 0, i = fin ? round.rows.findIndex((r) => r[1] === rep.cls && !r[2] && ++n === rep.pos) : round.rows.length;
      if (i < 0) i = clamp(round.rows.findIndex((r) => r[2]), 0, round.rows.length);
      round.rows.splice(i, 0, [YOU, rep.cls, fin ? 0 : 1]);
    }
    record(g, round);
  }
  g.version = SAVE_VERSION;
  return g;
}
