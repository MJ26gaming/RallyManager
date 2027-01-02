import { scandal } from './decals';
import { CLASS_NAME, type ClassKey } from '../data/cars';
import { K } from '../data/constants';
import { FAULT, FAULTS, type Fault, type FaultId } from '../data/faults';
import { atHome, car as getCar, mail, pay, post, refuse, uid } from './core';
import { dayFrom, yearOf } from './dates';
import { lapse, relabel } from './labels';
import { eventOf } from './plan';
import { chance, clamp, type HasRng } from './rng';
import { nationalWeekend } from './tires';
import { model } from './vehicles';
import { canWeld, jobHours } from './workshop';
import type { Car, Entry, GameState, Rally } from './types';

/* ---------- The car ---------- */
export const faultsOf = (c: Car) => c.faults ?? [];
export const has = (c: Car, id: FaultId) => faultsOf(c).some((f) => f.id === id);
export const clean = (c: Car, id: FaultId) => {
  c.faults = faultsOf(c).filter((f) => f.id !== id);
};
/** Some rules have a start date. */
export const inForce = (id: FaultId, day: number) => day >= (FAULT[id].from ?? 0);
const applies = (f: Fault, cls: ClassKey) => !f.cls || f.cls.includes(cls);
/** Parts on the car that break the rules of the class it runs in. */
export const illegal = (c: Car, cls: ClassKey = model(c).cls) =>
  faultsOf(c).filter((f) => FAULT[f.id].kind === 'class' && applies(FAULT[f.id], cls));
export const gainOf = (c: Car) => faultsOf(c).reduce((s, f) => s + (FAULT[f.id].gain ?? 0), 0);
export const certified = (c: Car, year: number) => c.cert === year;
/** What a used car hides, by how well it was looked after. */
export function usedFaults(g: HasRng, c: Car, level: number): NonNullable<Car['faults']> {
  const k = level > 74 ? 0.5 : level > 60 ? 1 : 1.45;
  return FAULTS.filter((f) => applies(f, model(c).cls) && !(f.id === 'brace' && c.year >= 2011))
    .map((f) => ({ f, hit: chance(g, f.odds * k) }))
    .filter((x) => x.hit)
    .map(({ f }) => ({ id: f.id, known: false }));
}
/** Look a car over closely. Illegal parts are harder to notice than old belts. */
export function expose(g: GameState, c: Car) {
  for (const f of faultsOf(c)) if (chance(g, FAULT[f.id].kind === 'class' ? 0.75 : 0.95)) f.known = true;
}
/* ---------- At home ---------- */
const ready = (g: GameState, id: string) => {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (c.readyDay > g.day) refuse('The car has not arrived yet.');
  if (c.totalled) refuse('There is nothing left to inspect.');
  if (c.project?.length) refuse('It is still a street car. Finish building it first.');
  return c;
};
export const certFee = (g: GameState, c: Car) => (c.certPaid === yearOf(g.day) ? 0 : K.certify);
export function certify(g: GameState, id: string) {
  const c = ready(g, id),
    y = yearOf(g.day),
    fee = certFee(g, c);
  if (certified(c, y)) refuse(`Already signed off for ${y}.`);
  if (fee) pay(g, 'Safety & license', fee, `Annual inspection, ${model(c).short}`, { car: c.id });
  c.certPaid = y;
  lapse(c, g.day);
  expose(g, c);
  const bad = faultsOf(c).filter((f) => f.known && inForce(f.id, g.day));
  if (bad.length) {
    mail(
      g,
      'Technical inspector',
      'Not this time',
      `Before I sign: ${bad.map((f) => FAULT[f.id].name.toLowerCase()).join('; ')}. Bring it back when that is done. No charge for the second look.`,
      'bad',
    );
    return false;
  }
  c.cert = y;
  c.history.push({ day: g.day, text: `Passed the ${y} annual inspection.` });
  mail(
    g,
    'Technical inspector',
    `Signed off for ${y}`,
    'Logbook stamped. Rally inspectors will mostly wave you through, at least the friendly ones.',
    'good',
  );
  return true;
}
export function orderFix(g: GameState, id: string, fault: FaultId, fit = false) {
  const c = ready(g, id),
    f = FAULT[fault],
    ref = `${fit ? 'fit' : 'fix'}:${fault}`;
  if (c.shopUntil > g.day) refuse('The car is still at the shop.');
  if (g.tasks.some((t) => t.car === id && t.ref?.endsWith(`:${fault}`))) refuse('That is already on the list.');
  if (fit === has(c, fault)) refuse(fit ? 'It already has that.' : 'That is already sorted.');
  if (fit && (f.kind !== 'class' || !applies(f, model(c).cls))) refuse('That would not help in your class.');
  const out = f.weld && !canWeld(g);
  pay(
    g,
    'Repairs',
    fit ? f.fit! : f.cost + (out ? 380 : 0),
    `${fit ? 'Parts nobody needs to know about' : `To fix: ${f.name.toLowerCase()}`}, ${model(c).short}`,
    { car: id },
  );
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'comply',
    title: fit ? `Quiet work on the ${model(c).short}` : `${f.name}, ${model(c).short}`,
    hours: out ? 2 : jobHours(g, f.hours),
    done: 0,
    ready: g.day + (out ? 9 : 0),
    car: id,
    ref,
  });
}
export function finishFix(g: GameState, c: Car, ref: string) {
  const [how, id] = ref.split(':') as ['fix' | 'fit' | 'two' | 'service', FaultId];
  clean(c, id);
  relabel(c, id, g.day, how === 'two' ? 2 : undefined);
  if (how === 'fit') {
    c.faults!.push({ id, known: true });
    mail(g, 'Garage', 'It is done', `The ${model(c).short} is about ${FAULT[id].gain}% quicker. You closed the garage door to do it.`);
  } else
    mail(
      g,
      'Garage',
      `Sorted: ${FAULT[id].name.toLowerCase()}`,
      certified(c, yearOf(g.day)) ? 'One less thing for an inspector to find.' : 'One less thing between you and a signed logbook.',
      'good',
    );
}

/* ---------- At the rally ---------- */
/** How hard the inspectors look, 0 to 1. */
export function strictness(g: GameState, e: Pick<Entry, 'event' | 'level' | 'season'>) {
  const ev = eventOf(g, e);
  return e.level === 'national'
    ? 0.95
    : nationalWeekend(g, e)
      ? 0.72
      : ev.series === 'NRS'
        ? 0.3
        : (ev.series === 'CRC' ? 0.55 : 0.48) - (ev.field < 40 ? 0.1 : 0);
}
export const strictWord = (s: number) =>
  s > 0.9 ? 'National standard, with scales' : s > 0.65 ? 'Thorough' : s > 0.42 ? 'Reasonable' : 'Relaxed';
export const weekendClass = (g: GameState): ClassKey =>
  g.rally!.cls ?? model(getCar(g, g.entries.find((e) => e.id === g.rally!.entry)!.car)!).cls;
/** The check before the start. Returns what has to be right before you get a sticker. */
export function scrutineer(g: GameState, e: Entry, c: Car): { must: FaultId[]; noted: FaultId[] } {
  const s = strictness(g, e),
    full = !certified(c, yearOf(e.start)),
    must: FaultId[] = [],
    noted: FaultId[] = [];
  lapse(c, e.start);
  for (const x of faultsOf(c)) {
    const f = FAULT[x.id];
    if (f.kind === 'class' && !applies(f, model(c).cls)) continue;
    if (!x.due && !chance(g, clamp(f.seen * (full ? 0.55 + 0.5 * s : 0.15 + 0.45 * s), 0, 0.98))) continue;
    x.known = true;
    if (!inForce(x.id, e.start)) continue;
    if (x.due || f.must || f.kind === 'class' || chance(g, s * 0.9)) must.push(x.id);
    else {
      x.due = true;
      noted.push(x.id);
    }
  }
  return { must, noted };
}
const SITE = 1.35;
export const siteCost = (id: FaultId) => Math.round((FAULT[id].cost * SITE) / 5) * 5;
export const nightHours = (r: Rally) => 5 + 2.5 * (r.crew.length + (r.hands ?? 0)) - (r.nightUsed ?? 0);
const now = (g: GameState) => ({ r: g.rally!, c: getCar(g, g.entries.find((e) => e.id === g.rally!.entry)!.car)! });
const log = (r: Rally, t: string, tone?: 'good' | 'bad') => r.log.push({ h: 'Scrutineering', t, tone });
export function fixAtRally(g: GameState, id: FaultId) {
  const { r, c } = now(g),
    f = FAULT[id];
  if (!r.mustFix?.includes(id)) refuse('Nobody asked about that.');
  if (!f.site) refuse('That is not a service park job.');
  if (f.hours > nightHours(r)) refuse('There is not enough night left.');
  pay(g, 'Repairs', siteCost(id), `At scrutineering: ${f.name.toLowerCase()}`, { entry: r.entry, car: c.id });
  r.nightUsed = (r.nightUsed ?? 0) + f.hours;
  g.fatigue = clamp(g.fatigue + (f.hours * 2) / (1 + r.crew.length + (r.hands ?? 0)));
  clean(c, id);
  relabel(c, id, g.day);
  r.mustFix = r.mustFix!.filter((x) => x !== id);
  log(r, `${f.name}: fixed in the service park.`, 'good');
}
const soft = (c: Car, id: FaultId) => !FAULT[id].must && FAULT[id].kind === 'safety' && !faultsOf(c).find((f) => f.id === id)?.due;
export const pleadable = (g: GameState) => {
  const { r, c } = now(g);
  return r.pleaded ? [] : (r.mustFix ?? []).filter((id) => soft(c, id));
};
export const pleadOdds = (g: GameState) =>
  clamp(
    0.85 -
      strictness(
        g,
        g.entries.find((e) => e.id === g.rally!.entry)!,
      ) *
        0.8 +
      g.rep / 300,
    0.05,
    0.85,
  );
/** Promise to fix it before the next one. */
export function plead(g: GameState) {
  const { r, c } = now(g),
    ids = pleadable(g);
  if (!ids.length) refuse('There is nothing here they would let slide.');
  r.pleaded = true;
  if (!chance(g, pleadOdds(g))) {
    log(r, 'You promised to fix it by the next one. The inspector has heard that one.', 'bad');
    return false;
  }
  for (const f of faultsOf(c)) if (ids.includes(f.id)) f.due = true;
  r.mustFix = r.mustFix!.filter((x) => !ids.includes(x));
  log(r, 'You talked them round. It goes in the logbook, and it has to be fixed before your next rally.', 'good');
  return true;
}
export const openUp: Partial<Record<ClassKey, ClassKey>> = { L2WD: 'O2WD', NA4WD: 'O4WD', L4WD: 'O4WD' };
/** Run the weekend in the open class, where the extra parts are legal. */
export function moveUp(g: GameState) {
  const { r, c } = now(g),
    to = openUp[weekendClass(g)] ?? refuse('There is no class above this one.');
  const ok = (id: FaultId) => FAULT[id].kind === 'class' && !applies(FAULT[id], to);
  if (!r.mustFix?.some(ok)) refuse('That would not solve it.');
  r.cls = to;
  r.mustFix = r.mustFix!.filter((id) => !ok(id));
  log(r, `Moved to ${CLASS_NAME[to]} for the weekend. The ${model(c).short} is legal there, and outgunned.`);
}
/** After the finish, somebody may want a closer look. Returns why you were thrown out. */
export function teardown(g: GameState, e: Entry, c: Car, pos: number): string | null {
  const bad = illegal(c, weekendClass(g));
  if (!bad.length) return null;
  const s = strictness(g, e),
    base = s > 0.9 ? 0.2 : s > 0.65 ? 0.08 : 0.025;
  if (!chance(g, Math.min(0.8, base * (pos <= 3 ? 2.3 : 1) * (1 + 0.4 * (bad.length - 1))))) return null;
  return expel(g, e, c, bad, 'Post-event inspection found this');
}
/** Excluded, with everything that follows from it. Returns the reason for the results sheet. */
export function expel(g: GameState, e: Entry, c: Car, bad: ReturnType<typeof illegal>, how: string): string {
  const s = strictness(g, e),
    f = bad[0],
    meant = f.known,
    name = FAULT[f.id].name.toLowerCase(),
    hit = (s > 0.9 ? 12 : s > 0.65 ? 7 : 3) * (meant ? 1 : 0.4);
  f.known = true;
  f.due = true;
  g.rep = clamp(g.rep - hit);
  let more = '';
  if (meant) {
    const n = (g.strikes = (g.strikes ?? 0) + 1);
    scandal(g);
    if (s > 0.65) {
      const fine = Math.round(e.fee * (s > 0.9 ? 1 : 0.4));
      post(g, 'Safety & license', -fine, 'Fine from the stewards', { entry: e.id });
      more += ` The stewards fined you $${fine}.`;
    }
    if (n > 1 && eventOf(g, e).series === 'ARA') {
      const y = yearOf(g.day);
      g.suspended = dayFrom(n > 2 ? y + 2 : y, 11, 31);
      more +=
        n > 2
          ? ' Your USRC license is revoked. They will hear an appeal in two years.'
          : ' Your USRC license is suspended for the rest of the season.';
    }
  } else more = ' You told them it came with the car. They wrote that down, and believed about half of it.';
  mail(
    g,
    'Stewards',
    'Excluded from the results',
    `${how}: ${name}. Your result is removed.${more}${s < 0.65 ? ' At an event this size, people mostly just stopped saying hello.' : ''}`,
    'bad',
  );
  return `Excluded after the finish, ${name}`;
}
