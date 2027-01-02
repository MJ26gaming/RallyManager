import { cityOf } from '../data/geo';
import { boss, car as getCar, country, laid, mail, post, uid } from './core';
import { fmtDay, isWorkday, yearOf, ymd } from './dates';
import { free } from './pact';
import { firstName, makePerson } from './people';
import { eventOf, live } from './plan';
import { makeRival } from './rivals';
import { clamp, hash, int, pick } from './rng';
import { tow, wearRig } from './towing';
import type { Choice, Entry, Fx, GameState, Person } from './types';
import { model } from './vehicles';
import { nDays } from './words';

/* Decisions that touch more than one part of the game, and the things they lead to weeks later. */

/** Something that comes back to you on a given day. */
export type Later =
  | { k: 'cover'; day: number }
  | { k: 'guest'; day: number; id: string; entry: string }
  | { k: 'loan'; day: number; who: string }
  | { k: 'diff'; day: number; id: string }
  | { k: 'kid'; day: number; id: string };
export type LinkedFx =
  | { t: 'later'; l: Later }
  | { t: 'seat'; entry: string; id: string; p?: Person }
  | { t: 'join'; p: Person }
  | { t: 'pal'; id: string; d: number }
  | { t: 'approve'; entry: string }
  | { t: 'rigwear'; d: number }
  | { t: 'window'; car: string; until: number; sponsor: string }
  | { t: 'rookie'; id: string; pal: number }
  | { t: 'duty'; day: number };

const decide = (g: GameState, title: string, body: string, choices: Choice[]) =>
  g.decisions.push({ id: uid(g, 'd'), day: g.day, title, body, choices });
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
/** Each of these is a story, so the same one waits a good while before it can happen again. */
const ready = (g: GameState, k: string, gap = 400) => g.stories?.[k] === undefined || g.day - g.stories[k] >= gap;
const tell = (g: GameState, k: string) => {
  (g.stories ??= {})[k] = g.day;
};
const soon = (g: GameState, from: number, to: number) =>
  g.entries.find((e) => e.status === 'entered' && e.depart - g.day >= from && e.depart - g.day <= to);
/** A Saturday some weeks away. */
const saturday = (day: number) => {
  let d = day;
  while (ymd(d).w !== 6) d++;
  return d;
};
/** The trip you would be on that day, if any. */
export const tripOn = (g: GameState, day: number) => g.entries.find((e) => live(e) && day >= e.depart && day <= e.back);
export const covers = (g: GameState) => (g.later ?? []).filter((l) => l.k === 'cover').map((l) => l.day);

interface Linked {
  k: string;
  gap?: number;
  w: (g: GameState) => number;
  run: (g: GameState) => void;
}
const other = (g: GameState, e: Entry) =>
  g.people.filter((p) => p.role === 'codriver' && p.id !== e.codriver && p.rel >= 25 && free(g, p, e)).sort((a, b) => b.rel - a.rel)[0];
const rivalFor = (g: GameState) => {
  const c = getCar(g);
  if (!c) return undefined;
  const xs = g.rivals.filter((r) => r.cls === model(c).cls && !r.away && !r.national);
  return xs.filter((r) => r.met > 0).sort((a, b) => b.met - a.met)[0] ?? xs[0];
};
const friendTowing = (g: GameState) => g.people.filter((p) => p.rel >= 40 && p.pay !== 'dayrate').sort((a, b) => b.rel - a.rel)[0];
const wreck = (g: GameState) => {
  const r = g.reports[g.reports.length - 1],
    c = getCar(g);
  return r && c && r.car === c.id && r.result === 'crashed' && g.day - r.start < 40 && c.shopUntil <= g.day && !c.project?.length
    ? c
    : undefined;
};
const lostCar = (g: GameState) => (g.gone ?? []).find((x) => x.seen && !x.echo);

export const LINKED: Linked[] = [
  {
    k: 'seat',
    w: (g) => {
      const e = soon(g, 5, 24);
      return e?.codriver ? 1.1 : 0;
    },
    run: (g) => {
      const e = soon(g, 5, 24)!,
        ev = eventOf(g, e),
        p = g.people.find((x) => x.id === e.codriver)!,
        alt = other(g, e),
        left = e.depart - g.day;
      const why = pick(g, [
        'broke a wrist closing a tailgate',
        'has to work that weekend, and asked twice',
        'has a kid with a fever and a partner who travels',
        'threw their back out lifting a gearbox, not even yours',
      ]);
      const guest = {
        ...makePerson(g, 'codriver', 30, 'expenses'),
        skill: int(g, 68, 84),
        rate: 750,
        share: 0,
        note: 'Brings their own intercom and a folding chair. Has read notes in cars you have only seen in photos.',
      };
      e.codriver = null;
      e.invites[p.id] = { state: 'no', day: g.day, why: 'Cannot make it after all' };
      const hurt = /wrist|back/.test(why),
        also: string[] = [];
      if (hurt) {
        p.blackout = Math.max(p.blackout, g.day + 45);
        for (const x of g.entries)
          if (x !== e && ['planned', 'entered'].includes(x.status) && x.codriver === p.id && x.depart < p.blackout) {
            x.codriver = null;
            x.invites[p.id] = { state: 'no', day: g.day, why: 'Still healing' };
            also.push(eventOf(g, x).name);
          }
      }
      decide(
        g,
        `${p.name} is out of ${ev.name}`,
        `${firstName(p)} ${why}.${also.length ? ` That rules out ${also.join(' and ')} too.` : ''} You leave in ${nDays(left)}. Somebody in a group chat knows a ${guest.name}, who has done this for years and will do it for ${dollars(guest.rate)}. You have never met.`,
        [
          {
            label: `Take the stranger, ${dollars(guest.rate)}`,
            note: 'Very good notes. Paid with the rest of the crew costs',
            fx: [
              { t: 'seat', entry: e.id, id: guest.id, p: guest },
              { t: 'later', l: { k: 'guest', day: e.back + 4, id: guest.id, entry: e.id } },
            ],
          },
          ...(alt
            ? [
                {
                  label: `Ask ${alt.name}`,
                  note: `${alt.skill < 45 ? 'Still gets lost in the notes sometimes' : 'Knows what they are doing'}. They would be moving something to be there`,
                  fx: [
                    { t: 'seat' as const, entry: e.id, id: alt.id },
                    { t: 'rel' as const, id: alt.id, d: -3 },
                  ],
                },
              ]
            : []),
          { label: 'Find somebody yourself', note: `${nDays(left)}, and nobody in the seat yet`, fx: [{ t: 'rel', id: p.id, d: 3 }] },
        ],
      );
    },
  },
  {
    k: 'box',
    w: (g) => {
      const c = getCar(g);
      return c &&
        !c.totalled &&
        !c.project?.length &&
        g.reports.length &&
        rivalFor(g) &&
        (c.comps.drivetrain.known < 66 || !g.spares.drivetrain)
        ? 1.2
        : 0;
    },
    run: (g) => {
      const c = getCar(g)!,
        r = rivalFor(g)!,
        price = Math.max(150, Math.round((model(c).parts.drivetrain * 0.28) / 50) * 50),
        work = isWorkday(g.day + 1, country(g)) && !boss(g) && !laid(g);
      decide(
        g,
        `${r.name} has a transmission`,
        `It fits the ${model(c).short}, it has two rallies on it, and it is ${dollars(price)} if you come over tonight and help them put their differential in. Otherwise it is ${dollars(price * 2)}, which is also fair.`,
        [
          {
            label: `Go and help, ${dollars(price)}`,
            note: work ? 'You finish at three in the morning, and you work tomorrow' : 'You finish at three in the morning',
            fx: [
              { t: 'cash', amt: -price, cat: 'Spares', memo: `Transmission from ${r.name}` },
              { t: 'spare', comp: 'drivetrain', n: 1 },
              { t: 'fatigue', d: 15 },
              { t: 'pal', id: r.id, d: 14 },
              ...(work ? [{ t: 'standing' as const, d: -2 }] : []),
              { t: 'later', l: { k: 'diff', day: g.day + int(g, 30, 70), id: r.id } },
            ],
          },
          {
            label: `Pay the full ${dollars(price * 2)} and go to bed`,
            fx: [
              { t: 'cash', amt: -price * 2, cat: 'Spares', memo: `Transmission from ${r.name}` },
              { t: 'spare', comp: 'drivetrain', n: 1 },
            ],
          },
          { label: 'Leave it', note: 'Yours is probably fine', fx: [] },
        ],
      );
    },
  },
  {
    k: 'loan',
    w: (g) =>
      g.rig &&
      g.reports.length &&
      (tow(g)?.cond ?? 0) > 45 &&
      friendTowing(g) &&
      !g.entries.some((e) => live(e) && e.depart - g.day < 13 && e.depart >= g.day)
        ? 0.9
        : 0,
    run: (g) => {
      const p = friendTowing(g)!;
      decide(
        g,
        `${p.name} needs a truck`,
        `Theirs is in pieces and there is a car to fetch on Saturday, five hundred miles round trip. They would like to borrow yours, and the trailer. They have never asked before.`,
        [
          {
            label: 'Hand over the keys',
            note: 'Five hundred miles on your truck. Things happen to borrowed trucks',
            fx: [
              { t: 'rigwear', d: 3 },
              { t: 'rel', id: p.id, d: 13 },
              { t: 'later', l: { k: 'loan', day: g.day + 8, who: p.id } },
            ],
          },
          {
            label: 'Drive it for them',
            note: 'There goes Saturday',
            fx: [
              { t: 'rigwear', d: 2 },
              { t: 'rel', id: p.id, d: 17 },
              { t: 'fatigue', d: 13 },
            ],
          },
          { label: 'Say you need it', note: 'They will say that is fine', fx: [{ t: 'rel', id: p.id, d: -7 }] },
        ],
      );
    },
  },
  {
    k: 'window',
    w: (g) => (wreck(g) && g.sponsors.some((s) => s.deal) ? 3 : 0),
    run: (g) => {
      const c = wreck(g)!,
        s = pick(
          g,
          g.sponsors.filter((x) => x.deal),
        ),
        until = g.day + 14,
        next = g.entries.find((e) => e.status === 'entered' && e.depart > g.day && e.depart - g.day < 50),
        amt = int(g, 5, 9) * 50;
      decide(
        g,
        `${s.name} wants the wreck`,
        `They saw the photos. They would like to park the ${model(c).short} out front for two weeks, exactly as it is, with a sign. Nobody has ever been this interested in your driving.`,
        [
          {
            label: `Tow it over, ${dollars(amt)}`,
            note: `You cannot touch the car until ${fmtDay(until)}${next ? `, and ${eventOf(g, next).name} is ${nDays(next.depart - g.day)} away` : ''}`,
            fx: [
              { t: 'cash', amt, cat: 'Sponsor', memo: `${s.name}, wreck on display` },
              { t: 'window', car: c.id, until, sponsor: s.id },
              { t: 'rep', d: 0.6 },
            ],
          },
          { label: 'You need to fix it', note: 'They understand, mostly', fx: [] },
        ],
      );
    },
  },
  {
    k: 'kid',
    gap: 99999,
    w: (g) => (g.reports.length >= 2 && g.cars.length && g.people.length < 27 ? 0.8 : 0),
    run: (g) => {
      const p = {
        ...makePerson(g, 'crew', 62, 'free'),
        skill: int(g, 16, 24),
        flex: 92,
        reliable: 90,
        share: 0,
        town: cityOf(g.home).name,
        job: 'Auto program student',
        note: 'Asks why about everything. Writes the answers down.',
      };
      decide(
        g,
        'Somebody keeps walking past the garage',
        `${p.name} is in the auto program at the community college, lives two streets over, and has slowed down in front of your open door four times this week. Today they asked what the cage is for.`,
        [
          {
            label: 'Hand them a broom and a 10 mm',
            note: `${firstName(p)} joins your crew list. Knows nothing, costs nothing, turns up`,
            fx: [
              { t: 'join', p },
              { t: 'fatigue', d: 3 },
              { t: 'later', l: { k: 'kid', day: g.day + int(g, 430, 640), id: p.id } },
            ],
          },
          { label: 'Explain the cage and get back to work', fx: [{ t: 'rep', d: 0.2 }] },
        ],
      );
    },
  },
  {
    k: 'parts',
    w: (g) => (lostCar(g) ? 2 : 0),
    run: (g) => {
      const x = lostCar(g)!,
        name = x.nick || `the ${x.name}`,
        c = g.cars.find((y) => y.model === x.model),
        price = c ? Math.max(200, Math.round((model(c).parts.engine * 0.3) / 50) * 50) : 0;
      x.echo = true;
      decide(
        g,
        `${x.to} rolled ${name}`,
        `They are fine. The car is not. They are parting it out, and they thought you should have first pick, since half of it is your work anyway.`,
        [
          ...(c
            ? [
                {
                  label: `Buy the engine back, ${dollars(price)}`,
                  note: `It goes on the shelf for the ${model(c).short}`,
                  fx: [
                    { t: 'cash' as const, amt: -price, cat: 'Spares' as const, memo: `Engine out of ${name}` },
                    { t: 'spare' as const, comp: 'engine' as const, n: 1 },
                  ],
                },
              ]
            : []),
          {
            label: 'Buy the steering wheel, $60',
            note: 'It does nothing. You know where your thumb goes',
            fx: [
              { t: 'cash', amt: -60, cat: 'Household', memo: `Steering wheel out of ${name}` },
              { t: 'fatigue', d: -6 },
            ],
          },
          { label: 'Tell them to sell it all', note: 'It is only a car', fx: [] },
        ],
      );
    },
  },
];
/** The ones that could happen today, with how likely each is. */
export const linkedNow = (g: GameState) => LINKED.map((x) => ({ x, w: ready(g, x.k, x.gap) ? x.w(g) : 0 })).filter((y) => y.w > 0);
export function runLinked(g: GameState, x: Linked) {
  tell(g, x.k);
  x.run(g);
}

/** A manager who said no may still have a use for you. Called when time off is turned down. */
export function offerDeal(g: GameState, e: Entry): boolean {
  if (
    e.status !== 'entered' ||
    e.depart - g.day < 4 ||
    g.standingWarn > g.day ||
    covers(g).length ||
    g.decisions.length ||
    (hash(`${g.seed}|deal|${e.id}|${g.day}`) >>> 0) % 100 >= 65
  )
    return false;
  let day = saturday(e.back + 12 + ((hash(`${g.seed}|sat|${e.id}`) >>> 0) % 24));
  // A rally that weekend is your problem. A school you have paid for is not something they would ask you to miss.
  for (let i = 0; i < 8 && g.training.some((t) => t.start - t.lead <= day && t.end >= day); i++) day += 7;
  const hit = tripOn(g, day),
    ev = eventOf(g, e);
  decide(
    g,
    'Your manager has an idea',
    `You cannot have the days for ${ev.name}. Unless you would cover the weekend of ${fmtDay(day)}, when nobody else will. Then nobody has to have said no.`,
    [
      {
        label: 'Deal',
        note: `${hit ? `${eventOf(g, hit).name} is that weekend` : 'Keep that Saturday clear'}. Your time off for ${ev.name} is approved`,
        fx: [
          { t: 'approve', entry: e.id },
          { t: 'later', l: { k: 'cover', day } },
        ],
      },
      { label: 'Leave it at no', note: 'You can still ask again, or go anyway', fx: [] },
    ],
  );
  return true;
}

const LINKED_FX = new Set(['later', 'seat', 'join', 'pal', 'approve', 'rigwear', 'window', 'rookie', 'duty']);
export const isLinked = (f: Fx): f is LinkedFx => LINKED_FX.has(f.t);
export function applyLinked(g: GameState, f: LinkedFx) {
  if (f.t === 'later') (g.later ??= []).push(f.l);
  if (f.t === 'join' && !g.people.some((p) => p.id === f.p.id)) g.people.push(f.p);
  if (f.t === 'seat') {
    const e = g.entries.find((x) => x.id === f.entry);
    if (f.p && !g.people.some((p) => p.id === f.id)) g.people.push(f.p);
    if (e && live(e)) {
      e.codriver = f.id;
      e.invites[f.id] = { state: 'yes', day: g.day };
    }
  }
  if (f.t === 'pal') {
    const r = g.rivals.find((x) => x.id === f.id);
    if (r) r.pal = clamp((r.pal ?? 0) + f.d);
  }
  if (f.t === 'approve') {
    const e = g.entries.find((x) => x.id === f.entry);
    if (e && live(e)) e.pto = 'approved';
  }
  if (f.t === 'rigwear') {
    wearRig(g, 0, f.d);
  }
  if (f.t === 'window') {
    const c = getCar(g, f.car),
      s = g.sponsors.find((x) => x.id === f.sponsor);
    if (c) {
      c.shopUntil = Math.max(c.shopUntil, f.until);
      c.shown = { at: s?.name ?? 'a sponsor', until: f.until };
      c.history.push({ day: g.day, text: `Two weeks on display outside ${s?.name ?? 'a shop'}, as it was.` });
    }
    if (s) {
      s.warmth = clamp(s.warmth + 12);
      if (s.deal) s.deal.shows++;
    }
  }
  if (f.t === 'duty') g.duty = f.day;
  if (f.t === 'rookie') {
    const p = g.people.find((x) => x.id === f.id);
    if (!p) return;
    const near = cityOf(g.home),
      r = makeRival(g, () => p.name, true);
    Object.assign(r, {
      car: 'Civic',
      cls: 'L2WD',
      skill: clamp(34 + p.skill * 0.3),
      national: false,
      pal: f.pal,
      home: `${near.name}, ${near.state}`,
      lat: near.lat,
      lon: near.lon,
    });
    // They may still own part of a car of yours. Crew or not, it is their name on it.
    for (const c of g.cars) if (c.coOwner?.person === p.id) c.coOwner.name = p.name;
    (r.tale ??= []).push({ y: yearOf(g.day), t: 'Learned to hold a wrench in your garage.' });
    g.rivals.push(r);
    g.people = g.people.filter((x) => x !== p);
    for (const e of g.entries) if (live(e)) e.crew = e.crew.filter((id) => id !== p.id);
    g.pacts = g.pacts?.filter((x) => x.id !== p.id);
  }
}

/** Whatever was going to come back, coming back. Nothing arrives while you are at a rally. */
export function laterDay(g: GameState) {
  for (const l of [...(g.later ?? [])]) {
    const trip = l.k === 'cover' ? tripOn(g, l.day) : undefined;
    // If you would be away, the time to choose is the night before you leave.
    if (l.k === 'cover' ? g.day < Math.min(l.day, trip?.status === 'entered' ? trip.depart : l.day) - 1 : g.day < l.day) continue;
    const done = () => {
      g.later = g.later!.filter((x) => x !== l);
    };
    if (l.k === 'cover') {
      done();
      if (boss(g) || laid(g)) continue;
      const e = trip,
        late = g.day > l.day;
      if (late || (e && e.status === 'active')) {
        g.standing = clamp(g.standing - 17);
        mail(g, 'Your manager', 'The Saturday you promised', 'I covered it myself. We will not be doing that again.', 'bad');
        continue;
      }
      const away = e?.status === 'entered' ? eventOf(g, e).name : '';
      decide(
        g,
        g.day === l.day - 1 ? 'Tomorrow is the Saturday you promised' : `You promised to work ${fmtDay(l.day)}`,
        `You said you would cover it, and your manager has already told everybody.${away ? ` It is also the weekend of ${away}, and you would be leaving ${e!.depart === g.day + 1 ? 'tomorrow' : fmtDay(e!.depart)}.` : ''}`,
        [
          {
            label: 'Go in',
            note: away ? `You cannot do that and ${away}` : 'No garage tomorrow',
            fx: [
              { t: 'duty', day: l.day },
              { t: 'fatigue', d: 9 },
              { t: 'standing', d: 6 },
              ...(away ? [{ t: 'withdraw' as const, entry: e!.id }] : []),
            ],
          },
          { label: away ? 'Go to the rally' : 'Call in sick', note: 'They will know', fx: [{ t: 'standing', d: -17 }] },
        ],
      );
      return;
    }
    done();
    if (l.k === 'guest') {
      const p = g.people.find((x) => x.id === l.id),
        r = g.reports.find((x) => x.entry === l.entry);
      if (!p || !r || r.codriver !== p.name) continue;
      const good = r.result === 'finished',
        drove = r.stagesDone > 0,
        rate = good ? 220 : 400,
        again = `Call me if you want another go. ${dollars(rate)}`;
      p.rate = rate;
      p.rel = clamp(p.rel + (good ? 22 : drove ? 8 : 2));
      mail(
        g,
        p.name,
        good ? 'That was more fun than my usual' : 'These things happen',
        good
          ? `I normally sit with people who have engineers. Nobody gave me a sandwich until Saturday. If you need me again it is ${dollars(p.rate)}, and bring the sandwiches.`
          : !drove
            ? `That is the furthest I have traveled to sit in a parking lot. ${again}, and I would like to see a stage this time.`
            : r.result === 'crashed'
              ? `I have been in better ditches, but not many. ${again}, since I feel partly responsible.`
              : r.result === 'broke'
                ? `The car gave up before either of us did. ${again}, if it ever runs again.`
                : `We did not get to the end, but I have had worse weekends with better cars. ${again}.`,
        'good',
      );
    }
    if (l.k === 'loan') {
      const p = g.people.find((x) => x.id === l.who),
        n = (hash(`${g.seed}|loan|${l.who}|${l.day}`) >>> 0) % 100;
      if (!p) continue;
      if (n < 28) {
        const cost = 160 + n * 9;
        post(g, 'Towing', -cost, `Trailer fender and a tire, after ${p.name} borrowed it`);
        mail(
          g,
          p.name,
          'About the trailer',
          `There was a gas station, and a bollard. I offered to pay and you said no, so there are two cases of beer in the cab. I owe you one and I mean it.`,
          'bad',
        );
        p.rel = clamp(p.rel + 6);
      } else
        mail(
          g,
          p.name,
          'The truck is back',
          'Full tank, and I vacuumed it. There were eleven 10 mm sockets under the seat. They are in the cup holder.',
          'good',
        );
    }
    if (l.k === 'diff') {
      const r = g.rivals.find((x) => x.id === l.id);
      if (!r) continue;
      const held = (hash(`${g.seed}|diff|${l.id}|${l.day}`) >>> 0) % 100 < 70;
      r.pal = clamp((r.pal ?? 0) + (held ? 6 : 2));
      mail(
        g,
        r.name,
        'That differential',
        held
          ? 'It has not made a sound. I have told everybody who did the shims. If you are ever stuck at service, come and find me first.'
          : 'It let go on a transit, of all places. I had the preload wrong and you told me so at the time. Come and find me at service if you need anything. I will stay away from the differential.',
        'info',
      );
    }
    if (l.k === 'kid') {
      const p = g.people.find((x) => x.id === l.id);
      if (!p) continue;
      if (g.entries.some((e) => e.status === 'active' || (e.status === 'entered' && e.crew.includes(p.id)))) {
        g.later!.push({ ...l, day: g.day + 21 });
        continue;
      }
      decide(
        g,
        `${p.name} bought a car`,
        `A Civic with somebody else's cage and most of a logbook. They have been saving since the day you handed them a broom. They want to drive it, which means you lose a pair of hands and gain somebody to race.`,
        [
          {
            label: 'Pay for their first license, $175',
            note: 'They will never forget it',
            fx: [
              { t: 'cash', amt: -175, cat: 'Crew', memo: `License for ${p.name}` },
              { t: 'rookie', id: p.id, pal: 70 },
              { t: 'rep', d: 1.5 },
            ],
          },
          {
            label: 'Tell them what the cage is for, again',
            note: 'They know. They wrote it down',
            fx: [{ t: 'rookie', id: p.id, pal: 40 }],
          },
        ],
      );
      return;
    }
  }
}
