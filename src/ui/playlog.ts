import type { GameState } from '../sim/types';

/* What a tester did and how long it took. It is kept in this browser and sent nowhere: the tester copies the summary and passes it on. */

export type Mark = 'career' | 'car' | 'entered' | 'started' | 'finished' | 'again';
export type Ask = 'word' | 'where' | 'why' | 'other';
export const ASKS: Record<Ask, string> = {
  word: 'What does this mean?',
  where: 'I cannot find something',
  why: 'I do not know why that happened',
  other: 'Something else',
};
export const MARKS: [Mark, string][] = [
  ['career', 'Started a career'],
  ['car', 'Got a car'],
  ['entered', 'Entered a rally'],
  ['started', 'Left for the rally'],
  ['finished', 'Finished a rally'],
  ['again', 'Entered another after the first'],
];
export interface PlayNote {
  at: number;
  ask: Ask;
  text: string;
  screen: string;
  day: string;
}
export interface PlayLog {
  on: boolean;
  /** Seconds of actual play: the page in view, and somebody touching it. */
  secs: number;
  /** Seconds of play when each thing first happened. */
  marks: Partial<Record<Mark, number>>;
  /** Calendar dates in the tester's own time zone, with seconds played on each. */
  days: Record<string, number>;
  screens: Record<string, number>;
  notes: PlayNote[];
  /** Times the game said no, by what it said. */
  no: Record<string, number>;
  words: number;
  careers: string[];
  /** The furthest any career got. */
  far: { reports: number; finishes: number; dnf: number; seasons: number };
}
export const blank = (): PlayLog => ({
  on: true,
  secs: 0,
  marks: {},
  days: {},
  screens: {},
  notes: [],
  no: {},
  words: 0,
  careers: [],
  far: { reports: 0, finishes: 0, dnf: 0, seasons: 0 },
});
export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Look at the game and note anything that has happened for the first time. */
export function see(l: PlayLog, g: GameState): PlayLog {
  const marks = { ...l.marks },
    hit = (k: Mark, yes: boolean) => {
      if (yes) marks[k] ??= l.secs;
    };
  const ran = g.reports.filter((r) => r.result !== 'dns'),
    fin = ran.filter((r) => r.result === 'finished').length,
    first = ran[0];
  const paid = g.entries.filter((e) => e.status === 'entered' || e.status === 'active');
  hit('career', true);
  hit('car', g.cars.length > 0 || paid.some((e) => !!e.rental));
  hit('entered', paid.length > 0 || ran.length > 0);
  hit('started', !!g.rally || ran.length > 0);
  hit('finished', fin > 0);
  hit('again', !!first && (ran.length > 1 || paid.some((e) => e.id !== first.entry && e.paidDay >= first.start)));
  const far = {
    reports: Math.max(l.far.reports, ran.length),
    finishes: Math.max(l.far.finishes, fin),
    dnf: Math.max(l.far.dnf, ran.length - fin),
    seasons: Math.max(l.far.seasons, g.seasons.length),
  };
  return { ...l, marks, far, careers: l.careers.includes(g.id) ? l.careers : [...l.careers, g.id] };
}
export const spend = (l: PlayLog, secs: number, screen: string, date: string): PlayLog => ({
  ...l,
  secs: l.secs + secs,
  days: { ...l.days, [date]: (l.days[date] ?? 0) + secs },
  screens: { ...l.screens, [screen]: (l.screens[screen] ?? 0) + secs },
});
export const refused = (l: PlayLog, text: string): PlayLog => ({ ...l, no: { ...l.no, [text]: (l.no[text] ?? 0) + 1 } });

const noon = (k: string) => Date.parse(`${k}T12:00:00Z`);
/** Whether they came back, and how soon. */
export function back(l: PlayLog): string {
  const ks = Object.keys(l.days).sort();
  if (ks.length < 2) return 'Not yet';
  const gap = Math.round((noon(ks[1]) - noon(ks[0])) / 86400000);
  return `${gap === 1 ? 'Yes, the next day' : `After ${gap} days`}. Played on ${ks.length} days`;
}
export const spell = (s: number) =>
  s < 60 ? 'under a minute' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
const top = (x: Record<string, number>, n: number) =>
  Object.entries(x)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

/** The summary a tester passes on. Nothing in it names them, their team or their town. */
export function summary(l: PlayLog, version: string): string {
  const out = [
    `Privateer ${version} playtest`,
    '',
    `Time played: ${spell(l.secs)}`,
    `Came back: ${back(l)}`,
    `Careers started: ${l.careers.length}`,
    '',
  ];
  out.push('Time played before each step');
  for (const [k, label] of MARKS) out.push(`  ${label}: ${l.marks[k] === undefined ? 'not yet' : spell(l.marks[k]!)}`);
  out.push(
    '',
    `Furthest career: ${l.far.reports} rallies, ${l.far.finishes} finished, ${l.far.dnf} not finished, ${l.far.seasons} full seasons`,
  );
  out.push(`Opened the list of rally words: ${l.words}`, '', `Got stuck: ${l.notes.length}`);
  for (const n of l.notes) out.push(`  ${spell(n.at)}, ${n.screen}, ${n.day}. ${ASKS[n.ask]}${n.text ? ` "${n.text}"` : ''}`);
  const no = top(l.no, 12);
  out.push('', `Times the game said no: ${Object.values(l.no).reduce((a, b) => a + b, 0)}`);
  for (const [t, n] of no) out.push(`  ${n} × ${t}`);
  out.push('', 'Where the time went');
  for (const [s, n] of top(l.screens, 12)) out.push(`  ${s}: ${spell(n)}`);
  return out.join('\n');
}
