import { brand, type Brand, type BrandId } from '../data/tires';
import { canPay, dealFactor, mail, post, refuse, uid } from './core';
import { yearOf, ymd } from './dates';
import { eventOf } from './plan';
import { addTires } from './vehicles';
import { chance, hash, int, pick, range } from './rng';
import type { Entry, EventReport, GameState, Tire } from './types';

const S = (n: number) => (n === 1 ? '' : 's');
/** Gravel tires from before brands existed count as Crossroads. */
export const brandOf = (t: Pick<Tire, 'brand'>): Brand => brand(t.brand ?? 'lake');
const LABEL = (t: Tire) => (t.kind === 'winter' ? (t.brand === 'kitano' ? 'Kitano W34' : 'Winter') : brandOf(t).name);
export const tireLabel = LABEL;
/** The brand you last bought new. */
export const usual = (g: GameState): BrandId =>
  [...g.tires].reverse().find((t) => t.kind === 'gravel' && t.origin === 'new')?.brand ?? 'lake';
export const inProgram = (g: GameState) => !!g.wheel && g.wheel.closed !== yearOf(g.day);
export const brandPrice = (g: GameState, id: BrandId) =>
  Math.round(brand(id).price * dealFactor(g, 'tires') * (id === 'wheel' && inProgram(g) ? 0.8 : 1));
/** What a tire dealer at the rally has on the truck. Wheel Road does not do trackside. */
export const atRally = (g: GameState): BrandId => {
  const u = usual(g);
  return u === 'corsa' || u === 'auvergne' ? u : 'lake';
};
const mean = (ts: Tire[], f: (t: Tire) => number) => ts.reduce((s, t) => s + f(t), 0) / Math.max(1, ts.length);
export const brandPace = (ts: Tire[], snow: boolean) =>
  mean(ts, (t) => (snow ? (t.kind === 'winter' && t.brand !== 'kitano' ? 1 : 0) : t.kind === 'winter' ? 0.5 : brandOf(t).pace));
export const brandPunct = (ts: Tire[]) => mean(ts, (t) => (t.kind === 'winter' ? 1 : brandOf(t).punct));
export const brandWear = (t: Tire) => (t.kind === 'winter' ? (t.brand === 'kitano' ? 0.9 : 1) : brandOf(t).wear);

/* ---------- Contingency ---------- */
export const nationalWeekend = (g: GameState, e: Pick<Entry, 'event' | 'season'>) => {
  const ev = eventOf(g, e);
  return ev.series === 'ARA' && !!ev.national;
};
/** Your four tires' brand, if they match and each still has an invoice that counts. */
export function matched(g: GameState, ids: string[]): { id: BrandId; ok: boolean } | null {
  const ts = ids.map((id) => g.tires.find((t) => t.id === id)).filter((t): t is Tire => !!t && t.kind === 'gravel');
  const b = ts[0] && brandOf(ts[0]).id;
  if (ts.length < 4 || ts.some((t) => brandOf(t).id !== b)) return null;
  return { id: b, ok: ts.every((t) => t.promo && g.day - t.bought <= 180) };
}
type Row = { name: string; id?: string; you: boolean; time: number | null };
/** Works out what your tire maker owes you after a finish. */
export function contingency(g: GameState, e: Entry, result: EventReport['result'], cls: Row[], all: Row[]): string | null {
  const m = matched(g, g.rally!.mounted);
  if (result !== 'finished' || !m || m.id === 'mt') return null;
  const b = brand(m.id),
    pos = cls.findIndex((x) => x.you) + 1,
    nat = nationalWeekend(g, e),
    year = yearOf(e.start),
    no = (why: string) => `${b.name} contingency: no award, ${why}.`;
  const award = (n: number, why: string) => {
    addTires(g, n, 'gravel', 'award', 100, 0, false, m.id);
    for (const id of g.rally!.mounted.slice(0, n)) g.tires.find((t) => t.id === id)!.promo = false;
    return `${b.name} contingency: ${n} free tire${S(n)} for ${why}.`;
  };
  if (m.id === 'wheel') {
    if (!inProgram(g) || pos > 3 || cls.length < 4) return null;
    const ahead = pos > 1 ? cls[pos - 2].name : '';
    g.decisions.push({
      id: uid(g, 'd'),
      day: g.day,
      title: 'Wheel Road owes you tires',
      body: `P${pos} in class is worth ${5 - pos} free tires. They want a podium photo, a photo of the decals, the results, a social post praising the tires, and a five-star review.`,
      choices: [
        {
          label: 'Write the review and post it all',
          note: 'An evening, and a little dignity',
          fx: [
            { t: 'fatigue', d: 3 },
            { t: 'claim', pos, ahead },
          ],
        },
        { label: 'Skip it', note: 'They are $99 tires', fx: [] },
      ],
    });
    return `Wheel Road contingency: ${5 - pos} tires for P${pos}, once you file the claim.`;
  }
  if (!nat) return null;
  if (m.id === 'corsa') {
    if (e.level !== 'national') return null;
    const rank =
      all
        .slice(
          0,
          all.findIndex((x) => x.you),
        )
        .filter((x) => x.time !== null && hash(`${x.name}|${year}|tires`) >>> 0 < 0.45 * 2 ** 32).length + 1;
    if (rank > 5) return null;
    return m.ok
      ? award([4, 3, 2, 1, 1][rank - 1], rank === 1 ? 'the first Corsaro car home' : `number ${rank} of the cars on Corsaros`)
      : no('those tires have no invoice left to claim on');
  }
  if (pos > 3 || (m.id === 'auvergne' && e.level !== 'national')) return null;
  if (m.id === 'lake' && g.promoYear !== year) return no('you never registered');
  if (cls.length < 5) return no('fewer than five starters in class');
  if (!m.ok) return no('they want four full-price invoices from the last 180 days');
  return award(4 - pos, `P${pos} in class`);
}

/* ---------- Wheel Road ---------- */
export function joinWheel(g: GameState) {
  if (g.wheel?.closed === yearOf(g.day)) refuse('The program is closed while they restructure. Try next year.');
  if (g.wheel && !g.wheel.closed) refuse('You are already in the program.');
  g.wheel = { claims: g.wheel?.claims ?? [] };
  mail(
    g,
    'Wheel Road',
    'Welcome to the family, [DRIVER NAME]',
    'You are approved for 20% off. Your application was reviewed in four seconds.',
  );
}
export function fileClaim(g: GameState, pos: number, ahead: string) {
  (g.wheel ??= { claims: [] }).claims.push({ due: g.day + int(g, 9, 30), pos, ahead });
}
function settleClaim(g: GameState, c: { pos: number; ahead: string }) {
  const n = 5 - c.pos,
    from = 'Wheel Road';
  if (c.pos === 1 && chance(g, 0.6)) {
    g.wheel!.closed = yearOf(g.day);
    g.wheel!.claims = [];
    mail(
      g,
      from,
      'An exciting update to our program',
      'Congratulations on the class win! We have decided to step back from rally contingency, effective the day before your event. Your review is still up. Thank you for the review.',
      'bad',
    );
  } else if (c.ahead && chance(g, 0.45)) {
    mail(
      g,
      from,
      'Your tires have been delivered',
      `We sent ${n} tires to ${c.ahead}, who finished one place ahead of you. Our records show this as correct. ${c.ahead} says thanks.`,
      'bad',
    );
  } else if (chance(g, 0.4)) {
    addTires(g, 1, 'gravel', 'award', 100, 0, false, 'wheel');
    mail(
      g,
      from,
      `Order complete: ${n} tires`,
      `One tire came. Tracking says the other ${n - 1} ${n === 2 ? 'is' : 'are'} also the one tire.`,
      'bad',
    );
  } else {
    addTires(g, n, 'gravel', 'award', 100, 0, false, 'wheel');
    mail(g, from, 'Your contingency tires', `All ${n} tires arrived, in the right size. You checked twice.`, 'good');
  }
}

/* ---------- The snow tire auctions ---------- */
const HANDLES = ['snowbelt_subie', 'icenotes_ray', 'studs4sale', 'yooper_garage', 'frozenlake88', 'last3seconds'];
const DESC = [
  'Used one winter. Stored in a basement, next to the furnace.',
  "From my late co-driver's collection. He is fine, he moved to Arizona.",
  'Some nicks. Do not ask about the fourth one.',
  'I know what I have.',
];
export const snowAhead = (g: GameState) =>
  g.entries.some((e) => (e.status === 'planned' || e.status === 'entered') && eventOf(g, e).surface.snow > 0.5 && e.start - g.day < 60);
/** What the page shows today. The real money turns up in the last few seconds. */
export function askingNow(g: GameState) {
  const a = g.auction!,
    f = Math.max(0, Math.min(1, (g.day - a.start) / (a.end - a.start)));
  return Math.round((a.top * (0.16 + 0.46 * f)) / 5) * 5;
}
export function bidOn(g: GameState, max: number) {
  const a = g.auction ?? refuse('That auction is over.');
  if (!Number.isFinite(max) || max <= askingNow(g)) refuse('Bid more than the current price.');
  if (max < a.max) refuse('You cannot lower a bid.');
  if (!canPay(g, max)) refuse('You could not pay that if you won.');
  a.max = Math.round(max);
}
function closeAuction(g: GameState) {
  const a = g.auction!;
  delete g.auction;
  if (!a.max) return;
  const price = Math.round(a.top + 10);
  if (a.max < price) {
    mail(
      g,
      'Rally classifieds',
      'You have been outbid',
      `${pick(g, HANDLES)} took the Kitanos for $${(a.max + 10 < a.top ? Math.round(a.top) : a.max + 10).toLocaleString()} with ${int(g, 2, 4)} seconds left. You led for most of the week.`,
      'bad',
    );
    return;
  }
  if (!canPay(g, price)) {
    mail(g, 'Rally classifieds', 'Payment declined', 'You won the Kitanos and your card did not. They go to the next bidder.', 'bad');
    return;
  }
  post(g, 'Tires', -price, 'Four used Kitano W34 snow tires');
  for (let i = 0; i < 4; i++)
    addTires(g, 1, 'winter', 'used', Math.max(12, a.tread - range(g, 0, 14)), Math.round(price / 4), false, 'kitano');
  mail(
    g,
    'Rally classifieds',
    'You won the Kitanos',
    `$${price.toLocaleString()} for four used snow tires. Nobody sniped you. The seller asked what rally you are doing and wished you luck.`,
    'good',
  );
}
/** Runs once a day. */
export function tireDay(g: GameState) {
  for (const c of g.wheel?.claims.filter((x) => x.due <= g.day) ?? []) {
    if (!g.wheel!.claims.includes(c)) continue;
    g.wheel!.claims = g.wheel!.claims.filter((x) => x !== c);
    settleClaim(g, c);
  }
  if (g.auction) {
    if (g.day >= g.auction.end) closeAuction(g);
    return;
  }
  const m = ymd(g.day).m,
    snow = snowAhead(g);
  if (![0, 1, 10, 11].includes(m) || !chance(g, snow ? 0.09 : 0.025)) return;
  g.auction = { start: g.day, end: g.day + int(g, 5, 8), tread: int(g, 42, 88), top: range(g, 950, 2500), max: 0, text: pick(g, DESC) };
  if (snow)
    mail(
      g,
      'Rally classifieds',
      'Saved search: Kitano W34',
      'Four used ones just came up for auction. See Tires and spares in the garage.',
      'good',
    );
}
