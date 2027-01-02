import type { RallyEvent } from '../data/events';
import { calledOff, eventsIn } from './editions';
import { refuse } from './core';
import { addPlan, deadlines, draft, estimate, live, oneOffs, withdraw } from './plan';
import type { Entry, GameState } from './types';

/** A series, or one region of it, as a group of rallies to look at or plan together. */
export type GroupId =
  | 'all'
  | 'usra'
  | 'usra-west'
  | 'usra-central'
  | 'usra-east'
  | 'usra-nat'
  | 'acr'
  | 'acr-west'
  | 'acr-east'
  | 'acr-nat'
  | 'space'
  | 'ranch';
export interface Group {
  id: GroupId;
  name: string;
  series: RallyEvent['series'] | null;
  region?: string;
  national?: boolean;
  cup?: boolean;
}
export const GROUPS: Group[] = [
  { id: 'all', name: 'Every series', series: null },
  { id: 'usra', name: 'USRA, all regions', series: 'ARA' },
  { id: 'usra-west', name: 'USRA West', series: 'ARA', region: 'West' },
  { id: 'usra-central', name: 'USRA Central', series: 'ARA', region: 'Central' },
  { id: 'usra-east', name: 'USRA East', series: 'ARA', region: 'East' },
  { id: 'usra-nat', name: 'USRA National', series: 'ARA', national: true },
  { id: 'acr', name: 'ACR, all regions', series: 'CRC' },
  { id: 'acr-west', name: 'ACR West', series: 'CRC', region: 'West' },
  { id: 'acr-east', name: 'ACR East', series: 'CRC', region: 'East' },
  { id: 'acr-nat', name: 'ACR National', series: 'CRC', national: true },
  { id: 'space', name: 'SPACE', series: 'NRS' },
  { id: 'ranch', name: 'Hill Country Ranch Cup', series: 'ARA', cup: true },
];
export const GROUP = Object.fromEntries(GROUPS.map((x) => [x.id, x])) as Record<GroupId, Group>;
export const inGroup = (ev: RallyEvent, id: GroupId) => {
  const x = GROUP[id];
  return (
    (!x.series || ev.series === x.series) &&
    (!x.region || ev.region.includes(x.region)) &&
    (!x.national || !!ev.national) &&
    (!x.cup || !!ev.cup)
  );
};
/** Which rally to show: the one asked for while the filters still include it, otherwise the best of what is listed. */
export function shown<T extends { id: string; mine: boolean; closed: boolean; miles: number }>(
  rows: T[],
  asked: string | null,
  first?: string,
): string | null {
  return (
    (
      rows.find((r) => r.id === asked) ??
      rows.find((r) => r.mine) ??
      rows.find((r) => r.id === first) ??
      rows.filter((r) => !r.closed).sort((a, b) => a.miles - b.miles)[0] ??
      rows[0]
    )?.id ?? null
  );
}
/** Markers that would sit on top of each other are drawn as one. `gap` is the closest two can be and still be picked apart. */
export function bunch<T extends { x: number; y: number }>(pins: T[], gap: number): { x: number; y: number; of: T[] }[] {
  const out: { x: number; y: number; of: T[] }[] = [];
  for (const p of pins) {
    const c = out
      .filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < gap)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (!c) out.push({ x: p.x, y: p.y, of: [p] });
    else {
      c.of.push(p);
      c.x = c.of.reduce((s, q) => s + q.x, 0) / c.of.length;
      c.y = c.of.reduce((s, q) => s + q.y, 0) / c.of.length;
    }
  }
  // Moving a middle can bring two bunches together.
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++)
      if (Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) < gap) return bunchAgain(out, i, j, gap);
  return out;
}
function bunchAgain<T extends { x: number; y: number }>(out: { x: number; y: number; of: T[] }[], i: number, j: number, gap: number) {
  const of = [...out[i].of, ...out[j].of],
    next = [
      ...out.filter((_, k) => k !== i && k !== j),
      { of, x: of.reduce((s, q) => s + q.x, 0) / of.length, y: of.reduce((s, q) => s + q.y, 0) / of.length },
    ];
  for (let a = 0; a < next.length; a++)
    for (let b = a + 1; b < next.length; b++)
      if (Math.hypot(next[a].x - next[b].x, next[a].y - next[b].y) < gap) return bunchAgain(next, a, b, gap);
  return next;
}
export const levelFor = (id: GroupId): Entry['level'] => (GROUP[id].national ? 'national' : 'regional');

const planOf = (g: GameState, event: string, season: number) => g.entries.find((e) => e.event === event && e.season === season && live(e));
/** Rallies in a group that could still be planned, in date order. */
export function openTo(g: GameState, id: GroupId, season: number) {
  return eventsIn(g, season)
    .filter(
      (ev) =>
        inGroup(ev, id) &&
        !calledOff(g, ev.id, season) &&
        !planOf(g, ev.id, season) &&
        !g.reports.some((r) => r.event === ev.id && r.season === season),
    )
    .map((ev) => ({ ev, e: draft(g, ev.id, season, levelFor(id)) }))
    .filter(({ ev, e }) => e.depart > g.day && g.day <= deadlines(ev, e.start).close)
    .sort((a, b) => a.e.start - b.e.start);
}
/** Plans in a group that have not been paid for. */
export const plansIn = (g: GameState, id: GroupId, season: number) => {
  const ids = new Set(
    eventsIn(g, season)
      .filter((ev) => inGroup(ev, id))
      .map((ev) => ev.id),
  );
  return g.entries.filter((e) => e.season === season && e.status === 'planned' && ids.has(e.event));
};
const meets = (a: Entry, b: Entry) => a.depart <= b.back && a.back >= b.depart;
/** Move things along a line just far enough apart to see and press each one. Takes them in order, and keeps the order. */
export function spread(at: number[], gap: number, lo: number, hi: number): number[] {
  const n = at.length,
    step = n > 1 ? Math.min(gap, (hi - lo) / (n - 1)) : gap,
    runs: { sum: number; n: number }[] = [];
  at.forEach((a, i) => {
    runs.push({ sum: a - i * step, n: 1 });
    for (let k = runs.length - 1; k > 0 && runs[k - 1].sum / runs[k - 1].n > runs[k].sum / runs[k].n; k--) {
      const b = runs.pop()!;
      runs[k - 1] = { sum: runs[k - 1].sum + b.sum, n: runs[k - 1].n + b.n };
    }
  });
  const end = Math.max(lo, hi - (n - 1) * step);
  return runs.flatMap((r) => Array<number>(r.n).fill(Math.min(end, Math.max(lo, r.sum / r.n)))).map((x, i) => x + i * step);
}
/** Names of trips that share days with this one. */
export const clashes = (g: GameState, e: Entry, others: Entry[]) =>
  [...g.entries.filter(live), ...others].filter((x) => x !== e && x.event !== e.event && meets(x, e)).map((x) => x.event);
/** What a list of trips would cost. Gear is bought once, and a license once for each series. */
export function slateCost(g: GameState, list: { ev: RallyEvent; e: Entry }[]) {
  let total = 0,
    pto = 0;
  const once = new Map<string, number>();
  for (const { e } of list) {
    const x = estimate(g, e),
      own = oneOffs(g, e);
    total += x.total - own.reduce((s, o) => s + o.amt, 0);
    pto += x.ptoDays;
    for (const o of own) once.set(o.key, o.amt);
  }
  return { total: total + [...once.values()].reduce((a, b) => a + b, 0), pto };
}
/** Put several rallies in the plan at once. Costs nothing until each is entered. */
export function planAll(g: GameState, events: string[], id: GroupId, season: number): number {
  const can = openTo(g, id, season).filter(({ ev }) => events.includes(ev.id));
  if (!can.length) refuse('There is nothing left to plan there.');
  for (const { ev } of can) addPlan(g, ev.id, season, levelFor(id), true);
  return can.length;
}
export function dropPlans(g: GameState, id: GroupId, season: number): number {
  const mine = plansIn(g, id, season);
  if (!mine.length) refuse('Nothing there is only planned.');
  for (const e of mine) withdraw(g, e);
  return mine.length;
}

/* ---------- Trying out a season ---------- */
/** The same career with some trips left out and some others added, for looking at only. */
export function imagine(g: GameState, skip: string[], extra: { event: string; season: number }[]): GameState {
  const more = extra
    .filter((x) => !planOf(g, x.event, x.season))
    .map((x) => ({ ...draft(g, x.event, x.season), id: `try:${x.event}:${x.season}` }))
    .filter((e) => e.depart > g.day);
  return { ...g, entries: [...g.entries.filter((e) => !skip.includes(e.id)), ...more].sort((a, b) => a.start - b.start) };
}
/** Make it real. Trips you have already paid to enter are left alone. */
export function commit(g: GameState, skip: string[], extra: { event: string; season: number }[]) {
  for (const e of g.entries.filter((x) => skip.includes(x.id) && x.status === 'planned')) withdraw(g, e);
  for (const x of extra)
    if (!planOf(g, x.event, x.season) && draft(g, x.event, x.season).depart > g.day) addPlan(g, x.event, x.season, 'regional', true);
}
