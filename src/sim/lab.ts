import { ranchRules } from '../data/events';
import { COMPS } from '../data/cars';
import { eventOf } from './plan';
import {
  AGGRO,
  beginRally,
  closeRally,
  doRecce,
  doService,
  drive,
  driveOut,
  fixTech,
  hireStandIn,
  incidentRisk,
  mechRisk,
  passTech,
  resolveSnag,
  retire,
  skyOf,
  startProblems,
} from './rally';
import { weekendClass } from './tech';
import { clamp } from './rng';
import type { Aggro, Entry, EventReport, GameState } from './types';

/* Read-only tools for the developer view. Everything runs on copies, so the career is never touched. */

export interface Trials {
  n: number;
  results: Record<string, number>;
  positions: number[];
  bill: number[];
  miles: number;
}
/** Drive one entry many times with different luck and count what happens. */
export function trials(g: GameState, e: Entry, aggro: Aggro, n: number): Trials | string {
  const out: Trials = { n: 0, results: {}, positions: [], bill: [], miles: 0 },
    slim = { ...g, mail: [], ledger: [], reports: g.reports, rally: null };
  const base = structuredClone(slim) as GameState;
  base.day = Math.max(g.day, e.depart);
  const no = startProblems(
    base,
    base.entries.find((x) => x.id === e.id)!,
  );
  if (no.length) return no[0];
  for (let i = 0; i < n; i++) {
    const s = structuredClone(base),
      at = s.entries.find((x) => x.id === e.id)!;
    s.rng = (g.seed ^ ((i + 1) * 2654435761)) | 0;
    at.id = `${e.id}#${i}`; // Penalties and breakdowns on the road are seeded by entry, so each run needs its own.
    const cash = s.cash;
    beginRally(s, at);
    if (!s.rally!.codriver.name && !ranchRules(eventOf(s, at))) hireStandIn(s);
    driveOut(s);
    const r = s.rally!;
    if (r.mustFix?.length) retire(s);
    else {
      if (r.techIssues.length) fixTech(s);
      if (r.phase === 'tech') passTech(s);
    }
    if (r.phase === 'recce') doRecce(s, r.late ? 'once' : 'twice');
    r.aggro = aggro;
    for (let k = 0; k < 120 && r.phase !== 'finish'; k++) {
      if (r.phase === 'snag') resolveSnag(s, r.snag!.kind === 'puncture' ? 'press' : r.snag!.kind === 'stuck' ? 'fix' : 'nurse');
      else if (r.phase === 'service') doService(s);
      else {
        const was = `${r.phase}${r.results.length}`;
        drive(s, 'loop');
        if (was === `${r.phase}${r.results.length}`) {
          retire(s);
        }
      }
    }
    const time = r.total + r.penalties,
      cls = r.field.filter((x) => x.cls === weekendClass(s));
    out.miles += r.results.filter((x) => x.time !== null).reduce((a, x) => a + r.stages[x.n - 1].miles, 0);
    const rep = closeRally(s),
      res: EventReport['result'] = rep.result;
    out.results[res] = (out.results[res] ?? 0) + 1;
    out.n++;
    out.bill.push(cash - s.cash);
    if (res === 'finished') out.positions.push(1 + cls.filter((x) => !x.out && x.total < time).length);
  }
  return out;
}
/** Chance of an off and of a breakdown on each remaining stage, as the simulation sees it. */
export function stageOdds(g: GameState, aggro: Aggro) {
  const r = g.rally;
  if (!r) return [];
  return r.stages.slice(r.next).map((st) => ({
    st,
    off: incidentRisk(g, st, aggro),
    mech: 1 - COMPS.reduce((p, k) => p * (1 - mechRisk(g, st, aggro, k)), 1),
    weather: skyOf(r, st),
  }));
}
export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
export const spread = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[clamp(Math.floor(s.length * p), 0, s.length - 1)] : 0;
};
export const AGGROS = Object.keys(AGGRO) as Aggro[];
export const nextTrial = (g: GameState) => g.entries.find((e) => e.status === 'entered' || e.status === 'planned');
export const trialName = (g: GameState, e: Entry) => eventOf(g, e).name;
