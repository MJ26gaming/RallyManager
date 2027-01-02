import { CAR_BY_ID } from '../data/cars';
import { type Angle, ASK, MENTION, OUTLET, type Voice, VOICE } from '../data/press';
import { boss, car, laid, mail, uid } from './core';
import { fans } from './posts';
import { chance, clamp, hash, pick, range } from './rng';
import type { EventReport, GameState, Sponsor } from './types';
import { isOpen } from './unfold';

/* Wet Gravel, which is also the rally school. They write up rallies, and now and then they want five minutes with you.
   What you say has an effect that week, and the same kind of answer often enough becomes what people know about you. */

export interface Press {
  said: { day: number; name: string; v: Voice; say: string; head: string; wrong?: boolean }[];
  /** When they last wanted something. */
  last?: number;
  /** A rally they have not followed up yet. */
  due?: { day: number; report: string };
}
const KEEP = 12,
  GAP = 45,
  FADE = 540;
const won = (r: EventReport) => r.result === 'finished' && r.pos === 1 && r.of >= 4,
  podium = (r: EventReport) => r.result === 'finished' && r.pos <= 3 && r.of >= 4;

/** What people would want to ask about, most interesting first. */
function angle(g: GameState, r: EventReport): Angle | null {
  const fin = g.reports.filter((x) => x.result === 'finished').length;
  if (g.heart && g.heart.day >= r.start - 4 && g.day - g.heart.day < 30) return 'heart';
  if (r.result === 'dns' || r.result === 'dq') return null;
  if (won(r)) return 'win';
  if (r.result === 'crashed') return 'crash';
  if (r.result === 'finished' && fin === 1) return 'first';
  if (podium(r)) return 'podium';
  if (oddCar(g, r)) return 'odd';
  return r.result === 'finished' ? 'usual' : 'broke';
}
const oddCar = (g: GameState, r: EventReport) => {
  const c = car(g, r.car);
  return !!c && !!CAR_BY_ID[c.model]?.odd;
};
/** They remember people who took the course. */
export const student = (g: GameState) => g.trainingLog.some((x) => x.text.startsWith(`${OUTLET} Rally School`));
/** How likely they are to want you, out of everybody in the service park. */
export function interest(g: GameState, r: EventReport): number {
  const a = angle(g, r);
  if (!a) return 0;
  const base = { heart: 1, win: 0.55, podium: 0.35, crash: 0.35, first: 0.3, odd: 0.3, usual: 0.1, why: 0.1, broke: 0.12 }[a];
  return clamp(base + (r.level === 'national' ? 0.2 : 0) + (student(g) ? 0.15 : 0) + g.rep / 400, 0, 1);
}
/** Called once, when a rally is over. */
export function noticedBy(g: GameState, r: EventReport) {
  if (!isOpen(g, 'media') && g.reports.length > 1) return;
  const h = { rng: hash(`${g.seed}|gravel|${r.id}`) },
    p = (g.press ??= { said: [] });
  const quiet = p.last !== undefined && g.day - p.last < GAP && angle(g, r) !== 'heart';
  if (!quiet && chance(h, interest(g, r))) p.due = { day: g.day + 2 + Math.floor(range(h, 0, 4)), report: r.id };
  else if (r.result !== 'dns' && chance(h, r.level === 'national' ? 0.45 : 0.15)) {
    const n = Math.round(range(h, 3, 12));
    g.fans = fans(g) + n;
    g.rep = clamp(g.rep + 0.3 * (1 - g.rep / 120));
    mail(g, OUTLET, `${r.name}: the report`, `${pick(h, MENTION)} ${n} people found your page from it.`);
  }
}
const fill = (s: string, r: EventReport, who: string) =>
  s
    .replaceAll('{event}', r.name)
    .replaceAll('{pos}', String(r.pos))
    .replaceAll('{of}', String(r.of))
    .replaceAll('{car}', r.carName.replace(/^\d{4} /, ''))
    .replaceAll('{who}', who);
/** The person in class you would be talking about. */
const target = (g: GameState, r: EventReport) => {
  const i = r.standings.findIndex((x) => x.you),
    near = r.standings[i > 0 ? i - 1 : i + 1];
  return near && !near.you ? near.name : undefined;
};
/** A few days later, the phone rings. */
export function pressDay(g: GameState) {
  const p = g.press;
  if (!p?.due || p.due.day > g.day || g.decisions.length) return;
  const r = g.reports.find((x) => x.id === p.due!.report);
  delete p.due;
  const a = r && angle(g, r);
  if (!r || !a) return;
  p.last = g.day;
  const h = { rng: hash(`${g.seed}|ask|${r.id}`) },
    who = target(g, r),
    set = ASK[a === 'usual' && (boss(g) || laid(g) || chance(h, 0.5)) ? 'why' : a];
  const q = fill(pick(h, set.q), r, who ?? 'everybody');
  g.decisions.push({
    id: uid(g, 'd'),
    day: g.day,
    title: `${OUTLET} wants five minutes`,
    body: `${student(g) ? 'They remember you from the school. ' : ''}"${q}"`,
    choices: [
      ...set.a
        .filter((x) => who || !x.say.includes('{who}'))
        .map((x) => ({
          label: `"${fill(x.say, r, who ?? '')}"`,
          note: `${VOICE[x.v].likes}. ${x.work && !boss(g) && !laid(g) ? (x.work < 0 ? 'Your manager reads it too' : 'They would like that at work') : VOICE[x.v].minds}`,
          fx: [
            {
              t: 'press' as const,
              v: x.v,
              say: fill(x.say, r, who ?? ''),
              head: fill(set.head[x.v], r, who ?? 'rivals'),
              report: r.id,
              work: x.work,
            },
          ],
        })),
      { label: 'You are busy', note: 'They will ask somebody else', fx: [] },
    ],
  });
}
export interface Spoken {
  t: 'press';
  v: Voice;
  say: string;
  head: string;
  report: string;
  work?: number;
}
/** They get one in eight wrong, and it is always the same way. */
const WRONG = 0.12;
const CROWD: Record<Voice, number> = { humble: 0.6, honest: 1.1, funny: 1.7, loud: 1.4 };
export function speak(g: GameState, f: Spoken) {
  const r = g.reports.find((x) => x.id === f.report);
  if (!r) return;
  const h = { rng: hash(`${g.seed}|said|${r.id}|${f.v}`) },
    wrong = f.v !== 'loud' && chance(h, WRONG),
    v: Voice = wrong ? 'loud' : f.v,
    reach = (r.level === 'national' ? 1.4 : 1) * (won(r) ? 1.4 : podium(r) ? 1.2 : 1) * range(h, 0.8, 1.2),
    who = target(g, r),
    had = fans(g),
    n = Math.max(3, Math.round(reach * CROWD[v] * (16 + had * 0.05 * Math.exp(-had / 6000)))),
    notes: string[] = [];
  g.fans = had + n;
  g.rep = clamp(g.rep + reach * 0.9 * (1 - g.rep / 120));
  for (const s of g.sponsors) {
    if (s.deal) s.deal.media = (s.deal.media ?? 0) + reach * 0.5;
    else s.warmth = clamp(s.warmth + reach * 90 * SWAY[v][s.wants]);
  }
  const there = g.people.filter((x) => r.crew.includes(x.id) || r.crew.includes(x.name) || x.name === r.codriver);
  if (v === 'humble') for (const x of there) x.rel = clamp(x.rel + 3);
  if (v === 'humble' && there.length) notes.push(`${there[0].name.split(' ')[0]} sent it to their whole family.`);
  const rv = who && g.rivals.find((x) => x.name === who);
  if (v === 'loud' && rv && (wrong || f.say.includes(rv.name))) {
    rv.grudge = (rv.grudge ?? 0) + 1;
    rv.pal = Math.max(0, (rv.pal ?? 0) - 8);
    notes.push(`${rv.name} has read it, and would like to see you at the next one.`);
  }
  if (f.work && !boss(g) && !laid(g)) {
    g.standing = clamp(g.standing + f.work);
    notes.push(
      f.work < 0
        ? 'Somebody printed it and left it by the coffee machine at work.'
        : 'It is on the wall at work, next to the fire exit plan.',
    );
  }
  const head = wrong ? `"I am faster than this": ${r.name}'s angriest finisher` : f.head;
  const p = (g.press ??= { said: [] });
  p.said = [...p.said, { day: g.day, name: r.name, v, say: f.say, head, ...(wrong ? { wrong: true } : {}) }].slice(-KEEP);
  mail(
    g,
    OUTLET,
    wrong ? 'The interview is up, sort of' : 'The interview is up',
    `The headline is: ${head}. ${wrong ? `You said "${f.say}" You did not say that. ` : ''}${notes.length ? `${notes.join(' ')} ` : ''}${n} people followed you because of it.`,
    wrong ? 'bad' : 'good',
  );
}

/** What each way of talking does for each kind of business, as a share of a yes. */
const SWAY: Record<Voice, Record<Sponsor['wants'], number>> = {
  humble: { results: 0, community: 0.05, exposure: -0.01 },
  honest: { results: 0, community: 0.05, exposure: 0.01 },
  funny: { results: -0.02, community: 0.01, exposure: 0.06 },
  loud: { results: 0.05, community: -0.04, exposure: 0.04 },
};
const CREW: Record<Voice, number> = { humble: 0.08, honest: 0.03, funny: 0.02, loud: -0.08 };
/** What you are known for, and how firmly: 0 is not at all and 1 is everybody. Old interviews fade. */
export function image(g: GameState): { v: Voice; s: number } | null {
  const sum: Record<Voice, number> = { humble: 0, honest: 0, funny: 0, loud: 0 };
  for (const x of g.press?.said ?? []) sum[x.v] += Math.max(0, 1 - (g.day - x.day) / FADE);
  const [a, b] = (Object.entries(sum) as [Voice, number][]).sort((x, y) => y[1] - x[1]),
    s = clamp((a[1] - b[1] * 0.5) / 2.5, 0, 1);
  return s >= 0.15 ? { v: a[0], s } : null;
}
export const crewPull = (g: GameState) => {
  const i = image(g);
  return i ? CREW[i.v] * i.s : 0;
};
export const sponsorPull = (g: GameState, s: Sponsor) => {
  const i = image(g);
  return i ? SWAY[i.v][s.wants] * i.s : 0;
};
