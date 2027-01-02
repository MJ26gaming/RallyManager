import { nextYear, trimmed } from './household';
import { COMPS } from '../data/cars';
import { boss, disposable, laid } from './core';
import { carValue, model, sparePrice, tireResale } from './vehicles';
import { dayFrom, fmtShort, yearOf, ymd } from './dates';
import { deadlines, estimate, eventOf, live, oneOffs } from './plan';
import { courseUses, leaveLine, tripUses, type LeaveLine } from './leave';
import { nDays } from './words';
import { rallySpend } from './tick';
import { K } from '../data/constants';
import type { Entry, GameState } from './types';

export interface Flow {
  day: number;
  amt: number;
  label: string;
  kind: 'income' | 'event' | 'upkeep';
}
export interface Forecast {
  flows: Flow[];
  points: { day: number; cash: number }[];
  end: number;
  low: { day: number; cash: number };
  ptoEnd: number;
  /** The fewest days left at any point, or minus the number that would be unpaid. */
  ptoLow: number;
  committed: number;
  /** Days off the plan wants and your job does not owe you. */
  ptoShort: number;
}

/** Days off for everything in the plan, asked for or not. A trip that has started only counts if it was approved. */
const wanted = (g: GameState, until: number): LeaveLine =>
  leaveLine(g, until, [
    ...g.entries.filter((e) => live(e) && (e.status !== 'active' || e.pto === 'approved')).flatMap((e) => tripUses(g, e)),
    ...courseUses(g),
  ]);
/** Project cash and PTO to a date from pay, living costs and every planned or entered rally. */
export function forecast(g: GameState, until = dayFrom(yearOf(g.day), 11, 31)): Forecast {
  const flows: Flow[] = [];
  // Rent, loans and storage stay as they are. Pay and living costs move the way the calendar will move them.
  const fixed = g.job.takeHome - g.job.living - disposable(g);
  let home = { takeHome: g.job.takeHome, living: g.job.living };
  for (let d = g.day + 1; d <= until; d++)
    if (ymd(d).d === 1) {
      if (g.laid && d >= g.laid.until) home.takeHome = 0;
      home.living = trimmed(g, home, d);
      flows.push({ day: d, amt: home.takeHome - home.living - fixed, label: 'Pay less living costs', kind: 'income' });
      if (ymd(d).m === 0) home = nextYear(g, home);
    }
  let committed = 0;
  const bought = new Set<string>();
  const first = (e: Entry) => Math.max(g.day, deadlines(eventOf(g, e), e.start).open);
  // In the order the entries open, because that is the order things get bought in.
  for (const e of g.entries.filter((x) => live(x) && x.status !== 'active').sort((a, b) => first(a) - first(b) || a.start - b.start)) {
    const est = estimate(g, e),
      name = eventOf(g, e).name,
      later = est.lines.filter((l) => l.key === 'tires' || l.key === 'maintenance').reduce((s, l) => s + l.amt, 0);
    const own = oneOffs(g, e),
      again = own.filter((o) => bought.has(o.key)).reduce((s, o) => s + o.amt, 0);
    for (const o of own) bought.add(o.key);
    const upfront = e.paidDay >= 0 ? 0 : est.fee + est.lines.filter((l) => l.key === 'setup').reduce((s, l) => s + l.amt, 0) - again;
    const travel = est.cash - later - (e.paidDay >= 0 ? again : upfront + again);
    // A rally after the end of the forecast can still want its entry fee before it.
    if (upfront && first(e) <= until) flows.push({ day: first(e), amt: -upfront, label: `${name}: entry`, kind: 'event' });
    if (e.status === 'entered') committed += est.cash;
    if (e.start > until) continue;
    flows.push({ day: Math.max(g.day, e.depart), amt: -travel, label: `${name}: travel and crew`, kind: 'event' });
    flows.push({ day: Math.min(until, e.back + 10), amt: -later, label: `${name}: tires and repairs`, kind: 'upkeep' });
    // The deposit is only lent, but it has to be in the account on the day.
    if (e.rental) flows.push({ day: Math.max(g.day, e.depart), amt: -e.rental.deposit, label: `${name}: rental deposit`, kind: 'event' });
  }
  for (const e of g.entries)
    if (e.rental && live(e) && e.start <= until && e.back <= until)
      flows.push({ day: e.back, amt: e.rental.deposit, label: `${eventOf(g, e).name}: deposit returned`, kind: 'event' });
  flows.sort((a, b) => a.day - b.day);
  let cash = g.cash,
    low = { day: g.day, cash };
  const points = [{ day: g.day, cash }];
  for (const f of flows) {
    cash += f.amt;
    const last = points[points.length - 1];
    if (last.day === f.day) last.cash = cash;
    else points.push({ day: f.day, cash });
  }
  for (const p of points) if (p.cash < low.cash) low = { day: p.day, cash: p.cash };
  points.push({ day: until, cash });
  const leave = wanted(g, until);
  return {
    flows,
    points,
    end: cash,
    low,
    ptoEnd: leave.end,
    ptoLow: leave.short > 0 ? -leave.short : Math.min(...leave.points.map((p) => p.left)),
    ptoShort: leave.short,
    committed,
  };
}
export type Reach = 'ok' | 'credit' | 'no';
export interface After {
  cash: number;
  pto: number;
  low: { day: number; cash: number };
  reach: Reach;
  why: string;
}
/**
 * What a trip leaves you with once everything else in the plan is counted, and whether you can pay for it on the way.
 * A trip that is only being looked at goes through the same forecast as one in the plan, so adding it changes nothing.
 */
export function afterTrip(g: GameState, e: Entry): After {
  const planned = g.entries.some((y) => y.id === e.id),
    others = g.entries.filter((y) => y.id !== e.id && live(y));
  const far = Math.max(e.back + 10, ...others.map((y) => y.back + 10)),
    w = { ...g, entries: planned ? g.entries : [...g.entries, e] },
    at = forecast(w, e.back),
    all = forecast(w, far);
  const from = Math.min(Math.max(g.day, deadlines(eventOf(g, e), e.start).open), e.depart),
    mine = all.points.filter((p) => p.day >= from && p.day <= e.back + 10);
  const min = (ps: { day: number; cash: number }[]) => ps.reduce((a, p) => (p.cash < a.cash ? p : a), { day: e.back, cash: at.end });
  let low = min(mine);
  // What it does to rallies later in the plan counts as well, unless they were already in trouble without it.
  if (others.some((y) => y.back > e.back)) {
    const bare = forecast({ ...g, entries: others }, far),
      late = min(all.points.filter((p) => p.day >= from)),
      was = Math.min(...bare.points.filter((p) => p.day >= from).map((p) => p.cash), bare.end);
    if (late.cash < low.cash && grade(late.cash) !== grade(was)) low = late;
  }
  // Days this trip would leave unpaid, its own or a later one's.
  const gap = all.ptoShort - wanted({ ...g, entries: others }, far).short,
    noLeave = !laid(g) && !boss(g) && gap > 0.01,
    reach = noLeave ? 'no' : grade(low.cash);
  const why = noLeave
    ? `You would be ${nDays(gap)} of PTO short`
    : reach === 'no'
      ? `It needs $${Math.round(-low.cash - K.creditLimit).toLocaleString('en-US')} more than your savings and credit, around ${fmtShort(low.day)}`
      : reach === 'credit'
        ? `You would borrow up to $${Math.round(-low.cash).toLocaleString('en-US')}, around ${fmtShort(low.day)}`
        : 'No borrowing needed';
  return { cash: at.end, pto: noLeave ? -gap : at.ptoEnd, low, reach, why };
}
const grade = (cash: number): Reach => (cash >= 0 ? 'ok' : cash >= -K.creditLimit ? 'credit' : 'no');
export function careerStats(g: GameState) {
  const y = yearOf(g.day),
    miles = g.reports.reduce((s, r) => s + r.miles, 0),
    spend = -g.ledger
      .filter(
        (t) => !['Opening balance', 'Paycheck', 'Living', 'Bonus', 'Side work', 'Household', 'Interest', 'Shop', 'Loan'].includes(t.cat),
      )
      .reduce((s, t) => s + t.amt, 0);
  const fin = g.reports.filter((r) => r.result === 'finished');
  const eventSpend = g.reports.reduce((s, r) => s + r.total, 0);
  const hours = g.reports.reduce((s, r) => s + r.time, 0) / 3600,
    points = g.reports.reduce((s, r) => s + (r.points ?? []).filter((p) => p.cat !== 'overall').reduce((a, p) => a + p.pts, 0), 0);
  const c = g.cars.filter((x) => !x.project?.length && !x.totalled);
  const due = c.reduce(
    (s, x) => s + COMPS.reduce((a, k) => a + (x.comps[k].known < 55 ? model(x).parts[k] * (k === 'chassis' ? 0.5 : 1) : 0), 0),
    0,
  );
  const stock =
    g.tires.filter((t) => !t.loan).reduce((s, t) => s + tireResale(t), 0) +
    COMPS.reduce((s, k) => s + g.spares[k] * sparePrice(g, g.cars[0], k) * 0.5, 0);
  const into = -g.ledger.filter((t) => t.car && g.cars.some((x) => x.id === t.car)).reduce((s, t) => s + t.amt, 0),
    worth = g.cars.reduce((s, x) => s + carValue(x) * (1 - (x.coOwner?.share ?? 0)), 0);
  return {
    perHour: hours ? eventSpend / hours : 0,
    points,
    perPoint: points ? eventSpend / points : 0,
    prep: g.wrenched ?? 0,
    due: Math.round(due / 10) * 10,
    stock: Math.round(stock / 10) * 10,
    into,
    worth,
    year: rallySpend(g, y),
    lifetime: spend,
    miles,
    perMile: miles ? spend / miles : 0,
    eventPerMile: miles ? eventSpend / miles : 0,
    hours: g.reports.reduce((s, r) => s + r.time, 0) / 3600,
    entered: g.reports.length,
    finished: fin.length,
    podiums: fin.filter((r) => r.pos <= 3 && r.of >= 4).length,
    wins: fin.filter((r) => r.pos === 1 && r.of >= 4).length,
    repairs: -g.ledger.filter((t) => t.cat === 'Repairs' || t.cat === 'Spares').reduce((s, t) => s + t.amt, 0),
    pto: g.reports.reduce((s, r) => s + r.pto, 0),
    tires: -g.ledger.filter((t) => t.cat === 'Tires').reduce((s, t) => s + t.amt, 0),
  };
}
