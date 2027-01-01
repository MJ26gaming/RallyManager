import type { ClassKey } from './cars';
import { CLASS_NAME } from './cars';
import type { RallyEvent } from './events';

/**
 * Championships and how they score. The series are fictional. docs/SOURCES.md lists the real rules behind them.
 * `est` marks tables whose rules were not published where I could find them.
 */
export type ChampId = 'ara-west' | 'ara-central' | 'ara-east' | 'ara-nat' | 'crc' | 'wcrc' | 'ecrc' | 'nrs' | 'ranch';
export type Cat = 'overall' | '2wd' | ClassKey;
export interface Champ {
  id: ChampId;
  name: string;
  short: string;
  cats: Cat[];
  best: number;
  est: boolean;
  rules: string;
}
const CLASSES: Cat[] = ['overall', 'L2WD', 'O2WD', 'NA4WD', 'L4WD', 'O4WD'];
const reg = (r: string) =>
  `Best five ${r} rounds count. Your single best round from another SRU region can be one of them. A win pays 17 points at national weekends and 12 at regional ones. Scoring in two national rounds in different regions rules you out.`;
export const CHAMPS: Champ[] = [
  {
    id: 'ara-west',
    name: 'SRU West Regional Championship',
    short: 'SRU West',
    cats: [...CLASSES, 'RC2'],
    best: 5,
    est: false,
    rules: reg('West'),
  },
  {
    id: 'ara-central',
    name: 'SRU Central Regional Championship',
    short: 'SRU Central',
    cats: [...CLASSES, 'RC2'],
    best: 5,
    est: false,
    rules: reg('Central'),
  },
  {
    id: 'ara-east',
    name: 'SRU East Regional Championship',
    short: 'SRU East',
    cats: [...CLASSES, 'RC2'],
    best: 5,
    est: false,
    rules: reg('East'),
  },
  {
    id: 'ara-nat',
    name: 'SRU National Championship',
    short: 'SRU National',
    cats: [...CLASSES, 'RC2'],
    best: 6,
    est: false,
    rules:
      'National entries only. Best six rounds count and a win pays 22 points. Power stage points and the minimum spread of regions are left out of the game.',
  },
  {
    id: 'crc',
    name: 'True North Rally Championship',
    short: 'TNR National',
    cats: ['overall', '2wd'],
    best: 6,
    est: false,
    rules:
      'National entries only. Best six rounds count, three at most from one side of the country. A win pays 20 points, plus one for starting and one for finishing. A champion needs three starts.',
  },
  {
    id: 'wcrc',
    name: 'TNR West regional table',
    short: 'TNR West',
    cats: ['overall', '2wd'],
    best: 6,
    est: true,
    rules: 'Regional entries. Scored like the national series, which is an estimate.',
  },
  {
    id: 'ecrc',
    name: 'TNR East regional table',
    short: 'TNR East',
    cats: ['overall', '2wd'],
    best: 6,
    est: true,
    rules: 'Regional entries. Scored like the national series, which is an estimate.',
  },
  {
    id: 'nrs',
    name: 'Gravel Roots season table',
    short: 'Gravel Roots',
    cats: CLASSES,
    best: 4,
    est: true,
    rules: 'Best four rounds count, scored like an SRU regional round. This table is an estimate made for the game.',
  },
  {
    id: 'ranch',
    name: 'Hill Country Ranch Cup',
    short: 'Ranch Cup',
    cats: CLASSES,
    best: 3,
    est: true,
    rules: 'Best three of the four rallysprints count, scored like an SRU regional round. The table is an estimate made for the game.',
  },
];
export const CHAMP_BY_ID = Object.fromEntries(CHAMPS.map((c) => [c.id, c])) as Record<ChampId, Champ>;
export const CAT_NAME: Record<Cat, string> = { overall: 'Overall', '2wd': 'Two-wheel drive', ...CLASS_NAME };
export const inCat = (cat: Cat, cls: ClassKey) => cat === 'overall' || cat === cls || (cat === '2wd' && (cls === 'L2WD' || cls === 'O2WD'));

const NATIONAL = [22, 17, 14, 12, 10, 8, 6, 5, 4, 3, 2],
  SUPER = [17, 14, 12, 10, 8, 6, 5, 4, 3, 2, 2],
  BASIC = [12, 10, 8, 6, 5, 4, 3, 2, 1, 1, 1],
  TNR = [20, 15, 12, 10, 8, 6, 4, 3, 2, 1];

/** The championship an entry scores in, or null when it is run for fun. */
export function champOf(ev: RallyEvent, level: 'regional' | 'national'): ChampId | null {
  if (ev.cup) return ev.cup;
  if (ev.sprint) return null;
  if (ev.series === 'NRS') return 'nrs';
  if (ev.series === 'CRC') return level === 'national' ? 'crc' : ev.region.includes('West') ? 'wcrc' : 'ecrc';
  return level === 'national'
    ? 'ara-nat'
    : ev.region.includes('West')
      ? 'ara-west'
      : ev.region.includes('Central')
        ? 'ara-central'
        : 'ara-east';
}
/** Points for finishing `pos` (1-based) in a category. `pos` 0 means started but did not finish. */
export function pointsFor(ev: RallyEvent, level: 'regional' | 'national', pos: number): number {
  if (ev.sprint && !ev.cup) return 0;
  if (ev.series === 'CRC') return 1 + (pos ? 1 + (TNR[pos - 1] ?? 0) : 0);
  if (!pos) return 0;
  const t = level === 'national' ? NATIONAL : ev.national ? SUPER : BASIC;
  return t[Math.min(pos, t.length) - 1];
}
