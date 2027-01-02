import { CLASS_NAME, COMPS, type CompKey } from '../data/cars';
import { boss, car, laid } from './core';
import { yearOf } from './dates';
import { rallySpend, RALLY_CATS } from './tick';
import type { EventReport, GameState } from './types';
import { nDays } from './words';

/** What only January 1 knows: hours, days off and the state of the car, written down when the season closes. */
export interface Closing {
  hours?: number;
  pto?: number;
  car?: string;
  weak?: { part: CompKey; known: number } | null;
  totalled?: boolean;
}
export function closing(g: GameState): Closing {
  const c = car(g),
    hours = Math.round((g.wrenched ?? 0) - (g.wrenchedAt ?? 0));
  g.wrenchedAt = g.wrenched ?? 0;
  const k = c && !c.project?.length ? COMPS.reduce((a, b) => (c.comps[b].known < c.comps[a].known ? b : a)) : undefined;
  return {
    hours,
    ...(boss(g) || laid(g) ? {} : { pto: Math.round(g.pto * 10) / 10 }),
    ...(c ? { car: c.nick || undefined, weak: k ? { part: k, known: Math.round(c.comps[k].known) } : null, totalled: c.totalled } : {}),
  };
}
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number) => WORDS[n] ?? String(n),
  many = (n: number, one: string, more = `${one}s`) => `${word(n)} ${n === 1 ? one : more}`;
const cash = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const join = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${xs.length > 2 ? ',' : ''} and ${xs[xs.length - 1]}`;
const PART: Record<CompKey, string> = {
  engine: 'an engine',
  drivetrain: 'a gearbox',
  suspension: 'a set of dampers',
  brakes: 'a set of brakes',
  cooling: 'a radiator',
  steering: 'a steering rack',
  chassis: 'a shell',
};
export interface Review {
  year: number;
  text: string[];
  miles: number;
  spend: number;
  perMile: number;
  reports: EventReport[];
  cats: [string, number][];
  people: { name: string; n: number }[];
  close?: Closing;
}
export function review(g: GameState, year: number): Review {
  const reports = g.reports.filter((r) => r.season === year),
    fin = reports.filter((r) => r.result === 'finished'),
    out = (k: EventReport['result']) => reports.filter((r) => r.result === k).length;
  const spend = rallySpend(g, year),
    miles = Math.round(reports.reduce((s, r) => s + r.miles, 0)),
    close = g.seasons.find((s) => s.year === year)?.close,
    text: string[] = [];
  if (!reports.length)
    text.push(
      spend > 0 ? `You spent ${cash(spend)} on rally and did not start one.` : 'You did not start a rally. The garage was very tidy.',
    );
  else {
    text.push(
      spend > 0
        ? `You spent ${cash(spend)} to drive ${miles.toLocaleString('en-US')} competitive miles.`
        : `You drove ${miles.toLocaleString('en-US')} competitive miles${spend < 0 ? ` and somehow came out ${cash(-spend)} ahead` : ', and it cost you nothing'}.`,
    );
    const did = [
      fin.length ? `finished ${many(fin.length, 'rally', 'rallies')}` : '',
      out('crashed') ? `crashed out of ${word(out('crashed'))}` : '',
      out('broke') ? `broke down at ${word(out('broke'))}` : '',
      out('retired') ? `retired from ${word(out('retired'))}` : '',
      out('dq') ? `were excluded from ${word(out('dq'))}` : '',
      out('dns') ? `never got to the start of ${word(out('dns'))}` : '',
    ].filter(Boolean);
    if (close?.hours) did.push(`spent ${close.hours.toLocaleString('en-US')} ${close.hours === 1 ? 'hour' : 'hours'} working on the car`);
    text.push(`You ${join(did)}.`);
    const best = fin.length ? fin.reduce((a, r) => (r.pos / r.of < a.pos / a.of ? r : a)) : undefined;
    if (best)
      text.push(
        `Your best result was P${best.pos} of ${best.of} in ${CLASS_NAME[best.cls]} at ${best.name}${best.of < 3 ? ', and nobody needs to know how many started' : ''}.`,
      );
    const dear = [...reports].sort((a, b) => b.total - a.total)[0];
    if (reports.length > 1 && dear.total > 0)
      text.push(
        `The dearest weekend was ${dear.name}, at ${cash(dear.total)}${dear.result === 'finished' ? '' : ', for a rally you did not finish'}.`,
      );
  }
  if (close) {
    const left: string[] = [],
      w = close.weak,
      name = close.car;
    if (close.pto !== undefined) left.push(close.pto < 0.5 ? 'no PTO left' : `${nDays(close.pto)} of PTO left`);
    const state = close.totalled
      ? 'a shell that will not be going anywhere'
      : w
        ? w.known < 42
          ? `${PART[w.part]} that probably will not make another event`
          : w.known < 60
            ? `${PART[w.part]} that might make one more event`
            : name
              ? `${name}, which would start tomorrow`
              : 'a car that would start tomorrow'
        : '';
    if (state) left.push(state);
    if (left.length) text.push(`You have ${join(left)}.`);
  }
  const cats = Object.entries(
    g.ledger
      .filter((t) => yearOf(t.day) === year && RALLY_CATS.includes(t.cat))
      .reduce<Record<string, number>>((a, t) => ({ ...a, [t.cat]: (a[t.cat] ?? 0) - t.amt }), {}),
  )
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const people = Object.entries(
    reports
      .flatMap((r) => [r.codriver, ...r.crew])
      .filter(Boolean)
      .reduce<Record<string, number>>((a, p) => ({ ...a, [p]: (a[p] ?? 0) + 1 }), {}),
  )
    .map(([name, n]) => ({ name, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  return { year, text, miles, spend, perMile: miles ? spend / miles : 0, reports, cats, people, close };
}
/** Plain words, for pasting to a friend. */
export const asText = (g: GameState, r: Review) =>
  `${g.team}, ${r.year} season review\n\n${r.text.join(' ')}${r.reports.length ? `\n\n${r.reports.map((x) => `${x.name}: ${x.result === 'finished' ? `P${x.pos} of ${x.of}` : x.why || 'did not finish'}`).join('\n')}` : ''}`;
