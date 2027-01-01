import { CARS } from '../data/cars';
import { EVENTS, type RallyEvent } from '../data/events';
import { crow } from '../data/geo';
import { YOU } from './champ';
import { yearOf } from './dates';
import { eventFactor, stageFactors, type Ran } from './rally/speed';
import { chance, hash, int, norm, pick, rand, range, type HasRng } from './rng';
import type { Away, GameState, Mark, Rival } from './types';

/* Official and alternative speed factors, and the start order that comes from them. After the public seeding
   procedure: national events as they are, regional ones scaled by what the drivers there had already done elsewhere,
   and the best three from this season and the two before it. */

/** Rallysprints never count. */
export const counts = (ev: Pick<RallyEvent, 'sprint' | 'cup'>) => !ev.sprint && !ev.cup;
const YEARS = 2,
  BEST = 3;
const round = (v: number) => Math.round(v * 10) / 10;

/** What a pace, in percent off the front, comes to at a national weekend. Measured from the game's own fields. */
export const LEVEL = { mean: 17.3, sd: 7.84 };
/** What somebody had done before your career started. Made up once from who they are, and the same every time. */
function past(g: GameState, r: Rival): Mark[] {
  const from = g.sfFrom ?? yearOf(g.day),
    h: HasRng = { rng: hash(`${g.seed}|before|${r.id}`) },
    near = EVENTS.filter(counts).sort((a, b) => crow(r.lat, r.lon, a.lat, a.lon) - crow(r.lat, r.lon, b.lat, b.lon)),
    big = near.filter((e) => e.national),
    out: Mark[] = [];
  for (let y = from - YEARS; y < from; y++) {
    const been = new Set<string>();
    for (let i = int(h, 0, r.plan); i > 0; i--) {
      const ev = r.national || chance(h, 0.35) ? pick(h, big.slice(0, 7)) : pick(h, near.slice(0, 9)),
        v = 50 + (25 * (LEVEL.mean - usual(r))) / LEVEL.sd + norm(h) * 6;
      if (been.has(ev.id) || v <= 0 || chance(h, 0.2)) continue;
      been.add(ev.id);
      out.push([y, ev.id, round(v), ev.national ? 1 : 0]);
    }
  }
  return out;
}
/** Their ordinary pace on gravel, without today's luck. */
const usual = (r: Rival) => {
  const like = CARS.find((c) => c.short === r.car) ?? CARS.find((c) => c.cls === r.cls)!;
  return like.pace.gravel + (100 - r.skill) * 0.17 + 3.4 - (r.national ? 2 : 0);
};
/** Everything that could count for a driver, oldest first. */
export const marksOf = (g: GameState, id: string): Mark[] => {
  if (id === YOU) return g.marks ?? [];
  const r = g.rivals.find((x) => x.id === id);
  return r ? (r.marks ?? past(g, r)) : [];
};
export interface SpeedFactor {
  /** National events only. This is the one that seeds you. */
  official: number;
  /** Everything, scaled. Only used when there is no official one. */
  alt: number;
  /** What decides the start order: the official to a tenth, or the alternative to a whole number. */
  seed: number;
  /** The results behind whichever one is used, best first. */
  from: Mark[];
}
export function factorOf(marks: Mark[], season: number): SpeedFactor {
  const live = marks.filter((m) => m[0] <= season && m[0] >= season - YEARS && m[2] > 0).sort((a, b) => b[2] - a[2]),
    nat = live.filter((m) => m[3]).slice(0, BEST),
    all = live.slice(0, BEST),
    avg = (xs: Mark[]) => (xs.length ? xs.reduce((s, m) => s + m[2], 0) / xs.length : 0),
    official = avg(nat),
    alt = avg(all);
  return { official, alt, seed: official ? Math.round(official * 10) / 10 : Math.round(alt), from: official ? nat : all };
}
export const speedOf = (g: GameState, id: string) => factorOf(marksOf(g, id), yearOf(g.day));

/** Fastest on paper first. People nobody has a number for go at the back, in whatever order the organizers felt like. */
export function startOrder(g: GameState, ids: string[], event: string): string[] {
  const at = new Map(ids.map((id) => [id, { s: speedOf(g, id).seed, r: hash(`${g.seed}|draw|${event}|${id}`) >>> 0 }]));
  return [...ids].sort((a, b) => at.get(b)!.s - at.get(a)!.s || at.get(a)!.r - at.get(b)!.r);
}

/** Regional rallies are easier to look quick at, so they are scaled by how the seeded drivers did against their own numbers. */
export function scaleOf(g: GameState, ev: RallyEvent, raw: Map<string, number>): number {
  const known = [...raw].flatMap(([id, v]) => {
    const was = v > 0 ? speedOf(g, id).seed : 0;
    return was > 50 ? [was / v] : [];
  });
  if (!known.length) return 0;
  const a = known.reduce((s, x) => s + x, 0) / known.length;
  return ev.series === 'ARA' ? a : Math.min(1, a);
}
/** Put a rally on everybody's record, and say what it was scaled by. 0 is a rally that counts for nothing. */
export function addMarks(g: GameState, ev: RallyEvent, season: number, raw: Map<string, number>): number {
  if (!counts(ev)) return 0;
  const a = ev.national ? 1 : scaleOf(g, ev, raw);
  if (!a) return 0;
  g.sfFrom ??= yearOf(g.day);
  const by = new Map(g.rivals.map((r) => [r.id, r]));
  for (const [id, v] of raw) {
    if (!(v > 0)) continue;
    const r = by.get(id);
    if (!r && id !== YOU) continue;
    const marks = [...marksOf(g, id), [season, ev.id, round(v * a), ev.national ? 1 : 0] as Mark];
    if (r) r.marks = tidy(marks, season);
    else g.marks = tidy(marks, season);
  }
  return a;
}
/** Keep this season whole, for reading, and only what could still count from the two before. */
function tidy(marks: Mark[], season: number): Mark[] {
  const keep = new Set<Mark>();
  for (let y = season - YEARS; y < season; y++) {
    const xs = marks.filter((m) => m[0] === y).sort((a, b) => b[2] - a[2]);
    for (const m of [...xs.slice(0, BEST), ...xs.filter((x) => x[3]).slice(0, BEST)]) keep.add(m);
  }
  return marks.filter((m) => m[0] >= season || keep.has(m));
}

/** Stage times for a rally you were not at, so that it can be scored like one you were. */
export function rawFactors(h: HasRng, ev: RallyEvent, cars: Away[]) {
  const miles = Math.max(...cars.map((c) => c.miles)),
    n = Math.max(4, Math.min(18, Math.round(miles / 7.5))),
    len = Array.from({ length: n }, () => range(h, 0.6, 1.5)),
    all = len.reduce((a, b) => a + b, 0),
    got = new Map<string, number[]>(cars.map((c) => [c.id, []])),
    // A regional entry at a national weekend stops earlier. So does a car in a ditch.
    until = new Map(cars.map((c) => [c.id, Math.round(n * (c.miles / miles) * (c.out ? rand(h) * 0.9 : 1))]));
  for (let i = 0; i < n; i++) {
    const mi = (len[i] / all) * miles,
      base = (mi / ev.speed) * 3600,
      rows: Ran[] = cars.map((c) => ({
        id: c.id,
        time:
          i < until.get(c.id)!
            ? base * (1 + (c.pace + norm(h) * (1.8 - c.skill / 110)) / 100) + (chance(h, mi * 0.0042) ? range(h, 10, 260) : 0)
            : null,
      }));
    for (const [id, v] of stageFactors(rows)) got.get(id)!.push(v);
  }
  return new Map([...got].map(([id, xs]) => [id, eventFactor(xs)]));
}
