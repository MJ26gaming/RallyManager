import { chance, hash, norm, range } from '../rng';
import { going, skyOf } from './pace';
import type { GameState } from '../types';

/* Speed factor: how quick you were against everybody who was there, whatever they were driving. 50 is an average
   car on that stage, and 25 is one standard deviation. After the public seeding procedure, updated 2023-01-25, and
   then checked against two years of published numbers. Where the two differ, this does what the numbers do: the cutoff
   is from the mean, and the best three quarters are of the stages that counted. */

export interface Ran {
  id: string;
  /** Seconds, or null for a stage they did not finish. */
  time: number | null;
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length,
  spread = (xs: number[]) => {
    const m = mean(xs);
    return xs.length < 2 ? 0 : Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
  };
/** A stage nobody can learn anything from: over in two minutes, or stopped and handed out. */
const MIN = 120,
  SAME = 0.25;
/** Everybody who finished the stage gets a number, which is 0 if it does not count for them. */
export function stageFactors(rows: Ran[]): Map<string, number> {
  const ran = rows.filter((x): x is Ran & { time: number } => x.time !== null),
    out = new Map(ran.map((x) => [x.id, 0]));
  if (!ran.length || ran.some((x) => x.time < MIN)) return out;
  const same = new Map<string, number>();
  for (const x of ran) same.set(x.time.toFixed(1), (same.get(x.time.toFixed(1)) ?? 0) + 1);
  const most = Math.max(...same.values());
  if (most > 1 && most > ran.length * SAME) return out;
  // Anybody a very long way back had a problem, not a pace. Leave them out, and look again.
  let left = ran;
  for (;;) {
    const ts = left.map((x) => x.time),
      cut = mean(ts) + 2 * spread(ts),
      keep = left.filter((x) => x.time <= cut);
    if (keep.length === left.length) break;
    left = keep;
  }
  const ts = left.map((x) => x.time),
    m = mean(ts),
    sd = spread(ts);
  if (sd > 0) for (const x of left) out.set(x.id, Math.max(0, ((m - x.time) / sd) * 25 + 50));
  return out;
}
/** The best three quarters of the stages that counted for them. Takes four to get a number at all. */
export function eventFactor(stages: number[]): number {
  const n = stages.filter((x) => x > 0).sort((a, b) => b - a);
  return n.length < 4 ? 0 : mean(n.slice(0, Math.floor(n.length * 0.75)));
}
/** What the clocks said for the entry list you are not on. The same every time it is asked. */
function awayTimes(g: GameState, i: number): Ran[] {
  const r = g.rally!,
    st = r.stages[i],
    after = r.stages.slice(0, i).reduce((s, x) => s + x.miles, 0),
    slow = going(skyOf(r, st));
  if (!r.others || r.results[i].note === 'cancelled' || r.results[i].note === 'given') return [];
  return r.others.cars.map((c) => {
    const h = { rng: hash(`${g.seed}|${r.entry}|${c.id}|${i}`) },
      far = c.miles * (c.out ? (hash(`${r.entry}|${c.id}|far`) >>> 0) / 4294967296 : 1);
    return {
      id: c.id,
      time:
        after + st.miles > far + 0.5
          ? null
          : st.base * slow * (1 + (c.pace + norm(h) * (1.8 - c.skill / 110)) / 100) +
            (chance(h, st.miles * 0.0042) ? range(h, 10, 260) : 0),
    };
  });
}
/** Every stage so far, for everybody at the rally, on either entry list. */
export function speedFactors(g: GameState) {
  const r = g.rally!,
    stages = r.results.map((x, i) =>
      stageFactors([...r.field.map((y) => ({ id: y.id, time: y.times[i] ?? null })), { id: 'you', time: x.time }, ...awayTimes(g, i)]),
    ),
    of = (id: string) => stages.flatMap((s) => s.get(id) ?? []);
  return { stages, event: (id: string) => eventFactor(of(id)) };
}
/** To one decimal. 0 means a stage did not count, so one that only just did is never written down as 0. */
export const tenths = (v: number) => (v > 0 ? Math.max(0.1, Math.round(v * 10) / 10) : 0);
/** How it is written down. */
export const sf = (v: number | undefined | null) => (v ? tenths(v).toFixed(1) : '0');
