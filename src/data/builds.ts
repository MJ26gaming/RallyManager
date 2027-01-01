import type { CarModel, ClassKey, CompKey } from './cars';

/** What it takes to turn a street car into a rally car. Costs and hours are estimates. */
export type StepId = 'strip' | 'cage' | 'safety' | 'legs' | 'wiring';
export interface StepWay {
  id: 'home' | 'shop' | 'new' | 'used';
  label: string;
  cost: number;
  hours: number;
  wait: number;
  note: string;
  weld?: boolean;
}
export interface Step {
  id: StepId;
  name: string;
  detail: string;
  ways: StepWay[];
}
/** `legs` is priced from the car's own suspension parts. */
export const STEPS: Step[] = [
  {
    id: 'strip',
    name: 'Strip it and look for rust',
    detail: 'Carpet, sound deadening, and forty years of french fries.',
    ways: [{ id: 'home', label: 'Strip it at home', cost: 40, hours: 16, wait: 0, note: 'Scraper, dry ice, patience' }],
  },
  {
    id: 'cage',
    name: 'Roll cage',
    detail: 'Everything else can be changed later. This cannot.',
    ways: [
      {
        id: 'home',
        label: 'Bend and weld your own',
        cost: 1450,
        hours: 60,
        wait: 10,
        note: 'Tube and a borrowed bender. The inspector will look closely',
        weld: true,
      },
      { id: 'shop', label: 'Have a cage builder do it', cost: 4600, hours: 3, wait: 35, note: 'There is a waiting list. It passes' },
    ],
  },
  {
    id: 'safety',
    name: 'Seats, harnesses and fire gear',
    detail: 'Two seats, two sets of belts, extinguishers, a kill switch and an intercom.',
    ways: [
      { id: 'used', label: 'Buy secondhand', cost: 1500, hours: 12, wait: 9, note: 'Some of it may be near its date' },
      { id: 'new', label: 'Buy new', cost: 3100, hours: 10, wait: 5, note: 'Every tag in date' },
    ],
  },
  {
    id: 'legs',
    name: 'Gravel suspension',
    detail: 'More travel, stiffer springs, and something to bolt them to.',
    ways: [{ id: 'new', label: 'Fit gravel suspension', cost: 1.3, hours: 12, wait: 7, note: 'The suspension starts out fresh' }],
  },
  {
    id: 'wiring',
    name: 'Wiring, lines and skid plate',
    detail: 'Fuel and brake lines inside the car, a smaller loom, and a plate under the engine.',
    ways: [{ id: 'home', label: 'Do it over a few weekends', cost: 650, hours: 22, wait: 3, note: 'Label both ends of everything' }],
  },
];
export const STEP = Object.fromEntries(STEPS.map((s) => [s.id, s])) as Record<StepId, Step>;

/** Street cars worth starting from: price of a rough runner, and where they turn up. */
export const DONOR: Record<string, { price: number; from: string[] }> = {
  crownvic: { price: 2300, from: ['City auction, unit 4471. The spotlight still works.', 'Retired taxi. 312,000 miles, mostly idling.'] },
  mustang: { price: 4200, from: ['Half a drag car. The other half is in boxes.', 'Ran when parked, says the sign. The sign is also old.'] },
  neon: { price: 1400, from: ['Says hi. Does not say much else.', 'Was an autocross car in 2003. Still has the numbers on the door.'] },
  metro: { price: 1100, from: ['One owner, a retired teacher who logged every gallon.', 'Three cylinders, all present.'] },
  colorado: { price: 3600, from: ['Pest control fleet truck. Smells of it.', 'The bed is straight. The tailgate has seen a stump.'] },
  s240: { price: 5200, from: ['Has been sideways before, by the look of it.', "Somebody's drift project. They got a job."] },
  v940: { price: 1900, from: ['Hauled a family, two dogs and a cello.', 'Parked under a tree since the turbo lag won.'] },
  outback: { price: 2100, from: ["Grandma's. Kayak rack included.", 'The head gaskets were done once. Possibly twice.'] },
  jetta: { price: 1500, from: ['Behind a barn. The barn is in better shape.', 'The heater is stuck on. You will not need it.'] },
  focus: { price: 1800, from: ['Student car. There is a parking permit from every year.'] },
  civic: { price: 3800, from: ['Unmolested, which is the rare part.', 'Lowered on cut springs. That can be undone.'] },
  volvo: {
    price: 2200,
    from: ['An estate sale. The manual is in the glovebox, signed.', 'The odometer stopped in 2009. The car did not.'],
  },
  impreza: { price: 4600, from: ['Blue. There is a smell of coolant that nobody mentions.'] },
  golf3: { price: 1700, from: ['The door handles are the strong part.', 'Lowered, raised, lowered again. The paperwork is a flip book.'] },
  mazda2: { price: 4300, from: ['First car, outgrown. One hubcap, still smiling.'] },
  integra: { price: 4900, from: ['Recovered theft. They brought most of it back.'] },
  celica: {
    price: 3200,
    from: ['One headlight is asleep. It wakes up if you hit it.', 'A widow is selling it. She would like it driven.'],
  },
  e36: { price: 5400, from: ['Track day car with a story about a wall.', 'Three previous owners, each with a different idea.'] },
  fiesta: { price: 5200, from: ['Hail damage. Rallying will hide that.'] },
  brz: { price: 9800, from: ['Was going to be a drift car. The tires got that far.'] },
  golf2: { price: 2400, from: ['The roof rack is load bearing now.', 'Garage kept. The garage had a hole in it.'] },
  is250: { price: 4300, from: ['One owner, a dental practice. Service records in a binder.'] },
  is350: { price: 6800, from: ['Leather, sunroof, and a check engine light with no explanation.'] },
  crx: { price: 3900, from: ['Hypermiler car. There is duct tape over the grille, and a notebook.'] },
  legacy: { price: 2900, from: ['The cruise control works. Nobody knows what else does.'] },
  amx: { price: 9500, from: ['In a barn since 1988, under a Rambler.', 'The seller will only sell it to somebody who knows what it is.'] },
  wrx: { price: 10500, from: ['"Never launched." There is a clutch receipt for every spring.'] },
};

/** Parts that are legal in the class the car already runs in. */
export type UpId = 'lsd' | 'cams' | 'gears' | 'dampers' | 'armor' | 'rad' | 'brake';
export interface Upgrade {
  id: UpId;
  name: string;
  note: string;
  cost: number;
  hours: number;
  wait: number;
  /** Percent off the pace, by surface. Negative is quicker. */
  pace: Partial<CarModel['pace']>;
  weak?: Partial<Record<CompKey, number>>;
  /** Priced against this part on a cheap car, so it costs more on an expensive one. */
  scale: CompKey;
  fits: (m: CarModel) => boolean;
}
const race = (m: CarModel) => ['rally4', 'rally3', 'rally2', 'sti'].includes(m.id),
  turbo = (m: CarModel) => m.engine.includes('turbo');
export const UPS: Upgrade[] = [
  {
    id: 'dampers',
    name: 'Long-travel dampers',
    note: 'The car lands instead of arriving.',
    cost: 2300,
    hours: 8,
    wait: 14,
    pace: { gravel: -1.2, tarmac: -0.5, snow: -0.5, sand: -1.2 },
    weak: { suspension: 0.8 },
    scale: 'suspension',
    fits: (m) => !race(m),
  },
  {
    id: 'lsd',
    name: 'Limited-slip differential',
    note: 'Both driven wheels help. Free in every class.',
    cost: 950,
    hours: 10,
    wait: 7,
    pace: { gravel: -1, tarmac: -0.6, snow: -1.3, sand: -0.8 },
    weak: { drivetrain: 1.1 },
    scale: 'drivetrain',
    fits: (m) => m.drive !== 'AWD' && !race(m),
  },
  {
    id: 'cams',
    name: 'Rally cams and a tune',
    note: 'Wakes up at 4,000 rpm, and wakes up the neighbors.',
    cost: 680,
    hours: 9,
    wait: 6,
    pace: { gravel: -0.8, tarmac: -1, snow: -0.2, sand: -0.9 },
    weak: { engine: 1.15 },
    scale: 'engine',
    fits: (m) => !turbo(m) && !race(m),
  },
  {
    id: 'gears',
    name: 'Shorter final drive',
    note: 'Third gear is useful now. The transits are loud.',
    cost: 520,
    hours: 12,
    wait: 9,
    pace: { gravel: -0.7, tarmac: -0.5, snow: -0.5, sand: 0.3 },
    scale: 'drivetrain',
    fits: (m) => m.drive !== 'AWD' && !race(m),
  },
  {
    id: 'brake',
    name: 'Hydraulic handbrake',
    note: 'For hairpins, and for parking lots when nobody is around.',
    cost: 240,
    hours: 4,
    wait: 3,
    pace: { gravel: -0.3, tarmac: -0.4, snow: -0.4, sand: -0.1 },
    weak: { brakes: 1.08 },
    scale: 'brakes',
    fits: (m) => !race(m),
  },
  {
    id: 'armor',
    name: 'Full underbody armor',
    note: 'Heavy, ugly, and cheaper than an oil pan.',
    cost: 460,
    hours: 5,
    wait: 4,
    pace: { gravel: 0.2, tarmac: 0.4, snow: 0.2, sand: 0.3 },
    weak: { engine: 0.88, steering: 0.85, chassis: 0.8 },
    scale: 'brakes',
    fits: () => true,
  },
  {
    id: 'rad',
    name: 'Big radiator and two fans',
    note: 'The temperature needle retires.',
    cost: 340,
    hours: 5,
    wait: 4,
    pace: {},
    weak: { cooling: 0.6, engine: 0.95 },
    scale: 'cooling',
    fits: () => true,
  },
];
export const UP = Object.fromEntries(UPS.map((u) => [u.id, u])) as Record<UpId, Upgrade>;

/** One engine swap per car family. Outside the model range, so most of them move the car to an open class. */
export interface Swap {
  id: string;
  name: string;
  engine: string;
  short: (m: CarModel) => string;
  note: string;
  cars: string[];
  cls: Partial<Record<ClassKey, ClassKey>>;
  cost: number;
  hours: number;
  wait: number;
  pace: CarModel['pace'];
  weak: Partial<Record<CompKey, number>>;
  frail: number;
  mpg: number;
  tire: number;
  part: number;
  fan: number;
}
const OPEN = { L2WD: 'O2WD' } as const;
export const SWAPS: Swap[] = [
  {
    id: 'v8',
    name: 'Junkyard truck V8',
    engine: '5.3L truck V8',
    short: (m) => `V8 ${m.short}`,
    note: 'Out of a wrecked pickup, with the harness. The sound reaches service before you do.',
    cars: ['volvo', 'v940', 'e30', 'e36', 's240', 'colorado', 'brz'],
    cls: OPEN,
    cost: 4300,
    hours: 85,
    wait: 12,
    pace: { gravel: -2.9, tarmac: -3.2, snow: 0.9, sand: -3.3 },
    weak: { drivetrain: 1.4, cooling: 1.25, steering: 1.1 },
    frail: 1.06,
    mpg: 0.72,
    tire: 1.25,
    part: 1500,
    fan: 0.8,
  },
  {
    id: 'coyote',
    name: 'Modern 5.0 four-cam',
    engine: '5.0L four-cam V8',
    short: (m) => `5.0 ${m.short}`,
    note: 'The same number on the fender, and twice the valves.',
    cars: ['mustang', 'crownvic'],
    cls: OPEN,
    cost: 6400,
    hours: 80,
    wait: 14,
    pace: { gravel: -2.7, tarmac: -3.3, snow: 0.9, sand: -3 },
    weak: { drivetrain: 1.35, cooling: 1.15 },
    frail: 1.05,
    mpg: 0.82,
    tire: 1.2,
    part: 3200,
    fan: 0.5,
  },
  {
    id: 'k24',
    name: 'K24 swap',
    engine: '2.4L K-series',
    short: (m) => `K24 ${m.short}`,
    note: 'From a family crossover. It does not know that.',
    cars: ['civic', 'integra', 'crx'],
    cls: OPEN,
    cost: 4100,
    hours: 55,
    wait: 10,
    pace: { gravel: -2, tarmac: -2.3, snow: -0.2, sand: -2.3 },
    weak: { steering: 1.25, drivetrain: 1.1 },
    frail: 1.02,
    mpg: 0.9,
    tire: 1.12,
    part: 1900,
    fan: 0.2,
  },
  {
    id: 'twincam',
    name: 'Twin-cam 1.3 from a Swift',
    engine: '1.3L twin cam',
    short: (m) => `Twin-cam ${m.short}`,
    note: 'Nearly doubles the power, which still fits in one sentence.',
    cars: ['metro'],
    cls: OPEN,
    cost: 1300,
    hours: 30,
    wait: 16,
    pace: { gravel: -3.2, tarmac: -3, snow: -1.6, sand: -3.6 },
    weak: { steering: 1.15 },
    frail: 1.03,
    mpg: 0.85,
    tire: 1.1,
    part: 1000,
    fan: 0.4,
  },
  {
    id: 'vr6',
    name: 'VR6 swap',
    engine: '2.8L VR6',
    short: (m) => (m.id === 'golf3' ? 'Golf GTI' : 'Jetta VR6'),
    note: 'Six cylinders where four used to be comfortable.',
    cars: ['jetta', 'golf3', 'golf2'],
    cls: OPEN,
    cost: 2400,
    hours: 48,
    wait: 8,
    pace: { gravel: -2.6, tarmac: -2.8, snow: -0.6, sand: -2.9 },
    weak: { steering: 1.25, suspension: 1.1, cooling: 1.15 },
    frail: 1.05,
    mpg: 0.85,
    tire: 1.15,
    part: 1600,
    fan: 0.3,
  },
  {
    id: 'srt',
    name: 'Factory turbo 2.4',
    engine: '2.4L turbo four',
    short: () => 'Neon turbo',
    note: 'They sold it like this once. Nobody stopped them.',
    cars: ['neon'],
    cls: OPEN,
    cost: 2900,
    hours: 46,
    wait: 9,
    pace: { gravel: -3, tarmac: -3.3, snow: -0.3, sand: -3.2 },
    weak: { drivetrain: 1.35, steering: 1.3, engine: 1.1 },
    frail: 1.06,
    mpg: 0.78,
    tire: 1.22,
    part: 2100,
    fan: 0.4,
  },
  {
    id: 'svt',
    name: 'SVT engine and six-speed',
    engine: '2.0L SVT',
    short: (m) => m.short,
    note: 'From the same model range, so the car stays in Limited.',
    cars: ['focus'],
    cls: {},
    cost: 2100,
    hours: 36,
    wait: 10,
    pace: { gravel: -1.1, tarmac: -1.4, snow: -0.2, sand: -1.2 },
    weak: { engine: 1.12 },
    frail: 1.01,
    mpg: 0.95,
    tire: 1.05,
    part: 1750,
    fan: 0,
  },
  {
    id: 'h6',
    name: 'Flat-six swap',
    engine: '3.0L flat six',
    short: (m) => `H6 ${m.short}`,
    note: 'Still no turbo, so the class does not change. Six spark plugs you cannot reach.',
    cars: ['outback', 'impreza'],
    cls: {},
    cost: 2600,
    hours: 45,
    wait: 9,
    pace: { gravel: -1.7, tarmac: -1.8, snow: -0.8, sand: -2 },
    weak: { drivetrain: 1.2, cooling: 1.1, engine: 0.9 },
    frail: 1.03,
    mpg: 0.88,
    tire: 1.08,
    part: 1900,
    fan: 0.3,
  },
];
export const SWAP_BY_ID: Record<string, Swap> = Object.fromEntries(SWAPS.map((s) => [s.id, s]));
export const swapFor = (m: string) => SWAPS.find((s) => s.cars.includes(m));
