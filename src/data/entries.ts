import type { ClassKey } from './cars';

/**
 * What people really bring. Counted from two whole American seasons, 2025 and 2026: 45 weekends and 1,662 starts,
 * each car once per weekend. Only totals are kept. Results often say just "Impreza", so the split between turbo and not
 * follows the class it ran in. The Crown Vic and the Outback were not in those two seasons. They are here because you can build one.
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
  | 'twin'
  | 'lexus'
  | 'escort'
  | 'amc'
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
  brz: 'twin',
  golf2: 'vw',
  is250: 'lexus',
  is350: 'lexus',
  escort: 'escort',
  crx: 'honda',
  legacy: 'subaru',
  amx: 'amc',
};
/** Cars per 1,000 entries. */
export const COMMON: Record<Kin, number> = {
  subaru: 390,
  fiesta: 87,
  vw: 42,
  e36: 43,
  rally4: 24,
  e30: 19,
  honda: 26,
  focus: 16,
  volvo: 15,
  evo: 20,
  mopar: 11,
  ford: 7,
  gm: 5,
  nissan: 3,
  metro: 1,
  mazda: 2,
  toyota: 10,
  rally3: 25,
  rally2: 56,
  lexus: 34,
  twin: 27,
  escort: 11,
  amc: 1,
};
/** Share of the field in each class. */
export const CLASS_W: [ClassKey, number][] = [
  ['L2WD', 0.2],
  ['O2WD', 0.23],
  ['NA4WD', 0.17],
  ['L4WD', 0.23],
  ['O4WD', 0.17],
];

/** [car, entries counted, model whose pace it runs at, parts family] */
export type FieldCar = [string, number, string, Kin | null];
/** Rally2 cars come out of the Open 4WD draw, then run in a class of their own. */
export const RALLY2 = 'Rally2 car';
export const ownClass = (car: string, cls: ClassKey): ClassKey => (car === RALLY2 ? 'RC2' : cls);
export const FIELD: Record<Exclude<ClassKey, 'RC2'>, FieldCar[]> = {
  L2WD: [
    ['Fiesta', 107, 'fiesta', 'fiesta'],
    ['BRZ', 38, 'brz', 'twin'],
    ['BMW 323i', 28, 'volvo', 'e36'],
    ['IS250', 25, 'is250', 'lexus'],
    ['Focus ZX3', 21, 'focus', 'focus'],
    ['Golf', 15, 'golf3', 'vw'],
    ['Civic', 13, 'civic', 'honda'],
    ['Integra', 12, 'integra', 'honda'],
    ['Golf Mk2', 12, 'golf2', 'vw'],
    ['Volvo 240', 7, 'volvo', 'volvo'],
    ['Corolla', 5, 'focus', 'toyota'],
    ['Jetta 8V', 5, 'jetta', 'vw'],
    ['Honda Fit', 5, 'mazda2', null],
    ['Sonic', 4, 'focus', null],
    ['240SX', 4, 's240', 'nissan'],
    ['Super Beetle', 3, 'metro', null],
    ['Sentra SE-R', 2, 'neon', null],
    ['Mazda2', 1, 'mazda2', 'mazda'],
    ['Porsche 944', 1, 'volvo', null],
    ['Camaro', 1, 'mustang', 'gm'],
    ['Neon', 1, 'neon', 'mopar'],
    ['Metro', 1, 'metro', 'metro'],
    ['Saab 96', 1, 'metro', null],
    ['Crown Vic', 1, 'crownvic', 'ford'],
  ],
  O2WD: [
    ['E36', 58, 'e36', 'e36'],
    ['Rally4', 40, 'rally4', 'rally4'],
    ['IS350', 26, 'is350', 'lexus'],
    ['Escort', 17, 'escort', 'escort'],
    ['Civic Si', 16, 'e30', 'honda'],
    ['E30', 14, 'e30', 'e30'],
    ['Volvo 240', 14, 'volvo', 'volvo'],
    ['Golf Mk2', 13, 'golf2', 'vw'],
    ['Focus ST', 13, 'e36', 'focus'],
    ['Fiesta ST', 12, 'e36', 'fiesta'],
    ['Jetta VR6', 11, 'e36', 'vw'],
    ['Mustang', 11, 'mustang', 'ford'],
    ['Mini Cooper', 10, 'e30', null],
    ['Neon SRT4', 10, 'e30', 'mopar'],
    ['Golf GTI', 9, 'e30', 'vw'],
    ['RX-7', 8, 'e36', null],
    ['Capri', 7, 'volvo', 'escort'],
    ['CRX', 7, 'crx', 'honda'],
    ['Lexus SC400', 6, 'mustang', null],
    ['Mazdaspeed3', 5, 'e36', null],
    ['Volvo 940', 5, 'v940', 'volvo'],
    ['Super Beetle', 4, 'metro', null],
    ['Porsche 911', 4, 'e36', null],
    ['Colorado', 4, 'colorado', 'gm'],
    ['Celica', 3, 'celica', 'toyota'],
    ['Starlet', 3, 'celica', 'toyota'],
    ['S-10', 3, 'colorado', 'gm'],
    ['Sierra', 3, 'volvo', null],
    ['Caliber', 3, 'neon', 'mopar'],
    ['Aspire', 3, 'metro', null],
    ['Shadow', 2, 'neon', 'mopar'],
    ['AMX', 2, 'amx', 'amc'],
    ['280Z', 2, 'celica', 'nissan'],
    ['Falcon', 2, 'amx', null],
    ['Fiat 500', 2, 'mazda2', null],
  ],
  NA4WD: [
    ['Impreza NA', 243, 'impreza', 'subaru'],
    ['Forester', 5, 'outback', 'subaru'],
    ['Audi Coupe Quattro', 5, 'impreza', null],
    ['Legacy', 4, 'impreza', 'subaru'],
    ['Galant', 4, 'impreza', null],
    ['Audi 80', 3, 'impreza', null],
    ['Audi A4', 2, 'impreza', null],
    ['SVX', 1, 'outback', 'subaru'],
    ['Outback', 1, 'outback', 'subaru'],
  ],
  L4WD: [
    ['WRX', 165, 'wrx', 'subaru'],
    ['STI', 87, 'sti', 'subaru'],
    ['Evo IX', 21, 'evo', 'evo'],
    ['Countryman', 10, 'wrx', null],
    ['Legacy Turbo', 7, 'legacy', 'subaru'],
    ['Eclipse GSX', 7, 'legacy', null],
    ['Escort Cosworth', 4, 'wrx', null],
    ['Golf R', 2, 'wrx', null],
  ],
  O4WD: [
    ['Open Class STI', 60, 'sti', 'subaru'],
    ['Open Class Impreza', 34, 'wrx', 'subaru'],
    ['Open Class Evo', 12, 'evo', 'evo'],
    ['Focus RS', 9, 'evo', null],
    ['Crosstrek', 8, 'sti', 'subaru'],
    ['V8 Sonic', 7, 'sti', null],
    ['Open Class Fiesta', 6, 'evo', 'fiesta'],
    ['Audi 200', 4, 'wrx', null],
    ['GR Corolla', 3, 'sti', null],
    ['Mirage', 3, 'evo', null],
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
