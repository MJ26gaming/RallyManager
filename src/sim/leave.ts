import { boss, country, laid } from './core';
import { dayFrom, isWorkday, ymd } from './dates';
import type { Entry, GameState } from './types';

/* Paid time off. The calendar, the forecast, your manager and the course office all count it here, so they agree. */

/** Days that survive New Year. */
export const ROLLOVER = 5;
const cents = (n: number) => Math.round(n * 100) / 100;
/** What a balance becomes on the first of any month. */
export const earned = (g: GameState, bal: number) => cents(bal + g.job.pto / 12);
export const rolled = (bal: number) => Math.min(ROLLOVER, bal);
const freeAgent = (g: GameState) => boss(g) || laid(g);

export const ptoCost = (g: GameState, workdays: number) => (freeAgent(g) ? 0 : g.job.flex === 'High' ? Math.ceil(workdays) / 2 : workdays);
/** Take days from the balance, as far as it goes. The answer is how many were paid. It never goes below zero. */
export function takeLeave(g: GameState, need: number): number {
  if (freeAgent(g)) return 0;
  const paid = Math.min(need, Math.max(0, g.pto));
  g.pto = cents(g.pto - paid);
  return paid;
}

export interface Use {
  day: number;
  days: number;
}
export function tripUses(g: GameState, e: Pick<Entry, 'depart' | 'back' | 'afterWork'>): Use[] {
  const out: Use[] = [];
  if (freeAgent(g)) return out;
  for (let d = e.depart; d <= e.back; d++)
    if (isWorkday(d, country(g)) && !(d === e.depart && e.afterWork)) out.push({ day: d, days: ptoCost(g, 1) });
  return out;
}
/** A course is taken off the balance on its last day. */
export const courseUses = (g: GameState): Use[] =>
  freeAgent(g) ? [] : g.training.filter((t) => t.ptoDays > 0).map((t) => ({ day: t.end, days: t.ptoDays }));
/** Days already promised: trips your manager has approved, and courses you have paid for. */
export const committed = (g: GameState, except?: string): Use[] => [
  ...g.entries
    .filter((e) => e.id !== except && e.pto === 'approved' && ['planned', 'entered', 'active'].includes(e.status) && e.back >= g.day)
    .flatMap((e) => tripUses(g, e)),
  ...courseUses(g),
];

export interface LeaveLine {
  points: { day: number; left: number }[];
  end: number;
  /** Days wanted that the balance could not cover. Those are unpaid. */
  short: number;
}
/** The balance day by day to a date: earned on the first of the month, capped at New Year, spent on the days given. */
export function leaveLine(g: GameState, until: number, uses: Use[]): LeaveLine {
  const steps: { day: number; use: number }[] = uses
    .filter((u) => u.day >= g.day && u.day <= until)
    .map((u) => ({ day: u.day, use: u.days }));
  const now = ymd(g.day);
  for (let y = now.y, m = now.m + 1; ; m++) {
    if (m > 11) {
      m = 0;
      y++;
    }
    const d = dayFrom(y, m, 1);
    if (d > until) break;
    steps.push({ day: d, use: -1 });
  }
  steps.sort((a, b) => a.day - b.day || a.use - b.use);
  let left = g.pto,
    short = 0;
  const points = [{ day: g.day, left }];
  for (const s of steps) {
    if (s.use < 0) {
      left = earned(g, left);
      if (ymd(s.day).m === 0 && !freeAgent(g)) left = rolled(left);
    } else {
      const paid = Math.min(s.use, Math.max(0, left));
      short += s.use - paid;
      left = cents(left - paid);
    }
    points.push({ day: s.day, left });
  }
  return { points, end: left, short: cents(short) };
}
/** Whether these days fit around everything already promised. `have` is what you could take, `short` is what would go unpaid. */
export function leaveFor(g: GameState, uses: Use[], others: Use[]): { have: number; short: number } {
  if (freeAgent(g) || !uses.length) return { have: Math.max(0, g.pto), short: 0 };
  const first = Math.max(g.day, Math.min(...uses.map((u) => u.day))),
    far = Math.max(first, ...uses.concat(others).map((u) => u.day)),
    bare = leaveLine(g, far, others),
    full = leaveLine(g, far, others.concat(uses)),
    before = bare.points.filter((p) => p.day <= first),
    after = bare.points.filter((p) => p.day > first);
  return {
    have: Math.max(0, Math.min(before[before.length - 1].left, ...after.map((p) => p.left))),
    short: Math.max(0, cents(full.short - bare.short)),
  };
}
/** What is left once everything promised so far has been taken, counting the days earned on the way. */
export function afterBooked(g: GameState): { left: number; short: number } | null {
  const uses = committed(g);
  if (!uses.length) return null;
  const x = leaveLine(g, Math.max(...uses.map((u) => u.day)), uses);
  return { left: x.end, short: x.short };
}
