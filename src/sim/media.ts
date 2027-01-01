import { isOpen } from './unfold';
import { FIRST, LAST } from '../data/names';
import { pack, type MediaKind } from '../data/media';
import { mail, post, refuse } from './core';
import { chance, clamp, int, pick, range } from './rng';
import { eventOf } from './plan';
import type { Entry, EventReport, GameState } from './types';

const who = (g: GameState) => `${pick(g, FIRST)} ${pick(g, LAST)}`;
/** Bigger events bring more cameras. Called once, when an entry is paid. */
export function pitchMedia(g: GameState, e: Entry) {
  if (!isOpen(g, 'media')) return;
  const ev = eventOf(g, e),
    big = e.level === 'national' ? 0.3 : ev.field >= 50 ? 0.15 : 0,
    kinds: MediaKind[] = [];
  for (const [k, p] of [
    ['amateur', 0.9],
    ['pro', 0.6 + big],
    ['posts', 0.3 + big + g.rep / 250],
    ['film', 0.15 + big + g.rep / 250],
  ] as const)
    if (chance(g, p)) kinds.push(k);
  if (!kinds.length) return;
  e.media = {
    offers: kinds.map((k) => {
      const m = pack(k);
      return { kind: k, who: who(g), price: int(g, ...m.price), pitch: pick(g, m.pitch) };
    }),
    book: null,
  };
  const o = e.media.offers;
  for (const x of o) x.pitch = x.pitch.replace('$ ', `$${x.price} `);
  mail(
    g,
    o[0].who,
    `Photos at ${ev.name}?`,
    `${o[0].pitch}${o.length > 1 ? ` ${o.length - 1} other${o.length > 2 ? 's' : ''} wrote too.` : ''} See the trip on your calendar.`,
  );
}
export function bookMedia(e: Entry, kind: MediaKind | null) {
  if (e.status !== 'entered' || !e.media) refuse('Nobody is offering for this one.');
  if (kind && !e.media!.offers.some((o) => o.kind === kind)) refuse('They are not offering that.');
  e.media!.book = kind;
}
export const booked = (e: Entry) => e.media?.offers.find((o) => o.kind === e.media!.book) ?? null;
export const payMedia = (g: GameState, e: Entry) => {
  const b = booked(e);
  if (b) post(g, 'Media', -b.price, `${pack(b.kind).name}, ${b.who}`, { entry: e.id });
};
/** How many people see it. A small team's photos are mostly for the small team. */
export const audience = (rep: number) => 0.15 + (rep / 100) ** 1.3 * 1.6;
/** Queue the delivery once the rally is over. */
export function shootRally(g: GameState, e: Entry, result: EventReport['result'], pos: number, of: number, stages: number) {
  const b = booked(e);
  if (!b) return;
  (g.footage ??= []).push({
    due: g.day + int(g, b.kind === 'amateur' ? 2 : 5, b.kind === 'film' ? 24 : 12),
    kind: b.kind,
    who: b.who,
    event: eventOf(g, e).name,
    result,
    podium: result === 'finished' && pos <= 3 && of >= 4,
    national: e.level === 'national',
    stages,
  });
}
type Shoot = NonNullable<GameState['footage']>[number];
function deliver(g: GameState, f: Shoot) {
  const m = pack(f.kind),
    dud = f.kind === 'amateur' && chance(g, 0.28);
  if (f.stages === 0) {
    mail(g, f.who, `Your ${f.event} media`, 'You never took the start, so this is eleven nice pictures of your car in scrutineering.');
    g.fatigue = clamp(g.fatigue - 1);
    return;
  }
  const story = f.podium ? 1.5 : f.result === 'crashed' ? 1.3 : f.result === 'finished' ? 1 : 0.7;
  const reach = m.reach * story * (f.national ? 1.4 : 1) * (dud ? 0.2 : range(g, 0.8, 1.2));
  const rep = reach * audience(g.rep) * (1 - g.rep / 130);
  g.rep = clamp(g.rep + rep);
  g.fatigue = clamp(g.fatigue - (dud ? 1 : m.joy));
  const deals = g.sponsors.filter((s) => s.deal),
    happy: string[] = [];
  for (const s of deals) {
    const d = s.deal!,
      w = s.wants === 'exposure' ? 1.5 : 1;
    d.media = (d.media ?? 0) + reach * w;
    if (reach >= 1.2) happy.push(s.name);
  }
  for (const s of g.sponsors) if (!s.deal && s.wants === 'exposure') s.warmth = clamp(s.warmth + reach * 6 * audience(g.rep));
  const first = dud
    ? pick(g, ['Forty photos. Your car is in three of them, and sharp in one.', "Lovely light, perfect focus, and somebody else's Subaru."])
    : f.result === 'crashed'
      ? 'They got the crash. Frame by frame.'
      : f.podium
        ? 'They got the podium, and the jump before it.'
        : pick(g, [
            'There is one where all four wheels are off the ground. It is your background now.',
            'You look fast. Photos are generous like that.',
            'Your co-driver is laughing in every one of them.',
          ]);
  const second = happy.length
    ? ` ${happy.join(' and ')} shared it, and said so.`
    : deals.length
      ? ' Your sponsors were polite about it.'
      : g.rep < 25
        ? ' Your mother and eleven friends liked it.'
        : ' People you have never met are sharing it.';
  mail(g, f.who, `Your ${f.event} media is ready`, first + second, dud ? 'info' : 'good');
}
export function mediaDay(g: GameState) {
  const due = g.footage?.filter((f) => f.due <= g.day);
  if (!due?.length) return;
  g.footage = g.footage!.filter((f) => f.due > g.day);
  for (const f of due) deliver(g, f);
}
/** Enough coverage makes up for one missed start or display when a deal comes up. */
export const MEDIA_COVERS = 3;
