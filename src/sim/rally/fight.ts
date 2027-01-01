import { hash } from '../rng';
import { weekendClass } from '../tech';
import type { Aggro, EventReport, GameState, Racer, Stage } from '../types';
import { clock } from './base';
import { ground, paceFactors } from './pace';
import { standings } from './stage';

/* Who you are racing, what it would take, and how it turned out. Everything here is read from times already set. It rolls no dice. */

const pace = (g: GameState, st: Stage, a: Aggro) => paceFactors(g, st, a).reduce((s, f) => s + f.v, 0);
const field = (g: GameState) => g.rally!.field.filter((x) => x.cls === weekendClass(g));
const ahead = (n: number) => `P${n}`;

/** Where the car and driver belong in the class before anybody has turned a wheel, and who belongs next to them. */
export function onPaper(g: GameState): { pos: number; of: number; near?: Racer } {
  const r = g.rally!,
    mine = pace(g, r.stages[Math.min(r.next, r.stages.length - 1)], 'normal'),
    xs = field(g);
  return {
    pos: r.paper ?? xs.filter((x) => x.pace < mine).length + 1,
    of: xs.length + 1,
    near: [...xs].sort((a, b) => Math.abs(a.pace - mine) - Math.abs(b.pace - mine))[0],
  };
}
/** Seconds this way of driving saves over these stages, against driving normally. Negative costs time. */
export const saves = (g: GameState, a: Aggro, left: Stage[]) =>
  left.reduce((s, st) => s + (st.base * ground(g, st) * (pace(g, st, 'normal') - pace(g, st, a))) / 100, 0);

export interface Foe {
  id: string;
  name: string;
  gap: number;
  /** Seconds a mile to close the gap by the finish, and what you have been taking from them lately. */
  need: number;
  trend: number | null;
  word: string;
  past: string;
}
const middle = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b),
    i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};
/** Seconds a mile you have taken from them over the last few stages. The middle one, so a spin does not count as pace. */
function trend(g: GameState, x: Racer): { seen: number; normal: number } | null {
  const r = g.rally!,
    ds: number[] = [],
    ns: number[] = [];
  for (let i = r.results.length - 1; i >= 0 && ds.length < 4; i--) {
    const a = r.results[i].time,
      b = x.times[i];
    if (a === null || b === null || b === undefined || r.results[i].note === 'given') continue;
    const st = r.stages[i];
    ds.push((b - a) / st.miles);
    // What it would have been without pushing, so that pushing is not counted twice.
    ns.push((b - a - saves(g, r.results[i].aggro, [st])) / st.miles);
  }
  return ds.length ? { seen: middle(ds), normal: middle(ns) } : null;
}
export function history(g: GameState, id: string): string {
  const v = g.rivals.find((x) => x.id === id);
  if (!v?.met) return '';
  const won = v.met - v.beat;
  return v.met === 1
    ? `You have met once, and ${won ? 'you finished ahead' : 'they finished ahead'}`
    : won
      ? `You have finished ahead of them ${won === 1 ? 'once' : `${won} times`} in ${v.met}`
      : `You have never finished ahead of them in ${v.met} tries`;
}
/** The two people either side of you, and whether either gap is worth anything. */
export function stakes(g: GameState): { pos: number; of: number; miles: number; stages: number; up?: Foe; down?: Foe } | null {
  const r = g.rally!;
  if (r.out || !r.results.length || r.next >= r.stages.length) return null;
  const rows = standings(g, weekendClass(g)),
    on = rows.filter((x) => x.time !== null),
    me = on.findIndex((x) => x.you);
  if (me < 0) return null;
  const left = r.stages.slice(r.next),
    miles = left.reduce((s, x) => s + x.miles, 0),
    // Judged on this loop. Nobody knows the weather for the next one.
    here = left.filter((s) => s.loop === left[0].loop),
    rate = (a: Aggro) => saves(g, a, here) / here.reduce((s, x) => s + x.miles, 0);
  const foe = (i: number, chase: boolean): Foe | undefined => {
    const row = on[i],
      x = row && r.field.find((y) => y.id === row.id);
    if (!x) return undefined;
    const gap = Math.abs(on[me].time! - row.time!),
      need = gap / miles,
      t = trend(g, x),
      now = t?.seen ?? 0,
      base = t?.normal ?? 0;
    const word = chase
      ? now > 0 && need <= now
        ? 'You are catching them fast enough'
        : need <= base + rate('push')
          ? 'In reach if you push'
          : need <= base + rate('max')
            ? 'Only if you risk everything'
            : 'Too far, unless they have trouble'
      : need <= -now
        ? 'At this rate they catch you'
        : gap < 20
          ? 'One mistake from you would do it'
          : gap < 200
            ? 'A puncture from you would do it'
            : gap < 420
              ? 'Safe, unless something breaks'
              : 'You could stop for a sandwich';
    return { id: x.id, name: x.name, gap, need, trend: t?.seen ?? null, word, past: history(g, x.id) };
  };
  return { pos: me + 1, of: rows.length, miles, stages: left.length, up: foe(me - 1, true), down: foe(me + 1, false) };
}

export interface Fight {
  paper: number;
  /** For each stage: your time, your place on it, and your place in class after it. */
  rows: [number | null, number, number][];
  tale: string[];
}
const QUIPS = {
  beaten: [
    'Good drive. I am choosing to blame the tires.',
    'I looked at the times. I do not want to talk about the times.',
    'I checked your time after every stage. I did not enjoy it.',
    'You got me. I will be telling people it was the dust.',
  ],
  beat: [
    'I checked your time after every stage. Please do not do that to me again.',
    'That was too close. I need to sit down.',
    'One more stage and you had me. I am glad there was not one more stage.',
    'I have not driven that hard in two years. My co-driver is not speaking to me.',
  ],
};
const secs = (s: number) => `${s.toFixed(1)} second${s.toFixed(1) === '1.0' ? '' : 's'}`;
/** What you would tell somebody about it on Monday. Call it before the result goes into the record books. */
export function tale(g: GameState): string[] {
  const r = g.rally!,
    cls = weekendClass(g),
    rows = standings(g, cls),
    pos = rows.findIndex((x) => x.you) + 1,
    of = rows.length,
    fin = !r.out,
    out: string[] = [],
    ran = r.results.filter((x) => x.time !== null && x.note !== 'given');
  if (!ran.length) return out;
  const worst = ran.reduce((a, b) => ((b.lost ?? 0) > (a.lost ?? 0) ? b : a));
  if (fin) {
    const up = rows[pos - 2],
      down = rows[pos]?.time === null ? undefined : rows[pos],
      mine = r.total + r.penalties;
    if (pos === 1 && down) out.push(`You won the class by ${secs(down.time! - mine)} from ${down.name}.`);
    if (up && mine - up.time! < 60) {
      const gap = mine - up.time!,
        why =
          (worst.lost ?? 0) > gap
            ? ` SS${worst.n} alone cost you ${Math.round(worst.lost!)}.`
            : r.penalties > gap
              ? ` You had ${r.penalties} in penalties.`
              : '';
      out.push(`${up.name} beat you to ${ahead(pos - 1)} by ${secs(gap)}.${why}`);
    } else if (pos > 1 && down && down.time! - mine < 30)
      out.push(`You kept ${ahead(pos)} from ${down.name} by ${secs(down.time! - mine)}.`);
    if (r.paper !== undefined && of >= 4) {
      const d = r.paper - pos,
        parked = [...field(g)]
          .sort((a, b) => a.pace - b.pace)
          .slice(0, r.paper - 1)
          .filter((x) => x.out).length,
        luck = parked ? ` ${parked === 1 ? 'One quicker car' : `${parked} quicker cars`} did not get there.` : '';
      if (d >= 1) out.push(`On paper you were ${ahead(r.paper)} of ${of}. You finished ${ahead(pos)}.${luck}`);
      else if (d < 0) out.push(`On paper you were ${ahead(r.paper)} of ${of}. The paper did not have to drive it.`);
      else if (pos < of) out.push(`On paper you were ${ahead(pos)} of ${of}, and ${ahead(pos)} is what you got.`);
    }
    if (!out.length && up) out.push(`${up.name} was the next car ahead, by ${clock(mine - up.time!)}.`);
  } else {
    const last = [...ran].reverse().find((x) => x.place);
    if (last && r.out!.result !== 'dq')
      out.push(`You were ${ahead(last.place!)} in class after SS${last.n}, with ${r.stages.length - last.n} to go.`);
  }
  // The one stage that decided it.
  const turns = r.results.flatMap((x, i) => {
    const was = r.results[i - 1]?.place;
    return was && x.place && x.time !== null ? [{ n: x.n, was, now: x.place, d: x.place - was }] : [];
  });
  const big = turns.sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || a.n - b.n)[0];
  if (big && Math.abs(big.d) >= 2)
    out.push(`SS${big.n} was where it ${big.d > 0 ? 'went wrong' : 'came good'}: ${ahead(big.was)} before it, ${ahead(big.now)} after.`);
  const firsts = ran.filter((x) => x.pos === 1).map((x) => `SS${x.n}`);
  if (firsts.length && of >= 4)
    out.push(
      firsts.length > 3
        ? `Fastest in class on ${firsts.length} stages.`
        : `Fastest in class on ${firsts.length === 1 ? firsts[0] : `${firsts.slice(0, -1).join(', ')} and ${firsts[firsts.length - 1]}`}.`,
    );
  if (fin) {
    const before = g.reports.filter((x) => x.result === 'finished'),
      best = before.filter((x) => x.of >= 4).reduce((m, x) => Math.min(m, x.pos), 99);
    if (!before.length) out.push('Your first finish.');
    else if (of >= 4 && pos < of && pos < best && best < 99)
      out.push(`Your best yet in a class of four or more. It was ${ahead(best)} before.`);
    const beaten = rows
      .slice(pos)
      .filter((x) => x.time !== null)
      .map((x) => g.rivals.find((v) => v.id === x.id))
      .filter((v) => v && v.met >= 2 && v.beat === v.met)
      .sort((a, b) => b!.met - a!.met)[0];
    if (beaten) out.push(`You have raced ${beaten.name} ${beaten.met + 1} times. This is the first time you finished ahead.`);
    const near = [rows[pos - 2], rows[pos]]
      .filter((x) => x && x.time !== null)
      .map((x) => ({ x, d: Math.abs(x.time! - r.total - r.penalties) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 20) {
      const q = QUIPS[near.x.time! < r.total + r.penalties ? 'beat' : 'beaten'];
      out.push(`${near.x.name}: "${q[(hash(`${g.seed}|${r.entry}|${near.x.id}`) >>> 0) % q.length]}"`);
    }
  }
  return out;
}
export const fightOf = (g: GameState): EventReport['fight'] => {
  const r = g.rally!;
  if (r.paper === undefined) return undefined;
  const rows: Fight['rows'] = r.results.map((x) => [x.time === null ? null : Math.round(x.time * 10) / 10, x.pos, x.place ?? 0]);
  // Penalties and protests after the last stage count, so the last point is the result.
  if (!r.out && rows.length) rows[rows.length - 1][2] = standings(g, weekendClass(g)).findIndex((x) => x.you) + 1;
  return { paper: r.paper, rows, tale: tale(g) };
};
