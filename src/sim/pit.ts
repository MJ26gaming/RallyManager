import { refuse } from './core';
import { clamp, hash } from './rng';
import type { GameState, Racer, Rival } from './types';

/** The team in the next service space. Help them and they remember. */
export const LEND = 8,
  OWED = 12;
export function neighbor(g: GameState, field: Racer[], event: string): string | undefined {
  const by = new Map(g.rivals.map((r) => [r.id, r]));
  return field
    .map((x) => {
      const r = by.get(x.id);
      return {
        id: x.id,
        w:
          !r || r.national
            ? -1
            : (hash(`${g.seed}|pit|${event}|${g.day}|${x.id}`) >>> 0) / 2 ** 32 + Math.min(0.5, r.met * 0.08) + (r.pal ?? 0) / 90,
      };
    })
    .filter((x) => x.w >= 0)
    .sort((a, b) => b.w - a.w)[0]?.id;
}
export const nextDoor = (g: GameState): { rival: Rival; racer: Racer } | null => {
  const id = g.rally?.pit,
    rival = g.rivals.find((r) => r.id === id),
    racer = g.rally?.field.find((r) => r.id === id);
  return rival && racer ? { rival, racer } : null;
};
/** Whether they have a job on that they could use another pair of hands for. Decided when they roll in. */
export function theyNeed(g: GameState): string | null {
  const r = g.rally!,
    n = nextDoor(g);
  if (!r.svc || !n || n.racer.out) return null;
  const h = hash(`${g.seed}|need|${r.entry}|${r.svc.idx}|${n.rival.id}`) >>> 0;
  return h % 100 < 45
    ? [
        'a strut that will not come out',
        'a radiator with a stick through it',
        'a gearbox mount hanging by one bolt',
        'a wheel bearing and only one jack',
        'brake pads and a seized caliper',
      ][(h >>> 8) % 5]
    : null;
}
export function lendHand(g: GameState) {
  const s = g.rally?.svc,
    n = nextDoor(g);
  if (!s || !n || !theyNeed(g)) return refuse('They have it under control.');
  if (s.lent) refuse('You already helped.');
  if (s.minutes <= LEND + 4) refuse('You do not have the time.');
  s.lent = true;
  s.minutes -= LEND;
  n.rival.pal = clamp((n.rival.pal ?? 0) + 16);
  g.rep = clamp(g.rep + 0.4);
  g.rally!.log.push({
    h: 'Service',
    t: `You gave ${n.rival.name} ${LEND} minutes and a 17 mil socket. The socket did not come back.`,
    tone: 'good',
  });
}
export const owesYou = (g: GameState) => {
  const n = nextDoor(g);
  return !!n && (n.rival.pal ?? 0) >= OWED;
};
export function callIn(g: GameState) {
  const s = g.rally?.svc,
    n = nextDoor(g);
  if (!s || !n || !owesYou(g)) return refuse('They do not owe you one.');
  if (s.mate) refuse('They are already under your car.');
  s.mate = true;
  n.rival.pal = clamp(n.rival.pal! - OWED);
  g.rally!.log.push({ h: 'Service', t: `${n.rival.name} walked over with their own jack before you finished asking.`, tone: 'good' });
}
