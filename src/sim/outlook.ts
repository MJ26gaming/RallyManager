import type { RallyEvent } from '../data/events';
import { rentalPlan } from '../data/rentals';
import { mail } from './core';
import { fmtDay } from './dates';
import { legAt } from './night';
import { frozen } from './editions';
import { eventOf } from './plan';
import { chance, hash, pick, rand, type HasRng } from './rng';
import type { Entry, GameState, Surf } from './types';
import { bestTires } from './vehicles';

/* What the sky will do, and what people think it will do. The weekend's weather is settled before anybody sees a forecast,
   so a forecast is a guess about something real. The percentages are honest: of all the days called 70% snow, 70% get it. */

const SKIES: Surf[] = ['dry', 'wet', 'snow', 'ice'];
type Trip = Pick<Entry, 'event' | 'season' | 'level' | 'start' | 'end'>;
function draw(h: HasRng, w: RallyEvent['weather']): Surf {
  let x = rand(h) * (w.dry + w.wet + w.snow + w.ice);
  for (const k of SKIES) {
    x -= w[k];
    if (x < 0) return k;
  }
  return 'dry';
}
/** One weekend of weather, a loop at a time. Most of the time it stays as it is. */
function weekend(h: HasRng, ev: RallyEvent): Surf[] {
  const out: Surf[] = [];
  for (let i = 0; i <= ev.services.length; i++) out.push(i && chance(h, 0.6) ? out[i - 1] : draw(h, ev.weather));
  return out;
}
const seed = (g: GameState, e: Trip, what: string) => ({ rng: hash(`${g.seed}|${what}|${e.event}|${e.season}`) });
/** An ice storm on roads that are meant to be gravel. Everybody knows by the Monday before. */
const STORM = 5;
const stormy = (g: GameState, e: Trip) => e.season >= (g.vary ?? 2027) && frozen(g, eventOf(g, e), e.season, e.start);
/** The weather this rally is going to have. */
export function skies(g: GameState, e: Trip): Surf[] {
  const w = weekend(seed(g, e, 'sky'), eventOf(g, e));
  return stormy(g, e) ? w.map((k, i) => (k === 'snow' || i % 2 ? 'snow' : 'ice')) : w;
}

/** Nobody is worth listening to before this. */
export const AHEAD = 10;
/** How much a forecast knows, by days to go. */
const sure = (lead: number) => (lead <= 1 ? 0.85 : lead <= 3 ? 0.7 : lead <= 6 ? 0.5 : 0.3);
export interface DaySky {
  day: number;
  dry: number;
  wet: number;
  snow: number;
  word: string;
  temp: number;
}
const word = (d: { dry: number; wet: number; snow: number }, cold: boolean) =>
  d.snow >= 50
    ? 'Snow'
    : d.wet >= 50
      ? 'Rain'
      : d.dry >= 60
        ? 'Dry'
        : d.snow >= 25
          ? 'Could snow'
          : d.wet >= d.dry
            ? 'Probably rain'
            : cold
              ? 'Mostly dry, and cold'
              : 'Mostly dry';
/** Chances for each competition day, or null if it is too early to say. */
export function outlook(g: GameState, e: Trip): DaySky[] | null {
  const lead = e.start - g.day;
  if (lead > AHEAD || lead < 0) return null;
  const ev = eventOf(g, e),
    h = seed(g, e, 'forecast'),
    // The same luck all week, so a wrong forecast changes its mind once and then stays right.
    known = lead <= STORM && stormy(g, e),
    right = rand(h) < sure(lead) || known,
    said = right ? skies(g, e) : weekend(h, ev),
    c = known ? 0.9 : sure(lead),
    t = seed(g, e, 'temp'),
    out: DaySky[] = [];
  for (let d = e.start; d <= e.end; d++) {
    const loops = said.filter((_, i) => legAt(ev, e.level, i) === d - e.start),
      p = (ks: Surf[]) =>
        Math.round(
          (100 * loops.reduce((s, w) => s + ks.reduce((a, k) => a + (w === k ? c : 0) + (1 - c) * ev.weather[k], 0), 0)) /
            Math.max(1, loops.length),
        );
    const x = { wet: p(['wet']), snow: p(['snow', 'ice']) },
      dry = Math.max(0, 100 - x.wet - x.snow),
      [lo, hi] = ev.temp,
      cold = x.snow >= 50 ? 0.15 : 0.5,
      temp = Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, cold + (rand(t) - 0.5) * 0.5)));
    const label = word({ dry, ...x }, hi < 45);
    out.push({ day: d, dry, ...x, word: label, temp: label === 'Snow' ? Math.min(temp, 33) : temp });
  }
  return out;
}
/** What it usually does there, for trips too far off to forecast. */
export function usually(ev: RallyEvent): string {
  const w = ev.weather,
    n = (x: number) => `${Math.round(x * 100)}%`,
    bits = [
      [w.dry, 'dry'],
      [w.wet, 'rain'],
      [w.snow + w.ice, 'snow or ice'],
    ] as [number, string][];
  return `${bits
    .filter(([p]) => p >= 0.03)
    .sort((a, b) => b[0] - a[0])
    .map(([p, k]) => `${n(p)} ${k}`)
    .join(', ')}, ${ev.temp[0]} to ${ev.temp[1]}°F`;
}
/** Snow on roads that are not normally snow. */
const SNOWY = 35;
export const snowSoon = (g: GameState, e: Trip) => {
  const o = outlook(g, e);
  return !!o && eventOf(g, e).surface.snow <= 0.5 && Math.max(...o.map((d) => d.snow)) >= SNOWY;
};
export const winterTires = (g: GameState) => bestTires(g, 'winter', 12).filter((t) => t.tread > 30).length;
/** They might need snow tires, and do not have them. A rental team brings its own. */
export const needsWinter = (g: GameState, e: Entry) =>
  !(e.rental && rentalPlan(e.rental.kind).full) && winterTires(g) < 4 && snowSoon(g, e);

/** Speaks up once if there is snow coming and nothing to drive on it with. */
export function skyDay(g: GameState) {
  for (const e of g.entries) {
    if (e.status === 'entered' && !e.wait && e.start - g.day === STORM && stormy(g, e)) {
      const n = winterTires(g),
        ev = eventOf(g, e);
      e.snowTold = true;
      mail(
        g,
        'Weather service',
        `Ice storm at ${ev.name}`,
        `An ice storm is sitting on ${ev.town} and it is not leaving before the weekend. Everybody who packed for gravel is calling everybody who owns winter tires. You have ${n ? `${n} usable winter tire${n === 1 ? '' : 's'}` : 'none'}.`,
        'bad',
      );
      continue;
    }
    if (e.status !== 'entered' || e.wait || e.snowTold || e.depart < g.day || !needsWinter(g, e)) continue;
    e.snowTold = true;
    const d = outlook(g, e)!.reduce((a, b) => (b.snow > a.snow ? b : a)),
      ev = eventOf(g, e),
      n = winterTires(g);
    mail(
      g,
      'Weather service',
      `Snow is possible at ${ev.name}`,
      `${fmtDay(d.day)} near ${ev.town}: ${d.snow}% chance of snow or ice, around ${d.temp}°F. You have ${n ? `${n} usable winter tire${n === 1 ? '' : 's'}` : 'no winter tires'}. ${pick(
        seed(g, e, 'snowline'),
        [
          'Gravel tires work on snow the way a canoe works on a highway.',
          'The forecast is often wrong. So is bringing only gravel tires.',
          'Four winter tires in the trailer have never ruined a weekend. Leaving them at home has.',
        ],
      )}`,
      'bad',
    );
  }
}
