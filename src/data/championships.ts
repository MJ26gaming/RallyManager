import type { ClassKey } from './cars';
import { CLASS_NAME } from './cars';
import type { RallyEvent } from './events';

/**
 * Championships and how they score.
 * ARA: 2026 Championship Procedures, Bulletin 2026-1. CRC: CARS National Rally Regulations 2026, section 24.
 * `est` marks tables whose rules were not published where I could find them.
 */
export type ChampId = 'ara-west' | 'ara-central' | 'ara-east' | 'ara-nat' | 'crc' | 'wcrc' | 'ecrc' | 'nrs';
export type Cat = 'overall' | '2wd' | ClassKey;
export interface Champ { id: ChampId; name: string; short: string; cats: Cat[]; best: number; est: boolean; rules: string; source: string }
const CLASSES: Cat[] = ['overall', 'L2WD', 'O2WD', 'NA4WD', 'O4WD'];
const ARA = 'https://www.americanrallyassociation.org/', CARS = 'https://carsrally.ca/';
const reg = (r: string) => `Best five ${r} rounds count. Your single best round from another ARA region can be one of them. A win pays 17 points at national weekends and 12 at regional ones. Scoring in two national rounds in different regions rules you out.`;
export const CHAMPS: Champ[] = [
  { id: 'ara-west', name: 'ARA West Regional Championship', short: 'ARA West', cats: CLASSES, best: 5, est: false, rules: reg('West'), source: ARA },
  { id: 'ara-central', name: 'ARA Central Regional Championship', short: 'ARA Central', cats: CLASSES, best: 5, est: false, rules: reg('Central'), source: ARA },
  { id: 'ara-east', name: 'ARA East Regional Championship', short: 'ARA East', cats: CLASSES, best: 5, est: false, rules: reg('East'), source: ARA },
  { id: 'ara-nat', name: 'ARA National Championship', short: 'ARA National', cats: CLASSES, best: 6, est: false, rules: 'National entries only. Best six rounds count and a win pays 22 points. Power stage points and the minimum spread of regions are left out of the game.', source: ARA },
  { id: 'crc', name: 'Canadian Rally Championship', short: 'CRC', cats: ['overall', '2wd'], best: 6, est: false, rules: 'National entries only. Best six rounds count, three at most from one side of the country. A win pays 20 points, plus one for starting and one for finishing. A champion needs three starts.', source: CARS },
  { id: 'wcrc', name: 'Western Canadian regional table', short: 'West Canada', cats: ['overall', '2wd'], best: 6, est: true, rules: 'Regional entries. Scored like the national series, which is an estimate.', source: CARS },
  { id: 'ecrc', name: 'Eastern Canadian regional table', short: 'East Canada', cats: ['overall', '2wd'], best: 6, est: true, rules: 'Regional entries. Scored like the national series, which is an estimate.', source: CARS },
  { id: 'nrs', name: 'NASA Rally Sport season table', short: 'NASA Rally Sport', cats: CLASSES, best: 4, est: true, rules: 'Best four rounds count, scored like an ARA regional round. This table is an estimate made for the game.', source: 'https://www.nasarallysport.com/' },
];
export const CHAMP_BY_ID = Object.fromEntries(CHAMPS.map((c) => [c.id, c])) as Record<ChampId, Champ>;
export const CAT_NAME: Record<Cat, string> = { overall: 'Overall', '2wd': 'Two-wheel drive', ...CLASS_NAME };
export const inCat = (cat: Cat, cls: ClassKey) => cat === 'overall' || cat === cls || (cat === '2wd' && (cls === 'L2WD' || cls === 'O2WD'));

const NATIONAL = [22, 17, 14, 12, 10, 8, 6, 5, 4, 3, 2], SUPER = [17, 14, 12, 10, 8, 6, 5, 4, 3, 2, 2], BASIC = [12, 10, 8, 6, 5, 4, 3, 2, 1, 1, 1], CRC = [20, 15, 12, 10, 8, 6, 4, 3, 2, 1];

/** The championship an entry scores in. */
export function champOf(ev: RallyEvent, level: 'regional' | 'national'): ChampId {
  if (ev.series === 'NRS') return 'nrs';
  if (ev.series === 'CRC') return level === 'national' ? 'crc' : ev.region.includes('WCRC') ? 'wcrc' : 'ecrc';
  return level === 'national' ? 'ara-nat' : ev.region.includes('West') ? 'ara-west' : ev.region.includes('Central') ? 'ara-central' : 'ara-east';
}
/** Points for finishing `pos` (1-based) in a category. `pos` 0 means started but did not finish. */
export function pointsFor(ev: RallyEvent, level: 'regional' | 'national', pos: number): number {
  if (ev.series === 'CRC') return 1 + (pos ? 1 + (CRC[pos - 1] ?? 0) : 0);
  if (!pos) return 0;
  const t = level === 'national' ? NATIONAL : ev.national ? SUPER : BASIC;
  return t[Math.min(pos, t.length) - 1];
}
