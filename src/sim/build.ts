import { relabel, stamp } from './labels';
import { K } from '../data/constants';
import { STEP, STEPS, SWAP_BY_ID, swapFor, UP, UPS, type StepId, type StepWay, type UpId } from '../data/builds';
import { CAR_BY_ID, CLASS_NAME } from '../data/cars';
import { atHome, car as getCar, dealFactor, mail, pay, post, refuse, uid } from './core';
import { yearOf } from './dates';
import { chance, clamp, range } from './rng';
import { clean, faultsOf, inForce } from './tech';
import type { Car, GameState } from './types';
import { model, upPrice } from './vehicles';
import { hasTool, jobHours, weldBlock } from './workshop';

const round = (x: number) => Math.round(x / 10) * 10;
export const mine = (g: GameState, id: string) => {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (c.readyDay > g.day) refuse('The car has not arrived yet.');
  if (c.totalled) refuse('The shell is written off.');
  if (c.shopUntil > g.day) refuse('The car is still at the shop.');
  return c;
};
export const buildTask = (g: GameState, c: Car, ref: string) =>
  g.tasks.find((t) => t.car === c.id && t.kind === 'build' && (t.ref === ref || t.ref!.startsWith(`${ref}:`)));
const queue = (g: GameState, c: Car, ref: string, title: string, hours: number, wait: number) => {
  g.tasks.push({ id: uid(g, 'task'), kind: 'build', title, hours, done: 0, ready: g.day + wait, car: c.id, ref });
};

/* ---------- From a street car ---------- */
export const stepCost = (g: GameState, c: Car, id: StepId, w: StepWay) =>
  round(id === 'legs' ? model(c).parts.suspension * w.cost * dealFactor(g, 'parts') : w.cost);
/** The car is stripped first, then caged. */
export const stepOrder = (c: Car, id: StepId) =>
  id !== 'strip' && c.project?.includes('strip')
    ? 'Strip it first'
    : id !== 'strip' && id !== 'cage' && c.project?.includes('cage')
      ? 'The cage goes in first'
      : undefined;
/** Why a step cannot start yet. */
export function stepBlock(g: GameState, c: Car, id: StepId, w: StepWay): string | undefined {
  if (!c.project?.includes(id)) return 'Done';
  return stepOrder(c, id) ?? (w.weld ? weldBlock(g) : undefined);
}
export function startStep(g: GameState, carId: string, id: StepId, way: StepWay['id']) {
  const c = mine(g, carId),
    s = STEP[id],
    w = s.ways.find((x) => x.id === way) ?? refuse('No such option.'),
    no = stepBlock(g, c, id, w);
  if (no) refuse(no);
  if (buildTask(g, c, `step:${id}`)) refuse('That is already on the list.');
  pay(g, 'Build', stepCost(g, c, id, w), `${s.name}, ${model(c).short}`, { car: c.id });
  queue(g, c, `step:${id}:${way}`, `${s.name}, ${model(c).short}`, jobHours(g, w.hours), w.wait);
}
/** Cheapest and dearest way to finish what is left, without tools or tires. */
export function toFinish(g: GameState, c: Car): { low: number; high: number; hours: number } {
  if (c.totalled) return { low: model(c).shell + 150, high: model(c).shell + 150, hours: Math.round(130 - g.skills.mechanic * 0.5) };
  let low = K.certify,
    high = K.certify,
    hours = 0;
  for (const s of STEPS)
    if (c.project?.includes(s.id)) {
      const cost = s.ways.map((w) => stepCost(g, c, s.id, w));
      low += Math.min(...cost);
      high += Math.max(...cost);
      hours += jobHours(g, s.ways[0].hours);
    }
  return { low, high, hours: Math.round(hours) };
}
function stepDone(g: GameState, c: Car, id: StepId, way: string) {
  const mech = g.skills.mechanic;
  c.project = c.project!.filter((x) => x !== id);
  const fault = (f: 'belts' | 'ext' | 'seat' | 'cage') => {
    clean(c, f);
    c.faults!.push({ id: f, known: false });
  };
  let note = 'One less thing on the list.';
  if (id === 'strip') {
    const x = c.comps.chassis;
    x.err = 3;
    x.known = x.cond;
    note =
      x.cond < 52
        ? 'There is rust where the seats bolt down. Plan on some sheet metal.'
        : 'Better than it had any right to be. Two bags of trash, one toy dinosaur.';
  }
  if (id === 'cage') {
    const x = c.comps.chassis;
    x.cond = x.known = clamp(x.cond + 20, 62, 94);
    x.miles = 0;
    if (way === 'home' && chance(g, clamp((72 - mech) / 140, 0.06, 0.4))) fault('cage');
    note =
      way === 'home'
        ? 'It fits, it is in, and your garage smells like a shipyard.'
        : 'The cage builder sent photos of every weld. You have looked at them more than once.';
  }
  if (id === 'safety') {
    relabel(c, 'belts', g.day);
    relabel(c, 'ext', g.day);
  }
  if (id === 'safety' && way === 'used') {
    if (chance(g, 0.4)) fault('belts');
    if (chance(g, 0.35)) fault('ext');
    if (chance(g, 0.15)) fault('seat');
    stamp(c, g.day);
  }
  if (id === 'legs') {
    const x = c.comps.suspension;
    x.cond = x.known = clamp(range(g, 84, 94));
    x.err = 4;
    x.miles = 0;
    x.quality = 1;
    note = 'It sits two inches higher and looks surprised.';
  }
  if (id === 'wiring' && !hasTool(g, 'scan') && chance(g, 0.2)) {
    c.faults = [...faultsOf(c).filter((f) => f.id !== 'kill'), { id: 'kill', known: false }];
    note = 'Everything works. One wire was left over.';
  }
  g.skills.mechanic = clamp(mech + (way === 'shop' ? 0.1 : 1.3) * (1 - mech / 100));
  if (c.project.length) {
    mail(
      g,
      'Garage',
      `Done: ${STEP[id].name.toLowerCase()}`,
      `${note} ${c.project.length} step${c.project.length === 1 ? '' : 's'} to go on the ${model(c).short}.`,
      'good',
    );
    return;
  }
  delete c.project;
  c.built = true;
  post(g, 'Safety & license', -K.certify, 'First logbook inspection', { car: c.id });
  c.certPaid = yearOf(g.day);
  for (const f of faultsOf(c)) if (chance(g, 0.85)) f.known = true;
  const bad = faultsOf(c).filter((f) => f.known && inForce(f.id, g.day));
  if (bad.length)
    mail(
      g,
      'Technical inspector',
      'Nearly a rally car',
      `You built a good one. There ${bad.length === 1 ? 'is one thing' : `are ${bad.length} things`} to sort out before I sign the logbook. See the garage page, then bring it back. No charge for the second look.`,
    );
  else {
    c.cert = yearOf(g.day);
    mail(
      g,
      'Technical inspector',
      'Logbook number issued',
      `The ${model(c).short} is a rally car now. It has a number and everything. Your name is on the first line.`,
      'good',
    );
  }
  c.history.push({ day: g.day, text: 'Built from a street car. First logbook inspection.' });
}

/* ---------- Name and paint ---------- */
export const PAINT: [string, string][] = [
  ['#e9e9e4', 'Refrigerator white'],
  ['#c8741f', 'Traffic cone'],
  ['#c9a93b', 'School bus'],
  ['#256b41', 'Tractor green'],
  ['#1f4e9a', 'Tarp blue'],
  ['#8e1f24', 'Barn red'],
  ['#d98aa6', 'Pink, on purpose'],
  ['#3a3f42', 'Primer'],
];
export const PAINT_COST = 110;
export function paintCar(g: GameState, carId: string, hex: string) {
  const c = mine(g, carId),
    p = PAINT.find((x) => x[0] === hex) ?? refuse('No such color.');
  if (c.paint === hex) refuse('It is that color already.');
  pay(g, 'Build', PAINT_COST, `Rattle cans, ${p[1].toLowerCase()}`, { car: c.id });
  c.paint = hex;
  delete c.odd;
  delete c.mud;
  c.history.push({ day: g.day, text: `Painted ${p[1].toLowerCase()}, with rattle cans.` });
}
export function nameCar(g: GameState, carId: string, name: string) {
  const c = getCar(g, carId) ?? refuse('No such car.');
  c.nick = name.trim().slice(0, 24);
}

/* ---------- Upgrades and swaps ---------- */
export const upsFor = (c: Car) => UPS.filter((u) => u.fits(CAR_BY_ID[c.model]));
export const upCost = (g: GameState, c: Car, id: UpId) => round(upPrice(CAR_BY_ID[c.model], UP[id]) * dealFactor(g, 'parts'));
export function fitUpgrade(g: GameState, carId: string, id: UpId) {
  const c = mine(g, carId),
    u = UP[id];
  if (!u.fits(CAR_BY_ID[c.model])) refuse('That does not fit this car.');
  if (c.kit?.includes(id)) refuse('It already has one.');
  if (buildTask(g, c, `up:${id}`)) refuse('That is already on the list.');
  pay(g, 'Build', upCost(g, c, id), `${u.name}, ${model(c).short}`, { car: c.id });
  queue(g, c, `up:${id}`, `${u.name}, ${model(c).short}`, jobHours(g, u.hours), u.wait);
}
/** The class this car would run in with its swap. */
export const swapClass = (c: Car) => {
  const s = swapFor(c.model),
    m = CAR_BY_ID[c.model];
  return s ? (s.cls[m.cls] ?? m.cls) : m.cls;
};
export const swapQuote = (g: GameState, c: Car, shop: boolean) => {
  const s = swapFor(c.model)!,
    parts = s.cost * dealFactor(g, 'parts');
  return shop
    ? { cost: round(parts + s.hours * 0.7 * K.shopRate * dealFactor(g, 'labor')), hours: 3, wait: s.wait + 32 }
    : { cost: round(parts), hours: jobHours(g, s.hours, 'engine'), wait: s.wait };
};
export function orderSwap(g: GameState, carId: string, shop: boolean) {
  const c = mine(g, carId),
    s = swapFor(c.model) ?? refuse('Nobody makes the mounts for that.');
  if (c.swap) refuse('It has been swapped already.');
  if (buildTask(g, c, 'swap')) refuse('That is already on the list.');
  if (c.project?.length) refuse('Finish the car first.');
  if (!shop) {
    const no = weldBlock(g);
    if (no) refuse(no);
  }
  const q = swapQuote(g, c, shop);
  pay(g, 'Build', q.cost, `${s.name}, ${model(c).short}`, { car: c.id });
  queue(g, c, `swap:${s.id}:${shop ? 'shop' : 'home'}`, `${s.name}, ${model(c).short}`, q.hours, q.wait);
}
export function finishBuild(g: GameState, c: Car, ref: string) {
  const [what, id, way] = ref.split(':');
  if (what === 'step') {
    stepDone(g, c, id as StepId, way);
    return;
  }
  if (what === 'up') {
    (c.kit ??= []).push(id as UpId);
    g.skills.mechanic = clamp(g.skills.mechanic + 0.5 * (1 - g.skills.mechanic / 100));
    if (id === 'dampers') {
      const x = c.comps.suspension;
      x.cond = x.known = Math.max(x.cond, 92);
      x.err = 3;
      x.miles = 0;
    }
    c.history.push({ day: g.day, text: `${UP[id as UpId].name} fitted.` });
    mail(g, 'Garage', `Fitted: ${UP[id as UpId].name.toLowerCase()}`, UP[id as UpId].note, 'good');
    return;
  }
  const was = model(c).cls,
    s = SWAP_BY_ID[id],
    x = c.comps.engine;
  c.swap = id;
  x.cond = way === 'shop' ? range(g, 78, 90) : range(g, 62, 84);
  x.known = clamp(x.cond + range(g, -7, 7));
  x.err = 8;
  x.miles = 0;
  x.quality = 1;
  if (way === 'home') g.skills.mechanic = clamp(g.skills.mechanic + 2.5 * (1 - g.skills.mechanic / 100));
  const now = model(c).cls;
  c.history.push({ day: g.day, text: `${s.name} went in.` });
  mail(g, 'Garage', 'It started', `${s.note}${now !== was ? ` The car runs in ${CLASS_NAME[now]} from here on.` : ''}`, 'good');
}

/* ---------- The crowd ---------- */
/** Small prizes for bringing something nobody expected. Called when the car finishes. */
export function spirit(g: GameState, c: Car, where: string) {
  if (c.built) g.milestones.homebuilt ??= g.day;
  const fan = (model(c).fan ?? 0) + (c.built ? 0.3 : 0);
  if (fan < 0.8 || !chance(g, fan * 0.11)) return;
  g.milestones.spirit ??= g.day;
  g.rep = clamp(g.rep + 2.5);
  c.history.push({ day: g.day, text: `Spirit award at ${where}.` });
  mail(
    g,
    'Event organizer',
    'Spirit of the rally award',
    `The volunteers voted. It was not close. ${c.nick || `The ${model(c).short}`} gets a trophy made from a brake rotor and a round of applause from people in orange vests.`,
    'good',
  );
}
