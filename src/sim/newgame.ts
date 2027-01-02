import { yearOf } from './dates';
import { unfold } from './unfold';
import { JOBS } from '../data/constants';
import { COMPS } from '../data/cars';
import { mail, post } from './core';
import { seedSponsors } from './career';
import { seedPeople } from './people';
import { refreshMarket } from './vehicles';
import { seedRivals } from './rivals';
import { applyScenario } from './goals';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { SAVE_VERSION } from './migrate';
import type { HomePlace } from '../data/workshop';
import { hash } from './rng';
import type { GameState, Skill } from './types';

export type Level = 'novice' | 'intermediate' | 'experienced';
export interface Setup {
  driver: string;
  team: string;
  home: string;
  job: string;
  salary: number;
  takeHome: number;
  living: number;
  pto: number;
  flex: 'Low' | 'Moderate' | 'High';
  savings: number;
  driving: Level;
  wrench: Level;
  rig: boolean;
  place?: HomePlace;
  friends: number;
  difficulty: 'relaxed' | 'brutal' | 'realistic';
  seed: string;
  scenario?: string;
  passport?: boolean;
  /** Let the less urgent parts of the game turn up as they start to matter. */
  gradual?: boolean;
}
export const DIFFICULTY = {
  relaxed: { label: 'Relaxed', risk: 0.7, cost: 0.7, note: 'Fewer accidents, kinder bills' },
  brutal: { label: 'Brutal', risk: 1, cost: 1, note: 'The balance the game is built around' },
  realistic: { label: 'Realistic', risk: 1.35, cost: 1.35, note: 'The trees are closer, and so is the bill' },
};
/** Read from the numbers, because the top two names have changed places since some careers began. */
export const difficultyOf = (g: GameState) => Object.values(DIFFICULTY).find((d) => d.risk === g.settings.risk)?.label ?? g.settings.label;
export const DEFAULT_SETUP: Setup = {
  driver: 'Alex Marlow',
  team: 'Second Gear Rally',
  home: 'Kansas City|MO',
  job: 'engineer',
  salary: 75000,
  takeHome: 4700,
  living: 3500,
  pto: 15,
  flex: 'Moderate',
  savings: 20000,
  driving: 'novice',
  wrench: 'intermediate',
  rig: true,
  friends: 30,
  difficulty: 'brutal',
  seed: '',
};
const DRIVE: Record<Level, Record<Exclude<Skill, 'mechanic'>, number>> = {
  novice: {
    control: 26,
    gravel: 20,
    snow: 14,
    tarmac: 22,
    notes: 15,
    sympathy: 24,
    consistency: 26,
    wet: 16,
    stamina: 32,
    setup: 12,
    judgment: 22,
    adapt: 22,
  },
  intermediate: {
    control: 46,
    gravel: 42,
    snow: 34,
    tarmac: 38,
    notes: 38,
    sympathy: 42,
    consistency: 44,
    wet: 38,
    stamina: 46,
    setup: 36,
    judgment: 42,
    adapt: 40,
  },
  experienced: {
    control: 63,
    gravel: 61,
    snow: 50,
    tarmac: 52,
    notes: 58,
    sympathy: 58,
    consistency: 60,
    wet: 56,
    stamina: 58,
    setup: 58,
    judgment: 58,
    adapt: 58,
  },
};
const WRENCH: Record<Level, number> = { novice: 18, intermediate: 45, experienced: 70 };

export function newGame(s: Setup): GameState {
  const seed = hash(s.seed || `${Date.now()}-${s.driver}`);
  const job = JOBS.find((j) => j.id === s.job) ?? JOBS[0];
  const d = DIFFICULTY[s.difficulty];
  const g: GameState = {
    version: SAVE_VERSION,
    id: `c${(seed >>> 0).toString(36)}`,
    name: s.team,
    seed,
    rng: seed,
    day: 0,
    startDay: 0,
    nextId: 1,
    settings: { risk: d.risk, cost: d.cost, label: d.label },
    driver: s.driver.trim() || 'Driver',
    team: s.team.trim() || 'Privateer',
    home: s.home,
    scenario: s.scenario ?? 'custom',
    job: {
      id: job.id,
      title: job.title,
      salary: s.salary,
      takeHome: s.takeHome,
      living: s.living,
      pto: s.pto,
      flex: s.flex,
      overtime: job.overtime,
    },
    cash: 0,
    ledger: [],
    pto: Math.round(s.pto * 0.2 * 2) / 2,
    standing: 70,
    standingWarn: 0,
    skills: { ...DRIVE[s.driving], mechanic: WRENCH[s.wrench] },
    fatigue: 12,
    effort: 'steady',
    rep: s.driving === 'novice' ? 4 : s.driving === 'intermediate' ? 14 : 28,
    gear: s.driving !== 'novice',
    licenses: {},
    rig: s.rig,
    borrows: [],
    cars: [],
    activeCar: null,
    tires: [],
    spares: Object.fromEntries(COMPS.map((k) => [k, 0])) as GameState['spares'],
    market: [],
    marketDay: 0,
    people: [],
    entries: [],
    tasks: [],
    shop: [],
    sponsors: [],
    training: [],
    trainingLog: [],
    promoYear: 0,
    mail: [],
    decisions: [],
    rally: null,
    reports: [],
    rivals: [],
    rims: { ok: 8, bent: 0 },
    milestones: {},
    seasons: [],
    over: null,
    lifeDay: 38,
    rounds: [],
    titles: [],
    goal: null,
    limited: true,
    vary: 2027,
    shrink: 2028,
    moved: 2028,
    intro: { seen: [] },
    prior: s.driving === 'novice' ? 0 : s.driving === 'intermediate' ? 4 : 12,
  };
  g.place = {
    home: s.place ?? 'garage',
    rent: null,
    tools: s.wrench === 'novice' ? [] : s.wrench === 'intermediate' ? ['impact'] : ['impact', 'welder', 'scan'],
  };
  if (job.id === 'shop') {
    g.clients = 42;
    g.closed = 0;
  }
  g.passport = s.passport ? 0 : null;
  post(g, 'Opening balance', s.savings, 'Savings');
  seedPeople(g, s.friends);
  seedRivals(g);
  g.sfFrom = yearOf(g.day);
  seedSponsors(g);
  refreshMarket(g);
  if (s.gradual) g.gradual = { open: [], fresh: [], day: -99 };
  const sc = s.scenario ? SCENARIO_BY_ID[s.scenario] : undefined;
  if (sc) applyScenario(g, sc);
  else
    mail(
      g,
      'You',
      'The plan',
      `$${s.savings.toLocaleString()} saved, ${s.pto} days of PTO a year, and no good reason to do this. Find a car, pick a rally you can reach, find someone to read the notes, and get home before work on Monday. Keep some money back for tires, a helmet and the thing that will break first.`,
      'good',
    );
  unfold(g, true);
  return g;
}
