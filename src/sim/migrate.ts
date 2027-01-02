import { RALLY2, WORKS } from '../data/entries';
import { EVENTS } from '../data/events';
import { eventDates, yearOf } from './dates';
import { carFor, record, simulateRound } from './rivals';
import { stamp } from './labels';
import { refreshFinds } from './vehicles';
import { clamp, hash, int } from './rng';
import type { GameState } from './types';
import { YOU } from './champ';

export const SAVE_VERSION = 2;
/** What the series were called before v0.46.2. Anything already written in a save gets the new names. */
const RENAMED: [RegExp, string][] = [
  [/\b([Aa])n SRU\b/g, '$1 USRA'],
  [/\b(SRU|USRC)\b/g, 'USRA'],
  [/\b([Aa]) TNR\b/g, '$1n ACR'],
  [/\bTNR\b/g, 'ACR'],
  [/\bGRR\b/g, 'SPACE'],
  [/\bStage Rally Union\b|U\.S\. Rally Championship\b/g, 'U.S. Rally Association'],
  [/\bTrue North Rally (Championship|Series)\b/g, 'Association canadienne de rallye'],
  [/\bGravel Roots( Rally)?\b/g, 'SPACE'],
];
function rename(g: GameState) {
  const now = (s: string) => RENAMED.reduce((t, [was, is]) => t.replace(was, is), s);
  for (const t of g.ledger) t.memo = now(t.memo);
  for (const m of g.mail) {
    m.from = now(m.from);
    m.subject = now(m.subject);
    m.body = now(m.body);
  }
  for (const d of g.decisions) d.body = now(d.body);
}
/** Bring an older save up to date in place. Returns null when it is from a newer or unknown version. */
export function migrate(g: GameState): GameState | null {
  for (const s of [g.skills, g.rally?.skillsBefore])
    if (s) {
      s.wet ??= Math.round(s.gravel * 0.9);
      s.stamina ??= 45;
      s.setup ??= Math.round((s.sympathy + s.consistency) * 0.4);
      s.judgment ??= Math.round(s.consistency * 0.95);
      s.adapt ??= Math.round(s.control * 0.9);
    }
  // Cars from before belts had dates get dates that still have a while to run.
  for (const c of [
    ...g.cars,
    ...g.market.map((l) => l.car),
    ...(g.finds ?? []).map((l) => l.car),
    ...g.entries.flatMap((e) => (e.rental?.car ? [e.rental.car] : [])),
  ])
    if (!c.labels) stamp(c, g.day);
  // Garage hours used to be counted for the team. With one car ever owned, they were all spent on it.
  if (g.cars.length === 1 && !g.cars[0].worked && g.wrenched && !g.ledger.some((t) => t.car && t.car !== g.cars[0].id))
    g.cars[0].worked = { h: g.wrenched, from: g.cars[0].bought };
  // Plans already made keep the events they were made for.
  if (g.tow) g.tow.since ??= g.day;
  g.vary ??= Math.max(yearOf(g.day), ...g.entries.map((e) => e.season)) + 1;
  g.moved ??= Math.max(yearOf(g.day), ...g.entries.map((e) => e.season), ...g.training.map((t) => yearOf(t.start))) + 1;
  g.shrink ??= Math.max(yearOf(g.day), ...g.entries.map((e) => e.season)) + 1;
  rename(g);
  if (g.version === SAVE_VERSION) {
    splitClasses(g);
    ownRc2(g);
    g.passport = g.passport === undefined ? 0 : g.passport;
    if (!g.finds) refreshFinds(g);
    return g;
  }
  if (g.version !== 1) return null;
  const h = { rng: hash(`${g.seed}|v2`) },
    season = yearOf(g.day);
  g.rounds = [];
  g.titles = [];
  g.scenario = 'custom';
  g.goal = null;
  for (const r of g.rivals) {
    r.car = carFor(h, r.cls, r.national);
    r.plan = r.national ? int(h, 5, 9) : int(h, 2, 7);
    r.away = 0;
    r.since = 2027;
    r.met = 0;
    r.beat = 0;
    r.events = 0;
    r.wins = 0;
  }
  // Fill in this season's results so far, with the player where their reports say they finished.
  const past = EVENTS.map((ev) => ({ ev, end: eventDates(ev, season).end }))
    .filter((x) => x.end <= g.day)
    .sort((a, b) => a.end - b.end);
  const at = g.rally && g.entries.find((e) => e.id === g.rally!.entry);
  for (const { ev } of past)
    for (const level of ['national', 'regional'] as const) {
      if ((level === 'national' && !ev.national) || (at && at.event === ev.id && at.level === level)) continue;
      const round = simulateRound(g, ev, level, season),
        rep = g.reports.find((r) => r.event === ev.id && r.season === season && r.level === level);
      if (rep && rep.result !== 'dns') {
        const fin = rep.result === 'finished';
        let n = 0,
          i = fin ? round.rows.findIndex((r) => r[1] === rep.cls && !r[2] && ++n === rep.pos) : round.rows.length;
        if (i < 0)
          i = clamp(
            round.rows.findIndex((r) => r[2]),
            0,
            round.rows.length,
          );
        round.rows.splice(i, 0, [YOU, rep.cls, fin ? 0 : 1]);
      }
      record(g, round);
    }
  g.version = SAVE_VERSION;
  g.passport ??= 0;
  splitClasses(g);
  ownRc2(g);
  refreshFinds(g);
  return g;
}
/** Saves from before Limited 4WD existed had every turbo car in Open 4WD. Nobody's results change, only the class they count in. */
function splitClasses(g: GameState) {
  if (g.limited) return;
  const works = new Set((WORKS.O4WD ?? []).map((f) => f[0])),
    own = (name: string) => /WRX$|Evo/.test(name);
  const moved = new Set(
    g.rivals
      .filter(
        (r) =>
          r.cls === 'O4WD' &&
          !works.has(r.car) &&
          r.car !== 'Audi 200' &&
          r.car !== 'GR Corolla' &&
          (r.car !== 'STI' || hash(r.id) % 5 < 3),
      )
      .map((r) => r.id),
  );
  for (const r of g.rivals)
    if (moved.has(r.id)) r.cls = 'L4WD';
    else if (r.car === 'STI' && r.cls === 'O4WD') r.car = 'Open Class STI';
  for (const x of g.rally?.field ?? []) {
    if (moved.has(x.id)) x.cls = 'L4WD';
  }
  if (g.rally?.cls === 'O4WD') delete g.rally.cls;
  for (const rep of g.reports) if (rep.cls === 'O4WD' && own(rep.carName)) rep.cls = 'L4WD';
  for (const round of g.rounds) {
    const mine = g.reports.find((r) => r.event === round.event && r.season === round.season && r.level === round.level);
    for (const row of round.rows) if (row[1] === 'O4WD' && (row[0] === YOU ? mine?.cls === 'L4WD' : moved.has(row[0]))) row[1] = 'L4WD';
  }
  g.limited = true;
}
/** Rally2 cars used to be counted in Open 4WD. */
function ownRc2(g: GameState) {
  const ids = new Set(g.rivals.filter((r) => r.car === RALLY2 && r.cls !== 'RC2').map((r) => r.id));
  if (!ids.size) return;
  for (const r of g.rivals) if (ids.has(r.id)) r.cls = 'RC2';
  for (const x of g.rally?.field ?? []) if (ids.has(x.id)) x.cls = 'RC2';
  for (const round of g.rounds) for (const row of round.rows) if (ids.has(row[0])) row[1] = 'RC2';
}
