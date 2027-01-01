import type { ClassKey } from './cars';

/**
 * What people really bring. Counted from the results of 15 American stage rally weekends in 2026:
 * 707 starts with a readable car, each car counted once per weekend. Only totals are kept.
 * The split between BMW generations is an estimate, because results often just say "BMW 325".
 * The Crown Vic, the Outback, the Integra and the Mazda2 were not in those results. They are here because you can build one.
 */
export type Kin =
  | 'subaru'
  | 'fiesta'
  | 'vw'
  | 'e36'
  | 'e30'
  | 'focus'
  | 'honda'
  | 'volvo'
  | 'evo'
  | 'rally4'
  | 'ford'
  | 'gm'
  | 'mopar'
  | 'nissan'
  | 'metro'
  | 'mazda'
  | 'toyota'
  | 'rally3'
  | 'rally2';
/** Parts family of each car you can own. Cars in one family can swap parts. */
export const KIN: Record<string, Kin> = {
  jetta: 'vw',
  focus: 'focus',
  civic: 'honda',
  impreza: 'subaru',
  e36: 'e36',
  wrx: 'subaru',
  volvo: 'volvo',
  fiesta: 'fiesta',
  e30: 'e30',
  evo: 'evo',
  sti: 'subaru',
  rally4: 'rally4',
  rally3: 'rally3',
  rally2: 'rally2',
  crownvic: 'ford',
  mustang: 'ford',
  neon: 'mopar',
  metro: 'metro',
  colorado: 'gm',
  s240: 'nissan',
  v940: 'volvo',
  outback: 'subaru',
  golf3: 'vw',
  mazda2: 'mazda',
  integra: 'honda',
  celica: 'toyota',
};
/** Cars per 1,000 entries. */
export const COMMON: Record<Kin, number> = {
  subaru: 344,
  fiesta: 91,
  vw: 44,
  e36: 42,
  rally4: 40,
  e30: 26,
  honda: 20,
  focus: 18,
  volvo: 13,
  evo: 13,
  mopar: 10,
  ford: 6,
  gm: 4,
  nissan: 3,
  metro: 1,
  mazda: 2,
  toyota: 21,
  rally3: 34,
  rally2: 86,
};
/** Share of the field in each class. */
export const CLASS_W: [ClassKey, number][] = [
  ['L2WD', 0.2],
  ['O2WD', 0.25],
  ['NA4WD', 0.15],
  ['L4WD', 0.22],
  ['O4WD', 0.18],
];

/** [car, entries counted, model whose pace it runs at, parts family] */
export type FieldCar = [string, number, string, Kin | null];
/** Rally2 cars come out of the Open 4WD draw, then run in a class of their own. */
export const RALLY2 = 'Rally2 car';
export const ownClass = (car: string, cls: ClassKey): ClassKey => (car === RALLY2 ? 'RC2' : cls);
export const FIELD: Record<Exclude<ClassKey, 'RC2'>, FieldCar[]> = {
  L2WD: [
    ['Fiesta', 47, 'fiesta', 'fiesta'],
    ['Corolla', 20, 'focus', null],
    ['BRZ', 18, 'civic', null],
    ['BMW 323i', 16, 'volvo', 'e36'],
    ['Focus ZX3', 9, 'focus', 'focus'],
    ['Golf', 8, 'golf3', 'vw'],
    ['Integra', 1, 'integra', 'honda'],
    ['Mazda2', 1, 'mazda2', 'mazda'],
    ['Civic', 7, 'civic', 'honda'],
    ['Jetta 8V', 3, 'jetta', 'vw'],
    ['Volvo 240', 3, 'volvo', 'volvo'],
    ['Porsche 944', 2, 'volvo', null],
    ['Sonic', 3, 'focus', null],
    ['240SX', 2, 's240', 'nissan'],
    ['Camaro', 1, 'mustang', 'gm'],
    ['Neon', 1, 'neon', 'mopar'],
    ['Metro', 1, 'metro', 'metro'],
    ['Crown Vic', 1, 'crownvic', 'ford'],
  ],
  O2WD: [
    ['Rally4', 28, 'rally4', 'rally4'],
    ['E36', 18, 'e36', 'e36'],
    ['E30', 13, 'e30', 'e30'],
    ['Celica', 15, 'celica', 'toyota'],
    ['Golf GTI', 9, 'e30', 'vw'],
    ['RX-7', 9, 'e36', null],
    ['Mini Cooper', 8, 'e30', null],
    ['Escort', 8, 'volvo', null],
    ['Fiesta ST', 7, 'e36', 'fiesta'],
    ['Jetta VR6', 7, 'e36', 'vw'],
    ['Civic Si', 7, 'e30', 'honda'],
    ['Volvo 240', 6, 'volvo', 'volvo'],
    ['Porsche 911', 3, 'e36', null],
    ['Mustang', 4, 'mustang', 'ford'],
    ['Shadow', 2, 'neon', 'mopar'],
    ['Neon SRT4', 2, 'e30', 'mopar'],
    ['Volvo 940', 2, 'v940', 'volvo'],
    ['Colorado', 1, 'colorado', 'gm'],
  ],
  NA4WD: [
    ['Impreza NA', 94, 'impreza', 'subaru'],
    ['Legacy', 6, 'impreza', 'subaru'],
    ['Galant', 3, 'impreza', null],
    ['Outback', 1, 'outback', 'subaru'],
    ['Audi 80', 2, 'impreza', null],
  ],
  L4WD: [
    ['WRX', 70, 'wrx', 'subaru'],
    ['STI', 31, 'sti', 'subaru'],
    ['Evo IX', 7, 'evo', 'evo'],
    ['Countryman', 5, 'wrx', null],
    ['Legacy Turbo', 4, 'wrx', 'subaru'],
    ['Eclipse GSX', 2, 'wrx', null],
    ['Golf R', 2, 'wrx', null],
  ],
  O4WD: [
    ['Open Class STI', 20, 'sti', 'subaru'],
    ['Open Class Impreza', 24, 'wrx', 'subaru'],
    ['GR Corolla', 9, 'sti', null],
    ['Audi 200', 2, 'wrx', null],
    ['V8 Sonic', 2, 'sti', null],
    ['Open Class Evo', 2, 'evo', 'evo'],
  ],
};
/** What the quickest national teams run. */
export const WORKS: Partial<Record<ClassKey, FieldCar[]>> = {
  L4WD: [
    ['Rally3 car', 24, 'rally3', 'rally3'],
    ['Prepared Limited STI', 20, 'sti', 'subaru'],
  ],
  O4WD: [
    ['Rally2 car', 36, 'rally2', 'rally2'],
    ['Prepared STI', 25, 'sti', 'subaru'],
    ['Open Class WRX', 15, 'sti', 'subaru'],
  ],
};

const ALL: FieldCar[] = [...Object.values(FIELD).flat(), ...Object.values(WORKS).flat()],
  BY = new Map(ALL.map((f) => [f[0], f]));
export const fieldCar = (name: string): FieldCar | undefined => BY.get(name);
/** "1 in 3 cars", for the garage. */
export function howCommon(model: string): string {
  const n = COMMON[KIN[model]];
  return `About 1 car in ${Math.round(1000 / n)}`;
}
