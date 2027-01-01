import { disposable } from './core';
import { dayFrom, yearOf, ymd } from './dates';
import { deadlines, estimate, eventOf, live, ptoCost } from './plan';
import { tripWorkdays } from './people';
import { rallySpend } from './tick';
import type { GameState } from './types';

export interface Flow { day: number; amt: number; label: string; kind: 'income' | 'event' | 'upkeep' }
export interface Forecast { flows: Flow[]; points: { day: number; cash: number }[]; end: number; low: { day: number; cash: number }; ptoEnd: number; ptoLow: number; committed: number }

/** Project cash and PTO to a date from pay, living costs and every planned or entered rally. */
export function forecast(g: GameState, until = dayFrom(yearOf(g.day), 11, 31)): Forecast {
  const flows: Flow[] = [];
  const pto: { day: number; d: number }[] = [];
  for (let d = g.day + 1; d <= until; d++) if (ymd(d).d === 1) { flows.push({ day: d, amt: disposable(g), label: 'Pay less living costs', kind: 'income' }); pto.push({ day: d, d: g.job.pto / 12 }); }
  let committed = 0;
  for (const e of g.entries) {
    if (!live(e) || e.status === 'active' || e.start > until) continue;
    const est = estimate(g, e), name = eventOf(e).name, later = est.lines.filter((l) => l.key === 'tires' || l.key === 'maintenance').reduce((s, l) => s + l.amt, 0);
    const upfront = e.paidDay >= 0 ? 0 : est.fee + est.lines.filter((l) => l.key === 'setup').reduce((s, l) => s + l.amt, 0);
    if (upfront) flows.push({ day: Math.max(g.day, deadlines(eventOf(e), e.start).open), amt: -upfront, label: `${name}: entry`, kind: 'event' });
    flows.push({ day: Math.max(g.day, e.depart), amt: -(est.cash - upfront - later), label: `${name}: travel and crew`, kind: 'event' });
    flows.push({ day: Math.min(until, e.back + 10), amt: -later, label: `${name}: tires and repairs`, kind: 'upkeep' });
    pto.push({ day: e.depart, d: -ptoCost(g, tripWorkdays(g, e)) });
    if (e.status === 'entered') committed += est.cash;
  }
  for (const t of g.training) pto.push({ day: t.start, d: -t.ptoDays });
  flows.sort((a, b) => a.day - b.day);
  let cash = g.cash, low = { day: g.day, cash };
  const points = [{ day: g.day, cash }];
  for (const f of flows) { cash += f.amt; const last = points[points.length - 1]; if (last.day === f.day) last.cash = cash; else points.push({ day: f.day, cash }); }
  for (const p of points) if (p.cash < low.cash) low = { day: p.day, cash: p.cash };
  points.push({ day: until, cash });
  pto.sort((a, b) => a.day - b.day || b.d - a.d);
  let bal = g.pto, ptoLow = g.pto;
  for (const p of pto) { bal += p.d; ptoLow = Math.min(ptoLow, bal); }
  return { flows, points, end: cash, low, ptoEnd: bal, ptoLow, committed };
}
export function careerStats(g: GameState) {
  const y = yearOf(g.day), miles = g.reports.reduce((s, r) => s + r.miles, 0), spend = -g.ledger.filter((t) => !['Opening balance', 'Paycheck', 'Living', 'Bonus', 'Side work', 'Household', 'Interest', 'Shop'].includes(t.cat)).reduce((s, t) => s + t.amt, 0);
  const fin = g.reports.filter((r) => r.result === 'finished');
  const eventSpend = g.reports.reduce((s, r) => s + r.total, 0);
  return {
    year: rallySpend(g, y), lifetime: spend, miles, perMile: miles ? spend / miles : 0, eventPerMile: miles ? eventSpend / miles : 0, hours: g.reports.reduce((s, r) => s + r.time, 0) / 3600,
    entered: g.reports.length, finished: fin.length, podiums: fin.filter((r) => r.pos <= 3 && r.of >= 4).length, wins: fin.filter((r) => r.pos === 1 && r.of >= 4).length,
    repairs: -g.ledger.filter((t) => t.cat === 'Repairs' || t.cat === 'Spares').reduce((s, t) => s + t.amt, 0), pto: g.reports.reduce((s, r) => s + r.pto, 0), tires: -g.ledger.filter((t) => t.cat === 'Tires').reduce((s, t) => s + t.amt, 0),
  };
}
