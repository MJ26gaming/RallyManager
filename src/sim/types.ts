import type { Press, Spoken } from './press';
import type { Fight } from './rally/fight';
import type { Later, LinkedFx } from './linked';
import type { Closing } from './review';
import type { Gone } from './story';
import type { StepId, UpId } from '../data/builds';
import type { ClassKey, CompKey } from '../data/cars';
import type { Lodging, Transport } from '../data/constants';
import type { Cat, ChampId } from '../data/championships';
import type { HomePlace, ToolId } from '../data/workshop';
import type { RentalKind } from '../data/rentals';
import type { MediaKind } from '../data/media';
import type { FaultId } from '../data/faults';
import type { BrandId } from '../data/tires';
import type { TrailerId, TruckId } from '../data/rigs';
import type { GoalId } from '../data/scenarios';
import type { CareId } from '../data/care';
import type { Pact } from './pact';

export type LedgerCat =
  | 'Opening balance'
  | 'Paycheck'
  | 'Living'
  | 'Unpaid leave'
  | 'Side work'
  | 'Bonus'
  | 'Household'
  | 'Interest'
  | 'Sponsor'
  | 'Car sale'
  | 'Tire sale'
  | 'Car purchase'
  | 'Tow rig'
  | 'Safety & license'
  | 'Entry fee'
  | 'Refund'
  | 'Towing'
  | 'Lodging'
  | 'Food'
  | 'Rally fuel'
  | 'Crew'
  | 'Shop'
  | 'Tires'
  | 'Spares'
  | 'Repairs'
  | 'Training'
  | 'Event sundries'
  | 'Medical'
  | 'Media'
  | 'Workshop'
  | 'Build'
  | 'Car rental'
  | 'Loan';
export interface Txn {
  id: number;
  day: number;
  cat: LedgerCat;
  memo: string;
  amt: number;
  bal: number;
  entry?: string;
  car?: string;
}

export interface Comp {
  cond: number;
  known: number;
  err: number;
  quality: number;
  miles: number;
}
export type Side = 'nose' | 'left' | 'right' | 'tail';
export interface Car {
  rust?: number;
  /** Bodywork damage by side, 0 to 100. */
  dents?: Partial<Record<Side, number>>;
  /** Build steps still to do. While any are left it is a street car. */
  project?: StepId[];
  /** You turned it into a rally car yourself. */
  built?: boolean;
  /** Rattle can color. */
  paint?: string;
  /** Vinyl, the number on the door, dirt from 0 to 100, and panels that came off another car. */
  /** The MudWhale sticker. */
  whale?: boolean;
  deco?: { id: 'belt' | 'twin' | 'low' | 'slash' | 'nose' | 'tail'; color: string };
  num?: number;
  mud?: number;
  odd?: Partial<Record<Side, string>>;
  /** Legal upgrades fitted, and the engine swap if there is one. */
  kit?: UpId[];
  swap?: string;
  /** Light pod for night stages. */
  lights?: boolean;
  /** Owns the small restrictor for restricted drivers. */
  novice?: boolean;
  id: string;
  model: string;
  year: number;
  nick: string;
  comps: Record<CompKey, Comp>;
  /** 0 is straight. Permanent misalignment left by crashes and poor repairs. */
  twist: number;
  totalled: boolean;
  hold: boolean;
  prep: number;
  stageMiles: number;
  paid: number;
  bought: number;
  shopUntil: number;
  readyDay: number;
  history: { day: number; text: string }[];
  saleListed: { ask: number; until: number } | null;
  /** Someone else owns part of it and pays that share of repairs. */
  /** Things an inspector could object to, and the year the logbook was last signed. */
  faults?: { id: FaultId; known: boolean; due?: boolean }[];
  cert?: number;
  certPaid?: number;
  /** The name is kept once they are no longer on your crew list. */
  coOwner?: { person: string; share: number; name?: string };
  /** Parked outside a sponsor, wrecked, on purpose. */
  shown?: { at: string; until: number };
  /** Its life before you, how it was the day you got it, and your hours on it since. */
  before?: { events: number; owners: number };
  fresh?: Record<CompKey | 'twist', number>;
  worked?: { h: number; from: number };
  /** Last season the belts are accepted, and the day the bottle service runs out. */
  labels?: { belts: number; ext: number };
}
export interface Listing {
  id: string;
  car: Car;
  price: number;
  city: string;
  miles: number;
  haul: number;
  blurb: string;
  seller: string;
  expires: number;
  inspected: boolean;
}
export interface Tire {
  id: string;
  kind: 'gravel' | 'winter';
  origin: 'new' | 'used' | 'award';
  tread: number;
  status: 'ok' | 'flat' | 'dead';
  bought: number;
  cost: number;
  promo: boolean;
  brand?: BrandId;
  /** Belongs to a rental team. */
  loan?: boolean;
  /** Stages it has been hot for. */
  heat?: number;
}

export type Skill =
  | 'control'
  | 'gravel'
  | 'snow'
  | 'tarmac'
  | 'notes'
  | 'sympathy'
  | 'consistency'
  | 'mechanic'
  | 'wet'
  | 'stamina'
  | 'setup'
  | 'judgment'
  | 'adapt';
export type Pay = 'free' | 'expenses' | 'dayrate';
export interface Person {
  id: string;
  name: string;
  role: 'crew' | 'codriver';
  town: string;
  skill: number;
  org: number;
  reliable: number;
  flex: number;
  pay: Pay;
  rate: number;
  share: number;
  rel: number;
  events: number;
  asks: number[];
  job: string;
  note: string;
  blackout: number;
}
export type InviteState = 'asked' | 'yes' | 'no';
export interface Entry {
  id: string;
  event: string;
  season: number;
  start: number;
  end: number;
  status: 'planned' | 'entered' | 'active' | 'done' | 'withdrawn' | 'cancelled' | 'missed';
  level: 'regional' | 'national';
  car: string | null;
  fee: number;
  /** What was paid on that day. Missing on entries sent before v0.47. */
  bill?: { what: string; amt: number }[];
  paidDay: number;
  /** Place on the waiting list, and the day you hear. */
  wait?: { place: number; day: number };
  /** Split the cost of a mechanic with another team. */
  shared?: boolean;
  /** Prep shop booked for this trip, and whether they have been through the car yet. */
  care?: CareId;
  ready?: boolean;
  /** Sleep in a motel partway instead of driving through. */
  stop?: boolean;
  depart: number;
  afterWork: boolean;
  back: number;
  transport: Transport;
  lodging: Lodging;
  codriver: string | null;
  crew: string[];
  invites: Record<string, { state: InviteState; day: number; why?: string }>;
  pto: 'none' | 'asked' | 'approved' | 'denied' | 'unpaid';
  ptoAsk: number;
  bookedDay: number;
  media?: { offers: { kind: MediaKind; who: string; price: number; pitch: string }[]; book: MediaKind | null };
  /** A car rented for this weekend. It lives here, not in your garage. */
  rental?: { kind: RentalKind; who: string; price: number; paid: number; deposit: number; cap: number; car: Car };
  /** The weather service has already warned you about this one. */
  snowTold?: boolean;
}
export interface Task {
  id: string;
  kind:
    | 'repair'
    | 'inspect'
    | 'prep'
    | 'pitch'
    | 'practice'
    | 'side'
    | 'reshell'
    | 'appearance'
    | 'apply'
    | 'favor'
    | 'comply'
    | 'build'
    | 'fit'
    | 'content'
    | 'cdl';
  title: string;
  hours: number;
  done: number;
  ready: number;
  car?: string;
  comp?: CompKey;
  method?: Method;
  ref?: string;
}
export type Method = 'service' | 'part' | 'used' | 'new' | 'pro';
export interface ShopJob {
  id: string;
  car: string;
  comp: CompKey;
  done: number;
}
export interface Sponsor {
  id: string;
  name: string;
  type: string;
  kind: 'parts' | 'labor' | 'tires' | 'cash';
  wants: 'community' | 'results' | 'exposure';
  pitch: string;
  warmth: number;
  cooldown: number;
  deal: {
    since: number;
    until: number;
    value: number;
    events: number;
    shows: number;
    needEvents: number;
    needShows: number;
    spot?: 'high' | 'mid' | 'sill';
    media?: number;
    posts?: number;
    needPosts?: number;
  } | null;
}
export interface Training {
  id: string;
  kind: 'rallycross' | 'test' | 'school' | 'volunteer' | 'sprint' | 'autocross' | 'ice' | 'coach' | 'recce';
  school?: string;
  start: number;
  end: number;
  cost: number;
  ptoDays: number;
  lead: number;
}
export interface Mail {
  id: number;
  day: number;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  tone: 'info' | 'good' | 'bad';
}
export interface Choice {
  label: string;
  note?: string;
  fx: Fx[];
}
export type Fx =
  | LinkedFx
  | Spoken
  | { t: 'cash'; amt: number; cat: LedgerCat; memo: string }
  | { t: 'rel'; id: string; d: number }
  | { t: 'fatigue'; d: number }
  | { t: 'standing'; d: number }
  | { t: 'rep'; d: number }
  | { t: 'pto'; d: number }
  | { t: 'tires'; n: number; tread: number; kind: 'gravel' | 'winter' }
  | { t: 'spare'; comp: CompKey; n: number }
  | { t: 'mail'; from: string; subject: string; body: string; tone: Mail['tone'] }
  | { t: 'withdraw'; entry: string }
  | { t: 'forceleave'; entry: string }
  | { t: 'sellcar'; car: string; amt: number }
  | { t: 'start'; entry: string }
  | { t: 'renew'; sponsor: string }
  | { t: 'comp'; comp: CompKey; d: number }
  | { t: 'endcareer' }
  | { t: 'away'; id: string; until: number }
  | { t: 'share'; id: string; to: number }
  | { t: 'claim'; pos: number; ahead: string }
  | { t: 'clients'; d: number }
  | { t: 'twist'; car: string; d: number }
  | { t: 'delay'; task: string; d: number }
  | { t: 'lodging'; entry: string; to: Lodging }
  | { t: 'raise'; k: number; flex: GameState['job']['flex'] }
  | { t: 'job'; job: GameState['job'] };
export interface Decision {
  id: string;
  day: number;
  title: string;
  body: string;
  choices: Choice[];
}

export interface Rival {
  id: string;
  name: string;
  car: string;
  cls: ClassKey;
  skill: number;
  home: string;
  lat: number;
  lon: number;
  reliab: number;
  events: number;
  wins: number;
  national: boolean;
  /** Starts they can afford this year, the season they return (0 when racing), and the record against you. */
  plan: number;
  away: number;
  since: number;
  met: number;
  beat: number;
  /** Goodwill from helping each other at service. */
  pal?: number;
  /** Protests between you that they remember, and the last season they were excluded. */
  grudge?: number;
  caught?: number;
  /** Things that happened to them, oldest first. */
  tale?: { y: number; t: string }[];
  /** A business that pays for some of it, and the last season it does. */
  backer?: { name: string; until: number };
  /** Rally savings. Below zero is a credit card. */
  bank?: number;
  /** Event speed factors that could still count. Missing until their first rally of your career. */
  marks?: Mark[];
}
/** One event speed factor: [season, event, scaled value, national event]. */
export type Mark = [number, string, number, 0 | 1];
/** Somebody at a rally whose stages you do not see: pace for the weekend, and how far they got, 0 to 1 of the way. */
export interface Away {
  id: string;
  pace: number;
  skill: number;
  out: boolean;
  miles: number;
}
/** One finished rally: [driver id, class, did not finish] in finishing order. */
export interface Round {
  event: string;
  season: number;
  level: 'regional' | 'national';
  rows: [string, ClassKey, 0 | 1][];
}
export interface Title {
  season: number;
  champ: ChampId;
  cat: Cat;
  top: { name: string; pts: number; you: boolean }[];
  you: { pos: number; of: number; pts: number } | null;
}
export interface Goal {
  id: GoalId;
  text: string;
  done: number | null;
}

export interface EventReport {
  id: string;
  entry: string;
  event: string;
  name: string;
  start: number;
  season: number;
  level: 'regional' | 'national';
  cls: ClassKey;
  carName: string;
  car: string;
  codriver: string;
  crew: string[];
  result: 'finished' | 'retired' | 'crashed' | 'broke' | 'dns' | 'dq';
  why: string;
  pos: number;
  of: number;
  overall: number;
  overallOf: number;
  time: number;
  penalties: number;
  miles: number;
  milesTotal: number;
  stagesDone: number;
  stagesTotal: number;
  costs: { cat: string; amt: number }[];
  total: number;
  before: Record<CompKey, number>;
  after: Record<CompKey, number>;
  skills: Partial<Record<Skill, number>>;
  rep: number;
  award: string | null;
  log: string[];
  pto: number;
  /** What the ledger leaves out: tires and parts used up, your hours, other people's hours, and days off, in dollars. */
  real?: { tires: number; wear: number; hours: number; mine: number; crew: number; pto: number };
  /** The prep shop that looked after the car. */
  hired?: CareId;
  standings: { name: string; car: string; time: number | null; you: boolean; sf?: number }[];
  /** Speed factor, by stage and for the rally. Missing from reports written before v0.38. */
  speed?: { stages: (number | null)[]; event: number; scaled?: number };
  points?: { champ: ChampId; cat: Cat; pos: number; pts: number }[];
  /** What the car was worth on the way there. */
  worth?: number;
  /** How the weekend went against the others. Missing from reports written before v0.34. */
  fight?: Fight;
}

/* ---------- Rally weekend ---------- */
export type Aggro = 'preserve' | 'conservative' | 'normal' | 'push' | 'max';
export type Surf = 'dry' | 'wet' | 'snow' | 'ice';
export interface Stage {
  n: number;
  name: string;
  miles: number;
  loop: number;
  base: number;
  surface: 'gravel' | 'tarmac' | 'snow' | 'sand';
  night: boolean;
  /** Somewhere to slow you down: hay bales, or a box on the dash that wants 25 mph. */
  chicane?: 'blocks' | 'virtual';
  /** Set when the weather turned before this stage. */
  sky?: Surf;
}
export interface StageResult {
  n: number;
  time: number | null;
  pos: number;
  gap: number;
  lines: string[];
  aggro: Aggro;
  note?: 'missed' | 'cancelled' | 'given';
  /** Place in class after this stage, and seconds lost on it to spins, ditches and wheel changes. */
  place?: number;
  lost?: number;
}
export interface Racer {
  id: string;
  name: string;
  car: string;
  cls: ClassKey;
  total: number;
  out: boolean;
  pace: number;
  reliab: number;
  skill: number;
  times: (number | null)[];
  outAt?: number;
  back?: boolean;
  dq?: boolean;
}
export interface Snag {
  kind: 'puncture' | 'mech' | 'stuck' | 'transit';
  tried?: ('fix' | 'beg')[];
  comp?: CompKey;
  text: string;
  stage: number;
}
export interface SvcTask {
  id: string;
  label: string;
  kind: 'fix' | 'big' | 'check' | 'tires' | 'bolt' | 'rest';
  comp?: CompKey;
  min: number;
  spare: boolean;
  who: string | null;
  swapIn?: string[];
}
export interface Rally {
  /** Start order, by driver id. */
  order?: string[];
  /** The other entry list at a national weekend. You never race them, but you are on the same clocks. */
  others?: { round: Round; cars: Away[] };
  worth?: number;
  entry: string;
  event: string;
  phase: 'loadout' | 'tech' | 'recce' | 'loop' | 'stage' | 'snag' | 'service' | 'finish' | 'report';
  taken: string[];
  spares: Partial<Record<CompKey, number>>;
  mounted: string[];
  carried: string[];
  codriver: { id: string | null; name: string; notes: number; chem: number };
  crew: string[];
  stages: Stage[];
  next: number;
  results: StageResult[];
  field: Racer[];
  weather: Surf[];
  forecast: Record<Surf, number>[];
  roadTemp: number;
  aggro: Aggro;
  notesQ: number;
  limp: Partial<Record<CompKey, number>>;
  total: number;
  penalties: number;
  /** Where the car and driver belonged in class before the first stage. */
  paper?: number;
  snag: Snag | null;
  svc: {
    idx: number;
    minutes: number;
    tasks: SvcTask[];
    asked: CompKey[];
    overrun: 'leave' | 'penalty';
    lent?: boolean;
    mate?: boolean;
    night?: { start: number; out: number; site: boolean };
  } | null;
  /** Hours of sleep each person got last night, by worker id. */
  slept?: Record<string, number>;
  /** False starts so far, and what is on the notice board after the finish. */
  jumps?: number;
  /** Penalties a marshal decided, which can be appealed once at the finish. */
  calls?: { kind: 'start' | 'bales' | 'box' | 'speed'; where: string; s: number }[];
  appeal?: { i: number; ok: boolean };
  board?: {
    error?: { n: number; secs: number; state: 'open' | 'fixed' | 'void' | 'lost' };
    against?: { by: string; state: 'open' | 'clean' | 'guilty' | 'left' };
    filed?: { who: string; ok: boolean };
  };
  /** People a prep shop sent. */
  hands?: number;
  /** Parts in their van, counted in `spares` too. You pay for what you use. */
  van?: Partial<Record<CompKey, number>>;
  /** What the tires at home were worth when you left. */
  shelf?: Record<string, number>;
  /** Who is parked next to you. */
  pit?: string;
  log: { h: string; t: string; tone?: 'good' | 'bad' }[];
  before: Record<CompKey, number>;
  skillsBefore: Record<Skill, number>;
  out: null | { result: EventReport['result']; why: string };
  late: boolean;
  promo: boolean;
  ptoUsed: number;
  techIssues: string[];
  mustFix?: FaultId[];
  nightUsed?: number;
  pleaded?: boolean;
  cls?: ClassKey;
  prepBonus: number;
  /** Where the last run of stages began, and why it stopped. */
  ranFrom?: number;
  why?: string;
  /** Springs and dampers for this loop. */
  setup?: 'soft' | 'std' | 'stiff';
  /** Crash damage so far at parts prices, for a car that has to go back. */
  damage?: number;
  /** Minutes late on this leg, and whether an overnight return has been tried. */
  lateMin?: number;
  rejoined?: boolean;
  broke?: CompKey;
}

export interface Settings {
  risk: number;
  cost: number;
  label: string;
}
export interface GameState {
  version: number;
  id: string;
  name: string;
  seed: number;
  rng: number;
  day: number;
  startDay: number;
  nextId: number;
  settings: Settings;
  driver: string;
  team: string;
  home: string;
  scenario: string;
  job: {
    id: string;
    title: string;
    salary: number;
    takeHome: number;
    living: number;
    pto: number;
    flex: 'Low' | 'Moderate' | 'High';
    overtime: number;
  };
  cash: number;
  ledger: Txn[];
  pto: number;
  standing: number;
  standingWarn: number;
  skills: Record<Skill, number>;
  fatigue: number;
  /** Energy drinks since you last slept, and the fatigue they are hiding. */
  buzz?: { cans: number; off: number; had?: string[] };
  /** Every kind you have tried. */
  flavors?: string[];
  /** The most in one day. */
  cansBest?: number;
  /** Interviews, and what came of them. */
  press?: Press;
  /** Cans lately, fading by a tenth a day. */
  habit?: number;
  /** The last heart attack, how many there have been, and the day a doctor lets you race again. */
  heart?: { day: number; n: number; ok: number };
  effort: 'light' | 'steady' | 'allin';
  rep: number;
  gear: boolean;
  worn?: { helmet: number; fhr: number };
  licenses: Record<string, number>;
  rig: boolean;
  borrows: number[];
  cars: Car[];
  activeCar: string | null;
  tires: Tire[];
  spares: Record<CompKey, number>;
  market: Listing[];
  marketDay: number;
  /** Day a passport is good from. Missing means you never applied. */
  passport?: number | null;
  loan?: { left: number; rate: number; monthly: number };
  /** Out of work: since when, how long benefits last, and the job that ended. `rumor` is the day it is settled. */
  laid?: { day: number; until: number; job: GameState['job'] };
  rumor?: number;
  calm?: number;
  /** What is still owed on the truck, and whether the rig is insured. */
  lien?: { left: number; rate: number; monthly: number };
  cover?: boolean;
  /** Wheels you own, straight and bent. */
  rims?: { ok: number; bent: number };
  /** Rallies whose organizers owe you a discount, by the day you worked one. */
  vols?: Record<string, number>;
  /** Why rallies were called off, and which lost part of their route, by event:season. */
  off?: Record<string, string>;
  cut?: string[];
  /** First season in which events vary from year to year. Older careers finish the plans they had first. */
  vary?: number;
  /** First season in which a small rally can spend a year as a rallysprint. */
  shrink?: number;
  /** The first season in which rallies may move, fold or start. */
  moved?: number;
  /** Garage hours so far, and when you were last promoted. */
  wrenched?: number;
  wrenchedAt?: number;
  /** Cars you used to own, and the season whose review is waiting to be read. */
  gone?: Gone[];
  review?: number;
  /** Things on their way back to you, when each linked story last ran, and a Saturday you are at work. */
  later?: Later[];
  stories?: Record<string, number>;
  duty?: number;
  promoted?: number;
  asked?: number;
  /** Street cars worth building. */
  finds?: Listing[];
  people: Person[];
  entries: Entry[];
  tasks: Task[];
  shop: ShopJob[];
  sponsors: Sponsor[];
  training: Training[];
  trainingLog: { day: number; text: string }[];
  promoYear: number;
  mail: Mail[];
  decisions: Decision[];
  rally: Rally | null;
  reports: EventReport[];
  rivals: Rival[];
  milestones: Record<string, number>;
  seasons: { year: number; cash: number; events: number; finishes: number; spend: number; miles: number; best: string; close?: Closing }[];
  over: string | null;
  /** Self-employment and job changes. Missing in careers that never used them. */
  /** Wheel Road's driver program, and the year it last shut itself down. */
  wheel?: { closed?: number; claims: { due: number; pos: number; ahead: string }[] };
  /** Where you wrench, what you rent, and the tools you own. */
  place?: { home: HomePlace; rent: 'shared' | 'unit' | 'pro' | 'campus' | null; tools: ToolId[] };
  /** How often a rally weekend stops for you. Missing means after each loop. */
  stops?: 'stage' | 'loop' | 'trouble';
  helpers?: { id: string; day: number; yes: boolean }[];
  /** Photos and video still being edited. */
  /** People following along, the day of the last post, the report it was about, and the year you last added up the bill in public. */
  /** Teams that had a works car back from you in one piece, the introduction you are waiting on, doors already open, and when you may ask again. */
  hired?: Record<string, string>;
  door?: { id: string; by: string; day: number };
  doors?: string[];
  doorWait?: number;
  /** Achievements, by the day they were earned. */
  feats?: Record<string, number>;
  /** Notes for new players: which ones they have read, and whether they want any. */
  intro?: { seen: string[]; off?: boolean };
  /** Parts of the game that have turned up so far, the ones not looked at yet, and the day of the last batch. Without it, everything shows. */
  gradual?: { open: string[]; fresh: string[]; day: number };
  fans?: number;
  posted?: number;
  told?: string;
  billed?: number;
  footage?: {
    due: number;
    kind: MediaKind;
    who: string;
    event: string;
    result: EventReport['result'];
    podium: boolean;
    national: boolean;
    stages: number;
  }[];
  /** Times caught cheating, and the last day of any ban from national entries. */
  strikes?: number;
  ban?: number;
  /** Protests you lost. Stewards keep count. */
  vexed?: number;
  /** Last day your USRA license is suspended. */
  suspended?: number;
  /** Set once the save knows about Limited 4WD. */
  limited?: boolean;
  /** Rallies finished before the career began. Missing in older saves, which count as experienced. */
  prior?: number;
  auction?: { start: number; end: number; tread: number; top: number; max: number; text: string };
  tow?: {
    truck: TruckId;
    trailer: TrailerId;
    cond: number;
    since?: number;
    brk?: number;
    /** Trailer tires and bearings, 0 to 100, and the last year it is registered for. */
    rub?: number;
    hubs?: number;
    plate?: number;
  };
  lender?: { name: string; who: string; mood: number };
  /** A season deal with a prep shop, people who signed up for a season, and a license to drive a tractor trailer. */
  care?: { level: CareId; season: number; deposit: number };
  pacts?: Pact[];
  cdl?: boolean;
  /** Garage hours already charged to a rally. */
  counted?: number;
  clients?: number;
  closed?: number;
  jobSince?: number;
  jobCool?: number;
  lifeDay: number;
  rounds: Round[];
  /** Your event speed factors that could still count, and the season the game started keeping them. */
  marks?: Mark[];
  sfFrom?: number;
  titles: Title[];
  /** Super Champios past: who, how high, and where you were. */
  /** You have told the MudWhale what your car is worth. */
  whaleIn?: boolean;
  whales?: {
    season: number;
    name: string;
    car: string;
    factor: number;
    of: number;
    you: { pos: number; factor: number } | null;
    co?: { name: string; yours: boolean };
    crew?: { name: string; yours: boolean };
    vol?: { name: string; yours: boolean };
  }[];
  goal: Goal | null;
}
