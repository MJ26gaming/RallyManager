import { clock } from './rally';
import type { EventReport, GameState } from './types';

export interface Line {
  key: string;
  name: string;
  starts: number;
  fin: number;
  podiums: number;
  best: string;
  miles: number;
  spent: number;
  last: number;
}
const label = (r: EventReport) => `${r.name} ${r.season}`;
/** Career results grouped by rally, car or co-driver. */
export function tally(g: GameState, by: 'event' | 'car' | 'codriver'): Line[] {
  const m = new Map<string, EventReport[]>();
  for (const r of g.reports) {
    const k = r[by];
    if (!k) continue;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m]
    .map(([key, rs]) => {
      const f = rs.filter((r) => r.result === 'finished'),
        b = f.length ? f.reduce((a, r) => (r.pos / r.of < a.pos / a.of ? r : a)) : null;
      return {
        key,
        name: by === 'event' ? rs[0].name : by === 'car' ? rs[0].carName : key,
        starts: rs.length,
        fin: f.length,
        podiums: f.filter((r) => r.pos <= 3 && r.of >= 4).length,
        best: b ? `P${b.pos} of ${b.of}` : 'No finish',
        miles: rs.reduce((s, r) => s + r.miles, 0),
        last: rs[rs.length - 1].season,
        spent: by === 'car' ? -g.ledger.filter((t) => t.car === key).reduce((s, t) => s + t.amt, 0) : rs.reduce((s, r) => s + r.total, 0),
      };
    })
    .sort((a, b) => b.starts - a.starts || b.last - a.last);
}
export interface Record_ {
  what: string;
  value: string;
  where: string;
  report: string;
}
export function records(g: GameState): Record_[] {
  const out: Record_[] = [],
    f = g.reports.filter((r) => r.result === 'finished'),
    add = (what: string, r: EventReport | undefined, value: (r: EventReport) => string) => {
      if (r) out.push({ what, value: value(r), where: label(r), report: r.id });
    };
  const top = (rs: EventReport[], v: (r: EventReport) => number) => (rs.length ? rs.reduce((a, r) => (v(r) > v(a) ? r : a)) : undefined);
  add(
    'Best class result',
    top(f, (r) => -r.pos / r.of),
    (r) => `P${r.pos} of ${r.of}`,
  );
  add(
    'Best overall result',
    top(f, (r) => -r.overall / r.overallOf),
    (r) => `P${r.overall} of ${r.overallOf}`,
  );
  // The nearest classified rival, for or against.
  const gap = (r: EventReport) => {
    const s = r.standings.filter((x) => x.time !== null),
      i = s.findIndex((x) => x.you);
    return i < 0
      ? []
      : [s[i - 1], s[i + 1]].filter(Boolean).map((x) => ({ d: Math.abs(x.time! - s[i].time!), x, won: x.time! > s[i].time! }));
  };
  const close = f
    .map((r) => ({ r, g: gap(r).sort((a, b) => a.d - b.d)[0] }))
    .filter((x) => x.g)
    .sort((a, b) => a.g.d - b.g.d)[0];
  if (close) add('Closest finish', close.r, () => `${clock(close.g.d)} ${close.g.won ? 'ahead of' : 'behind'} ${close.g.x.name}`);
  add(
    'Most stage miles in one rally',
    top(g.reports, (r) => r.miles),
    (r) => `${r.miles} miles`,
  );
  add(
    'Cheapest finish',
    top(f, (r) => -r.total),
    (r) => `$${r.total.toLocaleString()}`,
  );
  add(
    'Most expensive weekend',
    top(g.reports, (r) => r.total),
    (r) => `$${r.total.toLocaleString()}`,
  );
  let run = 0,
    best = 0,
    end: EventReport | undefined;
  for (const r of g.reports) {
    run = r.result === 'finished' ? run + 1 : 0;
    if (run > best) {
      best = run;
      end = r;
    }
  }
  if (best > 1) add('Longest run of finishes', end, () => `${best} in a row`);
  return out;
}

/** What was in the account at the end of each day something changed. */
export function balances(g: GameState): { day: number; cash: number }[] {
  const out: { day: number; cash: number }[] = [];
  for (const t of g.ledger) {
    const l = out[out.length - 1];
    if (l?.day === t.day) l.cash = t.bal;
    else out.push({ day: t.day, cash: t.bal });
  }
  return out.length ? out : [{ day: g.startDay, cash: g.cash }];
}
