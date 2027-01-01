import { CARS } from '../data/cars';
import { fieldCar } from '../data/entries';
import { EVENTS } from '../data/events';
import { FIRST, LAST } from '../data/names';
import { YOU } from './champ';
import { mail, refuse } from './core';
import { yearOf } from './dates';
import { eventIn } from './editions';
import { mainGround, rivalPace } from './rivals';
import { hash, pick, rand, type HasRng } from './rng';
import type { EventReport, GameState } from './types';

/* The MudWhale Super Champio. No classes, no sanctioning body, no rules, one formula. The name is used with permission.
   It works the way the real one does: you tell them what your car is worth, every rally gives you a WhaleFactor, and the
   season is all of them added up. Co-drivers and crew get what their car got. Volunteers get the best of the weekend. */

/** What the cage, seats, belts and bottles are worth. They come off the value of the car. Under twice this, half of it is safety. */
export const SAFETY = 3000;
/** The dollar is so that a car worth nothing does not win forever. */
export const net = (worth: number) => Math.max(1, worth < SAFETY * 2 ? worth / 2 : worth - SAFETY);
export const whaleFactor = (miles: number, mph: number, value: number) => (miles * mph) / value;
/** What the car was worth when it got there. Reports from before this have to guess. */
const worthOf = (r: EventReport) => r.worth ?? CARS.find((c) => r.carName?.includes(c.short))?.price ?? 9000;
/** One weekend. */
export interface Weekend {
  event: string;
  miles: number;
  mph: number;
  value: number;
  factor: number;
}
export interface WhaleRow {
  id: string;
  name: string;
  car: string;
  miles: number;
  /** What they last said the car was worth. */
  value: number;
  factor: number;
  you: boolean;
  each: Weekend[];
}
/** Somebody who was not driving. */
export interface Helper {
  name: string;
  /** Whose car. */
  of?: string;
  /** Rallies they were at. */
  n: number;
  factor: number;
  yours: boolean;
}
export interface WhaleSeason {
  drivers: WhaleRow[];
  codrivers: Helper[];
  crew: Helper[];
  volunteers: Helper[];
}
/** One weekend's worth, if they got anywhere. */
export function whaleOf(r: EventReport): Weekend | null {
  if (!(r.miles > 0 && r.time > 0)) return null;
  const mph = r.miles / (r.time / 3600),
    value = net(worthOf(r));
  return { event: r.event, miles: r.miles, mph, value, factor: whaleFactor(r.miles, mph, value) };
}
/** You are in it once you have told them what the car is worth. It covers the rallies you have already done. */
export function sendValue(g: GameState) {
  if (g.whaleIn) refuse('They have your number.');
  g.whaleIn = true;
}
const row = (id: string, name: string, car: string, each: Weekend[]): WhaleRow => ({
  id,
  name,
  car,
  miles: each.reduce((s, x) => s + x.miles, 0),
  value: each[each.length - 1].value,
  factor: each.reduce((s, x) => s + x.factor, 0),
  you: id === YOU,
  each,
});
const person = (h: HasRng) => `${pick(h, FIRST)} ${pick(h, LAST)}`;
const roll = (s: string) => rand({ rng: hash(s) });
/** What the others did in a season, worked out from who was where and who got home. Plenty never send in a value. */
function others(g: GameState, season: number): WhaleRow[] {
  const by = new Map<string, Weekend[]>(),
    who = new Map(g.rivals.map((r) => [r.id, r]));
  for (const x of g.rounds) {
    if (x.season !== season) continue;
    const ev = eventIn(g, x.event, season),
      len = (x.level === 'national' && ev.national ? ev.national : ev.regional).miles,
      surf = mainGround(ev);
    for (const [id, , out] of x.rows) {
      const r = who.get(id);
      if (!r || roll(`${g.seed}|whale|${id}`) > 0.65) continue;
      const h: HasRng = { rng: hash(`${g.seed}|whale|${id}|${x.event}|${season}`) },
        miles = len * (out ? 0.1 + rand(h) * 0.75 : 1),
        mph = ev.speed / (1 + rivalPace(h, r, surf) / 100),
        like = CARS.find((c) => c.id === fieldCar(r.car)?.[2])?.price ?? 15000,
        // People round off, and remember what they paid.
        value = Math.round(net(like * (1 + roll(`${id}|${r.car}|worth`) * 0.6)) / 500) * 500;
      if (!by.has(id)) by.set(id, []);
      by.get(id)!.push({ event: x.event, miles, mph, value, factor: whaleFactor(miles, mph, value) });
    }
  }
  return [...by].map(([id, each]) => row(id, who.get(id)!.name, who.get(id)!.car, each));
}
const sum = (m: Map<string, Helper>, name: string, factor: number, of?: string) => {
  const p = m.get(name) ?? { name, of, n: 0, factor: 0, yours: true };
  p.n++;
  p.factor += factor;
  m.set(name, p);
};
const best = (a: { factor: number }, b: { factor: number }) => b.factor - a.factor;
/** Rallies you gave a weekend to this season. */
export const given = (g: GameState, season = yearOf(g.day)) =>
  g.trainingLog
    .filter((t) => t.text.startsWith('Volunteered at ') && yearOf(t.day) === season)
    .map((t) => EVENTS.find((e) => t.text.startsWith(`Volunteered at ${e.name}:`))?.id ?? '');

export function whaleSeason(g: GameState, season = yearOf(g.day)): WhaleSeason {
  const rest = others(g, season),
    drivers = [...rest],
    mine = g.reports.filter((r) => r.season === season && whaleOf(r)).sort((a, b) => a.start - b.start),
    co = new Map<string, Helper>(),
    crew = new Map<string, Helper>();
  if (g.whaleIn && mine.length) {
    drivers.push(
      row(
        YOU,
        g.driver,
        mine[mine.length - 1].carName,
        mine.map((r) => whaleOf(r)!),
      ),
    );
    for (const r of mine) {
      const f = whaleOf(r)!.factor;
      if (r.codriver) sum(co, r.codriver, f, g.driver);
      for (const p of r.crew) sum(crew, p, f, g.driver);
    }
  }
  // The best of each weekend is what it was worth to stand at a junction for it.
  const top = new Map<string, number>();
  for (const x of g.rounds) if (x.season === season) top.set(x.event, 0);
  for (const d of drivers) for (const x of d.each) top.set(x.event, Math.max(top.get(x.event) ?? 0, x.factor));
  const least = Math.min(...[...top.values()].filter((v) => v > 0)),
    worth = (id: string) => top.get(id) || (Number.isFinite(least) ? least : 0),
    volunteers: Helper[] = [];
  for (let i = 0; i < 36; i++) {
    const keen = 0.03 + roll(`${g.seed}|marshal|${i}`) ** 2 * 0.3,
      at = [...top.keys()].filter((id) => roll(`${g.seed}|marshal|${i}|${season}|${id}`) < keen);
    if (at.length)
      volunteers.push({
        name: person({ rng: hash(`${g.seed}|orange vest|${i}`) }),
        n: at.length,
        factor: at.reduce((s, id) => s + worth(id), 0),
        yours: false,
      });
  }
  const gave = given(g, season);
  if (gave.length) volunteers.push({ name: g.driver, n: gave.length, factor: gave.reduce((s, id) => s + worth(id), 0), yours: true });
  const seat = (d: WhaleRow, k: string): Helper => ({
    name: person({ rng: hash(`${g.seed}|${k}|${d.id}`) }),
    of: d.name,
    n: d.each.length,
    factor: d.factor,
    yours: false,
  });
  return {
    drivers: drivers.sort(best),
    codrivers: [...co.values(), ...rest.map((d) => seat(d, 'notes'))].sort(best),
    // Most crews have no idea that they are in anything.
    crew: [...crew.values(), ...rest.filter((d) => roll(`${g.seed}|crewed|${d.id}`) < 0.25).map((d) => seat(d, 'wrench'))].sort(best),
    volunteers: volunteers.sort(best),
  };
}

/** The year is over. Whoever has the highest number wins. */
export function closeWhale(g: GameState, season: number) {
  const s = whaleSeason(g, season),
    t = s.drivers,
    i = t.findIndex((r) => r.you),
    first = (x?: Helper) => x && { name: x.name, yours: x.yours },
    co = first(s.codrivers[0]),
    crew = first(s.crew[0]),
    vol = first(s.volunteers[0]);
  if (!t.length) return;
  (g.whales ??= []).push({
    season,
    name: t[0].name,
    car: t[0].car,
    factor: t[0].factor,
    of: t.length,
    you: i < 0 ? null : { pos: i + 1, factor: t[i].factor },
    co,
    crew,
    vol,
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
          ? `The highest WhaleFactor of ${season} is yours, at ${t[0].factor.toFixed(3)}. There is no trophy, no prize money and nobody to complain to. You may put a crown on the whale.`
          : `${t[0].name} wins ${season} with a WhaleFactor of ${t[0].factor.toFixed(3)}, in the ${t[0].car}. Yours was ${t[i].factor.toFixed(3)}, P${i + 1} of ${t.length}. Drive further, drive faster, or own a worse car.`,
      co?.yours ? `${co.name} is the Codriver Champio, for sitting next to you.` : '',
      crew?.yours ? `${crew.name} is the Crew 4 Champio, for keeping you going.` : '',
      vol?.yours ? 'Nobody spent better weekends standing at a junction, which makes you the Volunteerer Champio.' : '',
      'Good luck!',
    ]
      .filter(Boolean)
      .join(' '),
    won || co?.yours || crew?.yours || vol?.yours ? 'good' : 'info',
  );
}
/** Last year's winner, until somebody else is. */
export const crowned = (g: GameState) => g.whales?.[g.whales.length - 1]?.you?.pos === 1;
