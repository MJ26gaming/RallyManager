import { CAT_NAME, CHAMP_BY_ID, CHAMPS, champOf, inCat, pointsFor, type Cat, type ChampId } from '../data/championships';
import type { RallyEvent } from '../data/events';
import { mail } from './core';
import { eventIn, eventsIn } from './editions';
import { eventDates, yearOf } from './dates';
import { clamp } from './rng';
import type { EventReport, GameState, Round, Title } from './types';

export const YOU = 'you';
export interface Score {
  event: string;
  pos: number;
  pts: number;
  counts: boolean;
  away: boolean;
}
export interface Row {
  id: string;
  name: string;
  car: string;
  home: string;
  pts: number;
  total: number;
  starts: number;
  wins: number;
  scores: Score[];
  you: boolean;
}

/** Position among finishers of a category. 0 for a start without a finish, -1 if they were not there. */
export function placed(r: Round, id: string, cat: Cat): number {
  let n = 0;
  for (const [who, cls, out] of r.rows) {
    if (!inCat(cat, cls)) continue;
    if (!out) n++;
    if (who === id) return out ? 0 : n;
  }
  return -1;
}
const isAra = (id: ChampId | null) => !!id && id.startsWith('ara-') && id !== 'ara-nat';

/** National scorers in two or more rounds from two regions cannot win a USRC regional title. */
function ineligible(g: GameState, rounds: Round[]): Set<string> {
  const seen = new Map<string, { n: number; reg: Set<string> }>();
  for (const r of rounds) {
    const ev = eventIn(g, r.event, r.season);
    if (ev.series !== 'ARA' || r.level !== 'national') continue;
    for (const [id, , out] of r.rows)
      if (!out) {
        const s = seen.get(id) ?? { n: 0, reg: new Set<string>() };
        s.n++;
        s.reg.add(champOf(ev, 'regional')!);
        seen.set(id, s);
      }
  }
  return new Set([...seen].filter(([, s]) => s.n >= 2 && s.reg.size >= 2).map(([id]) => id));
}
export function table(g: GameState, champ: ChampId, cat: Cat, season = yearOf(g.day)): Row[] {
  const c = CHAMP_BY_ID[champ],
    all = g.rounds.filter((r) => r.season === season),
    home = all.filter((r) => champOf(eventIn(g, r.event, r.season), r.level) === champ);
  const barred = isAra(champ) ? ineligible(g, all) : new Set<string>(),
    by = new Map<string, { cls: string; scores: Score[] }>();
  const add = (r: Round, away: boolean) => {
    const ev = eventIn(g, r.event, r.season);
    let n = 0;
    for (const [id, cls, out] of r.rows) {
      if (!inCat(cat, cls)) continue;
      const pos = out ? 0 : ++n;
      if (barred.has(id)) continue;
      const x = by.get(id);
      if (away && !x) continue;
      const row = x ?? { cls, scores: [] };
      if (!x) by.set(id, row);
      row.scores.push({ event: r.event, pos, pts: pointsFor(ev, r.level, pos), counts: false, away });
    }
  };
  home.forEach((r) => add(r, false));
  if (isAra(champ))
    all
      .filter((r) => {
        const id = champOf(eventIn(g, r.event, r.season), r.level);
        return isAra(id) && id !== champ;
      })
      .forEach((r) => add(r, true));
  const rivals = new Map(g.rivals.map((r) => [r.id, r])),
    rows: Row[] = [];
  for (const [id, x] of by) {
    // Only the single best round from outside the region may be used.
    const outside = x.scores.filter((s) => s.away).sort((a, b) => b.pts - a.pts)[0];
    const pool = x.scores.filter((s) => !s.away || s === outside).sort((a, b) => b.pts - a.pts),
      side: Record<string, number> = {};
    let n = 0;
    for (const s of pool) {
      if (n >= c.best) break;
      if (champ === 'crc') {
        const k = eventIn(g, s.event, season).region.includes('West') ? 'w' : 'e';
        if ((side[k] ?? 0) >= 3) continue;
        side[k] = (side[k] ?? 0) + 1;
      }
      s.counts = true;
      n++;
    }
    const r = rivals.get(id),
      local = x.scores.filter((s) => !s.away);
    rows.push({
      id,
      name: id === YOU ? g.driver : (r?.name ?? 'Retired driver'),
      car: id === YOU ? '' : (r?.car ?? ''),
      home: id === YOU ? g.home.replace('|', ', ') : (r?.home ?? ''),
      pts: pool.filter((s) => s.counts).reduce((a, s) => a + s.pts, 0),
      total: local.reduce((a, s) => a + s.pts, 0),
      starts: local.length,
      wins: local.filter((s) => s.pos === 1).length,
      scores: x.scores,
      you: id === YOU,
    });
  }
  return rows
    .filter((r) => r.pts > 0)
    .sort(
      (a, b) => b.pts - a.pts || (champ === 'crc' ? b.wins - a.wins : 0) || b.total - a.total || b.wins - a.wins || (a.id < b.id ? -1 : 1),
    );
}
/** Rounds of a championship in calendar order. */
export function calendar(
  g: GameState,
  champ: ChampId,
  season: number,
): { ev: RallyEvent; level: 'regional' | 'national'; start: number; end: number }[] {
  const out: { ev: RallyEvent; level: 'regional' | 'national'; start: number; end: number }[] = [];
  for (const ev of eventsIn(g, season))
    for (const level of ['regional', 'national'] as const)
      if ((level === 'regional' || ev.national) && champOf(ev, level) === champ) out.push({ ev, level, ...eventDates(ev, season) });
  return out.sort((a, b) => a.start - b.start);
}
/** Every table the player has points in, best position first. */
export function myTables(
  g: GameState,
  season = yearOf(g.day),
): { champ: ChampId; cat: Cat; pos: number; of: number; pts: number; behind: number }[] {
  const out: ReturnType<typeof myTables> = [];
  const mine = new Set(
    g.rounds
      .filter((r) => r.season === season && r.rows.some((x) => x[0] === YOU))
      .map((r) => champOf(eventIn(g, r.event, r.season), r.level)),
  );
  for (const champ of mine)
    if (champ)
      for (const cat of CHAMP_BY_ID[champ].cats) {
        const t = table(g, champ, cat, season),
          i = t.findIndex((r) => r.you);
        if (i >= 0) out.push({ champ, cat, pos: i + 1, of: t.length, pts: t[i].pts, behind: t[0].pts - t[i].pts });
      }
  return out.sort((a, b) => Number(a.cat === 'overall') - Number(b.cat === 'overall') || a.pos - b.pos);
}
/** What one finished event was worth to the player. */
export function pointsEarned(
  g: GameState,
  rep: Pick<EventReport, 'event' | 'level' | 'season'>,
  r: Round,
): { champ: ChampId; cat: Cat; pos: number; pts: number }[] {
  const ev = eventIn(g, rep.event, rep.season),
    champ = champOf(ev, rep.level);
  if (!champ) return [];
  return CHAMP_BY_ID[champ].cats
    .map((cat) => ({ cat, pos: placed(r, YOU, cat) }))
    .filter((x) => x.pos >= 0)
    .map(({ cat, pos }) => ({ champ, cat, pos, pts: pointsFor(ev, rep.level, pos) }));
}
/** Somebody else has to have scored. */
export const contested = (t: Title) => t.top.length > 1;
/** Close the books on a season: crown champions, tell the player how they did, then drop the raw results. */
export function closeSeason(g: GameState, season: number) {
  const mine = myTables(g, season);
  for (const c of CHAMPS)
    for (const cat of c.cats) {
      const t = table(g, c.id, cat, season),
        ok = (r: Row) => c.id !== 'crc' || r.starts >= 3,
        top = t.filter(ok).slice(0, 3);
      if (!top.length) continue;
      const i = t.findIndex((r) => r.you),
        title: Title = {
          season,
          champ: c.id,
          cat,
          top: top.map((r) => ({ name: r.name, pts: r.pts, you: r.you })),
          you: i < 0 ? null : { pos: i + 1, of: t.length, pts: t[i].pts },
        };
      g.titles.push(title);
    }
  const best = mine[0],
    firsts = g.titles.filter((t) => t.season === season && t.top[0].you),
    won = firsts.filter(contested),
    small = won.every((t) => t.champ === 'ranch'),
    alone = firsts.length > won.length,
    pod = mine.filter((m) => m.pos <= 3 && m.of >= 4);
  if (best)
    mail(
      g,
      CHAMP_BY_ID[best.champ].name,
      won.length ? 'You are a champion' : alone ? 'You are a champion, technically' : `${season} final standings`,
      mine
        .slice(0, 4)
        .map(
          (m) => `P${m.pos} of ${m.of} in ${CHAMP_BY_ID[m.champ].short}, ${CAT_NAME[m.cat]}, with ${m.pts} point${m.pts === 1 ? '' : 's'}.`,
        )
        .join(' ') + (alone && !won.length ? ' Nobody else in the class scored all year. The trophy is the same size.' : ''),
      pod.length || won.length ? 'good' : 'info',
    );
  if (won.length) {
    g.rep = clamp(g.rep + (small ? 4 : 9));
    g.milestones.title ??= g.day;
  } else if (pod.length) {
    g.rep = clamp(g.rep + 4);
  }
  if (pod.length) g.milestones.champPodium ??= g.day;
  g.rounds = g.rounds.filter((r) => r.season > season);
}
