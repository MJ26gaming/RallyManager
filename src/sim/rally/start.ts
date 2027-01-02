import { YOU } from '../champ';
import { startOrder } from '../seeding';
import { type CompKey, COMPS } from '../../data/cars';
import { K } from '../../data/constants';
import { FAULT } from '../../data/faults';
import { STAGE_A, STAGE_B } from '../../data/names';
import { rentalPlan } from '../../data/rentals';
import { hanging, SIDE } from '../body';
import { careCrew, careOf, readyCar, shopName } from '../care';
import { gain } from '../career';
import { strain } from '../cargo';
import { canPay, car as getCar, country, post, refuse } from '../core';
import { yearOf, ymd, fmtDay } from '../dates';
import { gearCheck } from '../gear';
import { booked, payMedia } from '../media';
import { signed } from '../pact';
import { addRust } from '../parts';
import { personOf } from '../people';
import { neighbor } from '../pit';
import { ranchRules, type RallyEvent } from '../../data/events';
import { checkTrip, counted, estimate, eventOf, haulCost, needsRestrictor, route } from '../plan';
import { dirty, EDGE } from '../protest';
import { shelf } from '../reckon';
import { collectRental, rentalDue, rentalShort, rentalTires } from '../rental';
import { fieldFor, mainGround, rivalPace, otherList } from '../rivals';
import { chance, clamp, hash, int, pick, rand, range } from '../rng';
import { faultsOf, scrutineer } from '../tech';
import { borrowed, hasBunk, ROAD, roadCrash, semi, towTrouble, wearRig, wreckLoan } from '../towing';
import { brakeRisk, pulledOver, weakSpot } from '../trailer';
import { canCross, needsPassport, pulls } from '../travel';
import type { Car, Entry, GameState, Racer, Rally, Stage, Surf } from '../types';
import { bestTires, carValue, onShow, reveal, sparePrice } from '../vehicles';
import { PLATED_TIRES, rims, wheelRoom } from '../wheels';
import { entryOf, rcar, say } from './base';
import { grounded } from '../heart';
import { skies, snowSoon } from '../outlook';
import { defaultKind, presetTires, theirSpares } from './fitting';
import { finishOut } from './finish';

/* Getting to the start: the drive out, tech, and recce. */

export function startProblems(g: GameState, e: Entry): string[] {
  const out: string[] = [],
    c = getCar(g, e.car),
    ev = eventOf(g, e);
  if (!c) return ['You have no car for this entry.'];
  if (c.readyDay > g.day) out.push('The car has not been delivered yet.');
  if (c.shopUntil > g.day) out.push(onShow(g, c) ?? 'The car is still at the shop.');
  if (c.project?.length) out.push('The car is not finished. It is still a street car.');
  if (c.totalled) out.push('The shell is written off.');
  if (!e.rental && rims(g).ok < 4) out.push(`You have ${rims(g).ok} straight wheels. The car has four corners.`);
  if (c.hold) out.push('The logbook is on hold until the chassis is repaired and inspected.');
  if (g.tasks.some((t) => t.car === c.id && t.kind === 'repair' && t.done > 0 && t.method !== 'service'))
    out.push('The car is in pieces with a repair half finished.');
  if (!c.project?.length && g.tasks.some((t) => t.car === c.id && t.kind === 'build' && t.done > 0))
    out.push('The car is in pieces with an upgrade half finished.');
  if (g.tasks.some((t) => t.car === c.id && t.kind === 'reshell')) out.push('The car is between shells.');
  if (grounded(g)) out.push(`Your doctor has not cleared you to race. That is ${fmtDay(g.heart!.ok)} at the earliest.`);
  if (rentalShort(g, e)) out.push(`The rental needs $${rentalDue(e).toLocaleString()} today, deposit included.`);
  if (needsPassport(g, ev) && !canCross(g, e.depart))
    out.push(g.passport ? 'Your passport has not arrived.' : 'You need a passport to get there.');
  if (!(e.rental && rentalPlan(e.rental.kind).full) && g.tires.filter((t) => t.status === 'ok' && t.tread > 5).length < 4)
    out.push('You need at least four usable tires.');
  if (checkTrip(g, e).impossible) out.push(`You cannot reach ${ev.town} in time from here.`);
  return out;
}
const NIGHT = ['pines', 'snodrift', 'percneige', 'nemadji', 'bigwhite', 'ranch1', 'ranch3', 'ranch4'];
/** Whether the last loop of this rally runs after dark. */
export const hasNight = (e: Pick<Entry, 'event'>) => NIGHT.includes(e.event);
export const LIGHTS = 380;
export function buyLights(g: GameState, id: string) {
  const c = getCar(g, id)!;
  if (c.lights) refuse('It already has one.');
  if (!canPay(g, LIGHTS)) refuse('You cannot cover that.');
  post(g, 'Spares', -LIGHTS, 'Light pod and wiring', { car: c.id });
  c.lights = true;
}
function stageList(g: GameState, e: Entry): Stage[] {
  const ev = eventOf(g, e),
    r = route(ev, e.level),
    loops = ev.services.length + 1;
  const n = r.stages,
    names: string[] = [],
    raw: number[] = [];
  const turns = ev.courses?.flatMap((k, c) => Array<number>(k).fill(c));
  const uniq = ev.both ? 2 : ev.courses ? ev.courses.length : ev.sprint ? 1 : Math.max(3, Math.ceil(n * 0.6));
  for (let i = 0; i < uniq; i++) {
    let s = '';
    do s = `${pick(g, STAGE_A)} ${pick(g, STAGE_B)}`;
    while (names.includes(s));
    if (ev.both && i) s = `${names[0]} Reverse`;
    names.push(s);
  }
  const count: Record<string, number> = {};
  const len: Record<string, number> = {};
  const surfOf: Record<string, Stage['surface']> = {};
  const out: Stage[] = [];
  for (let i = 0; i < n; i++) {
    const nm = names[turns ? turns[i] : i % uniq];
    len[nm] ??= ev.both ? 1 : range(g, 0.6, 1.5);
    if (!surfOf[nm]) {
      let x = rand(g);
      surfOf[nm] = 'gravel';
      for (const k of ['snow', 'tarmac', 'sand', 'gravel'] as const) {
        x -= ev.surface[k];
        if (x < 0) {
          surfOf[nm] = k;
          break;
        }
      }
    }
    count[nm] = (count[nm] ?? 0) + 1;
    raw.push(len[nm]);
    const loop = turns ? turns[i] : Math.min(loops - 1, Math.floor((i * loops) / n));
    out.push({ n: i + 1, name: `${nm} ${count[nm]}`, miles: 0, loop, base: 0, surface: surfOf[nm], night: false });
  }
  // Nobody runs a stage over 15 miles, or over 5 at the ranch. Spread what is left over the others.
  const longest = ranchRules(ev) ? 4.9 : 14.9;
  for (let k = 0; k < 20; k++) {
    const all = raw.reduce((a, b) => a + b, 0),
      top = (longest / r.miles) * all;
    if (!raw.some((x) => x > top)) break;
    raw.forEach((x, i) => {
      raw[i] = Math.min(x, top * 0.97);
    });
  }
  const sum = raw.reduce((a, b) => a + b, 0);
  out.forEach((s, i) => {
    s.miles = Math.round((raw[i] / sum) * r.miles * 10) / 10;
    const mph = ev.speed * range(g, 0.93, 1.07) * (s.surface === 'tarmac' ? 1.12 : 1);
    s.base = (s.miles / mph) * 3600;
  });
  // The quickest roads get something to slow you down. Repeats of a stage share it.
  for (const nm of names) {
    const h = { rng: hash(`${g.seed}|slow|${e.id}|${nm}`) };
    if (surfOf[nm] !== 'snow' && chance(h, clamp((ev.speed - 49) * 0.02, 0, 0.22))) {
      const kind = chance(h, 0.4) ? 'virtual' : 'blocks';
      for (const s of out) if (s.name.slice(0, s.name.lastIndexOf(' ')) === nm) s.chicane = kind;
    }
  }
  if (hasNight(e))
    out.forEach((s) => {
      s.night = s.loop === loops - 1;
    });
  return out;
}
function buildField(g: GameState, e: Entry): Racer[] {
  const ev = eventOf(g, e),
    surf = mainGround(ev);
  return fieldFor(g, g, ev, e.level, e.season).map((r) => ({
    id: r.id,
    name: r.name,
    car: r.car,
    cls: r.cls,
    total: 0,
    out: false,
    pace: rivalPace(g, r, surf) - (dirty(g, r, e.season) ? EDGE : 0),
    reliab: r.reliab,
    skill: r.skill,
    times: [],
  }));
}
export function beginRally(g: GameState, e: Entry) {
  const bad = startProblems(g, e);
  if (bad.length) refuse(bad[0]);
  if (g.rally) refuse('A rally is already under way.');
  const ev = eventOf(g, e),
    c = getCar(g, e.car)!;
  readyCar(g, e);
  e.status = 'active';
  // Volunteers and co-drivers sometimes fail to show.
  const crew: string[] = [],
    lost: string[] = [];
  for (const id of e.crew) {
    const p = personOf(g, id);
    if (!p) continue;
    if (chance(g, (100 - p.reliable) * 0.0028)) lost.push(p.name);
    else crew.push(id);
  }
  let co = personOf(g, e.codriver);
  if (co && chance(g, (100 - co.reliable) * 0.0018)) {
    lost.push(co.name);
    co = undefined;
  }
  const weather = skies(g, e);
  const forecast = weather.map((w, i) => {
    const conf = 0.62 - i * 0.07,
      f = {} as Record<Surf, number>;
    for (const k of ['dry', 'wet', 'snow', 'ice'] as Surf[]) f[k] = Math.round(100 * ((k === w ? conf : 0) + (1 - conf) * ev.weather[k]));
    return f;
  });
  const winter = ev.surface.snow > 0.5;
  const white = snowSoon(g, e),
    alt = bestTires(g, winter ? 'gravel' : 'winter', bestTires(g, winter ? 'winter' : 'gravel', 8).length < 4 || white ? 4 : 0),
    // Leave room for the snow tires, if anybody is forecasting snow.
    main = bestTires(g, winter ? 'winter' : 'gravel', white ? Math.max(4, Math.min(8, wheelRoom(g, e) - alt.length)) : 8);
  const theirs = rentalTires(g, e),
    taken = theirs ?? [...main, ...alt].map((t) => t.id).slice(0, wheelRoom(g, e));
  g.rally = {
    worth: carValue(c),
    entry: e.id,
    event: ev.id,
    phase: 'loadout',
    taken,
    spares: theirs
      ? Object.fromEntries(COMPS.map((k) => [k, 2]))
      : e.transport === 'plated'
        ? Object.fromEntries(
            COMPS.filter((k) => g.spares[k] > 0)
              .slice(0, 3)
              .map((k) => [k, 1]),
          )
        : { ...g.spares },
    mounted: [],
    carried: [],
    codriver: co
      ? { id: co.id, name: co.name, notes: co.skill, chem: clamp(co.rel * 0.5 + co.events * 9 + (signed(g, co.id, e.season) ? 10 : 0)) }
      : { id: null, name: '', notes: 0, chem: 0 },
    crew,
    stages: stageList(g, e),
    next: 0,
    results: [],
    field: buildField(g, e),
    weather,
    forecast,
    roadTemp: Math.round(range(g, ev.temp[0], ev.temp[1])),
    aggro: 'normal',
    notesQ: 0.5,
    limp: {},
    total: 0,
    penalties: 0,
    snag: null,
    svc: null,
    log: [],
    before: Object.fromEntries(COMPS.map((k) => [k, Math.round(c.comps[k].known)])) as Rally['before'],
    skillsBefore: { ...g.skills },
    out: null,
    late: false,
    promo: false,
    ptoUsed: 0,
    techIssues: [],
    prepBonus: c.prep,
    shelf: shelf(g),
  };
  const pros = careCrew(e);
  if (pros.length) {
    g.rally.hands = pros.length;
    say(
      g.rally,
      'Load-out',
      `${shopName(g)} is sending ${pros.length === 2 ? 'two' : 'three'} people in their own van. They left before you did.`,
      'good',
    );
  }
  const field = g.rally.field.map((x) => x.id);
  g.rally.others = otherList(g, ev, e.level, e.season, field);
  g.rally.order = startOrder(g, [YOU, ...field], e.id);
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
  if (!r.taken.includes(id) && entryOf(g).transport === 'plated' && r.taken.length >= PLATED_TIRES)
    refuse('Six is all that fits in the back seat.');
  if (!r.taken.includes(id) && r.taken.length >= wheelRoom(g, entryOf(g)))
    refuse(`You own ${rims(g).ok} straight wheels, and every tire needs one.`);
  r.taken = r.taken.includes(id) ? r.taken.filter((x) => x !== id) : [...r.taken, id];
}
/** Drive out. Charges travel costs and lands at scrutineering. */
export function driveOut(g: GameState) {
  const r = g.rally!,
    e = entryOf(g),
    ev = eventOf(g, e),
    c = rcar(g);
  if (!r.codriver.name && !ranchRules(ev)) refuse('Nobody is sitting next to you. Find a co-driver first.');
  if (r.taken.filter((id) => g.tires.some((t) => t.id === id && t.status === 'ok')).length < 4) refuse('Load at least four usable tires.');
  const est = estimate(g, { ...e, crew: r.crew }),
    chk = checkTrip(g, e),
    ref = { entry: e.id };
  const haul = haulCost(g, ev, chk.miles, est.nights + 1, e.transport, est.people);
  collectRental(g, e);
  post(
    g,
    'Towing',
    (-haul.fuel / 2) * range(g, 0.95, 1.08),
    `${pulls(e.transport) ? 'Tow fuel' : 'Travel'} to ${ev.town}, ${chk.miles} mi`,
    ref,
  );
  if (e.transport !== 'owned')
    post(
      g,
      'Towing',
      -haul.rig,
      {
        rented: 'Truck and trailer rental',
        borrowed: 'Thanks for the borrowed rig',
        shared: 'Share of the trailer',
        hauler: 'Transporter, both ways',
        plated: '',
        car: '',
        owned: '',
      }[e.transport],
      ref,
    );
  if (e.transport === 'borrowed') {
    g.borrows.push(g.day);
    borrowed(g);
  }
  const line = (k: string) => est.lines.filter((l) => l.key === k && l.amt > 0).reduce((s, l) => s + l.amt, 0);
  post(g, 'Lodging', -line('lodging') * range(g, 0.94, 1.1), `${est.nights} nights, ${ev.town}`, ref);
  post(g, 'Food', -line('food') * range(g, 0.9, 1.15), `Food for ${est.people}`, ref);
  payMedia(g, e);
  post(g, 'Event sundries', -line('other') + (booked(e)?.price ?? 0), 'Timing kit, ice, tape, paperwork', ref);
  g.fatigue = clamp(g.fatigue + chk.fatigueOut);
  say(
    r,
    'Travel',
    `${chk.miles} miles to ${ev.town}, about ${chk.hours.toFixed(0)} hours ${pulls(e.transport) ? 'with the trailer' : e.transport === 'plated' ? 'in the rally car, with earplugs' : chk.hours === 9 && chk.miles > 850 ? 'by plane' : 'in a car with working air conditioning'}. ${chk.hired ? 'The driver you hired did all of it. You slept in the trailer and heard every bridge.' : chk.drivers > 1 ? `${chk.drivers} people shared the driving.` : 'You drove all of it.'}`,
  );
  if (e.transport === 'owned' && semi(g))
    say(
      r,
      'Arrival',
      pick({ rng: hash(`${g.seed}|park|${e.id}`) }, [
        'Backing it into the service park took two marshals, a cone, and the patience of everybody behind you.',
        'The service park was laid out for pickups. They moved a portable toilet for you.',
        'People walked over to look at the trailer before anybody looked at the car.',
      ]),
    );
  let held = false;
  if (ev.country !== country(g)) {
    const x = rand(g);
    held = x < 0.08;
    say(
      r,
      'Border',
      held
        ? 'Four hours at the border. They wanted a list of every spare part with its value, and then they wanted to see every spare part.'
        : x < 0.3
          ? 'Two hours at the border explaining what a co-driver is.'
          : 'Border crossing without trouble. They asked if it was fast.',
      held ? 'bad' : undefined,
    );
    if (held) g.fatigue = clamp(g.fatigue + 5);
  }
  const trouble = (chk.miles / 1000) * towTrouble(g, e.transport) * strain(g, e);
  if (chance(g, trouble)) {
    const weak = e.transport === 'owned' ? weakSpot(g) : null,
      [t, cost, f] = weak
        ? [weak.text, weak.cost, weak.tired]
        : pick(
            g,
            e.transport === 'plated'
              ? ([
                  ['A wheel stud sheared at a gas station. Nobody within forty miles had one.', 90, 6],
                  ['It overheated in traffic, which it was never built to sit in.', 60, 5],
                ] as [string, number, number][])
              : ([
                  ['A trailer tire let go on the interstate. One hour on the shoulder.', 190, 4],
                  ['A trailer wheel bearing failed. You found the last parts store open in the county.', 260, 7],
                  ['The truck went into limp mode on a long grade. A sensor and a prayer fixed it.', 320, 6],
                ] as [string, number, number][]),
          );
    post(g, 'Towing', -cost, 'Roadside breakdown', ref);
    g.fatigue = clamp(g.fatigue + f);
    say(r, 'Breakdown', t, 'bad');
    if (e.transport === 'owned') wearRig(g, 0, 3);
    if (e.transport === 'borrowed') wreckLoan(g);
  }
  const cop = e.transport === 'owned' ? pulledOver(g, e.id, yearOf(g.day)) : null;
  if (cop) say(r, 'Traffic stop', cop, 'bad');
  if (e.transport === 'owned' && chance(g, (chk.miles / 1000) * ROAD * brakeRisk(g) * (ev.surface.snow > 0.5 ? 2.2 : 1))) {
    say(r, 'Highway', roadCrash(g, c, ref), 'bad');
    g.fatigue = clamp(g.fatigue + 10);
  }
  if (chk.nights) {
    say(
      r,
      'Overnight',
      'A motel off the interstate, with the trailer parked across nine spaces under the only light. Everyone slept.',
      'good',
    );
  }
  if (!e.rental) {
    if (ev.surface.snow > 0.5) addRust(c, 2.5);
    else if (pulls(e.transport) && [11, 0, 1, 2].includes(ymd(e.depart).m)) addRust(c, 1);
  }
  if (e.transport === 'plated')
    for (const k of COMPS) {
      const x = c.comps[k];
      x.cond = clamp(x.cond - chk.miles * 0.007, 5);
      x.known = clamp(x.known - chk.miles * 0.007, 5);
    }
  r.late = chk.late || (held && chk.slack < 4) || chance(g, chk.slack < 2 && trouble > 0 ? 0.08 : 0);
  if (r.late) say(r, 'Arrival', 'You arrived after recce opened. There is only time for one hurried pass.', 'bad');
  if (needsRestrictor(g, c, ev)) {
    if (!c.novice) {
      post(g, 'Safety & license', -K.noviceRestrictor, 'Novice restrictor', { entry: e.id, car: c.id });
      c.novice = true;
    }
    say(
      r,
      'Scrutineering',
      `The inspector sealed the 30 mm restrictor. It stays until you have four rallies behind you. You have ${counted(g)}.`,
    );
  }
  for (const t of gearCheck(g, e.id)) say(r, 'Scrutineering', t, 'bad');
  r.techIssues = techCheck(g, c);
  const found = scrutineer(g, e, c);
  r.mustFix = found.must;
  if (found.noted.length)
    say(
      r,
      'Scrutineering',
      `Written in the logbook, to fix before your next rally: ${found.noted.map((x) => FAULT[x].name.toLowerCase()).join('; ')}.`,
      'bad',
    );
  if (r.hands && !theirSpares(g)) {
    r.prepBonus = Math.max(r.prepBonus, 0.6);
    reveal(g, c, 6);
    say(
      r,
      'Service',
      `${shopName(g)} had the car on stands within ten minutes, and went over every bolt the night before the start.`,
      'good',
    );
  }
  if (careOf(e)?.id === 'works' && !theirSpares(g)) {
    r.van = Object.fromEntries(COMPS.map((k) => [k, 1]));
    for (const k of COMPS) r.spares[k] = (r.spares[k] ?? 0) + 1;
  }
  r.phase = 'tech';
}
/** What a part from the shop's van costs you. Your own go first. */
export const vanPrice = (g: GameState, k: CompKey) => Math.round((sparePrice(g, rcar(g), k) * 1.15) / 5) * 5;
export const fromVan = (r: Rally, k: CompKey) => (r.van?.[k] ?? 0) > 0 && (r.spares[k] ?? 0) <= r.van![k]!;
export function techCheck(g: GameState, c: Car): string[] {
  const out: string[] = [];
  if (c.comps.chassis.cond < 40) out.push('Cracked structure around a cage mount');
  const loose = hanging(c);
  if (loose.length) out.push(`Loose bodywork: ${loose.map((s) => SIDE[s].toLowerCase()).join(', ')}`);
  if (c.comps.brakes.cond < 24) out.push('Brakes are below the minimum');
  if (c.comps.steering.cond < 16) out.push('Dangerous play in the steering');
  void g;
  return out;
}
export function fixTech(g: GameState) {
  const r = g.rally!,
    c = rcar(g),
    best = Math.max(g.skills.mechanic, ...careCrew(entryOf(g)).map((x) => x.skill), ...r.crew.map((id) => personOf(g, id)!.skill));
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
  const c = rcar(g);
  if (!faultsOf(c).some((f) => f.due)) c.cert = yearOf(entryOf(g).start);
  say(r, 'Scrutineering', 'Passed. Sticker on the cage, logbook stamped.', 'good');
  r.phase = 'recce';
}
export type Recce = 'once' | 'twice' | 'careful' | 'laps';
export const RECCE: Record<Recce, { name: string; q: number; tired: number; note: string }> = {
  once: { name: 'One pass, early dinner', q: 0.44, tired: 2, note: 'Rough notes, more sleep' },
  twice: { name: 'Two passes', q: 0.66, tired: 7, note: 'Write, then check' },
  careful: { name: 'Two passes and a late rewrite', q: 0.8, tired: 14, note: 'Best notes, short night' },
  laps: { name: 'Laps until somebody wants the road back', q: 0.9, tired: 14, note: 'In the rally car, as often as you like' },
};
/** The ranch does not count passes. Everybody else allows two. */
export const reccesAt = (ev: RallyEvent): Recce[] => (ranchRules(ev) ? ['once', 'twice', 'laps'] : ['once', 'twice', 'careful']);
export function doRecce(g: GameState, k: Recce) {
  const r = g.rally!,
    e = entryOf(g),
    ev = eventOf(g, e),
    solo = !r.codriver.name;
  if (!reccesAt(ev).includes(k)) refuse(ranchRules(ev) ? 'There is no need for that here.' : 'Two passes is the limit.');
  if (r.late && ev.series === 'ARA' && !ranchRules(ev) && chance(g, 0.12)) {
    post(g, 'Event sundries', -200, 'Fine for speeding in recce', { entry: e.id });
    say(r, 'Recce', 'You hurried, and there was a radar gun behind the marshal. First offence, $200.', 'bad');
  }
  if (r.late && k !== 'once') refuse('You arrived too late for more than one pass.');
  const x = RECCE[k];
  r.notesQ = clamp(
    // Alone, all you have is what you can remember.
    (solo
      ? x.q * 0.55 + (g.skills.notes / 100) * 0.15
      : x.q * 0.5 + (g.skills.notes / 100) * 0.22 + (r.codriver.notes / 100) * 0.24 + (r.codriver.chem / 100) * 0.12) - (r.late ? 0.1 : 0),
    0.08,
    1,
  );
  g.fatigue = clamp(
    g.fatigue + x.tired + { camp: 4, truck: hasBunk(g, e) ? 2 : 7, friends: 2, motel: 0, house: -3, hotel: -4 }[e.lodging] - 6,
  );
  gain(g, 'notes', 0.5);
  say(
    r,
    'Recce',
    solo
      ? `${x.name}. Nobody will be reading to you, so ${r.notesQ > 0.5 ? 'you learned the corners that matter.' : 'you will have to remember it. You remember some of it.'}`
      : `${x.name}. ${r.notesQ > 0.7 ? 'You both trust these notes.' : r.notesQ > 0.5 ? 'Usable notes with a few question marks.' : 'Thin notes. Leave some margin.'}`,
  );
  presetTires(g, defaultKind(g));
  r.phase = 'loop';
}
