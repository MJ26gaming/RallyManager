import type { GameState } from '../sim/types';

/* What a tester did and how long it took. It is kept in this browser and sent nowhere: the tester copies the summary and passes it on. */

export type Mark = 'career' | 'car' | 'entered' | 'started' | 'finished' | 'again' | 'second';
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
  ['entered', 'Got an entry in a rally'],
  ['started', 'Drove out to the rally'],
  ['finished', 'Finished a rally'],
  ['again', 'Signed up for another after that'],
  ['second', 'Drove a second rally'],
];
export interface PlayNote {
  at: number;
  ask: Ask;
  text: string;
  screen: string;
  day: string;
}
/** One sitting. Opening the page is not one: somebody has to do things in a career. */
export interface Visit {
  day: string;
  secs: number;
  acts: number;
}
/** How far one career got while it was being watched. */
export interface Run {
  /** It was already going when the recording started, and these had already happened. */
  old?: boolean;
  had: Mark[];
  reports: number;
  finishes: number;
  seasons: number;
}
export interface PlayLog {
  on: boolean;
  /** Seconds of actual play: the page in view, and somebody touching it. */
  secs: number;
  /** Seconds of play when each thing first happened. Minus one means the career began with it. */
  marks: Partial<Record<Mark, number>>;
  visits: Visit[];
  /** Clock time of the last play, to tell a new sitting from a long one. */
  last: number;
  screens: Record<string, number>;
  notes: PlayNote[];
  /** Times the game said no, by what it said. */
  no: Record<string, number>;
  words: number;
  runs: Record<string, Run>;
}
export const blank = (): PlayLog => ({
  on: true,
  secs: 0,
  marks: {},
  visits: [],
  last: 0,
  screens: {},
  notes: [],
  no: {},
  words: 0,
  runs: {},
});
export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** What is true of a career right now. */
function reached(g: GameState): Record<Mark, boolean> {
  const ran = g.reports.filter((r) => r.result !== 'dns'),
    first = ran[0],
    paid = g.entries.filter((e) => e.paidDay >= 0 && ['entered', 'active', 'done'].includes(e.status));
  return {
    career: true,
    car: g.cars.length > 0 || g.entries.some((e) => !!e.rental && e.status !== 'cancelled'),
    entered: paid.some((e) => !e.wait) || ran.length > 0,
    started: (!!g.rally && g.rally.phase !== 'loadout') || ran.length > 0,
    finished: ran.some((r) => r.result === 'finished'),
    // Signed up once they knew what a rally was like. One booked beforehand does not count.
    again: !!first && paid.some((e) => e.id !== first.entry && e.paidDay > first.start),
    second: ran.length > 1,
  };
}
/** Look at the game and note anything that has happened for the first time. */
export function see(l: PlayLog, g: GameState): PlayLog {
  const now = reached(g),
    all = Object.keys(now) as Mark[],
    known = l.runs[g.id],
    old = known ? !!known.old : g.reports.length > 0 || g.day > g.startDay,
    had = known?.had ?? (old ? all.filter((k) => now[k]) : []),
    marks = { ...l.marks };
  for (const k of all) if (now[k] && !had.includes(k)) marks[k] ??= !known && k !== 'career' ? -1 : l.secs;
  const ran = g.reports.filter((r) => r.result !== 'dns');
  const run: Run = {
    ...(old ? { old } : {}),
    had,
    reports: ran.length,
    finishes: ran.filter((r) => r.result === 'finished').length,
    seasons: g.seasons.length,
  };
  return { ...l, marks, runs: { ...l.runs, [g.id]: run } };
}
/** Hours away that make the next sitting a new one. Midnight does not. */
const AWAY = 4 * 3600 * 1000;
const sitting = (l: PlayLog, now: Date): Visit[] =>
  l.visits.length && now.getTime() - l.last < AWAY ? l.visits : [...l.visits, { day: dateKey(now), secs: 0, acts: 0 }];
const bump = (vs: Visit[], secs: number, acts: number) => [
  ...vs.slice(0, -1),
  { ...vs[vs.length - 1], secs: vs[vs.length - 1].secs + secs, acts: vs[vs.length - 1].acts + acts },
];
/** Count time. `playing` is false on the title page, which is not a visit to a career. */
export const spend = (l: PlayLog, secs: number, screen: string, now: Date, playing: boolean): PlayLog => ({
  ...l,
  secs: l.secs + secs,
  screens: { ...l.screens, [screen]: (l.screens[screen] ?? 0) + secs },
  ...(playing ? { visits: bump(sitting(l, now), secs, 0), last: now.getTime() } : {}),
});
/** They did something in a career. */
export const acted = (l: PlayLog, now: Date): PlayLog => ({ ...l, visits: bump(sitting(l, now), 0, 1), last: now.getTime() });
export const refused = (l: PlayLog, text: string): PlayLog => ({ ...l, no: { ...l.no, [text]: (l.no[text] ?? 0) + 1 } });

/** Measures time somebody is there. Give it the time; it does not look at a clock itself. */
export function timer(idle: number, out: (secs: number) => void) {
  let from = 0,
    last = -Infinity,
    shown = true;
  const flush = (now: number) => {
    const to = shown ? Math.min(now, last + idle) : from,
      ms = to - from;
    from = now;
    if (ms > 0) out(ms / 1000);
  };
  return {
    flush,
    /** Somebody touched something. Time since they wandered off is not theirs. */
    touch(now: number) {
      if (now > last + idle) flush(now);
      last = now;
    },
    show(yes: boolean, now: number) {
      flush(now);
      shown = yes;
    },
  };
}
/** Take out anything the tester typed that could name them. */
export function scrub(text: string, g: GameState | null): string {
  if (!g) return text;
  const own = [g.driver, g.team, g.name, g.home.split('|')[0], ...g.cars.map((c) => c.nick), ...(g.gone ?? []).map((c) => c.nick)];
  return own
    .filter((x): x is string => !!x && x.trim().length > 1)
    .sort((a, b) => b.length - a.length)
    .reduce((t, x) => t.split(x).join('…'), text);
}

const noon = (k: string) => Date.parse(`${k}T12:00:00Z`);
/** Things done in a sitting before it counts as playing, not looking. */
export const ENOUGH = 3;
export const sittings = (l: PlayLog) => l.visits.filter((v) => v.acts >= ENOUGH);
/** Whether they came back and played, and how soon. */
export function back(l: PlayLog): string {
  const vs = sittings(l);
  if (vs.length < 2) return 'Not yet';
  const gap = Math.round((noon(vs[1].day) - noon(vs[0].day)) / 86400000);
  return `${gap === 0 ? 'Later the same day' : gap === 1 ? 'The next day' : `After ${gap} days`}. Played ${vs.length} times in all`;
}
export const spell = (s: number) =>
  s < 60 ? 'under a minute' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
const top = (x: Record<string, number>, n: number) =>
  Object.entries(x)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

/** The summary a tester passes on. Names they typed into the game are taken out. What they write in a note is theirs. */
export function summary(l: PlayLog, version: string): string {
  const runs = Object.values(l.runs),
    fresh = runs.filter((r) => !r.old).length,
    far = [...runs].sort((a, b) => b.reports - a.reports || b.finishes - a.finishes || b.seasons - a.seasons)[0];
  const out = [
    `Privateer ${version} playtest`,
    '',
    `Time played: ${spell(l.secs)}`,
    `Came back and played: ${back(l)}`,
    `Careers started: ${fresh}${runs.length > fresh ? `, and ${runs.length - fresh} opened that had been started before` : ''}`,
    '',
  ];
  out.push('Time played before each step');
  for (const [k, label] of MARKS) {
    const m = l.marks[k];
    out.push(`  ${label}: ${m === undefined ? 'not yet' : m < 0 ? 'had one from the start' : spell(m)}`);
  }
  if (far)
    out.push(
      '',
      `Furthest career: ${far.reports} rallies, ${far.finishes} finished, ${far.reports - far.finishes} not finished, ${far.seasons} full seasons${far.old ? ', some of it before this recording' : ''}`,
    );
  out.push(`Opened the list of rally words: ${l.words}`, '', `Got stuck: ${l.notes.length}`);
  for (const n of l.notes) out.push(`  ${spell(n.at)}, ${n.screen}, ${n.day}. ${ASKS[n.ask]}${n.text ? ` "${n.text}"` : ''}`);
  const no = top(l.no, 12);
  out.push('', `Times the game said no: ${Object.values(l.no).reduce((a, b) => a + b, 0)}`);
  for (const [t, n] of no) out.push(`  ${n} × ${t}`);
  out.push('', 'Where the time went');
  for (const [s, n] of top(l.screens, 14)) out.push(`  ${s}: ${spell(n)}`);
  return out.join('\n');
}
