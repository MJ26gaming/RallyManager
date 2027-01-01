import type { TrailerId, TruckId } from './rigs';
import type { CompKey } from './cars';
import type { GameState } from '../sim/types';
import type { Setup } from '../sim/newgame';

/** Handcrafted starts. Anything left out falls back to the custom-career defaults. */
export interface Scenario {
  id: string;
  name: string;
  tag: string;
  story: string;
  has: string[];
  setup: Partial<Setup>;
  car?: {
    model: string;
    year: number;
    level: number;
    comps?: Partial<Record<CompKey, number>>;
    err: number;
    twist?: number;
    text: string;
    street?: boolean;
  };
  /** Share of the car, the repairs and the entry fee that belongs to your co-driver. */
  coOwner?: number;
  gear?: boolean;
  tires?: { n: number; tread: number }[];
  spares?: CompKey[];
  deal?: 'parts' | 'labor';
  rep?: number;
  goal: { id: GoalId; text: string };
  place?: NonNullable<GameState['place']>;
  tow?: { truck: TruckId; trailer: TrailerId; cond: number };
}
export type GoalId = 'finish' | 'three' | 'revive' | 'title' | 'own';
export const SCENARIOS: Scenario[] = [
  {
    id: 'student',
    name: 'The student team',
    tag: 'Corvallis, Oregon',
    story: 'Four engineering students, one Jetta, and a fabrication shop that closes at ten. Nobody has any money.',
    has: ['Half of a 1991 Jetta', 'A co-driver who owns the other half', 'Friends who work for food', 'A roommate with a truck'],
    setup: {
      driver: 'Sam Whitlock',
      team: 'Beaver State Rally',
      home: 'Corvallis|OR',
      job: 'student',
      salary: 24000,
      takeHome: 1850,
      living: 1350,
      pto: 12,
      flex: 'High',
      savings: 4200,
      driving: 'novice',
      wrench: 'experienced',
      rig: false,
      friends: 75,
    },
    car: {
      model: 'jetta',
      year: 1991,
      level: 62,
      comps: { chassis: 78, suspension: 50 },
      err: 8,
      text: 'Built by three previous student teams. The cage is beautiful.',
    },
    coOwner: 0.5,
    place: { home: 'apartment', rent: 'campus', tools: [] },
    gear: true,
    tires: [{ n: 6, tread: 55 }],
    spares: ['steering'],
    goal: { id: 'finish', text: 'Finish a stage rally' },
  },
  {
    id: 'midwest',
    name: 'The Midwestern privateer',
    tag: 'Kansas City, Missouri',
    story:
      'First real job, first real paycheck, and a used Focus in the garage. The nearest rallies are an evening away, if you leave work on time.',
    has: ['A 2001 Focus that runs', 'Truck and open trailer', '15 days of PTO', 'Hardly any rally friends'],
    setup: {
      driver: 'Alex Marlow',
      team: 'Second Gear Rally',
      home: 'Kansas City|MO',
      job: 'engineer',
      savings: 11000,
      driving: 'novice',
      wrench: 'intermediate',
      rig: true,
      friends: 15,
    },
    car: { model: 'focus', year: 2001, level: 66, err: 12, text: 'Ran two seasons with a local team.' },
    tires: [{ n: 6, tread: 50 }],
    goal: { id: 'three', text: 'Finish three rallies in one season' },
  },
  {
    id: 'subaru',
    name: 'The unfinished Subaru',
    tag: 'Burlington, Vermont',
    story:
      'It won things, once. Then it sat in a barn for twelve years. The dampers cost more than your daily driver, and nobody remembers why the engine was apart.',
    has: ['A 2002 WRX with superb suspension', 'An engine nobody will vouch for', 'Expired safety gear', 'A tired SUV to tow with'],
    setup: {
      driver: 'Robin Castellano',
      team: 'Barn Find Motorsport',
      home: 'Burlington|VT',
      job: 'tech',
      salary: 58500,
      takeHome: 3925,
      living: 3000,
      pto: 10,
      flex: 'Low',
      savings: 9000,
      driving: 'intermediate',
      wrench: 'experienced',
      rig: true,
      friends: 25,
    },
    car: {
      model: 'wrx',
      year: 2002,
      level: 52,
      comps: { suspension: 94, engine: 26, cooling: 30, brakes: 24, drivetrain: 48, chassis: 74 },
      err: 30,
      text: 'Parked after the 2014 season with "engine noise" written on the windshield.',
    },
    gear: false,
    place: { home: 'garage', rent: null, tools: ['impact', 'welder', 'hoist'] },
    tow: { truck: 'suv', trailer: 'open', cond: 66 },
    tires: [{ n: 4, tread: 30 }],
    spares: ['suspension', 'suspension'],
    goal: { id: 'revive', text: 'Finish a rally in the WRX' },
  },
  {
    id: 'regional',
    name: 'The regional regular',
    tag: 'Duluth, Minnesota',
    story:
      'You have done this for years. The car is sorted, the crew knows where everything is, and the same three people keep beating you.',
    has: ['A well-developed Civic', 'A crew that turns up', 'A parts discount', 'Seasons of experience'],
    setup: {
      driver: 'Jordan Aho',
      team: 'North Shore Rally',
      home: 'Duluth|MN',
      job: 'engineer',
      savings: 14000,
      driving: 'experienced',
      wrench: 'intermediate',
      rig: true,
      friends: 78,
      passport: true,
    },
    car: { model: 'civic', year: 1999, level: 86, err: 4, text: 'Six seasons with you. You know every bolt.' },
    gear: true,
    rep: 34,
    place: { home: 'garage', rent: null, tools: ['impact', 'welder', 'hoist', 'align', 'scan'] },
    tow: { truck: 'gas', trailer: 'alum', cond: 78 },
    tires: [
      { n: 4, tread: 100 },
      { n: 6, tread: 60 },
    ],
    spares: ['steering', 'brakes', 'cooling'],
    deal: 'parts',
    goal: { id: 'title', text: 'Win a regional class championship' },
  },
  {
    id: 'auction',
    name: 'Unit 4471',
    tag: 'Tulsa, Oklahoma',
    story:
      'You went to the city auction for a filing cabinet. You came home with a retired police car, a working spotlight and an idea. It has to become a rally car first.',
    has: [
      'A 2006 Crown Victoria, still a street car',
      'A garage and a welder',
      'Strong wrenching, no stage experience',
      'A cousin with a pickup',
    ],
    setup: {
      driver: 'Casey Lindqvist',
      team: 'Unmarked Racing',
      home: 'Tulsa|OK',
      job: 'tech',
      salary: 53500,
      takeHome: 3600,
      living: 2650,
      pto: 10,
      flex: 'Low',
      savings: 12500,
      driving: 'novice',
      wrench: 'experienced',
      rig: true,
      friends: 35,
    },
    car: {
      model: 'crownvic',
      year: 2006,
      level: 66,
      comps: { engine: 74, brakes: 48, suspension: 40 },
      err: 12,
      street: true,
      text: 'Eleven years of night shifts. Sold at auction with 148,000 miles and one french fry under the seat.',
    },
    place: { home: 'garage', rent: null, tools: ['impact', 'welder'] },
    tires: [],
    goal: { id: 'own', text: 'Finish a rally in the car you built' },
  },
];
export const SCENARIO_BY_ID: Record<string, Scenario> = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
