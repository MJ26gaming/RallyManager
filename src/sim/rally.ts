import { markLife } from './story';
import { splash } from './look';
import { rentalPlan } from '../data/rentals';
import { strain } from './cargo';
import { gearCheck } from './gear';
import { an, calm, KNACK, knack, overrun, QUICK, type Knack } from './knack';
import { relabel } from './labels';
import { bend, cornerWear, PLATED_TIRES, rims, swapEnds, wantsSwap, wheelRoom } from './wheels';
import { shelf, usedUp } from './reckon';
import { brakeRisk, pulledOver, weakSpot } from './trailer';
import { transitTrouble } from './transit';
import { chicane, closeBoard, dirty, EDGE, jumpStart, lookedAt, openBoard, parkSpeeding, called } from './protest';
import { addRust } from './parts';
import { crunch, hanging, SIDE, starved } from './body';
import { neighbor, nextDoor } from './pit';
import { legAt, nightAfter, nightMinutes, nightOf, nightTasks, restFrom, BIG, serviceName, sleepFrom } from './night';
import { cycles, hardPace } from './rubber';
import { payPodium } from './decals';
import { collectRental, rentalDue, rentalShort, rentalTires, returnRental } from './rental';
import { canCross, needsPassport, pulls } from './travel';
import { spirit } from './build';
import { fieldCar, KIN } from '../data/entries';
import { CLASS_NAME, COMP, COMPS, type ClassKey, type CompKey } from '../data/cars';
import { K } from '../data/constants';
import { STAGE_A, STAGE_B } from '../data/names';
import { boss, laid, canPay, car as getCar, country, mail, post, refuse, uid } from './core';
import { effSkill, gain } from './career';

import { meetPeople, personOf } from './people';
import { checkTrip, estimate, counted, eventOf, haulCost, needsRestrictor, route } from './plan';
import { booked, payMedia, shootRally } from './media';
import { FAULT } from '../data/faults';
import { yearOf, ymd } from './dates';
import { faultsOf, gainOf, scrutineer, siteCost, teardown, weekendClass } from './tech';
import { careCrew, careOf, readyCar, shopName } from './care';
import { signed } from './pact';
import { atRally, brandPace, brandPunct, brandWear, contingency } from './tires';
import { reveal, sparePrice, tireScore, bestTires, buyTires, addTires, carName, model, wearRate } from './vehicles';
import { hash, chance, clamp, int, norm, pick, rand, range } from './rng';
import { benchMinutes, borrowed, needsDriver, ROAD, semi, roadCrash, hasBunk, towTrouble, wearRig, wreckLoan } from './towing';
import { fieldFor, mainGround, recordPlayer, rivalPace } from './rivals';
import { pointsEarned } from './champ';
import type { Aggro, Car, Entry, EventReport, GameState, Racer, Rally, Skill, Stage, SvcTask, Surf, Tire } from './types';

export const AGGRO: Record<Aggro, { name: string; pace: number; wear: number; risk: number; note: string }> = {
  preserve: { name: 'Preserve', pace: 5.5, wear: 0.6, risk: 0.2, note: 'Just get it home' },
  conservative: { name: 'Conservative', pace: 2.7, wear: 0.8, risk: 0.48, note: 'Brake early, finish' },
  normal: { name: 'Normal', pace: 0, wear: 1, risk: 1, note: 'Drive to the notes' },
  push: { name: 'Push', pace: -1.9, wear: 1.38, risk: 2, note: 'Commit over crests' },
  max: { name: 'Maximum attack', pace: -3.1, wear: 1.95, risk: 4.2, note: 'Win it or bin it' },
};
export const SURF_NAME: Record<Surf, string> = { dry: 'Dry', wet: 'Wet', snow: 'Snow', ice: 'Ice' };

const rcar = (g: GameState): Car => getCar(g, entryOf(g).car)!;
export const entryOf = (g: GameState): Entry => g.entries.find((e) => e.id === g.rally!.entry)!;
const say = (r: Rally, h: string, t: string, tone?: 'good' | 'bad') => { r.log.push({ h, t, tone }); };
export const clock = (s: number) => { const x = Math.round(Math.max(0, s) * 10) / 10, h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), q = (x % 60).toFixed(1).padStart(4, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`; };

/* ---------- Starting the weekend ---------- */
export function startProblems(g: GameState, e: Entry): string[] {
  const out: string[] = [], c = getCar(g, e.car), ev = eventOf(g, e);
  if (!c) return ['You have no car for this entry.'];
  if (c.readyDay > g.day) out.push('The car has not been delivered yet.');
  if (c.shopUntil > g.day) out.push('The car is still at the shop.');
  if (c.project?.length) out.push('The car is not finished. It is still a street car.');
  if (c.totalled) out.push('The shell is written off.');
  if (!e.rental && rims(g).ok < 4) out.push(`You have ${rims(g).ok} straight wheels. The car has four corners.`);
  if (c.hold) out.push('The logbook is on hold until the chassis is repaired and inspected.');
  if (g.tasks.some((t) => t.car === c.id && t.kind === 'repair' && t.done > 0 && t.method !== 'service')) out.push('The car is in pieces with a repair half finished.');
  if (!c.project?.length && g.tasks.some((t) => t.car === c.id && t.kind === 'build' && t.done > 0)) out.push('The car is in pieces with an upgrade half finished.');
  if (g.tasks.some((t) => t.car === c.id && t.kind === 'reshell')) out.push('The car is between shells.');
  if (rentalShort(g, e)) out.push(`The rental needs $${rentalDue(e).toLocaleString()} today, deposit included.`);
  if (needsPassport(g, ev) && !canCross(g, e.depart)) out.push(g.passport ? 'Your passport has not arrived.' : 'You need a passport to get there.');
  if (!(e.rental && rentalPlan(e.rental.kind).full) && g.tires.filter((t) => t.status === 'ok' && t.tread > 5).length < 4) out.push('You need at least four usable tires.');
  if (checkTrip(g, e).impossible) out.push(`You cannot reach ${ev.town} in time from here.`);
  return out;
}
const NIGHT = ['pines', 'snodrift', 'percneige', 'nemadji', 'bigwhite', 'ranch1', 'ranch3', 'ranch4'];
/** Whether the last loop of this rally runs after dark. */
export const hasNight = (e: Pick<Entry, 'event'>) => NIGHT.includes(e.event);
export const LIGHTS = 380;
export function buyLights(g: GameState, id: string) {
  const c = getCar(g, id)!; if (c.lights) refuse('It already has one.');
  if (!canPay(g, LIGHTS)) refuse('You cannot cover that.');
  post(g, 'Spares', -LIGHTS, 'Light pod and wiring', { car: c.id }); c.lights = true;
}
function stageList(g: GameState, e: Entry): Stage[] {
  const ev = eventOf(g, e), r = route(ev, e.level), loops = ev.services.length + 1;
  const n = r.stages, names: string[] = [], raw: number[] = [];
  const turns = ev.courses?.flatMap((k, c) => Array<number>(k).fill(c));
  const uniq = ev.courses ? ev.courses.length : ev.sprint ? 1 : Math.max(3, Math.ceil(n * 0.6));
  for (let i = 0; i < uniq; i++) { let s = ''; do s = `${pick(g, STAGE_A)} ${pick(g, STAGE_B)}`; while (names.includes(s)); names.push(s); }
  const count: Record<string, number> = {};
  const len: Record<string, number> = {};
  const surfOf: Record<string, Stage['surface']> = {};
  const out: Stage[] = [];
  for (let i = 0; i < n; i++) {
    const nm = names[turns ? turns[i] : i % uniq];
    len[nm] ??= range(g, 0.6, 1.5);
    if (!surfOf[nm]) { let x = rand(g); surfOf[nm] = 'gravel'; for (const k of ['snow', 'tarmac', 'sand', 'gravel'] as const) { x -= ev.surface[k]; if (x < 0) { surfOf[nm] = k; break; } } }
    count[nm] = (count[nm] ?? 0) + 1;
    raw.push(len[nm]);
    const loop = turns ? turns[i] : Math.min(loops - 1, Math.floor((i * loops) / n));
    out.push({ n: i + 1, name: `${nm} ${count[nm]}`, miles: 0, loop, base: 0, surface: surfOf[nm], night: false });
  }
  // Nobody runs a stage over 15 miles. Spread what is left over the others.
  for (let k = 0; k < 6; k++) { const all = raw.reduce((a, b) => a + b, 0), top = (14.9 / r.miles) * all; if (!raw.some((x) => x > top)) break; raw.forEach((x, i) => { raw[i] = Math.min(x, top * 0.97); }); }
  const sum = raw.reduce((a, b) => a + b, 0);
  out.forEach((s, i) => {
    s.miles = Math.round((raw[i] / sum) * r.miles * 10) / 10;
    const mph = ev.speed * range(g, 0.93, 1.07) * (s.surface === 'tarmac' ? 1.12 : 1);
    s.base = (s.miles / mph) * 3600;
  });
  // The quickest roads get something to slow you down. Repeats of a stage share it.
  for (const nm of names) { const h = { rng: hash(`${g.seed}|slow|${e.id}|${nm}`) }; if (surfOf[nm] !== 'snow' && chance(h, clamp((ev.speed - 49) * 0.02, 0, 0.22))) { const kind = chance(h, 0.4) ? 'virtual' : 'blocks'; for (const s of out) if (s.name.slice(0, s.name.lastIndexOf(' ')) === nm) s.chicane = kind; } }
  if (hasNight(e)) out.forEach((s) => { s.night = s.loop === loops - 1; });
  return out;
}
function buildField(g: GameState, e: Entry): Racer[] {
  const ev = eventOf(g, e), surf = mainGround(ev);
  return fieldFor(g, g, ev, e.level, e.season).map((r) => ({ id: r.id, name: r.name, car: r.car, cls: r.cls, total: 0, out: false, pace: rivalPace(g, r, surf) - (dirty(g, r, e.season) ? EDGE : 0), reliab: r.reliab, skill: r.skill, times: [] }));
}
export function beginRally(g: GameState, e: Entry) {
  const bad = startProblems(g, e);
  if (bad.length) refuse(bad[0]);
  if (g.rally) refuse('A rally is already under way.');
  const ev = eventOf(g, e), c = getCar(g, e.car)!;
  readyCar(g, e); e.status = 'active';
  // Volunteers and co-drivers sometimes fail to show.
  const crew: string[] = [], lost: string[] = [];
  for (const id of e.crew) { const p = personOf(g, id); if (!p) continue; if (chance(g, (100 - p.reliable) * 0.0028)) lost.push(p.name); else crew.push(id); }
  let co = personOf(g, e.codriver);
  if (co && chance(g, (100 - co.reliable) * 0.0018)) { lost.push(co.name); co = undefined; }
  const loops = ev.services.length + 1;
  const draw = (w: Record<Surf, number>): Surf => { let x = rand(g) * (w.dry + w.wet + w.snow + w.ice); for (const k of ['dry', 'wet', 'snow', 'ice'] as Surf[]) { x -= w[k]; if (x < 0) return k; } return 'dry'; };
  const weather: Surf[] = [];
  for (let i = 0; i < loops; i++) weather.push(i && chance(g, 0.6) ? weather[i - 1] : draw(ev.weather));
  const forecast = weather.map((w, i) => {
    const conf = 0.62 - i * 0.07, f = {} as Record<Surf, number>;
    for (const k of ['dry', 'wet', 'snow', 'ice'] as Surf[]) f[k] = Math.round(100 * ((k === w ? conf : 0) + (1 - conf) * ev.weather[k]));
    return f;
  });
  const winter = ev.surface.snow > 0.5;
  const main = bestTires(g, winter ? 'winter' : 'gravel', 8), alt = bestTires(g, winter ? 'gravel' : 'winter', main.length < 4 ? 4 : 0);
  const theirs = rentalTires(g, e), taken = theirs ?? [...main, ...alt].map((t) => t.id).slice(0, wheelRoom(g, e));
  g.rally = {
    entry: e.id, event: ev.id, phase: 'loadout', taken, spares: theirs ? Object.fromEntries(COMPS.map((k) => [k, 2])) : e.transport === 'plated' ? Object.fromEntries(COMPS.filter((k) => g.spares[k] > 0).slice(0, 3).map((k) => [k, 1])) : { ...g.spares }, mounted: [], carried: [],
    codriver: co ? { id: co.id, name: co.name, notes: co.skill, chem: clamp(co.rel * 0.5 + co.events * 9 + (signed(g, co.id, e.season) ? 10 : 0)) } : { id: null, name: '', notes: 0, chem: 0 }, crew,
    stages: stageList(g, e), next: 0, results: [], field: buildField(g, e), weather, forecast, roadTemp: Math.round(range(g, ev.temp[0], ev.temp[1])),
    aggro: 'normal', notesQ: 0.5, limp: {}, total: 0, penalties: 0, snag: null, svc: null, log: [], before: Object.fromEntries(COMPS.map((k) => [k, Math.round(c.comps[k].known)])) as Rally['before'],
    skillsBefore: { ...g.skills }, out: null, late: false, promo: false, ptoUsed: 0, techIssues: [], prepBonus: c.prep, shelf: shelf(g),
  };
  const pros = careCrew(e); if (pros.length) { g.rally.hands = pros.length; say(g.rally, 'Load-out', `${shopName(g)} is sending ${pros.length === 2 ? 'two' : 'three'} people in their own van. They left before you did.`, 'good'); }
  g.rally.pit = neighbor(g, g.rally.field, ev.id);
  for (const n of lost) say(g.rally, 'Load-out', `${n} is not coming. A text at 6 a.m., no details.`, 'bad');
}
export function hireStandIn(g: GameState) {
  const r = g.rally!;
  if (r.codriver.name) return;
  post(g, 'Crew', -K.standInCodriver, 'Stand-in co-driver', { entry: r.entry });
  r.codriver = { id: null, name: 'Stand-in co-driver', notes: int(g, 38, 58), chem: 0 };
}
export function toggleTire(g: GameState, id: string) {
  const r = g.rally!;
  if (g.tires.find((t) => t.id === id)?.loan) refuse('The rental team decides what goes in their trailer.');
  if (!r.taken.includes(id) && entryOf(g).transport === 'plated' && r.taken.length >= PLATED_TIRES) refuse('Six is all that fits in the back seat.');
  if (!r.taken.includes(id) && r.taken.length >= wheelRoom(g, entryOf(g))) refuse(`You own ${rims(g).ok} straight wheels, and every tire needs one.`);
  r.taken = r.taken.includes(id) ? r.taken.filter((x) => x !== id) : [...r.taken, id];
}

/** Drive out. Charges travel costs and lands at scrutineering. */
export function driveOut(g: GameState) {
  const r = g.rally!, e = entryOf(g), ev = eventOf(g, e), c = rcar(g);
  if (!r.codriver.name) refuse('Nobody is sitting next to you. Find a co-driver first.');
  if (r.taken.filter((id) => g.tires.some((t) => t.id === id && t.status === 'ok')).length < 4) refuse('Load at least four usable tires.');
  const est = estimate(g, { ...e, crew: r.crew }), chk = checkTrip(g, e), ref = { entry: e.id };
  const haul = haulCost(g, ev, chk.miles, est.nights + 1, e.transport, est.people);
  collectRental(g, e);
  post(g, 'Towing', -haul.fuel / 2 * range(g, 0.95, 1.08), `${pulls(e.transport) ? 'Tow fuel' : 'Travel'} to ${ev.town}, ${chk.miles} mi`, ref);
  if (e.transport !== 'owned') post(g, 'Towing', -haul.rig, { rented: 'Truck and trailer rental', borrowed: 'Thanks for the borrowed rig', shared: 'Share of the trailer', hauler: 'Transporter, both ways', plated: '', car: '', owned: '' }[e.transport], ref);
  if (e.transport === 'borrowed') { g.borrows.push(g.day); borrowed(g); }
  const line = (k: string) => est.lines.filter((l) => l.key === k && l.amt > 0).reduce((s, l) => s + l.amt, 0);
  post(g, 'Lodging', -line('lodging') * range(g, 0.94, 1.1), `${est.nights} nights, ${ev.town}`, ref);
  post(g, 'Food', -line('food') * range(g, 0.9, 1.15), `Food for ${est.people}`, ref);
  payMedia(g, e);
  post(g, 'Event sundries', -line('other') + (booked(e)?.price ?? 0), 'Timing kit, ice, tape, paperwork', ref);
  g.fatigue = clamp(g.fatigue + chk.fatigueOut);
  say(r, 'Travel', `${chk.miles} miles to ${ev.town}, about ${chk.hours.toFixed(0)} hours ${pulls(e.transport) ? 'with the trailer' : e.transport === 'plated' ? 'in the rally car, with earplugs' : chk.hours === 9 && chk.miles > 850 ? 'by plane' : 'in a car with working air conditioning'}. ${chk.hired ? 'The driver you hired did all of it. You slept in the trailer and heard every bridge.' : chk.drivers > 1 ? `${chk.drivers} people shared the driving.` : 'You drove all of it.'}`);
  if (e.transport === 'owned' && semi(g)) say(r, 'Arrival', pick({ rng: hash(`${g.seed}|park|${e.id}`) }, ['Backing it into the service park took two marshals, a cone, and the patience of everybody behind you.', 'The service park was laid out for pickups. They moved a portable toilet for you.', 'People walked over to look at the trailer before anybody looked at the car.']));
  let held = false;
  if (ev.country !== country(g)) { const x = rand(g); held = x < 0.08; say(r, 'Border', held ? 'Four hours at the border. They wanted a list of every spare part with its value, and then they wanted to see every spare part.' : x < 0.3 ? 'Two hours at the border explaining what a co-driver is.' : 'Border crossing without trouble. They asked if it was fast.', held ? 'bad' : undefined); if (held) g.fatigue = clamp(g.fatigue + 5); }
  const trouble = (chk.miles / 1000) * towTrouble(g, e.transport) * strain(g, e);
  if (chance(g, trouble)) {
    const weak = e.transport === 'owned' ? weakSpot(g) : null, [t, cost, f] = weak ? [weak.text, weak.cost, weak.tired] : pick(g, e.transport === 'plated' ? [['A wheel stud sheared at a gas station. Nobody within forty miles had one.', 90, 6], ['It overheated in traffic, which it was never built to sit in.', 60, 5]] as [string, number, number][] : [['A trailer tire let go on the interstate. One hour on the shoulder.', 190, 4], ['A trailer wheel bearing failed. You found the last parts store open in the county.', 260, 7], ['The truck went into limp mode on a long grade. A sensor and a prayer fixed it.', 320, 6]] as [string, number, number][]);
    post(g, 'Towing', -cost, 'Roadside breakdown', ref); g.fatigue = clamp(g.fatigue + f); say(r, 'Breakdown', t, 'bad');
    if (e.transport === 'owned') wearRig(g, 0, 3); if (e.transport === 'borrowed') wreckLoan(g);
  }
  const cop = e.transport === 'owned' ? pulledOver(g, e.id, yearOf(g.day)) : null; if (cop) say(r, 'Traffic stop', cop, 'bad');
  if (e.transport === 'owned' && chance(g, (chk.miles / 1000) * ROAD * brakeRisk(g) * (ev.surface.snow > 0.5 ? 2.2 : 1))) { say(r, 'Highway', roadCrash(g, c, ref), 'bad'); g.fatigue = clamp(g.fatigue + 10); }
  if (chk.nights) { say(r, 'Overnight', 'A motel off the interstate, with the trailer parked across nine spaces under the only light. Everyone slept.', 'good'); }
  if (!e.rental) { if (ev.surface.snow > 0.5) addRust(c, 2.5); else if (pulls(e.transport) && [11, 0, 1, 2].includes(ymd(e.depart).m)) addRust(c, 1); }
  if (e.transport === 'plated') for (const k of COMPS) { const x = c.comps[k]; x.cond = clamp(x.cond - chk.miles * 0.007, 5); x.known = clamp(x.known - chk.miles * 0.007, 5); }
  r.late = chk.late || (held && chk.slack < 4) || chance(g, chk.slack < 2 && trouble > 0 ? 0.08 : 0);
  if (r.late) say(r, 'Arrival', 'You arrived after recce opened. There is only time for one hurried pass.', 'bad');
  if (needsRestrictor(g, c, ev)) {
    if (!c.novice) { post(g, 'Safety & license', -K.noviceRestrictor, 'Novice restrictor', { entry: e.id, car: c.id }); c.novice = true; }
    say(r, 'Scrutineering', `The inspector sealed the 30 mm restrictor. It stays until you have four rallies behind you. You have ${counted(g)}.`);
  }
  for (const t of gearCheck(g, e.id)) say(r, 'Scrutineering', t, 'bad');
  r.techIssues = techCheck(g, c);
  const found = scrutineer(g, e, c); r.mustFix = found.must;
  if (found.noted.length) say(r, 'Scrutineering', `Written in the logbook, to fix before your next rally: ${found.noted.map((x) => FAULT[x].name.toLowerCase()).join('; ')}.`, 'bad');
  if (r.hands && !theirSpares(g)) { r.prepBonus = Math.max(r.prepBonus, 0.6); reveal(g, c, 6); say(r, 'Service', `${shopName(g)} had the car on stands within ten minutes, and went over every bolt the night before the start.`, 'good'); }
  if (careOf(e)?.id === 'works' && !theirSpares(g)) { r.van = Object.fromEntries(COMPS.map((k) => [k, 1])); for (const k of COMPS) r.spares[k] = (r.spares[k] ?? 0) + 1; }
  r.phase = 'tech';
}
/** What a part from the shop's van costs you. Your own go first. */
export const vanPrice = (g: GameState, k: CompKey) => Math.round((sparePrice(g, rcar(g), k) * 1.15) / 5) * 5;
export const fromVan = (r: Rally, k: CompKey) => (r.van?.[k] ?? 0) > 0 && (r.spares[k] ?? 0) <= r.van![k]!;
export function techCheck(g: GameState, c: Car): string[] {
  const out: string[] = [];
  if (c.comps.chassis.cond < 40) out.push('Cracked structure around a cage mount');
  const loose = hanging(c); if (loose.length) out.push(`Loose bodywork: ${loose.map((s) => SIDE[s].toLowerCase()).join(', ')}`);
  if (c.comps.brakes.cond < 24) out.push('Brakes are below the minimum');
  if (c.comps.steering.cond < 16) out.push('Dangerous play in the steering');
  void g;
  return out;
}
export function fixTech(g: GameState) {
  const r = g.rally!, c = rcar(g), best = Math.max(g.skills.mechanic, ...careCrew(entryOf(g)).map((x) => x.skill), ...r.crew.map((id) => personOf(g, id)!.skill));
  g.fatigue = clamp(g.fatigue + 8);
  if (chance(g, 0.35 + best / 140)) {
    for (const k of ['chassis', 'brakes', 'steering'] as CompKey[]) c.comps[k].cond = Math.max(c.comps[k].cond, k === 'chassis' ? 42 : 30);
    for (const s of hanging(c)) c.dents![s] = 62;
    post(g, 'Repairs', -180, 'Late-night repair for scrutineering', { entry: r.entry, car: c.id });
    say(r, 'Scrutineering', 'Fixed by headlamp at 11 p.m. The scrutineer signed it off with a long look.', 'good');
    r.techIssues = [];
  } else finishOut(g, 'dns', 'Failed scrutineering');
}
export function passTech(g: GameState) {
  const r = g.rally!;
  if (r.techIssues.length || r.mustFix?.length) refuse('The car has not passed yet.');
  const c = rcar(g); if (!faultsOf(c).some((f) => f.due)) c.cert = yearOf(entryOf(g).start);
  say(r, 'Scrutineering', 'Passed. Sticker on the cage, logbook stamped.', 'good');
  r.phase = 'recce';
}
export type Recce = 'once' | 'twice' | 'careful';
export const RECCE: Record<Recce, { name: string; q: number; tired: number; note: string }> = {
  once: { name: 'One pass, early dinner', q: 0.44, tired: 2, note: 'Rough notes, more sleep' },
  twice: { name: 'Two passes', q: 0.66, tired: 7, note: 'Write, then check' },
  careful: { name: 'Two passes and a late rewrite', q: 0.8, tired: 14, note: 'Best notes, short night' },
};
export function doRecce(g: GameState, k: Recce) {
  const r = g.rally!, e = entryOf(g);
  if (r.late && eventOf(g, e).series === 'ARA' && chance(g, 0.12)) { post(g, 'Event sundries', -200, 'Fine for speeding in recce', { entry: e.id }); say(r, 'Recce', 'You hurried, and there was a radar gun behind the marshal. First offence, $200.', 'bad'); }
  if (r.late && k !== 'once') refuse('You arrived too late for more than one pass.');
  const x = RECCE[k];
  r.notesQ = clamp(x.q * 0.5 + (g.skills.notes / 100) * 0.22 + (r.codriver.notes / 100) * 0.24 + (r.codriver.chem / 100) * 0.12 - (r.late ? 0.1 : 0), 0.08, 1);
  g.fatigue = clamp(g.fatigue + x.tired + ({ camp: 4, truck: hasBunk(g, e) ? 2 : 7, friends: 2, motel: 0, house: -3, hotel: -4 }[e.lodging]) - 6);
  gain(g, 'notes', 0.5);
  say(r, 'Recce', `${x.name}. ${r.notesQ > 0.7 ? 'You both trust these notes.' : r.notesQ > 0.5 ? 'Usable notes with a few question marks.' : 'Thin notes. Leave some margin.'}`);
  presetTires(g, defaultKind(g));
  r.phase = 'loop';
}

/* ---------- Tires on the car ---------- */
export const loopOf = (r: Rally) => r.stages[Math.min(r.next, r.stages.length - 1)].loop;
export const loopStages = (r: Rally, l = loopOf(r)) => r.stages.filter((s) => s.loop === l);
export const takenTires = (g: GameState): Tire[] => g.rally!.taken.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
export type Preset = 'best' | 'worn' | 'winter';
const defaultKind = (g: GameState): Preset => (eventOf(g, entryOf(g)).surface.snow > 0.5 && bestTires(g, 'winter', 4, takenTires(g)).length >= 4 ? 'winter' : 'best');
export function presetTires(g: GameState, p: Preset) {
  const r = g.rally!, pool = takenTires(g);
  const ok = pool.filter((t) => t.status === 'ok' && t.tread > 3);
  const want = ok.filter((t) => t.kind === (p === 'winter' ? 'winter' : 'gravel')).sort((a, b) => (p === 'worn' ? (a.tread < 25 ? 200 : a.tread) - (b.tread < 25 ? 200 : b.tread) : tireScore(b) - tireScore(a)));
  const rest = ok.filter((t) => !want.includes(t)).sort((a, b) => b.tread - a.tread);
  const list = [...want, ...rest];
  r.mounted = list.slice(0, 4).map((t) => t.id);
  r.carried = list.slice(4).sort((a, b) => a.tread - b.tread).filter((t) => t.tread > 15).slice(0, 2).map((t) => t.id);
}
export function mountTire(g: GameState, id: string) {
  const r = g.rally!;
  if (r.mounted.includes(id)) { r.mounted = r.mounted.filter((x) => x !== id); return; }
  r.carried = r.carried.filter((x) => x !== id);
  if (r.mounted.length >= 4) { const out = r.mounted.shift()!; if (r.carried.length < 2) r.carried.push(out); }
  r.mounted.push(id);
}
export function carryTire(g: GameState, id: string) {
  const r = g.rally!;
  if (r.carried.includes(id)) { r.carried = r.carried.filter((x) => x !== id); return; }
  if (r.mounted.includes(id)) refuse('That one is on the car.');
  if (r.carried.length >= 2) r.carried.shift();
  r.carried.push(id);
}
export function buyAtEvent(g: GameState, k: 'new' | 'used' | 'winter') {
  buyTires(g, k, 1, 1.12, atRally(g));
  g.rally!.taken.push(g.tires[g.tires.length - 1].id);
}
export function startLoop(g: GameState) {
  const r = g.rally!;
  if (r.mounted.length !== 4) refuse('Fit four tires.');
  if (r.mounted.some((id) => { const t = g.tires.find((x) => x.id === id); return !t || t.status !== 'ok' || t.tread < 1; })) refuse('One of those tires is not usable.');
  const at = r.stages[r.next]; if (r.next && legOf(g, at) !== legOf(g, r.stages[r.next - 1])) r.lateMin = 0;
  r.phase = 'stage';
}

const theirSpares = (g: GameState) => { const x = entryOf(g).rental; return !!x && rentalPlan(x.kind).full; };

/* ---------- Running a stage ---------- */
/** Passes over this road before yours, two at most. Gravel and sand do not heal at lunch. */
export const ruts = (st: Stage) => (st.surface === 'gravel' || st.surface === 'sand' ? Math.min(2, Math.max(0, Number(st.name.slice(st.name.lastIndexOf(' ') + 1)) - 1 || 0)) : 0);
const surfKey = (st: Stage, w: Surf): 'gravel' | 'snow' | 'tarmac' | 'sand' => (st.surface === 'snow' || w === 'snow' || w === 'ice' ? 'snow' : st.surface);
/** Everything that decides the player's pace on a stage, as percent off a perfect run in the fastest car. */
/** The weather on a stage. It can turn partway through a loop, when the tires are already chosen. */
export const skyOf = (r: Rally, st: Stage): Surf => st.sky ?? r.weather[st.loop];
/** Whether a stage asks for something the last one did not. */
function strange(r: Rally, st: Stage) { const was = r.stages[st.n - 2]; return !!was && (skyOf(r, was) !== skyOf(r, st) || was.surface !== st.surface || was.night !== st.night); }
export function paceFactors(g: GameState, st: Stage, aggro: Aggro): { label: string; v: number }[] {
  const r = g.rally!, c = rcar(g), m = model(c), w = skyOf(r, st), sk = surfKey(st, w), skSkill = sk === 'sand' ? 'gravel' : sk;
  const tires = r.mounted.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
  const tr = tires.reduce((s, t) => s + t.tread, 0) / Math.max(1, tires.length);
  const wint = tires.filter((t) => t.kind === 'winter').length / 4;
  const snowy = sk === 'snow';
  const tire = (snowy ? (1 - wint) * (w === 'ice' ? 17 : 13) : wint * 4) + Math.max(0, 62 - tr) * (w === 'wet' || snowy ? 0.1 : 0.055) + (tires.length < 4 ? 30 : 0) + brandPace(tires, snowy) + hardPace(tires, g.day, snowy || w === 'wet');
  const cond = COMPS.reduce((s, k) => s + Math.max(0, 72 - c.comps[k].cond) * (k === 'engine' || k === 'suspension' ? 0.045 : 0.018), 0);
  const limp = Object.values(r.limp).reduce((a, b) => a + (b ?? 0), 0);
  return [
    { label: m.short, v: m.pace[sk] },
    { label: 'Driver', v: (100 - effSkill(g.skills, skSkill)) * 0.17 },
    { label: 'Pace notes', v: (1 - r.notesQ) * 4.2 },
    { label: 'Tires', v: tire },
    { label: 'Car condition', v: cond + c.twist * 0.06 },
    { label: 'Setup', v: settingPace(r.setup ?? 'std', sk, w, eventOf(g, entryOf(g)).rough) + (40 - g.skills.setup) * 0.012 },
    ...(w === 'wet' ? [{ label: 'Wet roads', v: (45 - g.skills.wet) * 0.02 }] : []),
    ...(strange(r, st) ? [{ label: 'New conditions', v: (45 - g.skills.adapt) * 0.03 }] : []),
    { label: 'Fatigue', v: Math.max(0, g.fatigue - 25) * 0.05 },
    { label: 'Problems', v: limp },
    { label: 'Novice restrictor', v: needsRestrictor(g, c, eventOf(g, entryOf(g))) ? NOVICE_PACE : 0 },
    { label: faultsOf(c).some((f) => f.known && FAULT[f.id].gain) ? 'Illegal parts' : 'Something about this car', v: -gainOf(c) },
    { label: AGGRO[aggro].name, v: AGGRO[aggro].pace * (0.65 + effSkill(g.skills, skSkill) / 200) },
  ];
}
export function incidentRisk(g: GameState, st: Stage, aggro: Aggro): number {
  const r = g.rally!, c = rcar(g), ev = eventOf(g, entryOf(g)), w = skyOf(r, st), sk = surfKey(st, w), skSkill = sk === 'sand' ? 'gravel' : sk;
  const tires = r.mounted.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
  const bad = sk === 'snow' ? tires.filter((t) => t.kind !== 'winter').length * 0.22 : 0;
  const tr = tires.reduce((s, t) => s + t.tread, 0) / Math.max(1, tires.length);
  const per = 0.0031 * g.settings.risk * AGGRO[aggro].risk * (1.95 - 1.5 * effSkill(g.skills, skSkill) / 100) * (1.5 - 0.7 * r.notesQ) * (sk === 'snow' ? 1.45 - 0.05 * tires.filter((t) => t.brand === 'kitano').length : 1) * (w === 'wet' ? 1.3 - g.skills.wet * 0.0033 : 1) * (1 + bad)
    * (1 + Math.max(0, 45 - tr) * 0.012) * (1 + Math.max(0, g.fatigue - 35) * 0.012) * (0.7 + ev.speed / 180) * (1 + c.twist * 0.008) * (st.night ? (c.lights ? 1.15 : 1.45) : 1)
    * (1 + Math.max(0, 40 - Math.min(c.comps.brakes.cond, c.comps.suspension.cond)) * 0.02) * (0.97 + 0.06 * ruts(st));
  return 1 - Math.exp(-per * st.miles);
}
export function mechRisk(g: GameState, st: Stage, aggro: Aggro, k: CompKey): number {
  const c = rcar(g), m = model(c), ev = eventOf(g, entryOf(g)), r = g.rally!;
  const heat = (k === 'cooling' || k === 'engine') ? 1 + Math.max(0, r.roadTemp - 72) * 0.02 + (st.surface === 'sand' ? 0.45 : 0) : 1;
  const h = COMP[k].hazard * 2.5 * m.frail * (m.weak[k] ?? 1) * (0.35 + Math.exp((55 - c.comps[k].cond) / 13)) * (0.5 + ev.rough * 0.1) * AGGRO[aggro].wear * heat * (1 - r.prepBonus * 0.3) * (1.15 - g.skills.sympathy / 330) * (r.limp[k] ? 3 : 1) * setWear(r, k) * (LEGS.includes(k) ? 0.94 + 0.12 * ruts(st) : 1);
  return 1 - Math.exp((-h * st.miles) / 100);
}
/* ---------- Setup ---------- */
export type Setting = 'soft' | 'std' | 'stiff';
/** Estimates. Soft protects the car and finds grip, stiff is quicker where the road is smooth. */
export const SETTING: Record<Setting, { name: string; note: string; wear: number; punct: number }> = {
  soft: { name: 'Soft and tall', note: 'Kind to the car on rough roads', wear: 0.87, punct: 0.88 },
  std: { name: 'Standard', note: 'Where the last owner left it', wear: 1, punct: 1 },
  stiff: { name: 'Stiff and low', note: 'Sharp on smooth roads, hard on everything', wear: 1.16, punct: 1.15 },
};
/** Percent lost on this surface. Negative is quicker. */
export function settingPace(s: Setting, sk: Surf | string, w: Surf, rough: number): number {
  if (s === 'std') return 0;
  const grip = sk === 'snow' ? 0.5 : w === 'wet' ? 0.3 : 0, road = sk === 'tarmac' ? -0.7 : sk === 'snow' ? 0 : (rough - 4.5) * 0.28;
  return s === 'stiff' ? road + grip : -road * 0.9 - grip * 0.8 + 0.25;
}
const LEGS: CompKey[] = ['suspension', 'steering', 'chassis'];
const setWear = (r: Rally, k: CompKey) => (LEGS.includes(k) ? SETTING[r.setup ?? 'std'].wear : 1);
/** What a setting does to this loop: percent off the pace, averaged over its miles and the forecast. */
export function settingFor(g: GameState, s: Setting): number {
  const r = g.rally!, ev = eventOf(g, entryOf(g)), st = loopStages(r).filter((x) => x.n > r.next), miles = st.reduce((a, x) => a + x.miles, 0) || 1;
  return st.reduce((a, x) => a + (Object.entries(r.forecast[x.loop]) as [Surf, number][]).reduce((b, [w, p]) => b + (p / 100) * settingPace(s, surfKey(x, w), w, ev.rough), 0) * x.miles, 0) / miles;
}
/** Percent off the pace with the small restrictor fitted. An estimate. */
const NOVICE_PACE = 2.2;
const CANCELLED = [
  'Spectators had parked past the marshal line and would not move in time. The stage was cancelled and you drove it at road speed.',
  'A car ahead blocked the road. Everyone is fine. The stage was cancelled and the field was sent around.',
  'There were not enough radio operators to cover the stage, so it was cancelled.',
  'A logging truck was found on a stage that was meant to be closed. Cancelled, and the right call.',
];
const MECH_TXT: Record<CompKey, string[]> = {
  engine: ['The engine dropped a cylinder and picked it up again a mile later.', 'Misfire above five thousand.', 'Oil pressure flickers in left-handers.'],
  drivetrain: ['Third gear has left the building.', 'The clutch is slipping out of hairpins.', 'A new noise from the gearbox, and it is not a shy one.'],
  suspension: ['A strut blew. The rear is hopping through the corners.', 'Something in the front suspension has bent and the wheel sits crooked.', 'A control arm bushing has torn out.'],
  brakes: ['The brake pedal went to the floor once. Once was enough.', 'A front caliper is dragging and smoking.', 'Strong vibration under braking.'],
  cooling: ['Temperature is into the red. Heater on full, windows down.', 'Steam from under the hood at the stop control.', 'The fan has quit and the needle is climbing.'],
  steering: ['An axle is clicking loudly and flinging grease.', 'The steering wheel is no longer centered.', 'A wheel bearing is howling.'],
  chassis: ['Something underneath is dragging.', 'The hood pins let go and the windshield is cracked.', 'A strut tower is visibly moving.'],
};
function damage(c: Car, k: CompKey, amt: number) { const x = c.comps[k]; x.cond = clamp(x.cond - amt, 0, 100); x.known = clamp(x.known - amt * 0.6, 5, 100); x.err = Math.min(30, x.err + amt * 0.35); }

export function runStage(g: GameState, aggro: Aggro) {
  const r = g.rally!, st = r.stages[r.next], c = rcar(g), m = model(c), ev = eventOf(g, entryOf(g)), A = AGGRO[aggro], w = skyOf(r, st);
  if (r.phase !== 'stage' || r.snag) return;
  r.aggro = aggro;
  if (chance(g, 0.02)) {
    if (scratchTime(g, st, aggro)) { advance(g); return; }
    // Nobody got through, so nobody's total moves.
    for (const x of r.field) x.times.push(null);
    r.results.push({ n: st.n, time: null, pos: 0, gap: 0, aggro, note: 'cancelled', lines: [pick(g, CANCELLED)] });
    advance(g); return;
  }
  const lines: string[] = [];
  const sk = surfKey(st, w), pct = paceFactors(g, st, aggro).reduce((s, f) => s + f.v, 0);
  const wobble = norm(g) * (1.5 - g.skills.consistency / 110);
  let time = st.base * (1 + (pct + wobble) / 100) * (w === 'wet' ? 1.03 : w === 'snow' ? 1.05 : w === 'ice' ? 1.09 : 1) * (st.night ? (c.lights ? 1.01 : 1.035) : 1);
  let crash = 0;
  for (const t of [jumpStart(g, st.n), st.chicane && chicane(g, st.chicane, st.n)]) if (t) lines.push(t);

  // Wear on the car and tires.
  const symp = 1.12 - g.skills.sympathy / 420;
  for (const k of COMPS) {
    const x = c.comps[k], d = (wearRate(c, k, { rough: ev.rough, sand: st.surface === 'sand' ? 1 : 0, hot: Math.max(0, r.roadTemp - 75) / 30 }) * st.miles / 100) * A.wear * symp * setWear(r, k) * (k === 'cooling' ? starved(c) : 1) * range(g, 0.7, 1.35);
    x.cond = clamp(x.cond - d); x.known = clamp(x.known - d * range(g, 0.7, 1.1), 5, 100); x.err = Math.min(22, x.err + d * 0.32); x.miles += st.miles;
  }
  c.stageMiles += st.miles; splash(c, st.miles, skyOf(r, st) !== 'dry', st.surface === 'tarmac');
  const mounted = r.mounted.map((id) => g.tires.find((t) => t.id === id)!);
  for (const [i, t] of mounted.entries()) {
    t.heat = cycles(t) + 1;
    const mis = t.kind === 'winter' ? (sk === 'snow' ? 1 : 2.4) : 1, base = sk === 'snow' ? 34 : sk === 'sand' ? 32 : sk === 'tarmac' ? 74 : 40 + ev.rough * 5;
    t.tread = Math.max(0, t.tread - (st.miles / 100) * base * cornerWear(c.model, i) * m.tireWear * mis * brandWear(t) * A.wear * (1 + c.twist * 0.012) * (w === 'wet' ? 0.82 : 1) * range(g, 0.85, 1.15));
  }

  const sound = COMPS.map((k) => c.comps[k].cond), straight = c.twist;
  // Off-road excursions.
  if (chance(g, incidentRisk(g, st, aggro))) {
    const heavy = { preserve: 0.45, conservative: 0.7, normal: 1, push: 1.25, max: 1.6 }[aggro] * (ev.speed / 55);
    const x = (rand(g) / heavy) * (1 + (g.skills.judgment - 40) * 0.004);
    const side = pick(g, ['front left', 'front right', 'left side', 'right rear', 'nose']);
    if (x < 0.03) crash = 5; else if (x < 0.13) crash = 4; else if (x < 0.27) crash = 3; else if (x < 0.5) crash = 2; else crash = 1;
    if (sk === 'snow' && crash > 2 && chance(g, 0.45)) crash = 2;
    crunch(g, c, side, crash);
    if (crash === 1) { const s = range(g, 7, 38); time += s; lines.push(pick(g, [`A half spin at a junction cost about ${s.toFixed(0)} seconds.`, `Overshot a tight right and had to find reverse. Around ${s.toFixed(0)} seconds gone.`, `Ran wide through the grass and collected a ditch reflector. ${s.toFixed(0)} seconds.`])); if (chance(g, 0.4)) damage(c, 'chassis', range(g, 0.5, 2)); }
    if (crash === 2) { const s = range(g, 45, 330); time += s; damage(c, 'chassis', range(g, 1, 4)); damage(c, pick(g, ['steering', 'suspension', 'cooling'] as CompKey[]), range(g, 4, 13)); lines.push(sk === 'snow' ? `Buried in a snowbank for ${clock(s)} until spectators pushed you out.` : `Off into the ditch on the ${side}. ${clock(s)} lost before spectators had you back on the road. Cosmetic damage, mostly.`); }
    if (crash === 3) { const s = range(g, 60, 420); time += s; const hit = pick(g, [['suspension', 'steering'], ['cooling', 'suspension'], ['steering', 'brakes']] as CompKey[][]); for (const k of hit) damage(c, k, range(g, 16, 40)); damage(c, 'chassis', range(g, 7, 19)); c.twist = Math.round(clamp(c.twist + range(g, 3, 12), 0, 60)); lines.push(`You hit a bank hard with the ${side}. ${COMP[hit[0]].name.toLowerCase()} and ${COMP[hit[1]].name.toLowerCase()} took the impact, and the car sits crooked.`); }
    if (crash === 4) { for (const k of COMPS) if (chance(g, 0.6)) damage(c, k, range(g, 18, 48)); damage(c, 'chassis', range(g, 26, 46)); c.twist = Math.round(clamp(c.twist + range(g, 12, 32), 0, 60)); c.hold = c.hold || c.comps.chassis.cond < 48; if (!faultsOf(c).some((f) => f.id === 'belts')) c.faults = [...faultsOf(c), { id: 'belts', known: true }]; lines.push('The harnesses have to be replaced after a hit like that.'); if (chance(g, 0.3) && !faultsOf(c).some((f) => f.id === 'seat')) c.faults = [...faultsOf(c), { id: 'seat', known: false }]; }
    if (crash === 5) { for (const k of COMPS) damage(c, k, range(g, 12, 50)); c.comps.chassis.cond = 3; c.comps.chassis.known = 5; c.twist = 60; c.totalled = true; c.hold = true; }
    if (crash >= 3) { const n = bend(g, r, entryOf(g), crash === 3 ? 2 : 4, 0.6); if (n) lines.push(`${n} wheel${n > 1 ? 's' : ''} bent.`); }
    if (crash) { const m = model(c); r.damage = (r.damage ?? 0) + COMPS.reduce((a, k, i) => a + (Math.max(0, sound[i] - c.comps[k].cond) / 100) * m.parts[k], 0) + Math.max(0, c.twist - straight) * 45; }
    if (crash >= 4) {
      const txt = crash === 5 ? pick(g, ['Flat over a crest, the car hooked a rut and rolled five times into the trees. You both climbed out. The shell is finished.', 'You were a foot wide in the fastest corner of the day and a tree did not move. You are both fine. The car is not.']) : pick(g, [`A big one. The ${side} caught a stump and the car went onto its roof. Everyone is OK.`, `Off at speed, hard into the trees with the ${side}. The stage was stopped while they got you clear.`]);
      lines.push(txt);
      c.history.push({ day: g.day, text: crash === 5 ? `Written off on SS${st.n}, ${ev.name}.` : `Major crash on SS${st.n}, ${ev.name}.` });
      if (chance(g, crash === 5 ? 0.4 : 0.18)) { post(g, 'Medical', -int(g, 350, 1400), 'Emergency room visit', { entry: r.entry }); g.fatigue = clamp(g.fatigue + 15); lines.push('A precautionary trip to the ER came back clear.'); }
      settleStage(g, null, lines, aggro);
      g.skills.consistency = clamp(g.skills.consistency - 1.2);
      finishOut(g, 'crashed', crash === 5 ? `Car written off on SS${st.n}` : `Crashed on SS${st.n}`);
      return;
    }
  }

  // Punctures.
  const treadMin = Math.min(...mounted.map((t) => t.tread));
  const pun = 1 - Math.exp(-(st.miles / 100) * brandPunct(mounted) * SETTING[r.setup ?? 'std'].punct * (sk === 'snow' ? 0.035 : 0.15) * (ev.rough / 5) ** 1.3 * (0.92 + 0.16 * ruts(st)) * (treadMin < 15 ? 3 : treadMin < 35 ? 1.7 : 1) * Math.sqrt(A.risk));
  let snag: Rally['snag'] = null;
  if (chance(g, pun)) {
    const t = [...mounted].sort((a, b) => a.tread - b.tread)[chance(g, 0.6) ? 0 : 1];
    t.status = chance(g, 0.45) ? 'dead' : 'flat';
    const spare = r.carried.map((id) => g.tires.find((x) => x.id === id)!).find((x) => x && x.status === 'ok');
    if (spare) {
      const s = range(g, 125, 230) - g.skills.mechanic * 0.5; time += s;
      r.mounted = r.mounted.map((id) => (id === t.id ? spare.id : id)); r.carried = r.carried.filter((id) => id !== spare.id);
      lines.push(`Puncture ${(st.miles * range(g, 0.2, 0.8)).toFixed(1)} miles in. You changed the wheel in ${clock(s)}.${bend(g, r, entryOf(g), 1, 0.3) ? ' The old one is no longer round.' : ''}`);
    } else { bend(g, r, entryOf(g), 1, 0.9); time += st.miles * 14; snag = { kind: 'puncture', stage: st.n, text: 'A flat tire and nothing left to swap it for. You drove out on the rim.' }; damage(c, 'suspension', range(g, 4, 10)); lines.push(snag.text); }
  }

  // Mechanical trouble. At most one new failure per stage.
  if (!snag) {
    const order = [...COMPS].sort(() => rand(g) - 0.5);
    for (const k of order) {
      if (!chance(g, mechRisk(g, st, aggro, k))) continue;
      const x = rand(g), text = pick(g, MECH_TXT[k]), limping = r.limp[k];
      damage(c, k, range(g, 10, 26));
      if (x < (limping ? 0.2 : 0.55)) { r.limp[k] = (limping ?? 0) + range(g, 1.5, 5); time += range(g, 3, 20); lines.push(text); snag = { kind: 'mech', comp: k, stage: st.n, text }; }
      else { snag = { kind: 'stuck', comp: k, stage: st.n, text }; lines.push(`${text} The car stopped at the side of the road.`); }
      break;
    }
  }
  if (!lines.length) lines.push(pick(g, wobble < -1 ? ['Everything clicked. The notes and the road agreed for once.', 'Your best rhythm of the weekend.'] : wobble > 1.2 ? ['Untidy. Two or three moments you will think about on the drive home.', 'You never found a rhythm and braked early everywhere.'] : ['Clean run, no drama.', 'Tidy stage. The car feels the same as it did at the start.', 'Solid. Your co-driver said nothing except notes, which is a compliment.']));
  settleStage(g, time, lines, aggro);
  gain(g, sk === 'snow' ? 'snow' : sk === 'tarmac' ? 'tarmac' : 'gravel', st.miles * 0.034); gain(g, 'control', st.miles * 0.023); gain(g, 'notes', st.miles * 0.024); gain(g, 'consistency', st.miles * (aggro === 'max' ? 0 : 0.018)); gain(g, 'sympathy', st.miles * 0.011); gain(g, 'stamina', st.miles * 0.014); gain(g, 'judgment', st.miles * (aggro === 'max' ? 0.004 : 0.014)); gain(g, 'adapt', st.miles * (strange(r, st) ? 0.05 : 0.006)); gain(g, 'setup', st.miles * (r.setup && r.setup !== 'std' ? 0.02 : 0.012)); if (w === 'wet') gain(g, 'wet', st.miles * 0.045);
  g.fatigue = clamp(g.fatigue + st.miles * 0.055 * (1.25 - g.skills.stamina / 180) * (aggro === 'max' ? 1.5 : 1));
  if (snag) { r.snag = snag; r.phase = 'snag'; return; }
  advance(g);
}
const STOPPED = ['A car on its side blocked the road before you started. Everyone is fine.', 'The stage was stopped for a medical car. It turned out to be a sprained wrist.', 'A tree came down across the road after the first cars.'];
/** Stopped partway: the cars still waiting all get the slowest time set before the stoppage, leaving out a freak one. */
function scratchTime(g: GameState, st: Stage, aggro: Aggro): boolean {
  const r = g.rally!, w = skyOf(r, st), mult = w === 'wet' ? 1.03 : w === 'snow' ? 1.05 : w === 'ice' ? 1.09 : 1, mine = paceFactors(g, st, 'normal').reduce((s, f) => s + f.v, 0);
  const alive = r.field.filter((x) => !x.out).sort((a, b) => a.pace - b.pace), ahead = alive.filter((x) => x.pace < mine).length;
  if (ahead < 2) return false;
  const ran = alive.slice(0, int(g, 2, ahead)).map((x) => ({ x, t: st.base * mult * (1 + (x.pace + norm(g) * (1.8 - x.skill / 110)) / 100) })), by = ran.map((a) => a.t).sort((a, b) => b - a), given = by[0] > by[1] * 1.15 ? by[1] : by[0];
  for (const x of r.field) { if (x.out) { x.times.push(null); continue; } const t = ran.find((a) => a.x === x)?.t ?? given; x.times.push(t); x.total += t; }
  r.total += given;
  const pool = r.field.filter((x) => x.cls === weekendClass(g) && !x.out).map((x) => x.times[x.times.length - 1]!);
  r.results.push({ n: st.n, time: given, pos: 1 + pool.filter((t) => t < given).length, gap: given - Math.min(given, ...pool), aggro, note: 'given', lines: [`${pick(g, STOPPED)} You drove through at road speed, and everyone who was waiting got the same time as the slowest car to finish.`] });
  return true;
}
function settleStage(g: GameState, time: number | null, lines: string[], aggro: Aggro) {
  const r = g.rally!, st = r.stages[r.next], w = skyOf(r, st), cls = weekendClass(g);
  const mult = w === 'wet' ? 1.03 : w === 'snow' ? 1.05 : w === 'ice' ? 1.09 : 1, was = classNow(g);
  for (const x of r.field) {
    if (x.out) { x.times.push(null); continue; }
    if (chance(g, (st.miles / 100) * (0.5 - x.reliab * 0.0036) * (w === 'ice' || w === 'snow' ? 1.15 : 1))) { x.out = true; x.outAt = r.next; x.times.push(null); continue; }
    let t = st.base * mult * (1 + (x.pace + norm(g) * (1.8 - x.skill / 110)) / 100);
    if (chance(g, st.miles * 0.0042)) t += range(g, 10, 260);
    x.times.push(t); x.total += t;
  }
  if (time !== null) r.total += time;
  const pool = r.field.filter((x) => x.cls === cls && x.times[x.times.length - 1] !== null).map((x) => x.times[x.times.length - 1]!);
  const best = Math.min(...pool, time ?? Infinity), pos = time === null ? 0 : 1 + pool.filter((t) => t < time).length;
  const fight = time === null ? null : duel(g, was, time); if (fight) lines.push(fight);
  r.results.push({ n: st.n, time, pos, gap: time === null ? 0 : time - best, lines, aggro });
}
/** The class as it stands, without you in it. */
const classNow = (g: GameState) => { const r = g.rally!, cls = weekendClass(g), mine = r.total + r.penalties, xs = r.field.filter((x) => x.cls === cls && !x.out).sort((a, b) => a.total - b.total); return { xs, ahead: xs.filter((x) => x.total < mine) }; };
/** What the stage did to the fight you are in. Nothing on the first stage, when there is no fight yet. */
function duel(g: GameState, was: ReturnType<typeof classNow>, time: number): string | null {
  const r = g.rally!, now = classNow(g); if (r.next < 1 || !now.xs.length) return null;
  const p = now.ahead.length + 1, before = was.ahead.length + 1, passed = was.ahead.find((x) => !x.out && !now.ahead.includes(x)), lost = now.ahead.find((x) => !was.ahead.includes(x)), gone = was.ahead.find((x) => x.out);
  if (p < before && passed) return `Up to P${p} in class, past ${passed.name}.`;
  if (p < before && gone) return [`${gone.name} has stopped. P${p} in class.`, `You passed ${gone.name}'s ${gone.car}, parked with the triangles out. P${p} in class.`, `P${p} in class, because ${gone.name} did not reach the finish.`][(r.next + gone.name.length) % 3];
  if (p > before && lost) return `${lost.name} is past you. P${p} in class.`;
  const x = now.ahead[now.ahead.length - 1] ?? now.xs[0], d = time - x.times[x.times.length - 1]!, gap = Math.abs(r.total + r.penalties - x.total); if (gap > 180) return null;
  return p === 1 ? `You lead the class by ${gap.toFixed(1)} seconds from ${x.name}, who ${d < 0 ? `lost ${(-d).toFixed(1)} to you there` : `took ${d.toFixed(1)} back`}.` : d < 0 ? `You took ${(-d).toFixed(1)} seconds out of ${x.name}, ${gap.toFixed(1)} ahead.` : `${x.name} pulled ${d.toFixed(1)} seconds on you, and is ${gap.toFixed(1)} ahead.`;
}
export function standings(g: GameState, cls?: ClassKey) {
  const r = g.rally!, c = rcar(g), mine = model(c);
  const rows = r.field.filter((x) => !cls || x.cls === cls).map((x) => ({ name: x.name, car: x.car, cls: x.cls, time: x.out ? null : x.total, you: false, dq: !!x.dq, id: x.id }));
  rows.push({ name: g.driver, car: mine.short, cls: weekendClass(g), time: r.out ? null : r.total + r.penalties, you: true, dq: r.out?.result === 'dq', id: 'you' });
  return rows.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
}
function advance(g: GameState) {
  const r = g.rally!, was = r.stages[r.next].loop;
  r.next++;
  if (r.next >= r.stages.length) { finishOut(g, 'finished', ''); return; }
  if (r.stages[r.next].loop !== was && stall(g)) return;
  onward(g);
}
/** Everything between one stage and the next, once the car is moving. */
function onward(g: GameState) {
  const r = g.rally!, was = r.stages[r.next - 1].loop, slip = transitTrouble(g); if (slip) { r.penalties += slip.s; say(r, `Transit to SS${r.stages[r.next].n}`, slip.t, 'bad'); }
  turn(g);
  comeback(g, r.next);
  if (r.stages[r.next].loop !== was) openService(g, was); else r.phase = 'stage';
}

/* ---------- Trouble on the road ---------- */
export interface SnagChoice { id: 'nurse' | 'fix' | 'retire' | 'press' | 'beg' | 'tow'; label: string; note: string }
export function snagChoices(g: GameState): SnagChoice[] {
  const r = g.rally!, s = r.snag!;
  if (s.kind === 'puncture') return [{ id: 'press', label: 'Carry on and beg a tire', note: 'Buy one from another team, 1 minute penalty' }, { id: 'retire', label: 'Retire', note: 'Go home with the car in one piece' }];
  if (s.kind === 'transit') return [
    ...(s.tried?.includes('fix') ? [] : [{ id: 'fix' as const, label: 'Fix it at the roadside', note: `${Math.round(fixOdds(g) * 100)}% chance. You have ten minutes in hand, then 10 seconds a minute` }]),
    ...(s.tried?.includes('beg') ? [] : [{ id: 'beg' as const, label: 'Wave down another competitor', note: `About ${Math.round(strapOdds(g) * 100)}% will stop with a strap. Towed by a competitor, no penalty` }]),
    { id: 'tow', label: 'Get towed in by anybody else', note: '10 minutes of penalties, and you are still in the rally' },
    { id: 'retire', label: 'Retire', note: 'Wait for the trailer' }];
  const p = Math.round(fixOdds(g) * 100), have = (r.spares[s.comp!] ?? 0) > 0;
  const fix: SnagChoice = { id: 'fix', label: 'Stop and fix it', note: `${p}% chance, 4 to 14 minutes lost${have ? ', but your spares are at service' : ''}` };
  if (s.kind === 'stuck') return [fix, { id: 'retire', label: 'Call sweep', note: 'Retire from the rally' }];
  return [{ id: 'nurse', label: 'Nurse it to service', note: 'Slower, and three times as likely to break' }, fix, { id: 'retire', label: 'Retire', note: 'Save what is left of it' }];
}
/** Between two stages of a loop the weather can turn, or the start can be held up. Tires are already on. */
function turn(g: GameState) {
  const r = g.rally!, st = r.stages[r.next], was = r.stages[r.next - 1]; if (st.loop !== was.loop) return;
  const h = { rng: hash(`${g.seed}|sky|${r.entry}|${r.next}`) }, held = chance(h, 0.04); if (!chance(h, held ? 0.45 : 0.05) && !held) return;
  const old = skyOf(r, st), ev = eventOf(g, entryOf(g)), other = (['dry', 'wet', 'snow', 'ice'] as Surf[]).filter((k) => k !== old && ev.weather[k] >= 0.1); let to: Surf | null = null;
  if (other.length && (!held || chance(h, 0.45))) { let x = rand(h) * other.reduce((a, k) => a + ev.weather[k], 0); to = other[other.length - 1]; for (const k of other) { x -= ev.weather[k]; if (x < 0) { to = k; break; } } }
  if (to) for (const s of r.stages) if (s.loop === st.loop && s.n >= st.n) s.sky = to;
  const sky = to ? { dry: 'The road is drying out', wet: 'It has started to rain', snow: 'It is snowing now', ice: 'The road has frozen' }[to] : '';
  if (held) { const m = int(h, 15, 50); g.fatigue = clamp(g.fatigue - 1); say(r, `Before SS${st.n}`, `The start is held for ${m} minutes ${pick(h, ['while they look for a marshal who went to look for a bathroom', 'for an ambulance that was needed somewhere else', 'because a family drove onto the stage to pick berries', 'and nobody at the line knows why'])}. ${to ? `${sky}, and you are on the tires you chose this morning.` : 'You eat a sandwich in your helmet.'}`, to ? 'bad' : undefined); }
  else if (to) say(r, `Before SS${st.n}`, `${sky}. You have the tires you have.`, 'bad');
}
/** A limping car may not make it back to service. */
const STALL = 0.11;
function stall(g: GameState): boolean {
  const r = g.rally!, h = { rng: hash(`${g.seed}|stall|${r.entry}|${r.next}`) }, bad = COMPS.filter((k) => r.limp[k]); if (!bad.length || !chance(h, 1 - (1 - STALL) ** bad.length)) return false;
  r.snag = { kind: 'transit', comp: pick(h, bad), stage: r.stages[r.next - 1].n, text: pick(h, ['It quit at a stop sign, four miles short of service, in front of a church that was letting out.', 'It coasted to a stop in a gas station. You did not plan that, but you will take credit for it.', 'It died on the transit, half in a driveway. The owner came out to see, and then went back for a chair.']) };
  r.phase = 'snag'; return true;
}
export const strapOdds = (g: GameState) => clamp(0.3 + g.rep / 220 + ((nextDoor(g)?.rival.pal ?? 0) >= 12 ? 0.2 : 0), 0.1, 0.85);
function resolveStall(g: GameState, id: SnagChoice['id']) {
  const r = g.rally!, s = r.snag!, c = rcar(g), on = `Transit after SS${s.stage}`, late = (m: number) => { const x = Math.max(0, m - 10); r.penalties += x * 10; r.lateMin = (r.lateMin ?? 0) + x; return x ? ` ${x} minute${x > 1 ? 's' : ''} late.` : ' You still checked in on your minute.'; };
  if (id === 'fix' || id === 'beg') {
    if (s.tried?.includes(id)) refuse('You already tried that.');
    const ok = chance(g, id === 'fix' ? fixOdds(g) : strapOdds(g)), m = int(g, id === 'fix' ? 6 : 3, id === 'fix' ? 20 : 9);
    if (!ok) { (s.tried ??= []).push(id); r.penalties += id === 'fix' ? 60 : 0; r.lateMin = (r.lateMin ?? 0) + (id === 'fix' ? 6 : 0); s.text = id === 'fix' ? 'No good. That took the ten minutes you had in hand, and six more.' : 'Three cars went by. They all waved.'; say(r, on, s.text, 'bad'); return; }
    if (id === 'fix') { delete r.limp[s.comp!]; c.comps[s.comp!].cond = Math.max(c.comps[s.comp!].cond, 32); say(r, on, `Running again, by the side of the road.${late(m)}`, 'good'); }
    else say(r, on, `Another crew stopped, had a strap on you in a minute, and towed you to service.${late(m)}`, 'good');
  } else { r.penalties += 600; say(r, on, 'Towed to service by somebody who is not in the rally. Ten minutes of penalties, but the car is on stands and you are still classified.', 'bad'); }
  r.snag = null; delete r.broke; onward(g);
}
export function fixOdds(g: GameState) {
  const r = g.rally!, s = r.snag!;
  const hard: Record<CompKey, number> = { engine: 0.5, drivetrain: 0.55, suspension: 0.75, brakes: 0.9, cooling: 0.9, steering: 0.8, chassis: 0.95 };
  return clamp((0.25 + g.skills.mechanic / 145) * hard[s.comp ?? 'chassis'] * (s.kind === 'stuck' ? 0.85 : 1), 0.08, 0.9);
}
export function resolveSnag(g: GameState, id: SnagChoice['id']) {
  const r = g.rally!, s = r.snag!, c = rcar(g), res = r.results[r.results.length - 1];
  if (s.comp) r.broke = s.comp; // Forgotten again below if you get going.
  if (s.kind === 'transit' && id !== 'retire') return resolveStall(g, id);
  if (id === 'retire') { r.snag = null; finishOut(g, s.kind === 'stuck' || s.kind === 'transit' ? 'broke' : 'retired', s.comp ? `${COMP[s.comp].name} on SS${s.stage}` : `Out of tires on SS${s.stage}`); return; }
  if (id === 'press') {
    addTires(g, 1, eventOf(g, entryOf(g)).surface.snow > 0.5 ? 'winter' : 'gravel', 'used', int(g, 30, 55), 90);
    post(g, 'Tires', -90, 'Used tire from another team', { entry: r.entry });
    const t = g.tires[g.tires.length - 1]; r.taken.push(t.id);
    r.mounted = r.mounted.map((x) => (g.tires.find((y) => y.id === x)!.status === 'ok' ? x : t.id));
    r.penalties += 60; res.lines.push('Someone sold you a used tire at the regroup. One minute of road penalties.');
  }
  if (id === 'fix') {
    const p = fixOdds(g);
    const lost = range(g, 240, 840); r.total += lost; r.lateMin = (r.lateMin ?? 0) + Math.max(0, Math.round(lost / 60) - 10); if (res.time !== null) { res.time += lost; res.gap += lost; }
    const pool = r.field.filter((x) => x.cls === weekendClass(g)).map((x) => x.times[x.times.length - 1]).filter((t): t is number => t !== null);
    res.pos = 1 + pool.filter((t) => t < res.time!).length;
    if (chance(g, p)) { delete r.limp[s.comp!]; c.comps[s.comp!].cond = Math.max(c.comps[s.comp!].cond, 32); res.lines.push(`Fixed at the roadside with zip ties and bad language. ${clock(lost)} lost.`); }
    else if (s.kind === 'stuck') { res.lines.push(`You tried for ${clock(lost)}. It is not going to happen here.`); r.snag = null; finishOut(g, 'broke', `${COMP[s.comp!].name} on SS${s.stage}`); return; }
    else res.lines.push(`${clock(lost)} spent and no better for it. You carry on as you were.`);
  }
  r.snag = null; delete r.broke;
  advance(g);
}
export const retire = (g: GameState) => finishOut(g, 'retired', `Withdrew after SS${g.rally!.next}`);

/* ---------- Service ---------- */
const isFix = (t: SvcTask) => t.kind === 'fix' || t.kind === 'big';
const svcName = (g: GameState, idx = g.rally!.svc!.idx) => { const e = entryOf(g); return serviceName(eventOf(g, e), e.level, idx); };
function openService(g: GameState, idx: number) {
  const r = g.rally!, ev = eventOf(g, entryOf(g)), c = rcar(g);
  const tasks: SvcTask[] = [];
  for (const k of COMPS) {
    const x = c.comps[k], bad = r.limp[k];
    const base = { engine: 22, drivetrain: 34, suspension: 19, brakes: 11, cooling: 14, steering: 16, chassis: 12 }[k];
    if (bad || x.known < 72) tasks.push({ id: `fix-${k}`, label: `${bad ? 'Repair' : 'Freshen'} ${COMP[k].name.toLowerCase()}`, kind: 'fix', comp: k, min: base, spare: true, who: null });
    if (bad) tasks.push({ id: `patch-${k}`, label: `Patch ${COMP[k].name.toLowerCase()}, no spares`, kind: 'fix', comp: k, min: Math.round(base * 0.65), spare: false, who: null });
  }
  tasks.push({ id: 'check', label: 'Look the whole car over', kind: 'check', min: 9, spare: false, who: null });
  tasks.push({ id: 'bolt', label: 'Bolt check and fluids', kind: 'bolt', min: 11, spare: false, who: null });
  tasks.push({ id: 'rest', label: 'Eat, hydrate, sit down', kind: 'rest', min: 10, spare: false, who: 'you' });
  if (nightAfter(ev, entryOf(g).level, idx)) {
    const night = nightOf(g, entryOf(g), idx), list = nightTasks(g, tasks).sort((a, b) => urgency(g, b) - urgency(g, a));
    r.svc = { idx, minutes: nightMinutes(night), tasks: list, asked: [], overrun: 'leave', night };
    r.phase = 'service';
    return;
  }
  tasks.sort((a, b) => urgency(g, b) - urgency(g, a)); // People work down the list, so the worst comes first.
  r.svc = { idx, minutes: ev.services[idx] + benchMinutes(g, entryOf(g)) + (careOf(entryOf(g))?.mins ?? 0), tasks, asked: [], overrun: 'leave' };
  r.phase = 'service';
  if (chance(g, 0.35)) moment(g);
}
/** What a service job is for, judged only on what you can see. */
export type Need = 'must' | 'should' | 'fine';
export function need(g: GameState, t: SvcTask): { level: Need; why: string } {
  const r = g.rally!, c = rcar(g);
  if (isFix(t)) {
    const k = t.comp!, v = c.comps[k].known;
    if (r.limp[k]) return { level: 'must', why: 'In trouble. Slower, and three times as likely to break' };
    return v < 45 ? { level: 'must', why: 'Worn enough to fail' } : v < 72 ? { level: 'should', why: 'Worn, still working' } : t.comp === 'chassis' && c.twist > 8 ? { level: 'should', why: 'The shell is not straight' } : { level: 'fine', why: 'Good' };
  }
  if (t.kind === 'bolt') return r.prepBonus < 0.95 ? { level: 'should', why: 'Fewer failures for the rest of the rally' } : { level: 'fine', why: 'Everything is already tight' };
  if (t.kind === 'check') { const k = COMPS.filter((x) => c.comps[x].err > 9); return k.length ? { level: 'should', why: `You are guessing about the ${k.map((x) => COMP[x].name.toLowerCase()).join(', ')}` } : { level: 'fine', why: 'You already know the condition of everything' }; }
  return g.fatigue >= 30 ? { level: 'should', why: `Fatigue is ${Math.round(g.fatigue)}. Tired drivers go off more` } : { level: 'fine', why: 'You are fresh enough' };
}
function urgency(g: GameState, t: SvcTask) {
  const r = g.rally!, n = need(g, t).level, base = n === 'must' ? 400 : n === 'should' ? 200 : 0;
  // Keep a repair next to its no-spares patch, and put whichever you can do now first.
  return base + (isFix(t) ? (r.limp[t.comp!] ? 100 : 0) + (100 - rcar(g).comps[t.comp!].known) + (t.spare && (r.spares[t.comp!] ?? 0) > 0 ? 0.5 : 0) + (t.kind === 'big' ? 0.004 : 0) + COMPS.indexOf(t.comp!) * 0.01 : t.kind === 'bolt' ? 20 : t.kind === 'check' ? 10 : 5);
}
export const byNeed = (g: GameState, level: Need) => g.rally!.svc!.tasks.filter((t) => need(g, t).level === level).sort((a, b) => urgency(g, b) - urgency(g, a));

/* ---------- Driving several stages at once ---------- */
/** Runs stages until something needs the player. Uses the same steps as driving them one by one. */
export function drive(g: GameState, far: 'stage' | 'loop' | 'trouble') {
  const r = g.rally!; r.ranFrom = r.results.length; delete r.why;
  for (let i = 0; i < 99; i++) {
    if (r.phase === 'loop') {
      if (i && far !== 'trouble') return;
      const left = takenTires(g).filter((t) => t.status === 'ok' && t.tread > 15).length;
      if (i && left < 4) { r.why = 'You are running out of good tires.'; return; }
      startLoop(g);
    } else if (r.phase === 'stage') {
      const c = rcar(g), was = COMPS.map((k) => c.comps[k].known), twist = c.twist, spares = r.carried.length;
      runStage(g, r.aggro);
      if (far === 'stage') return;
      if (r.phase !== 'stage') continue;
      if (c.twist > twist || COMPS.some((k, n) => was[n] - c.comps[k].known > 9)) { r.why = 'The car took a hit. Decide how hard to drive the rest of the loop.'; return; }
      if (r.carried.length < spares && !r.carried.length) { r.why = 'That was your last spare. Another puncture will cost you.'; return; }
    } else if (r.phase === 'service') {
      autoAssign(g);
      if (far !== 'trouble') return;
      const bad = byNeed(g, 'must');
      if (bad.length) { r.why = 'The car needs a decision from you at this service.'; return; }
      doService(g);
    } else return;
  }
}
export interface Worker { id: string; name: string; skill: number; speed: number; knack?: Knack; calm?: number }
export function workers(g: GameState): Worker[] {
  const r = g.rally!;
  const hired = entryOf(g).rental, out = r.crew.map((id) => { const p = personOf(g, id)!; return { id, name: p.name, skill: p.skill, speed: 0.72 + p.skill / 190 + p.org / 420, knack: knack(p), calm: calm(p) } as Worker; });
  if (hired && rentalPlan(hired.kind).full) out.push({ id: 'h1', name: 'Rental mechanic', skill: 82, speed: 1.3 }, { id: 'h2', name: 'Rental apprentice', skill: 60, speed: 1.1 });
  for (const x of careCrew(entryOf(g))) out.push(x);
  if (entryOf(g).shared && !careOf(entryOf(g)) && !(hired && rentalPlan(hired.kind).full) && sharedHere(g)) out.push({ id: 'shared', name: 'Shared mechanic', skill: 70, speed: 1.1 });
  const by = r.svc?.mate && nextDoor(g); if (by) out.push({ id: 'pit', name: `${by.rival.name}, next door`, skill: Math.max(45, by.rival.skill), speed: 0.95 + by.rival.skill / 400 });
  out.push({ id: 'you', name: `${g.driver} (you)`, skill: g.skills.mechanic, speed: 0.62 + g.skills.mechanic / 200 });
  out.push({ id: 'co', name: r.codriver.name, skill: 30, speed: 0.62 });
  // Everybody is slower the day after a short night.
  if (r.slept && !r.svc?.night) for (const w of out) w.speed *= 1 - Math.max(0, 5 - (r.slept[w.id] ?? 8)) * 0.045;
  return out;
}
/** The mechanic you split with another team is at their car for about a third of the services. */
export const sharedHere = (g: GameState) => { const r = g.rally!; return !r.svc || (hash(`${g.seed}|half|${r.entry}|${r.svc.idx}`) >>> 0) % 100 >= 35; };
export const taskMinutes = (t: SvcTask, w: Worker) => Math.round(t.kind === 'rest' ? t.min : (t.min / w.speed) * (suits(w, t) ? QUICK : 1));
/** Whether a job is their kind of work. */
export const suits = (w: Worker, t: SvcTask) => !!w.knack && !!t.comp && KNACK[w.knack].comps.includes(t.comp);
export function assign(g: GameState, taskId: string, who: string | null) {
  const s = g.rally!.svc!, t = s.tasks.find((x) => x.id === taskId)!;
  if (who && t.comp) for (const o of s.tasks) if (o !== t && o.comp === t.comp) o.who = null;
  t.who = who;
}
/** There is time at night to walk the whole paddock, or to knock on a parts store that has just closed. */
export const askMinutes = (g: GameState) => (g.rally!.svc?.night ? 15 : 3);
export function scrounge(g: GameState, k: CompKey) {
  const r = g.rally!, s = r.svc!;
  if (s.asked.includes(k)) refuse('You already asked everyone.');
  s.asked.push(k); s.minutes -= askMinutes(g);
  const m = model(rcar(g)), here = donors(g);
  if (chance(g, scroungeOdds(g))) {
    // A retired car is the best parts shelf in the paddock.
    const out = here.filter((x) => x.out), from = here.length ? pick(g, out.length ? out : here) : null;
    const cost = Math.round(m.parts[k] * (from ? 0.25 : 0.4)); post(g, 'Spares', -cost, `${COMP[k].name} parts from ${from ? from.name : 'another team'}`, { entry: r.entry });
    r.spares[k] = (r.spares[k] ?? 0) + 1; if (!theirSpares(g)) g.spares[k]++;
    say(r, 'Service', from ? `${from.name} ${from.out ? `is out, and sold you ${COMP[k].name.toLowerCase()} parts off the ${from.car}` : `runs ${an(from.car)} too, and had ${COMP[k].name.toLowerCase()} parts in the trailer`}.` : `Somebody had ${COMP[k].name.toLowerCase()} parts that nearly fit. Now they fit.`, 'good');
  } else say(r, 'Service', here.length ? `${here.length === 1 ? 'The one other team with a car like yours needs' : `${here.length} teams run cars like yours, and all of them need`} their own ${COMP[k].name.toLowerCase()} parts.` : `Nobody else here has ever worked on a ${m.short}.`, 'bad');
}
/** Cars in this rally that share parts with yours. */
export const donors = (g: GameState) => { const kin = KIN[model(rcar(g)).id]; return g.rally!.field.filter((x) => fieldCar(x.car)?.[3] === kin); };
export function scroungeOdds(g: GameState) {
  const here = donors(g), n = here.length + here.filter((x) => x.out).length * 0.5;
  return clamp(0.12 + g.rep / 220 + 0.66 * (1 - 0.86 ** n) + (careOf(entryOf(g))?.parts ?? 0) + (g.rally!.svc?.night ? 0.15 : 0), 0.05, 0.92);
}
export function servicePlan(g: GameState) {
  const s = g.rally!.svc!;
  return workers(g).map((w) => { const ts = s.tasks.filter((t) => t.who === w.id); return { w, ts, total: ts.reduce((a, t) => a + taskMinutes(t, w), 0) }; });
}
/** Crew first, so you can sleep. You only get up for things that would end the rally, unless there is nobody else. */
function autoNight(g: GameState) {
  const r = g.rally!, s = r.svc!, ws = workers(g), load: Record<string, number> = {}, done = new Set<CompKey>(), alone = ws.every((w) => w.id === 'you' || w.id === 'co');
  for (const t of s.tasks) t.who = null;
  for (const t of [...s.tasks].sort((a, b) => urgency(g, b) - urgency(g, a) || Number(b.kind === 'big') - Number(a.kind === 'big'))) {
    const lv = need(g, t).level, must = lv === 'must'; if (lv === 'fine') continue;
    if (t.comp && done.has(t.comp)) continue;
    if (t.spare && (r.spares[t.comp!] ?? 0) < 1) continue;
    // Nobody fits a new engine because the old one is a bit tired. The quick fix will do.
    if (t.kind === 'big' && !must && t.min > 200) continue;
    const best = ws.filter((w) => w.id !== 'co' || t.kind === 'check').map((w) => {
      const end = (load[w.id] ?? 0) + taskMinutes(t, w), keep = w.id === 'you' ? (must ? 3.5 : alone ? 6.5 : 7.5) : w.id === 'co' ? 7 : must ? 4.5 : 6;
      return { w, end, ok: end <= s.minutes - keep * 60, cost: end + (w.id === 'you' && !alone ? 120 : 0) - (isFix(t) ? w.skill * 0.6 : 0) };
    }).filter((x) => x.ok).sort((a, b) => a.cost - b.cost)[0];
    if (!best) continue;
    t.who = best.w.id; load[best.w.id] = best.end; if (t.comp) done.add(t.comp);
  }
}
/** How long everybody would sleep if the plan goes to time. */
export const sleepPlan = (g: GameState) => { const s = g.rally!.svc!; return Object.fromEntries(servicePlan(g).map((p) => [p.w.id, sleepFrom(s.minutes, p.total)])) as Record<string, number>; };
export const sleepFatigue = (g: GameState, hours: number) => restFrom(g, entryOf(g), hours);
export function autoAssign(g: GameState) {
  if (g.rally!.svc!.night) { autoNight(g); return; }
  const s = g.rally!.svc!, ws = workers(g), load: Record<string, number> = {}, used: Partial<Record<CompKey, number>> = {};
  for (const t of s.tasks) t.who = null;
  const c = rcar(g), r = g.rally!;
  const score = (t: SvcTask) => (t.kind === 'fix' ? (r.limp[t.comp!] ? 200 : 0) + (100 - c.comps[t.comp!].known) + (t.spare ? 20 : 0) : t.kind === 'bolt' ? 45 : t.kind === 'check' ? 35 : 20);
  for (const t of [...s.tasks].sort((a, b) => score(b) - score(a))) {
    if (t.kind === 'fix' && (!r.limp[t.comp!] && c.comps[t.comp!].known > (r.hands ? 66 : 55))) continue;
    if (t.kind === 'fix' && s.tasks.some((o) => o.comp === t.comp && o.who)) continue;
    if (t.spare && (r.spares[t.comp!] ?? 0) <= (used[t.comp!] ?? 0)) continue;
    const opts = ws.filter((w) => (t.kind === 'rest' ? w.id === 'you' : w.id !== 'co' || t.kind === 'check')).map((w) => ({ w, end: (load[w.id] ?? 0) + taskMinutes(t, w) })).filter((x) => x.end <= s.minutes - 1).map((x) => ({ ...x, cost: x.end - (t.kind === 'fix' ? x.w.skill * 0.12 : 0) })).sort((a, b) => a.cost - b.cost);
    if (!opts.length) continue;
    t.who = opts[0].w.id; load[opts[0].w.id] = opts[0].end; if (t.spare) used[t.comp!] = 1;
  }
}
/** The morning after. Short nights show up in the driving, the notes, the next service and the friendship. */
function bed(g: GameState, slept: Record<string, number>) {
  const r = g.rally!, e = entryOf(g), you = slept.you, co = slept.co, up: string[] = [];
  r.slept = slept; g.fatigue = clamp(g.fatigue + restFrom(g, e, you));
  for (const id of r.crew) { const p = personOf(g, id), h = slept[id]; if (!p || h === undefined || h >= 5) continue; p.rel = clamp(p.rel - (5 - h) * 1.3); up.push(`${p.name}, ${h < 1 ? 'none' : `${h.toFixed(0)}`}`); }
  if (co < 5) r.notesQ = clamp(r.notesQ - (5 - co) * 0.018, 0.08, 1);
  say(r, 'Overnight', you >= 7 ? `You were in bed early and slept ${you.toFixed(0)} hours.` : you >= 5 ? `You slept ${you.toFixed(1)} hours, which is normal for a rally.` : you >= 2.5 ? `You slept ${you.toFixed(1)} hours. Coffee is doing some of the driving today.` : 'You did not really sleep. The sun came up while you were torquing wheel nuts.', you < 5 ? 'bad' : undefined);
  if (up.length) say(r, 'Overnight', `Hours of sleep: ${up.join('; ')}. They will not say anything about it until the drive home.`, 'bad');
  if (co < 5) say(r, 'Overnight', `${r.codriver.name} was up late too, and is reading the notes through one eye.`, 'bad');
}
export function doService(g: GameState) {
  const r = g.rally!, s = r.svc!, c = rcar(g);
  const night = s.night, label = svcName(g), slept: Record<string, number> = {};
  let latest = 0; const done: string[] = [], missed: string[] = [];
  for (const { w, ts } of servicePlan(g)) {
    let t0 = 0;
    for (const t of ts) {
      if (t.spare && (r.spares[t.comp!] ?? 0) < 1) { missed.push(`${t.label}: no spares`); continue; }
      const took = taskMinutes(t, w) * (t.kind === 'rest' ? 1 : range(g, 0.78, overrun(w.calm ?? 60)));
      if (t0 + took > s.minutes && s.overrun === 'leave') { missed.push(night ? `${t.label}: still in pieces at dawn, so the old parts went back on` : `${t.label}: ran out of time`); t0 = s.minutes; continue; }
      t0 += took;
      if (t.kind === 'rest') { g.fatigue = clamp(g.fatigue - 9); done.push('You sat down for ten minutes'); }
      if (t.kind === 'check') { for (const k of COMPS) { const x = c.comps[k], e = 13 - w.skill / 12; if (x.err > e) { x.err = e; x.known = clamp(x.cond + range(g, -e, e), 5, 100); } } done.push('Car looked over'); }
      if (t.kind === 'bolt') { r.prepBonus = night ? 1 : Math.min(1, r.prepBonus + 0.45); done.push('Bolts and fluids checked'); }
      if (isFix(t)) {
        // No clock to beat at night, but hands get clumsy after four hours of it.
        const x = c.comps[t.comp!], big = t.kind === 'big', odds = 0.5 + (suits(w, t) ? 0.07 : 0) + w.skill / 170 + (t.spare ? 0.12 : -0.12) + (night ? 0.06 - Math.max(0, t0 / 60 - 4) * 0.035 : 0), ok = chance(g, clamp(odds, 0.2, 0.97));
        if (t.spare) { const van = fromVan(r, t.comp!); r.spares[t.comp!]!--; if (van) { r.van![t.comp!]!--; post(g, 'Spares', -vanPrice(g, t.comp!), `${COMP[t.comp!].name} parts, ${shopName(g)}`, { entry: r.entry }); } else if (!theirSpares(g)) g.spares[t.comp!]--; }
        if (ok && big) {
          x.cond = Math.max(x.cond, Math.min(97, range(g, 80, 90) + Math.max(0, w.skill - 50) * 0.16)); x.quality = Math.max(x.quality, 0.95); x.known = x.cond; x.err = 4; delete r.limp[t.comp!];
          if (t.comp === 'chassis') c.twist = Math.round(c.twist * range(g, 0.3, 0.6));
          c.history.push({ day: g.day, text: `${BIG[t.comp!].label}, overnight at ${eventOf(g, entryOf(g)).name}.` });
          done.push(`${COMP[t.comp!].name} rebuilt by ${w.id === 'you' ? 'you' : w.name}`);
        } else if (ok) { x.cond = t.spare ? Math.max(x.cond, Math.min(92, range(g, 66, 84) + Math.max(0, w.skill - 60) * 0.25)) : Math.max(x.cond + 6, range(g, 28, 46)); x.quality = t.spare ? 0.9 : Math.min(x.quality, 0.7); x.known = x.cond; x.err = 6; delete r.limp[t.comp!]; done.push(`${COMP[t.comp!].name} ${t.spare ? 'repaired' : 'patched'} by ${w.id === 'you' ? 'you' : w.name}`); }
        else { x.cond = clamp(x.cond + 4); missed.push(`${COMP[t.comp!].name}: the repair did not take`); }
      }
      if (w.id === 'you' && t.kind !== 'rest' && !night) g.fatigue = clamp(g.fatigue + 2.5);
    }
    latest = Math.max(latest, t0);
    if (night) slept[w.id] = sleepFrom(s.minutes, t0);
  }
  if (night) bed(g, slept);
  if (latest > s.minutes + 0.5) { const m = Math.ceil(latest - s.minutes); r.penalties += m * 10; say(r, label, `Left ${m} minute${m > 1 ? 's' : ''} late, ${m * 10} seconds of penalties.`, 'bad'); r.lateMin = (r.lateMin ?? 0) + m; }
  if (!night && parkSpeeding(g, s.idx, latest > s.minutes + 0.5)) { r.penalties += 120; called(g, 'speed', label.toLowerCase(), 120); say(r, label, 'The limit in the service park is 15 mph. You were doing 22, past the one marshal with a radar gun. Two minutes.', 'bad'); }
  if (wantsSwap(g, r, c.model)) { swapEnds(r); done.push('Front and rear wheels swapped to even out the tires'); }
  if (done.length) say(r, label, `${done.join('. ')}.`, 'good');
  if (missed.length) say(r, label, `${missed.join('. ')}.`, 'bad');
  if ((r.lateMin ?? 0) > MAX_LATE) { finishOut(g, 'retired', `Over the ${MAX_LATE} minute lateness limit`); return; }
  r.svc = null; r.phase = 'loop'; if (night) r.lateMin = 0;
  const ok = r.mounted.every((id) => { const t = g.tires.find((x) => x.id === id); return t && t.status === 'ok' && t.tread > 22; });
  if (!ok) presetTires(g, defaultKind(g));
}

/** Small things that happen in a service park. None of them decides a rally. */
function moment(g: GameState) {
  const r = g.rally!, s = r.svc!, c = rcar(g), seen = (t: string) => r.log.some((l) => l.t === t);
  const all: { t: string; when?: boolean; do?: () => void }[] = [
    { t: 'You need a tarp under the car here, and yours is on the garage floor at home. Somebody drove to the hardware store.', when: !r.crew.length || !c.prep, do: () => { post(g, 'Event sundries', -24, 'A tarp, again', { entry: r.entry }); s.minutes -= 4; } },
    { t: 'The team next to you borrowed a torque wrench. It came back clean, with sandwiches.', do: () => { g.rep = clamp(g.rep + 0.4); g.fatigue = clamp(g.fatigue - 2); } },
    { t: 'One wheel nut had backed off half a turn. You check the others twice.' },
    { t: 'You can smell your brakes from two tents away.', when: c.comps.brakes.known < 65 },
    { t: 'You shoveled most of a bucket of gravel out from behind the skid plate.', when: eventOf(g, entryOf(g)).surface.gravel > 0.5 },
    { t: 'A kid asked for a team sticker. You had one left.', do: () => { g.rep = clamp(g.rep + 0.3); } },
    { t: `${r.codriver.name} checked the notice board. The restart has slipped, and you have six more minutes.`, when: !!r.codriver.name, do: () => { s.minutes += 6; } },
    { t: 'Your phone found one bar of signal and delivered eleven work emails. You put it back in the truck.', when: !boss(g) && !laid(g) },
  ];
  const open = all.filter((x) => x.when !== false && !seen(x.t)); if (!open.length) return;
  const x = pick(g, open); x.do?.(); say(r, svcName(g), x.t);
}

/* ---------- Coming back the next day ---------- */
/** Minutes late allowed on each leg before you are out. */
export const MAX_LATE = 30;
/** Which day of the rally a stage belongs to. */
export function legOf(g: GameState, st: Stage) { const e = entryOf(g); return legAt(eventOf(g, e), e.level, st.loop); }
/** Chance that a crew who stopped has the car running again by morning. */
export const MEND = 0.48;
/** When a new day starts, some of the cars that stopped yesterday are back, with the same penalties you would get. */
function comeback(g: GameState, from: number) {
  const r = g.rally!; if (!from || legOf(g, r.stages[from]) === legOf(g, r.stages[from - 1])) return;
  const h = { rng: hash(`${g.seed}|mend|${r.entry}|${from}`) }, names: string[] = [];
  for (const x of r.field) {
    if (!x.out || x.back || x.outAt === undefined) continue;
    const first = x.outAt; delete x.outAt; if (!chance(h, MEND)) continue;
    for (let i = first; i < from; i++) {
      const best = Math.min(...r.field.filter((y) => y.cls === x.cls && y.times[i] != null).map((y) => y.times[i]!)); if (!Number.isFinite(best) && r.results[i]?.note === 'cancelled') continue;
      x.total += (Number.isFinite(best) ? best : r.stages[i].base * 1.5) + (i === first ? 600 : 420);
    }
    x.out = false; x.back = true; names.push(x.name);
  }
  if (names.length) say(r, 'Overnight', `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length > 1 ? 'are' : 'is'} back after stopping yesterday, a long way down. Their generator ran until four.`);
}
/** People who would do most of a night's work for you. */
const helpers = (g: GameState) => workers(g).filter((w) => !['you', 'co', 'pit', 'shared'].includes(w.id)).length;
/** After retiring on an early leg, you can fix the car overnight and start the next one with a penalty. */
export function rejoinOffer(g: GameState) {
  const r = g.rally!, c = rcar(g);
  if (r.phase !== 'finish' || !r.out || r.rejoined || !r.results.length || !['crashed', 'broke', 'retired'].includes(r.out.result)) return null;
  const last = r.stages[r.results.length - 1], leg = legOf(g, last), from = r.stages.findIndex((s) => legOf(g, s) > leg);
  if (from < 0 || c.totalled || c.hold) return null;
  const chose = r.out.result === 'retired' && r.results.length < from, first = chose ? r.results.length : r.results.length - 1;
  const broken = COMPS.filter((k) => k === r.broke || r.limp[k] || c.comps[k].cond < 30), belts = faultsOf(c).some((f) => f.id === 'belts' && f.known), cost = Math.round(broken.reduce((s, k) => s + model(c).parts[k] * 0.35, 40 + (belts ? siteCost('belts') : 0)) / 10) * 10;
  const hands = Math.max(...workers(g).map((w) => w.skill)), odds = clamp(0.97 - broken.length * 0.13 + (hands - 50) / 180, 0.2, 0.97);
  return { first, from, missed: from - first, minutes: 10 + 7 * (from - first - 1), broken, belts, cost, odds, helpers: helpers(g) };
}
export function rejoin(g: GameState) {
  const o = rejoinOffer(g) ?? refuse('There is no way back into this one.'), r = g.rally!, c = rcar(g), cls = weekendClass(g);
  if (!canPay(g, o.cost)) refuse('You cannot cover the parts.');
  post(g, 'Repairs', -o.cost, 'Overnight repairs at the rally', { entry: r.entry });
  r.rejoined = true; delete r.broke; g.fatigue = clamp(g.fatigue + (o.helpers ? Math.max(4, 14 - o.helpers * 4) : 24));
  for (const id of r.crew) { const p = personOf(g, id); if (p) p.rel = clamp(p.rel - 3); }
  if (!chance(g, o.odds)) { say(r, 'Overnight', 'You worked until three and it still would not move under its own power. That is that.', 'bad'); return; }
  for (const k of o.broken) { c.comps[k].cond = Math.max(c.comps[k].cond, range(g, 38, 56)); c.comps[k].known = c.comps[k].cond; c.comps[k].err = 8; c.comps[k].quality = Math.min(c.comps[k].quality, 0.75); delete r.limp[k]; }
  if (o.belts) relabel(c, 'belts', g.day);
  for (let i = o.first; i < o.from; i++) {
    if (i < r.results.length) { const x = r.results[i]; if (x.time !== null) r.total -= x.time; x.time = null; x.pos = 0; x.gap = 0; x.note = 'missed'; }
    else { r.next = i; settleStage(g, null, ['You were not there. The car was on stands.'], r.aggro); r.results[i].note = 'missed'; }
    const best = Math.min(...r.field.filter((x) => x.cls === cls && x.times[i] != null).map((x) => x.times[i]!));
    r.total += (Number.isFinite(best) ? best : r.stages[i].base * 1.5) + (i === o.first ? 600 : 420);
  }
  r.next = o.from; comeback(g, o.from); r.out = null; r.phase = 'loop'; r.lateMin = 0; r.ranFrom = r.results.length; delete r.why;
  presetTires(g, defaultKind(g));
  say(r, 'Overnight', `Back in. The scrutineer looked it over again and signed. ${o.missed} missed stage${o.missed > 1 ? 's' : ''}, each scored as the class best plus a penalty, ${o.minutes} minutes in all.`, 'good');
}

/* ---------- The end ---------- */
function finishOut(g: GameState, result: EventReport['result'], why: string) { const r = g.rally!; r.out = result === 'finished' ? null : { result, why }; r.snag = null; r.svc = null; r.phase = 'finish'; if (!r.out) openBoard(g); }

export function buildReport(g: GameState): EventReport {
  const r = g.rally!, e = entryOf(g), ev = eventOf(g, e), c = rcar(g), rt = route(ev, e.level), ref = { entry: e.id };
  const k = weekendClass(g), notices = closeBoard(g);
  if (!r.out && !lookedAt(g)) { const why = teardown(g, e, c, standings(g, k).findIndex((x) => x.you) + 1); if (why) r.out = { result: 'dq', why }; }
  const result: EventReport['result'] = r.out?.result ?? 'finished';
  const cls = standings(g, k), all = standings(g), pos = cls.findIndex((x) => x.you) + 1, overall = all.findIndex((x) => x.you) + 1;
  const doneMiles = r.results.filter((x) => x.time !== null && x.note !== 'given').reduce((s, x) => s + r.stages[x.n - 1].miles, 0);
  const frac = Math.max(0.1, doneMiles / rt.miles);
  const est = estimate(g, { ...e, crew: r.crew, codriver: r.codriver.id });
  const ln = (k: string) => est.lines.filter((l) => l.key === k && l.amt > 0).reduce((s, l) => s + l.amt, 0);
  post(g, 'Rally fuel', -ln('rallyfuel') * (result === 'dns' ? 0.1 : frac), 'Rally fuel', ref);
  for (const l of est.lines) if (l.key === 'crew' && l.amt > 0) post(g, 'Crew', -l.amt, l.label === 'Crew' ? 'Crew pay and travel money' : l.label === 'Prep shop' ? l.detail : l.label, ref);
  const share = est.lines.find((l) => l.amt < 0);
  if (share && r.codriver.id) post(g, 'Crew', -share.amt, `${r.codriver.name}'s share of the entry`, ref);

  // Reputation, sponsors, relationships.
  let rep = result === 'finished' ? 2.2 + (pos <= 3 && cls.length >= 4 ? 4 - pos : 0) + (e.level === 'national' ? 1.5 : 0) : result === 'dns' ? -0.5 : result === 'dq' ? 0 : 0.6;
  if (result === 'finished') rep += (model(c).fan ?? 0) * 0.6 + (c.built ? 0.3 : 0);
  rep *= 1 - g.rep / 130; g.rep = clamp(g.rep + rep);
  for (const s of g.sponsors) if (s.deal) s.deal.events++;
  if (result === 'finished' && pos <= 3 && cls.length >= 4) payPodium(g, ev.name);
  for (const id of [...r.crew, r.codriver.id]) {
    const p = personOf(g, id); if (!p) continue;
    const mood = { camp: -2, truck: hasBunk(g, e) ? -2 : -7, friends: 2, motel: 1, house: 4, hotel: 4 }[e.lodging], tired = p.asks.filter((a) => g.day - a < 100).length;
    p.rel = clamp(p.rel + 4 + mood * (p.note.includes('camping') ? 1.6 : 1) + (result === 'finished' ? 3 : result === 'dns' ? -3 : 0) - Math.max(0, tired - 1) * 3.2);
    p.events++; p.skill = clamp(p.skill + (1 - p.skill / 100) * 2.2);
  }
  const teach = [...r.crew.map((id) => personOf(g, id)!)].sort((a, b) => b.skill - a.skill)[0], lessons: string[] = [];
  if (teach && result !== 'dns') {
    const kids = r.crew.map((id) => personOf(g, id)!).filter((p) => teach.skill - p.skill > 15);
    for (const p of kids) p.skill = clamp(p.skill + 1.6);
    if (kids.length) lessons.push(`${teach.name} spent the weekend showing ${kids.map((p) => p.name).join(' and ')} how it is done.`);
    if (teach.skill - g.skills.mechanic > 15) { gain(g, 'mechanic', 0.5); lessons.push(`You held the light for ${teach.name}, and learned something.`); }
  }
  shootRally(g, e, result, pos, cls.length, r.results.length);
  const award = contingency(g, e, result, cls, all);
  c.prep = 0;
  for (const id of r.mounted) { const t = g.tires.find((x) => x.id === id); if (t && t.tread < 6) t.status = 'dead'; }
  for (const t of g.tires) t.tread = Math.round(t.tread);
  const costs: Record<string, number> = {};
  for (const x of g.ledger) if (x.entry === e.id) costs[x.cat] = (costs[x.cat] ?? 0) - x.amt;
  const skills: EventReport['skills'] = {};
  for (const k of Object.keys(g.skills) as Skill[]) { const d = g.skills[k] - r.skillsBefore[k]; if (Math.abs(d) > 0.05) skills[k] = Math.round(d * 10) / 10; }
  if (result === 'finished') { g.milestones.finish ??= g.day; if (pos <= 3 && cls.length >= 4) g.milestones.podium ??= g.day; if (pos === 1 && cls.length >= 4) g.milestones.win ??= g.day; if (e.level === 'national') g.milestones.national ??= g.day; if (ev.country !== country(g)) g.milestones.abroad ??= g.day; }
  if (result === 'finished') spirit(g, c, ev.name);
  const rep_: EventReport = {
    id: uid(g, 'rep'), entry: e.id, event: ev.id, name: ev.name, start: e.start, season: e.season, level: e.level, cls: k, carName: carName(c), car: c.id, codriver: r.codriver.name, crew: r.crew.map((id) => personOf(g, id)!.name),
    result, why: r.out?.why ?? '', pos: result === 'finished' ? pos : 0, of: cls.length, overall: result === 'finished' ? overall : 0, overallOf: all.length, time: r.total + r.penalties, penalties: r.penalties,
    miles: Math.round(doneMiles * 10) / 10, milesTotal: rt.miles, stagesDone: r.results.filter((x) => x.time !== null && x.note !== 'given').length, stagesTotal: r.stages.length,
    costs: Object.entries(costs).filter((x) => x[1] !== 0).map(([cat, amt]) => ({ cat, amt })), total: 0, before: r.before, after: Object.fromEntries(COMPS.map((k) => [k, Math.round(c.comps[k].known)])) as EventReport['after'],
    hired: careOf(e)?.id, skills, rep: Math.round(rep * 10) / 10, award, log: [...r.results.flatMap((x) => [...r.log.filter((l) => l.h === `Before SS${x.n}`).map((l) => `${l.h}: ${l.t}`), `SS${x.n}: ${x.lines.join(' ')}`]), ...notices, ...lessons], pto: 0, standings: cls.slice(0, 12).map(({ name, car, time, you }) => ({ name, car, time, you })),
  };
  c.history.push({ day: g.day, text: result === 'finished' ? `Finished ${ev.name}, P${pos} of ${cls.length} in ${CLASS_NAME[k]}.` : `${ev.name}: ${r.out!.why}.` }); if (!e.rental) markLife(g, c, rep_.miles);
  return rep_;
}
/** Charge the drive home and close the books on the event. */
export function closeRally(g: GameState): EventReport {
  const e = entryOf(g), ev = eventOf(g, e), rep = buildReport(g), chk = checkTrip(g, e), ref = { entry: e.id };
  const haul = haulCost(g, ev, chk.miles, e.back - e.depart + 1, e.transport, 2 + e.crew.length), dead = e.transport === 'plated' && (rep.result === 'crashed' || rep.result === 'broke');
  const gone = returnRental(g, e); if (gone) { rep.log.push(gone.text); mail(g, ev.name, 'Handing the car back', gone.text, gone.bill ? 'bad' : 'good'); }
  if (dead) { post(g, 'Towing', -Math.round(150 + chk.miles * 2.1), `Flatbed home, ${chk.miles} mi`, ref); rep.log.push('You drove it there. A flatbed drove it home.'); }
  else post(g, 'Towing', -haul.fuel / 2 * range(g, 0.95, 1.08), `${pulls(e.transport) ? 'Tow fuel' : 'Travel'} home, ${chk.miles} mi`, ref);
  if (e.transport === 'owned') { post(g, 'Towing', -haul.rig, needsDriver(g, 'owned') ? 'Tow rig upkeep and a hired driver' : 'Tow rig upkeep', ref); wearRig(g, chk.miles * 2); }
  g.fatigue = clamp(g.fatigue + chk.fatigueBack * (chk.backTight ? 1.5 : 1));
  if (chk.backTight && chance(g, 0.12)) { post(g, 'Towing', -420, 'Fell asleep, clipped a guardrail, bent the trailer fender', ref); rep.log.push('The overnight drive home nearly went very wrong.'); }
  const met = result(rep) ? meetPeople(g) : null;
  if (met) mail(g, met.name, 'Good meeting you at service', `If you ever need ${met.role === 'crew' ? 'a hand at service' : 'someone in the right seat'}, let me know. I am in ${met.town}.`, 'good');
  const costs: Record<string, number> = {};
  for (const x of g.ledger) if (x.entry === e.id) costs[x.cat] = (costs[x.cat] ?? 0) - x.amt;
  rep.costs = Object.entries(costs).filter((x) => x[1] !== 0).map(([cat, amt]) => ({ cat, amt })); rep.total = rep.costs.reduce((s, x) => s + x.amt, 0);
  recordPlayer(g, rep);
  const round = g.rounds.find((x) => x.event === rep.event && x.season === rep.season && x.level === rep.level);
  if (round && rep.result !== 'dns') rep.points = pointsEarned(g, rep, round);
  rep.real = usedUp(g, rep);
  e.status = 'done';
  g.reports.push(rep); g.rally = null;
  return rep;
}
const result = (r: EventReport) => r.result !== 'dns';
