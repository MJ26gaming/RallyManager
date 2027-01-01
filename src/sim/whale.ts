import { CARS } from '../data/cars';
import { fieldCar } from '../data/entries';
import { FIRST, LAST } from '../data/names';
import { YOU } from './champ';
import { mail } from './core';
import { dayFrom, yearOf } from './dates';
import { eventIn } from './editions';
import { mainGround, rivalPace } from './rivals';
import { clamp, hash, pick, rand, type HasRng } from './rng';
import type { EventReport, GameState } from './types';

/* The MudWhale Super Champio. No classes, no sanctioning body, no rules, one formula. The name is used with permission.
   Nobody enters it. Everybody who starts a rally is in it. */

/** What the cage, seats, belts and bottles are worth. They come off the value of the car. */
export const SAFETY = 3000;
/** Somebody always turns up in a car worth less than its seats. */
export const LEAST = 500;
export const net = (worth: number) => Math.max(LEAST, worth - SAFETY);
export const whaleFactor = (miles: number, mph: number, value: number) => (miles * mph) / value;
/** What the car was worth when it got there. Reports from before this have to guess. */
const worthOf = (r: EventReport) => r.worth ?? CARS.find((c) => r.carName?.includes(c.short))?.price ?? 9000;
export interface WhaleRow {
  id: string;
  name: string;
  car: string;
  starts: number;
  miles: number;
  mph: number;
  value: number;
  factor: number;
  you: boolean;
}
interface Sum {
  starts: number;
  miles: number;
  hours: number;
  /** Value of the car, counted once for every mile it did. */
  worth: number;
}
const row = (id: string, name: string, car: string, s: Sum): WhaleRow => {
  const mph = s.miles / s.hours,
    value = s.worth / s.miles;
  return { id, name, car, starts: s.starts, miles: s.miles, mph, value, factor: whaleFactor(s.miles, mph, value), you: id === YOU };
};
/** One weekend's worth, if they got anywhere. */
export function whaleOf(r: EventReport): WhaleRow | null {
  return r.miles > 0 && r.time > 0
    ? row(YOU, '', r.carName, { starts: 1, miles: r.miles, hours: r.time / 3600, worth: r.miles * net(worthOf(r)) })
    : null;
}
/** What the others did in a season, worked out from who was where and who got home. */
function others(g: GameState, season: number): Map<string, Sum> {
  const by = new Map<string, Sum>(),
    who = new Map(g.rivals.map((r) => [r.id, r]));
  for (const x of g.rounds) {
    if (x.season !== season) continue;
    const ev = eventIn(g, x.event, season),
      len = (x.level === 'national' && ev.national ? ev.national : ev.regional).miles,
      surf = mainGround(ev);
    for (const [id, , out] of x.rows) {
      const r = who.get(id);
      if (!r) continue;
      const h: HasRng = { rng: hash(`${g.seed}|whale|${id}|${x.event}|${season}`) },
        miles = len * (out ? 0.1 + rand(h) * 0.75 : 1),
        mph = ev.speed / (1 + rivalPace(h, r, surf) / 100),
        like = CARS.find((c) => c.id === fieldCar(r.car)?.[2])?.price ?? 15000,
        // Nobody else's car is as good as the day they bought it either.
        worth = like * (0.6 + ((hash(`${id}|${r.car}`) >>> 0) % 1000) / 2200);
      const s = by.get(id) ?? { starts: 0, miles: 0, hours: 0, worth: 0 };
      by.set(id, { starts: s.starts + 1, miles: s.miles + miles, hours: s.hours + miles / mph, worth: s.worth + miles * net(worth) });
    }
  }
  return by;
}
export function whaleTable(g: GameState, season = yearOf(g.day)): WhaleRow[] {
  const who = new Map(g.rivals.map((r) => [r.id, r])),
    rows = [...others(g, season)].map(([id, s]) => row(id, who.get(id)!.name, who.get(id)!.car, s)),
    mine = g.reports.filter((r) => r.season === season && whaleOf(r));
  if (mine.length)
    rows.push(
      row(
        YOU,
        g.driver,
        mine[mine.length - 1].carName,
        mine.reduce(
          (s, r) => ({
            starts: s.starts + 1,
            miles: s.miles + r.miles,
            hours: s.hours + r.time / 3600,
            worth: s.worth + r.miles * net(worthOf(r)),
          }),
          { starts: 0, miles: 0, hours: 0, worth: 0 },
        ),
      ),
    );
  return rows.sort((a, b) => b.factor - a.factor);
}

/* ---------- The other two ---------- */
export interface Helper {
  name: string;
  /** Whose car, for crew. */
  of?: string;
  n: number;
  yours: boolean;
}
const person = (h: HasRng) => `${pick(h, FIRST)} ${pick(h, LAST)}`;
/** Crew 4 Champio: stage miles done by the cars they looked after. People who are paid properly for it do not count. */
export function crewTable(g: GameState, season = yearOf(g.day)): Helper[] {
  const mine: Record<string, number> = {},
    who = new Map(g.rivals.map((r) => [r.id, r]));
  for (const r of g.reports) if (r.season === season) for (const p of r.crew) mine[p] = (mine[p] ?? 0) + r.miles;
  return [
    ...Object.entries(mine)
      .filter((x) => x[1] > 0)
      .map(([name, n]) => ({ name, of: g.driver, n, yours: true })),
    ...[...others(g, season)]
      .filter(([id]) => !who.get(id)!.national)
      .map(([id, s]) => ({ name: person({ rng: hash(`${g.seed}|wrench|${id}`) }), of: who.get(id)!.name, n: s.miles, yours: false })),
  ].sort((a, b) => b.n - a.n);
}
/** Weekends you gave to somebody else's rally this season. */
export const given = (g: GameState, season = yearOf(g.day)) =>
  g.trainingLog.filter((t) => t.text.startsWith('Volunteered') && yearOf(t.day) === season).length;
/** Volunteerer Champio: weekends spent in a folding chair so that other people can drive. */
export function volunteerTable(g: GameState, season = yearOf(g.day)): Helper[] {
  const from = dayFrom(season, 0, 1),
    gone = clamp((g.day - from) / (dayFrom(season + 1, 0, 1) - from), 0, 1),
    rows: Helper[] = [];
  for (let i = 0; i < 14; i++) {
    const h = { rng: hash(`${g.seed}|marshal|${i}`) },
      name = person(h),
      year = { rng: hash(`${g.seed}|marshal|${i}|${season}`) },
      n = Math.floor((1 + rand(year) * 4.6) * gone);
    if (n) rows.push({ name, n, yours: false });
  }
  const n = given(g, season);
  if (n) rows.push({ name: g.driver, n, yours: true });
  return rows.sort((a, b) => b.n - a.n || Number(b.yours) - Number(a.yours));
}

/** The year is over. Whoever has the highest number wins. */
export function closeWhale(g: GameState, season: number) {
  const t = whaleTable(g, season),
    i = t.findIndex((r) => r.you),
    crew = crewTable(g, season)[0],
    vol = volunteerTable(g, season)[0];
  if (!t.length) return;
  (g.whales ??= []).push({
    season,
    name: t[0].name,
    car: t[0].car,
    factor: t[0].factor,
    of: t.length,
    you: i < 0 ? null : { pos: i + 1, factor: t[i].factor },
    crew: crew && { name: crew.name, yours: crew.yours },
    vol: vol && { name: vol.name, yours: vol.yours },
  });
  const won = i === 0;
  if (won) g.milestones.champio ??= g.day;
  if (i < 0 && !vol?.yours) return;
  mail(
    g,
    'MudWhale',
    won ? 'You are the Super Champio' : vol?.yours ? 'You are the Volunteerer Champio' : `${season} Super Champio`,
    [
      i < 0
        ? ''
        : won
          ? `The highest WhaleFactor of ${season} is yours, at ${t[0].factor.toFixed(2)}. There is no trophy, no prize money and nobody to complain to. You may put a crown on the whale.`
          : `${t[0].name} wins ${season} with a WhaleFactor of ${t[0].factor.toFixed(2)}, in the ${t[0].car}. Yours was ${t[i].factor.toFixed(2)}, P${i + 1} of ${t.length}. Drive further, drive faster, or own a worse car.`,
      crew?.yours ? `${crew.name} is the Crew 4 Champio, for keeping you going.` : '',
      vol?.yours ? 'You gave up more weekends for other people than anybody, which makes you the Volunteerer Champio.' : '',
      'Good luck!',
    ]
      .filter(Boolean)
      .join(' '),
    won || crew?.yours || vol?.yours ? 'good' : 'info',
  );
}
/** Last year's winner, until somebody else is. */
export const crowned = (g: GameState) => g.whales?.[g.whales.length - 1]?.you?.pos === 1;
