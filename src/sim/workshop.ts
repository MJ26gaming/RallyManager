import { PLACES, TOOLS, type HomePlace, type Place, type PlaceId, type ToolId } from '../data/workshop';
import type { CompKey } from '../data/cars';
import { atHome, boss, costIndex, mail, pay, post, refuse, rentNow } from './core';
import { fmtDay, ymd } from './dates';
import { chance, clamp, pick } from './rng';
import type { GameState, Person } from './types';

/** Careers from before workshops had a garage and could weld in it. */
const OLD: NonNullable<GameState['place']> = { home: 'garage', rent: null, tools: ['impact', 'welder'] };
export const placeOf = (g: GameState) => g.place ?? OLD;
const edit = (g: GameState) => (g.place ??= { ...OLD, tools: [...OLD.tools] });
export function where(g: GameState): Place {
  const p = placeOf(g);
  return PLACES[boss(g) ? 'shop' : (p.rent ?? p.home)];
}
/** Somebody you know well enough to weld for you. */
export const friendWelder = (g: GameState): Person | undefined =>
  g.people.find((p) => (p.job === 'Welder' || p.job === 'Machinist') && p.rel >= 55);
export const hasTool = (g: GameState, t: ToolId) => placeOf(g).tools.includes(t) || where(g).tools.includes(t);
export const canWeld = (g: GameState) => where(g).weld && (hasTool(g, 'welder') || !!friendWelder(g));
export const weldBlock = (g: GameState) =>
  canWeld(g) ? undefined : where(g).weld ? 'Needs a welder, or a friend with one' : 'You cannot weld in a parking space';
export const freezing = (g: GameState) => where(g).outdoors && [11, 0, 1].includes(ymd(g.day).m);
/** How much longer a job takes here than in a plain garage with good hand tools. */
export function effort(g: GameState, comp?: CompKey) {
  return (
    (1 / where(g).speed) *
    (freezing(g) ? 1.3 : 1) *
    (hasTool(g, 'impact') ? 0.95 : 1.08) *
    ((comp === 'engine' || comp === 'drivetrain') && hasTool(g, 'hoist') ? 0.75 : 1)
  );
}
export const jobHours = (g: GameState, base: number, comp?: CompKey) => Math.max(0.5, Math.round(base * effort(g, comp) * 2) / 2);

export function rent(g: GameState, id: 'shared' | 'unit' | 'pro' | null) {
  atHome(g);
  if (boss(g)) refuse('You already have a shop.');
  const p = edit(g);
  if (p.rent === id) refuse('You are already there.');
  const to = id ?? p.home;
  if (g.cars.length > PLACES[to].cars) refuse(`There is only room for ${PLACES[to].cars} there.`);
  const was = p.rent,
    back = was ? rentNow(g) : 0;
  p.rent = id;
  if (id) {
    const due = rentNow(g);
    if (due * 2 > g.cash) {
      p.rent = was;
      refuse('They want the first month and a deposit, in cash.');
    }
    pay(g, 'Workshop', due * 2, `${PLACES[id].name}, first month and deposit`);
  }
  if (back) post(g, 'Workshop', back, 'Workshop deposit returned');
}
export const rentFor = (g: GameState, id: PlaceId) => rentNow({ ...g, place: { ...placeOf(g), rent: id as 'shared' } });
export function buyTool(g: GameState, id: ToolId) {
  atHome(g);
  const t = TOOLS.find((x) => x.id === id)!;
  if (placeOf(g).tools.includes(id)) refuse('You own one.');
  pay(g, 'Workshop', t.price, t.name);
  edit(g).tools = [...placeOf(g).tools, id];
}
export const toolResale = (id: ToolId) => Math.round(TOOLS.find((x) => x.id === id)!.price * 0.055) * 10;
export function sellTool(g: GameState, id: ToolId) {
  atHome(g);
  if (!placeOf(g).tools.includes(id)) refuse('You do not own one.');
  edit(g).tools = placeOf(g).tools.filter((x) => x !== id);
  post(g, 'Workshop', toolResale(id), `Sold: ${TOOLS.find((x) => x.id === id)!.name.toLowerCase()}`);
}
/** Called when the job changes: the campus shop goes with the degree, and a shop of your own replaces a rental. */
export function jobMoved(g: GameState) {
  const p = g.place;
  if (!p) return;
  if (p.rent === 'campus' && g.job.id !== 'student') {
    p.rent = null;
    mail(
      g,
      'Campus shop',
      'Your key card expires Friday',
      `Take the car and anything with your name on it. You are back to working in ${PLACES[p.home].name.toLowerCase()}.`,
      'bad',
    );
  } else if (p.rent && boss(g)) {
    const back = Math.round((PLACES[p.rent].rent * (0.4 + 0.6 * costIndex(g))) / 5) * 5;
    p.rent = null;
    if (back) post(g, 'Workshop', back, 'Workshop deposit returned');
  }
}
export const HOMES: HomePlace[] = ['garage', 'driveway', 'apartment'];

/* ---------- Saturday help ---------- */
export const PIZZA = 24;
export const helpOdds = (g: GameState, p: Person) =>
  clamp(0.1 + (p.rel - 30) * 0.014 - p.asks.filter((a) => g.day - a < 60).length * 0.12 + (p.flex - 50) * 0.002, 0, 0.95);
export function askHelp(g: GameState, id: string) {
  atHome(g);
  const p = g.people.find((x) => x.id === id) ?? refuse('Nobody by that name.');
  if (p.rel < 35) refuse('You do not know them well enough for that.');
  if (g.helpers?.some((h) => h.id === id)) refuse('Already asked.');
  let d = g.day + 1;
  while (ymd(d).w !== 6) d++;
  p.asks.push(g.day);
  const yes = chance(g, helpOdds(g, p));
  (g.helpers ??= []).push({ id, day: d, yes });
  if (yes)
    mail(
      g,
      p.name,
      `${fmtDay(d)}`,
      pick(g, ['I will be there at nine. Is there coffee?', 'Sure. I am not lying on gravel again, though.', 'Yes, if there is pizza.']),
      'good',
    );
  else
    mail(
      g,
      p.name,
      `${fmtDay(d)}`,
      pick(g, ['Cannot do Saturday, sorry.', 'I have a family thing. Real one this time.', 'My back is still recovering from last time.']),
    );
}
/** Extra hours from whoever turned up today. */
export function helpToday(g: GameState, jobs: boolean): number {
  const here = g.helpers?.filter((h) => h.day === g.day && h.yes) ?? [];
  if (g.helpers) g.helpers = g.helpers.filter((h) => h.day > g.day);
  let hours = 0;
  for (const h of here) {
    const p = g.people.find((x) => x.id === h.id);
    if (!p) continue;
    post(g, 'Workshop', -PIZZA, `Pizza and coffee for ${p.name.split(' ')[0]}`);
    if (!jobs) {
      p.rel = clamp(p.rel - 4);
      mail(g, p.name, 'So that was a Saturday', 'We stood around and looked at the car. Call me when there is something to do.', 'bad');
      continue;
    }
    const better = p.role === 'crew' && p.skill > g.skills.mechanic;
    hours += p.role === 'crew' ? 3 + p.skill * 0.05 : 3;
    p.rel = clamp(p.rel + (p.asks.filter((a) => g.day - a < 60).length > 2 ? -3 : 1.5));
    if (better) g.skills.mechanic = clamp(g.skills.mechanic + 0.5 * (1 - g.skills.mechanic / 100));
    else if (p.role === 'crew') p.skill = clamp(p.skill + 0.6);
    mail(
      g,
      p.name,
      'Good day in the garage',
      better ? 'You are getting better at this. Stop using pliers on everything.' : 'I learned something. Mostly about your vocabulary.',
      'info',
    );
  }
  return hours;
}
