import { atHome, mail, refuse, uid } from './core';
import { yearOf } from './dates';
import { chance, clamp, pick, range } from './rng';
import type { EventReport, GameState } from './types';

/* Telling people about it. Free, apart from the evening. */
export type Topic = 'weekend' | 'garage' | 'bill';
export const POST_HOURS = 3,
  WANT_POSTS = 4;
export const TOPIC: Record<Topic, { name: string; note: string }> = {
  weekend: { name: 'The last rally', note: 'People like a podium, and love a crash' },
  garage: { name: 'What is broken this week', note: 'A small crowd, who will argue about the repair' },
  bill: { name: 'What a year of this costs', note: 'Once a year. Everybody reads it, including people at work' },
};
export const fans = (g: GameState) => Math.round(g.fans ?? 40);
const fresh = (g: GameState): EventReport | undefined => {
  const r = g.reports[g.reports.length - 1];
  return r && g.day - r.start <= 30 && g.told !== r.id && r.result !== 'dns' ? r : undefined;
};
/** Why a topic is not available, or undefined when it is. */
export function topicBlock(g: GameState, t: Topic): string | undefined {
  if (g.rally) return 'You are at the rally';
  if (g.tasks.some((x) => x.kind === 'content')) return 'You are already writing one';
  if (t === 'weekend' && !fresh(g)) return g.reports.length ? 'Nothing new to tell since the last one' : 'Run a rally first';
  if (t === 'garage' && !g.cars.length) return 'You need a car to complain about';
  if (t === 'bill' && g.billed === yearOf(g.day)) return 'You did that one this year';
  if (t === 'bill' && !g.reports.some((r) => r.season >= yearOf(g.day) - 1)) return 'Run a rally first';
  return undefined;
}
/** Posting every week wears people out. Full attention comes back after three weeks. */
export const attention = (g: GameState) => (g.posted === undefined ? 1 : clamp((g.day - g.posted) / 21, 0.2, 1));
export function startPost(g: GameState, t: Topic) {
  atHome(g);
  const no = topicBlock(g, t);
  if (no) refuse(`${no}.`);
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'content',
    title: `Write a post: ${TOPIC[t].name.toLowerCase()}`,
    hours: POST_HOURS,
    done: 0,
    ready: g.day,
    ref: t,
  });
}
export function finishPost(g: GameState, t: Topic) {
  const r = t === 'weekend' ? fresh(g) : undefined,
    y = yearOf(g.day),
    podium = !!r && r.result === 'finished' && r.pos <= 3 && r.of >= 4;
  const pull =
    (t === 'weekend' ? (podium ? 1.5 : r?.result === 'crashed' ? 1.7 : r?.result === 'finished' ? 1 : 0.8) : t === 'bill' ? 2.2 : 0.6) *
    attention(g) *
    range(g, 0.7, 1.3);
  const had = fans(g),
    won = Math.round(pull * (9 + had * 0.07 * Math.exp(-had / 6000)));
  g.fans = had + won;
  g.posted = g.day;
  if (r) g.told = r.id;
  if (t === 'bill') g.billed = y;
  g.rep = clamp(g.rep + pull * 0.25 * (1 - g.rep / 110));
  for (const s of g.sponsors) {
    if (s.deal) {
      s.deal.posts = (s.deal.posts ?? 0) + 1;
      s.deal.media = (s.deal.media ?? 0) + pull * 0.25;
    } else if (s.wants === 'exposure') s.warmth = clamp(s.warmth + pull * 1.5);
  }
  const line =
    t === 'bill'
      ? pick(g, [
          'You added it all up in public. Somebody asked whether you had considered a boat.',
          'Eleven people wrote that it is cheaper than therapy. One of them was a therapist.',
        ])
      : t === 'garage'
        ? pick(g, [
            'A stranger two states away knew the part number from the photo.',
            'Nine people told you what is wrong with it. They named nine different things.',
          ])
        : r?.result === 'crashed'
          ? 'The video has been watched more times than the stage has been driven.'
          : podium
            ? 'People you went to school with now know what a class podium is.'
            : pick(g, [
                'The part where your co-driver sighs got the most replies.',
                'Three people said they want to try it. One of them might.',
              ]);
  let boss = '';
  if (t === 'bill' && !g.laid && !g.clients && chance(g, 0.3)) {
    g.standing = clamp(g.standing - 3);
    boss = ' Your manager read it too, and now knows where your days off go.';
  }
  mail(
    g,
    'Your page',
    `${won} new follower${won === 1 ? '' : 's'}`,
    `${line}${boss} ${g.fans.toLocaleString('en-US')} people follow you now.`,
    'good',
  );
}
/** What a following is worth to a business that wants to be seen. */
export const pullOf = (g: GameState) => Math.min(0.12, Math.log10(Math.max(1, fans(g) / 40)) * 0.06);
