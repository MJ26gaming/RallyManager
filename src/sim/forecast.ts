import { COMPS } from '../data/cars';
import { disposable } from './core';
import { carValue, model, sparePrice, tireResale } from './vehicles';
import { dayFrom, yearOf, ymd } from './dates';
import { deadlines, estimate, eventOf, live, ptoCost } from './plan';
import { tripWorkdays } from './people';
import { rallySpend } from './tick';
import { K } from '../data/constants';
import type { Entry, GameState } from './types';

export interface Flow { day: number; amt: number; label: string; kind: 'income' | 'event' | 'upkeep' }
export interface Forecast { flows: Flow[]; points: { day: number; cash: number }[]; end: number; low: { day: number; cash: number }; ptoEnd: number; ptoLow: number; committed: number }

/** Project cash and PTO to a date from pay, living costs and every planned or entered rally. */
export function forecast(g: GameState, until = dayFrom(yearOf(g.day), 11, 31)): Forecast {
  const flows: Flow[] = [];
  const pto: { day: number; d: number }[] = [];
  for (let d = g.day + 1; d <= until; d++) if (ymd(d).d === 1) { flows.push({ day: d, amt: disposable(g), label: 'Pay less living costs', kind: 'income' }); pto.push({ day: d, d: g.job.pto / 12 }); }
  let committed = 0, gear = false; const licenses = new Set<string>();
  for (const e of g.entries) {
    if (!live(e) || e.status === 'active' || e.start > until) continue;
    const est = estimate(g, e), name = eventOf(g, e).name, later = est.lines.filter((l) => l.key === 'tires' || l.key === 'maintenance').reduce((s, l) => s + l.amt, 0);
    const upfront = e.paidDay >= 0 ? 0 : est.fee + est.lines.filter((l) => l.key === 'setup').reduce((s, l) => s + l.amt, 0);
    // Gear is bought once, and a license once a season for each series, however many rallies are planned.
    let again = 0;
    if (upfront) { const key = `${eventOf(g, e).series}${e.season}`, license = est.lines.filter((l) => l.key === 'setup').reduce((s, l) => s + l.amt, 0) - (g.gear ? 0 : K.safetyGear); if (!g.gear) { if (gear) again += K.safetyGear; gear = true; } if (license > 0) { if (licenses.has(key)) again += license; licenses.add(key); } }
    if (upfront) flows.push({ day: Math.max(g.day, deadlines(eventOf(g, e), e.start).open), amt: again - upfront, label: `${name}: entry`, kind: 'event' });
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
/** Savings and days off left when you get home from a trip, with everything else you have planned. A draft is added on top. */
export function afterTrip(g: GameState, e: Entry, x = estimate(g, e)): { cash: number; pto: number } {
  const f = forecast(g, e.back), extra = !g.entries.some((y) => y.id === e.id);
  return { cash: f.end - (extra ? x.total : 0), pto: f.ptoEnd - (extra ? x.ptoDays : 0) };
}
export function careerStats(g: GameState) {
  const y = yearOf(g.day), miles = g.reports.reduce((s, r) => s + r.miles, 0), spend = -g.ledger.filter((t) => !['Opening balance', 'Paycheck', 'Living', 'Bonus', 'Side work', 'Household', 'Interest', 'Shop', 'Loan'].includes(t.cat)).reduce((s, t) => s + t.amt, 0);
  const fin = g.reports.filter((r) => r.result === 'finished');
  const eventSpend = g.reports.reduce((s, r) => s + r.total, 0);
  const hours = g.reports.reduce((s, r) => s + r.time, 0) / 3600, points = g.reports.reduce((s, r) => s + (r.points ?? []).filter((p) => p.cat !== 'overall').reduce((a, p) => a + p.pts, 0), 0);
  const c = g.cars.filter((x) => !x.project?.length && !x.totalled);
  const due = c.reduce((s, x) => s + COMPS.reduce((a, k) => a + (x.comps[k].known < 55 ? model(x).parts[k] * (k === 'chassis' ? 0.5 : 1) : 0), 0), 0);
  const stock = g.tires.filter((t) => !t.loan).reduce((s, t) => s + tireResale(t), 0) + COMPS.reduce((s, k) => s + g.spares[k] * sparePrice(g, g.cars[0], k) * 0.5, 0);
  const into = -g.ledger.filter((t) => t.car && g.cars.some((x) => x.id === t.car)).reduce((s, t) => s + t.amt, 0), worth = g.cars.reduce((s, x) => s + carValue(x) * (1 - (x.coOwner?.share ?? 0)), 0);
  return {
    perHour: hours ? eventSpend / hours : 0, points, perPoint: points ? eventSpend / points : 0, prep: g.wrenched ?? 0, due: Math.round(due / 10) * 10, stock: Math.round(stock / 10) * 10, into, worth,
    year: rallySpend(g, y), lifetime: spend, miles, perMile: miles ? spend / miles : 0, eventPerMile: miles ? eventSpend / miles : 0, hours: g.reports.reduce((s, r) => s + r.time, 0) / 3600,
    entered: g.reports.length, finished: fin.length, podiums: fin.filter((r) => r.pos <= 3 && r.of >= 4).length, wins: fin.filter((r) => r.pos === 1 && r.of >= 4).length,
    repairs: -g.ledger.filter((t) => t.cat === 'Repairs' || t.cat === 'Spares').reduce((s, t) => s + t.amt, 0), pto: g.reports.reduce((s, r) => s + r.pto, 0), tires: -g.ledger.filter((t) => t.cat === 'Tires').reduce((s, t) => s + t.amt, 0),
  };
}
