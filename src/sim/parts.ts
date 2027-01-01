import type { CompKey } from '../data/cars';
import { atHome, car as getCar, mail, pay, refuse, uid } from './core';
import { clamp, hash } from './rng';
import { jobHours, weldBlock } from './workshop';
import type { Car, GameState } from './types';

/* ---------- Which part it is ---------- */
/** `cost` and `hours` are shares of doing the whole system with new parts. */
export interface Part {
  name: string;
  low: string;
  worn: string;
  cost: number;
  hours: number;
}
const p = (name: string, low: string, worn: string, cost: number, hours: number): Part => ({ name, low, worn, cost, hours });
export const PARTS: Record<CompKey, Part[]> = {
  engine: [
    p(
      'head gasket',
      'Sweet-smelling white smoke, and bubbles in the coolant',
      'Slow to start hot, and it drinks a little coolant',
      0.26,
      0.5,
    ),
    p('rod bearings', 'Knocks when hot, and oil pressure drops at idle', 'A tick that goes away when you turn up the radio', 0.34, 0.6),
    p('ignition', 'Misses badly above five thousand', 'Hesitates when it is wet out', 0.16, 0.2),
  ],
  drivetrain: [
    p('clutch', 'Revs climb on hills and the speed does not', 'Bites right at the top of the pedal', 0.24, 0.5),
    p('synchros', 'Glitter in the gear oil, pops out of third', 'Second gear needs patience', 0.32, 0.65),
    p('mounts', 'The whole drivetrain clunks on and off the throttle', 'The shifter moves when you do', 0.15, 0.25),
  ],
  suspension: [
    p('dampers', 'A damper is weeping and the rear skips over bumps', 'It floats for a moment after every crest', 0.32, 0.4),
    p('bushings', 'The car steers itself under braking', 'Bushings are getting vague', 0.16, 0.5),
    p('top mounts', 'Bangs from the front on every rut', 'Creaks at parking speeds', 0.17, 0.35),
  ],
  brakes: [
    p('hydraulics', 'Pedal goes long by the second corner', 'The pedal needs a second push now and then', 0.24, 0.5),
    p('rotors', 'The whole car shakes under braking', 'Vibration under braking', 0.28, 0.35),
    p('caliper', 'Pulls hard to one side and smells hot', 'One wheel makes more dust than the others', 0.24, 0.4),
  ],
  cooling: [
    p('radiator', 'Temperature climbs on any long hill', 'Loses a little coolant, nobody knows where', 0.34, 0.45),
    p('water pump', 'A drip, a squeal, and a warm gauge', 'A faint whine that follows the revs', 0.26, 0.6),
    p('fan', 'It overheats the moment you stop', 'Runs warm in traffic', 0.18, 0.25),
  ],
  steering: [
    p('axles', 'CV clicks on full lock and flings grease', 'Torn boot, still quiet', 0.3, 0.4),
    p('wheel bearing', 'A howl that changes when you turn', 'Slightly notchy bearing', 0.2, 0.45),
    p('tie rods', 'The wheel has play you can measure by eye', 'It wanders a little on the highway', 0.16, 0.3),
  ],
  chassis: [
    p('strut tower', 'Visible cracking near a strut tower', 'Seam sealer is splitting at one mount', 0, 0),
    p('floor', 'The floor moves when you jack it up', 'A seam in the footwell has opened', 0, 0),
    p('subframe mount', 'A subframe mount has torn halfway round', 'A clunk from somewhere you cannot reach', 0, 0),
  ],
};
const code = (c: Car, k: CompKey) => hash(`${c.id}|${k}|${Math.round(c.comps[k].quality * 1000)}`) >>> 0;
/** The part that is letting the system down. It changes once the system has been worked on. */
export const weakPart = (c: Car, k: CompKey): Part => PARTS[k][code(c, k) % 3];
/** You know which part it is once you have looked closely enough. */
export const SURE = 10;
export const diagnosed = (c: Car, k: CompKey) => c.comps[k].err <= SURE;
export function symptomOf(c: Car, k: CompKey): string {
  const n = c.comps[k].known,
    x = weakPart(c, k);
  return n < 35 ? x.low : n < 58 ? x.worn : n < 78 ? 'Used, but behaving' : 'No complaints';
}
/** What you would tell somebody who asked what is wrong with it. */
export function verdict(c: Car, k: CompKey): string {
  const x = weakPart(c, k);
  if (c.comps[k].known >= 72) return '';
  if (diagnosed(c, k)) return `It is the ${x.name}`;
  const other = PARTS[k].filter((y) => y !== x)[(code(c, k) >>> 4) % 2],
    two = (code(c, k) >>> 6) % 2 ? [x, other] : [other, x];
  return `Could be the ${two[0].name}, could be the ${two[1].name}. An inspection would tell you`;
}

/* ---------- Rust ---------- */
const SALT = new Set([
    'ME',
    'NH',
    'VT',
    'MA',
    'RI',
    'CT',
    'NY',
    'NJ',
    'PA',
    'OH',
    'MI',
    'IN',
    'IL',
    'WI',
    'MN',
    'IA',
    'ON',
    'QC',
    'NB',
    'NS',
    'PE',
    'NL',
    'MB',
  ]),
  DRY = new Set(['AZ', 'NM', 'NV', 'CA', 'TX', 'UT', 'CO', 'OK', 'SC', 'GA', 'FL', 'AL', 'MS', 'LA']);
/** Where a car lived, from a place written "City, ST" or "City|ST". */
export const saltAt = (place: string) => {
  const s = place.slice(-2);
  return SALT.has(s) ? 1 : DRY.has(s) ? 0.1 : 0.45;
};
/** 0 is clean metal, 100 is a memory of a car. Cars from older saves get what their age suggests. */
export const rustOf = (c: Car) => c.rust ?? Math.round(clamp(((hash(`${c.id}|rust`) >>> 0) % 22) + (2018 - c.year) * 0.5, 0, 45));
/** A starting figure for a car found somewhere. No dice, so the market stays as it was. */
export function weather(c: Car, place: string) {
  c.rust = Math.round(
    clamp((((hash(`${c.id}|${place}`) >>> 0) % 100) / 100) * 30 * saltAt(place) + Math.max(0, 2020 - c.year) * 0.9 * saltAt(place), 0, 70),
  );
}
export const rustWord = (n: number) =>
  n < 10 ? 'Clean' : n < 25 ? 'Surface rust' : n < 45 ? 'Bubbling' : n < 65 ? 'Holes' : 'Mostly rust';
/** Bolts that were bolts once. */
export const seized = (c: Car, k: CompKey) => (['suspension', 'steering', 'brakes', 'chassis'].includes(k) ? 1 + rustOf(c) / 220 : 1);
export const rot = (c: Car) => 1 + rustOf(c) / 140;
export const addRust = (c: Car, n: number) => {
  c.rust = Math.round(clamp(rustOf(c) + n) * 10) / 10;
};
export const rustYear = (g: GameState) => {
  for (const c of g.cars) addRust(c, 0.6 + 2.6 * saltAt(g.home));
};
export const rustCost = (c: Car) => Math.round((60 + rustOf(c) * 7) / 10) * 10;
export const rustHours = (g: GameState, c: Car) => jobHours(g, Math.round(3 + rustOf(c) * 0.36));
export const WELD_AT = 40;
export function orderRust(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (c.totalled) refuse('There is nothing left to save.');
  if (rustOf(c) < 10) refuse('There is no rust worth chasing.');
  if (c.readyDay > g.day || c.shopUntil > g.day) refuse('The car is not here.');
  const no = rustOf(c) >= WELD_AT ? weldBlock(g) : undefined;
  if (no) refuse(`${no}.`);
  if (g.tasks.some((t) => t.car === id && t.ref === 'rust:all')) refuse('That is already on the list.');
  pay(g, 'Repairs', rustCost(c), 'Sheet metal, primer and seam sealer', { car: id });
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'comply',
    title: 'Cut out the rust',
    hours: rustHours(g, c),
    done: 0,
    ready: g.day,
    car: id,
    ref: 'rust:all',
  });
}
export function finishRust(g: GameState, c: Car) {
  c.rust = 4;
  mail(
    g,
    'Garage',
    'Most of the rust is gone',
    'You followed it until you found metal. The floor is now a different color from the rest of the floor.',
    'good',
  );
}
