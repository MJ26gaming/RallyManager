import { DRINKS } from '../data/drinks';
import { CARS } from '../data/cars';
import { EVENTS } from '../data/events';
import { mail } from './core';
import { fans } from './posts';
import type { EventReport, GameState } from './types';

/* Achievements. They pay nothing and change nothing. Some are for going well, and the rest are for going anyway. */
export type FeatGroup = 'First times' | 'Results' | 'Keeping at it' | 'Going places' | 'In the garage' | 'Money' | 'People' | 'Bad days';
export const FEAT_GROUPS: FeatGroup[] = [
  'First times',
  'Results',
  'Keeping at it',
  'Going places',
  'In the garage',
  'Money',
  'People',
  'Bad days',
];
interface Ctx {
  all: EventReport[];
  fin: EventReport[];
}
export interface Feat {
  id: string;
  group: FeatGroup;
  name: string;
  how: string;
  /** How far along, and how far it goes. */
  at: (g: GameState, x: Ctx) => number;
  of: number;
  cash?: boolean;
  /** Not listed until it happens to you. */
  secret?: boolean;
  /** The older record of the same thing, which knows the day. */
  key?: string;
}
const EV = new Map(EVENTS.map((e) => [e.id, e])),
  ODD = CARS.filter((c) => c.odd).map((c) => c.name);
const distinct = (xs: unknown[]) => new Set(xs).size,
  most = (xs: string[]) => {
    const n: Record<string, number> = {};
    for (const x of xs) n[x] = (n[x] ?? 0) + 1;
    return Math.max(0, ...Object.values(n));
  };
const yes = (b: unknown) => (b ? 1 : 0),
  podium = (r: EventReport) => r.pos <= 3 && r.of >= 4,
  won = (r: EventReport) => r.pos === 1 && r.of >= 4,
  rented = (r: EventReport) => r.costs.some((c) => c.cat === 'Car rental');
/** Seconds ahead of the next car in class, or null if nobody was behind. */
const margin = (r: EventReport) => {
  const s = r.standings.filter((x) => x.time !== null),
    i = s.findIndex((x) => x.you);
  return i < 0 || !s[i + 1] ? null : s[i + 1].time! - s[i].time!;
};
const streak = (rs: EventReport[], ok: (r: EventReport) => boolean) => {
  let n = 0,
    top = 0;
  for (const r of rs) {
    n = ok(r) ? n + 1 : 0;
    top = Math.max(top, n);
  }
  return top;
};
const mile = (id: string, key: string, group: FeatGroup, name: string, how: string): Feat => ({
  id,
  key,
  group,
  name,
  how,
  of: 1,
  at: (g) => yes(g.milestones[key] !== undefined),
});

export const FEATS: Feat[] = [
  mile('car', 'firstCar', 'First times', 'It Ran When Parked', 'Own a rally car'),
  mile('finish', 'finish', 'First times', 'Back on the Trailer, Under Its Own Power', 'Finish a stage rally'),
  mile('school', 'school', 'First times', 'Left Foot Braking', 'Graduate from rally school'),
  {
    id: 'vest',
    group: 'First times',
    name: 'Orange Vest',
    how: 'Volunteer at a rally',
    of: 1,
    at: (g) => yes(g.trainingLog.some((t) => t.text.startsWith('Volunteered')) || Object.keys(g.vols ?? {}).length),
  },
  mile('national', 'national', 'First times', 'The Big Entry Fee', 'Finish a national entry'),
  {
    id: 'rent',
    group: 'First times',
    name: "Somebody Else's Car",
    how: 'Finish a rally in a rental',
    of: 1,
    at: (_, x) => yes(x.fin.some(rented)),
  },

  mile('podium', 'podium', 'Results', 'Stand on Something', 'Class podium, four or more starters'),
  mile('win', 'win', 'Results', 'First in a Small Crowd', 'Win your class, four or more starters'),
  {
    id: 'wins',
    group: 'Results',
    name: 'People Are Starting to Ask',
    how: 'Win your class five times',
    of: 5,
    at: (_, x) => x.fin.filter(won).length,
  },
  {
    id: 'hat',
    group: 'Results',
    name: 'Not a Fluke',
    how: 'Three class podiums in a row',
    of: 3,
    at: (_, x) => streak(x.all, (r) => r.result === 'finished' && podium(r)),
  },
  {
    id: 'natpod',
    group: 'Results',
    name: 'They Spelled Your Name Right',
    how: 'Class podium at a national',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.level === 'national' && podium(r))),
  },
  {
    id: 'overall',
    group: 'Results',
    name: 'Top of the Sheet',
    how: 'Top three overall, ten or more starters',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.overall <= 3 && r.overallOf >= 10)),
  },
  {
    id: 'outright',
    group: 'Results',
    name: 'Nobody Was Faster',
    how: 'Win a rally overall, ten or more starters',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.overall === 1 && r.overallOf >= 10)),
  },
  {
    id: 'photo',
    group: 'Results',
    name: 'One Clean Hairpin',
    how: 'Beat somebody in class by five seconds or less',
    of: 1,
    at: (_, x) =>
      yes(
        x.fin.some((r) => {
          const m = margin(r);
          return m !== null && m <= 5;
        }),
      ),
  },
  {
    id: 'odd',
    group: 'Results',
    name: 'Wrong Tool, Right Result',
    how: 'Class podium in a car nobody else would rally',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => podium(r) && ODD.some((n) => r.carName.endsWith(n)))),
  },
  mile('spirit', 'spirit', 'Results', 'The Volunteers Voted', 'Win a spirit award'),
  mile('champ3', 'champPodium', 'Results', 'The Banquet Chicken', 'Finish a season in a championship top three'),
  mile('title', 'title', 'Results', 'Champion of Something', 'Win a championship, any class'),

  { id: 'fin5', group: 'Keeping at it', name: 'Novice No More', how: 'Finish five rallies', of: 5, at: (_, x) => x.fin.length },
  { id: 'fin15', group: 'Keeping at it', name: 'You Know the Marshals', how: 'Finish fifteen rallies', of: 15, at: (_, x) => x.fin.length },
  { id: 'fin40', group: 'Keeping at it', name: 'They Know You', how: 'Finish forty rallies', of: 40, at: (_, x) => x.fin.length },
  {
    id: 'cooler',
    group: 'Keeping at it',
    name: 'Nobody Likes the Hornet One',
    how: 'Try every energy drink in the cooler',
    of: DRINKS.length,
    at: (g) => g.flavors?.length ?? 0,
  },
  {
    id: 'cans',
    group: 'Keeping at it',
    name: 'I Can Hear Colors',
    how: 'Get through four energy drinks in one day',
    of: 4,
    at: (g) => Math.min(4, g.cansBest ?? 0),
  },
  {
    id: 'heart',
    group: 'Keeping at it',
    name: 'Check Engine Light',
    how: 'Have a heart attack. It was the cans',
    of: 1,
    at: (g) => yes(g.heart),
    secret: true,
  },
  {
    id: 'row',
    group: 'Keeping at it',
    name: 'To Finish First',
    how: 'Finish six in a row',
    of: 6,
    at: (_, x) => streak(x.all, (r) => r.result === 'finished'),
  },
  {
    id: 'clean',
    group: 'Keeping at it',
    name: 'On Your Minute',
    how: 'Finish five rallies without a penalty',
    of: 5,
    at: (_, x) => x.fin.filter((r) => !r.penalties).length,
  },
  {
    id: 'mi500',
    group: 'Keeping at it',
    name: 'Five Hundred Miles Sideways',
    how: 'Drive 500 stage miles',
    of: 500,
    at: (_, x) => x.all.reduce((s, r) => s + r.miles, 0),
  },
  {
    id: 'mi2000',
    group: 'Keeping at it',
    name: 'Coast to Coast, in the Woods',
    how: 'Drive 2,000 stage miles',
    of: 2000,
    at: (_, x) => x.all.reduce((s, r) => s + r.miles, 0),
  },
  {
    id: 'year5',
    group: 'Keeping at it',
    name: 'One More Season',
    how: 'Finish a rally in five different seasons',
    of: 5,
    at: (_, x) => distinct(x.fin.map((r) => r.season)),
  },
  {
    id: 'again',
    group: 'Keeping at it',
    name: 'The Usual Campsite',
    how: 'Finish the same rally three times',
    of: 3,
    at: (_, x) => most(x.fin.map((r) => r.event)),
  },

  mile('abroad', 'abroad', 'Going places', 'Anything to Declare?', 'Finish a rally across the border'),
  {
    id: 'five',
    group: 'Going places',
    name: 'Gas Station Connoisseur',
    how: 'Finish five different rallies',
    of: 5,
    at: (_, x) => distinct(x.fin.map((r) => r.event)),
  },
  mile('champio', 'champio', 'Results', 'Super Champio', 'End a year with the highest WhaleFactor'),
  {
    id: 'helpchampio',
    group: 'People',
    name: 'Somebody Has to Hold the Radio',
    how: 'Win the Crew 4 Champio for your crew, or the Volunteerer Champio yourself',
    of: 1,
    at: (g) => yes(g.whales?.some((w) => w.crew?.yours || w.vol?.yours)),
  },
  {
    id: 'fifteen',
    group: 'Going places',
    name: 'The Whole Map',
    how: 'Finish fifteen different rallies',
    of: 15,
    at: (_, x) => distinct(x.fin.map((r) => r.event)),
  },
  {
    id: 'regions',
    group: 'Going places',
    name: 'Four Kinds of Dirt',
    how: 'Finish a rally in four regions',
    of: 4,
    at: (_, x) => distinct(x.fin.map((r) => EV.get(r.event)?.region).filter(Boolean)),
  },
  {
    id: 'snow',
    group: 'Going places',
    name: 'Snowbanks Are Guardrails',
    how: 'Finish a rally that is mostly snow',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => (EV.get(r.event)?.surface.snow ?? 0) > 0.5)),
  },
  {
    id: 'classes',
    group: 'Going places',
    name: 'Three Ways to Spend It',
    how: 'Finish in three different classes',
    of: 3,
    at: (_, x) => distinct(x.fin.map((r) => r.cls)),
  },

  mile('built', 'homebuilt', 'In the garage', 'You Know Where Every Bolt Is', 'Finish in a car you built'),
  {
    id: 'hours',
    group: 'In the garage',
    name: 'The Dog Sleeps Out There Now',
    how: 'Spend 200 hours in the garage',
    of: 200,
    at: (g) => Math.floor(g.wrenched ?? 0),
  },
  {
    id: 'swap',
    group: 'In the garage',
    name: 'That Did Not Come in That',
    how: 'Own a car with an engine swap',
    of: 1,
    at: (g) => yes(g.cars.some((c) => c.swap && !c.project?.length)),
  },
  {
    id: 'kit',
    group: 'In the garage',
    name: 'While You Are in There',
    how: 'Own a car with four upgrades',
    of: 4,
    at: (g) => Math.max(0, ...g.cars.map((c) => c.kit?.length ?? 0)),
  },
  {
    id: 'tools',
    group: 'In the garage',
    name: 'Never Lend the Good Ones',
    how: 'Own every shop tool',
    of: 5,
    at: (g) => g.place?.tools.length ?? 0,
  },
  { id: 'two', group: 'In the garage', name: 'The Other One Is for Parts', how: 'Own two cars at once', of: 2, at: (g) => g.cars.length },
  {
    id: 'semi',
    group: 'In the garage',
    name: 'The Neighbors Have Questions',
    how: 'Own a tractor trailer',
    of: 1,
    at: (g) => yes(g.rig && g.tow?.truck === 'tractor'),
  },
  {
    id: 'works',
    group: 'In the garage',
    name: 'A Parts Book With a Lock on It',
    how: 'Own a Rally3 or Rally2 car',
    of: 1,
    at: (g) => yes(g.cars.some((c) => c.model === 'rally3' || c.model === 'rally2')),
  },

  {
    id: 'cheap',
    group: 'Money',
    name: 'Gas Station Burrito',
    how: 'Finish a rally for under $2,000, all in',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.total > 0 && r.total < 2000)),
  },
  {
    id: 'save',
    group: 'Money',
    name: 'Suspiciously Responsible',
    how: 'End a year with more savings than you started the career with',
    of: 1,
    at: (g) => {
      const o = g.ledger.find((t) => t.cat === 'Opening balance');
      return yes(o && g.seasons.some((s) => s.cash > o.amt));
    },
  },
  {
    id: 'spend',
    group: 'Money',
    name: 'It Could Have Been a Boat',
    how: 'Spend $50,000 on rallies',
    of: 50000,
    cash: true,
    at: (_, x) => Math.max(0, Math.round(x.all.reduce((s, r) => s + r.total, 0))),
  },
  mile('boss', 'ownBoss', 'Money', 'Nobody to Ask for a Friday Off', 'Be your own boss'),
  mile('sponsor', 'firstSponsor', 'Money', 'Ten Percent Off Brake Cleaner', 'Land a sponsor'),
  {
    id: 'deals',
    group: 'Money',
    name: 'Running Out of Door',
    how: 'Have three sponsors at once',
    of: 3,
    at: (g) => g.sponsors.filter((s) => s.deal).length,
  },

  {
    id: 'seat',
    group: 'People',
    name: 'Five, Left, Do Not Cut',
    how: 'Finish five rallies with the same co-driver',
    of: 5,
    at: (_, x) => most(x.fin.map((r) => r.codriver).filter(Boolean)),
  },
  mile('regular', 'regular', 'People', 'In Pen, Not Pencil', 'Keep somebody for a whole season, and run the season you promised'),
  {
    id: 'hired',
    group: 'People',
    name: 'Somebody Else Holds the Flashlight',
    how: 'Finish a rally with a prep shop looking after the car',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.hired)),
  },
  {
    id: 'crew',
    group: 'People',
    name: 'Pizza Is a Wage',
    how: 'Bring three crew to one rally',
    of: 3,
    at: (_, x) => Math.max(0, ...x.all.map((r) => r.crew.length)),
  },
  {
    id: 'friend',
    group: 'People',
    name: 'Take the Axle, Bring It Back',
    how: 'Help a rival at service, and have them remember it',
    of: 1,
    at: (g) => yes(g.rivals.some((r) => (r.pal ?? 0) >= 16)),
  },
  {
    id: 'door',
    group: 'People',
    name: 'A Friend of a Friend',
    how: 'Get introduced to somebody who sells works cars',
    of: 1,
    at: (g) => yes(g.doors?.length),
  },
  {
    id: 'press',
    group: 'People',
    name: 'Any Publicity',
    how: 'Give three interviews',
    of: 3,
    at: (g) => g.press?.said.length ?? 0,
  },
  { id: 'fans', group: 'People', name: 'Mostly Your Relatives', how: 'Reach 1,000 followers', of: 1000, at: (g) => Math.round(fans(g)) },

  {
    id: 'broke',
    secret: true,
    group: 'Bad days',
    name: 'It Was Fine on the Trailer',
    how: 'The car broke and your rally ended',
    of: 1,
    at: (_, x) => yes(x.all.some((r) => r.result === 'broke')),
  },
  {
    id: 'crash',
    secret: true,
    group: 'Bad days',
    name: 'The Trees Do Not Move',
    how: 'Crashed out of a rally',
    of: 1,
    at: (_, x) => yes(x.all.some((r) => r.result === 'crashed')),
  },
  {
    id: 'total',
    secret: true,
    group: 'Bad days',
    name: 'Some Assembly Required',
    how: 'Wrote off a car',
    of: 1,
    at: (g) => yes(g.cars.some((c) => c.totalled && c.stageMiles > 0)),
  },
  {
    id: 'one',
    secret: true,
    group: 'Bad days',
    name: 'All That Way',
    how: 'Went out before finishing a stage',
    of: 1,
    at: (_, x) => yes(x.all.some((r) => r.stagesDone === 0 && ['broke', 'crashed', 'retired'].includes(r.result))),
  },
  {
    id: 'three',
    secret: true,
    group: 'Bad days',
    name: 'Character Building',
    how: 'Three rallies in a row without a finish',
    of: 3,
    at: (_, x) => streak(x.all, (r) => r.result !== 'finished'),
  },
  {
    id: 'last',
    secret: true,
    group: 'Bad days',
    name: 'Somebody Has To',
    how: 'Finished last in class, and finished',
    of: 1,
    at: (_, x) => yes(x.fin.some((r) => r.of >= 5 && r.pos === r.of)),
  },
  {
    id: 'dq',
    secret: true,
    group: 'Bad days',
    name: 'A Difference of Interpretation',
    how: 'Thrown out of the results',
    of: 1,
    at: (_, x) => yes(x.all.some((r) => r.result === 'dq')),
  },
  {
    id: 'ten',
    secret: true,
    group: 'Bad days',
    name: 'Do Not Show Anyone This Number',
    how: 'Spent more than $10,000 on one weekend',
    of: 1,
    at: (_, x) => yes(x.all.some((r) => r.total > 10000)),
  },
  {
    id: 'red',
    secret: true,
    group: 'Bad days',
    name: 'Minimum Payment',
    how: 'Went rallying on a credit card',
    of: 1,
    at: (g) => yes(g.cash < 0 && g.reports.length),
  },
  {
    id: 'laid',
    secret: true,
    group: 'Bad days',
    name: 'Priorities',
    how: 'Finished a rally while out of work',
    of: 1,
    at: (g, x) => yes(g.laid && x.fin.some((r) => r.start > g.laid!.day)),
  },
];
const BY = new Map(FEATS.map((f) => [f.id, f]));
const ctx = (g: GameState): Ctx => ({
  all: g.reports.filter((r) => r.result !== 'dns'),
  fin: g.reports.filter((r) => r.result === 'finished'),
});
/** The rally that did it, for careers that were under way before anybody kept track. -1 when nothing says. */
function since(g: GameState, f: Feat): number {
  const upTo = (n: number) => {
    const p = { ...g, reports: g.reports.slice(0, n) };
    return f.at(p, ctx(p)) >= f.of;
  };
  if (upTo(0)) return -1;
  for (let n = 1; n <= g.reports.length; n++) if (upTo(n)) return g.reports[n - 1].start;
  return -1;
}
export const featById = (id: string) => BY.get(id);
/** Write down anything newly done. The first time a career is opened, old deeds are recorded together. */
export function earn(g: GameState): Feat[] {
  const first = !g.feats,
    done = (g.feats ??= {}),
    left = FEATS.filter((f) => done[f.id] === undefined);
  if (!left.length) return [];
  const x = ctx(g),
    got = left.filter((f) => f.at(g, x) >= f.of);
  for (const f of got)
    done[f.id] = (f.key !== undefined ? g.milestones[f.key] : undefined) ?? (first && g.day > g.startDay ? since(g, f) : g.day);
  if (first) {
    if (g.reports.length && got.length)
      mail(
        g,
        'Scrapbook',
        'Things you have already done',
        `${got.length} achievement${got.length > 1 ? 's' : ''} from before anybody was keeping track. They are in Career.`,
        'good',
      );
  } else for (const f of got) mail(g, 'Scrapbook', f.name, `${f.how}.`, f.group === 'Bad days' ? 'info' : 'good');
  return got;
}
export interface FeatRow {
  f: Feat;
  have: number;
  day?: number;
  share: number;
}
export function featRows(g: GameState): FeatRow[] {
  const x = ctx(g);
  return FEATS.map((f) => {
    const day = g.feats?.[f.id],
      have = Math.min(f.of, f.at(g, x));
    return { f, day, have: day !== undefined ? f.of : have, share: day !== undefined ? 1 : have / f.of };
  });
}
/** What to look at next: the ones already under way, then the simplest ones. */
export const nearest = (g: GameState, n: number) =>
  featRows(g)
    .filter((r) => r.day === undefined && !r.f.secret)
    .sort((a, b) => b.share - a.share)
    .slice(0, n);
