import { an } from './knack';
import { CARS, type ClassKey } from '../data/cars';
import { CITIES, crow } from '../data/geo';
import { EVENT_BY_ID, type RallyEvent } from '../data/events';
import { CLASS_W, FIELD, fieldCar, ownClass, WORKS } from '../data/entries';
import { FIRST, LAST } from '../data/names';
import { YOU } from './champ';
import { mail, uid } from './core';
import { calledOff, datesIn, eventIn, eventsIn } from './editions';
import { yearOf } from './dates';
import { bankOf, broke, refill, spend } from './purse';
import { chance, clamp, hash, int, norm, pick, rand, range, type HasRng } from './rng';
import { speedFactors } from './rally/speed';
import { addMarks, counts, rawFactors } from './seeding';
import { newListing } from './vehicles';
import type { EventReport, GameState, Rally, Rival, Round } from './types';

type Level = 'regional' | 'national';
type Ground = 'gravel' | 'snow' | 'tarmac' | 'sand';
export const mainGround = (ev: RallyEvent) => (Object.entries(ev.surface) as [Ground, number][]).sort((a, b) => b[1] - a[1])[0][0];

export function rivalPace(h: HasRng, r: Pick<Rival, 'cls' | 'skill' | 'car' | 'national'>, surf: Ground) {
  const like = fieldCar(r.car)?.[2],
    m =
      CARS.find((x) => x.id === like) ??
      pick(
        h,
        CARS.filter((x) => x.cls === r.cls),
      );
  // Rivals also have imperfect notes, worn tires and short nights.
  return m.pace[surf] + (100 - r.skill) * 0.17 + 3.4 - (r.national ? 2 : 0);
}
export function carFor(h: HasRng, cls: ClassKey, national: boolean) {
  const from = (national && WORKS[cls]) || FIELD[cls === 'RC2' ? 'O4WD' : cls];
  let x = rand(h) * from.reduce((a, f) => a + f[1], 0);
  for (const f of from) {
    x -= f[1];
    if (x < 0) return f[0];
  }
  return from[0][0];
}
export function makeRival(g: GameState, names: () => string, rookie: boolean): Rival {
  let x = rand(g),
    cls: ClassKey = 'L2WD';
  for (const [k, w] of CLASS_W) {
    x -= w;
    if (x < 0) {
      cls = k;
      break;
    }
  }
  const h = pick(g, HOMES),
    national = !rookie && !!WORKS[cls] && chance(g, cls === 'O4WD' ? 0.5 : 0.2);
  const id = uid(g, 'r'),
    name = names(),
    car = carFor(g, cls, national);
  return {
    id,
    name,
    car,
    cls: ownClass(car, cls),
    skill: clamp(Math.round((national ? 76 : rookie ? 38 : 50) + norm(g) * (national ? 8 : 15)), 14, 96),
    home: `${h.name}, ${h.state}`,
    lat: h.lat,
    lon: h.lon,
    reliab: clamp(Math.round(68 + norm(g) * 12), 35, 95),
    events: 0,
    wins: 0,
    national,
    plan: national ? int(g, 5, 9) : int(g, 2, 7),
    away: 0,
    since: yearOf(g.day),
    met: 0,
    beat: 0,
  };
}
const HOMES = CITIES.filter((c) => c.pop > 40000);
const namer = (g: GameState) => {
  const used = new Set([...g.rivals.map((r) => r.name), ...g.people.map((p) => p.name), g.driver]);
  return () => {
    let n = '';
    do n = `${pick(g, FIRST)} ${pick(g, LAST)}`;
    while (used.has(n));
    used.add(n);
    return n;
  };
};
export function seedRivals(g: GameState) {
  const nm = namer(g);
  for (let i = 0; i < 190; i++) g.rivals.push(makeRival(g, nm, false));
}

/* What they like, which never changes, and who pays for it, which does. */
const LIKES: [Ground, number][] = [
  ['gravel', 0.5],
  ['snow', 0.16],
  ['tarmac', 0.1],
  ['sand', 0.08],
];
const tastes = new Map<string, Ground | null>();
export function taste(r: Pick<Rival, 'id'>): Ground | null {
  let t = tastes.get(r.id);
  if (t !== undefined) return t;
  let x = rand({ rng: hash(`${r.id}|taste`) });
  t = null;
  for (const [k, w] of LIKES) {
    x -= w;
    if (x < 0) {
      t = k;
      break;
    }
  }
  tastes.set(r.id, t);
  return t;
}
/** One rally near home that they never miss if they can help it. Remembered for each year's list, because every rally asks every driver. */
const favorites = new WeakMap<RallyEvent[], Map<string, string | null>>();
export function favorite(g: GameState, r: Pick<Rival, 'id' | 'lat' | 'lon' | 'national'>, season: number): string | null {
  if (r.national) return null;
  const list = eventsIn(g, season),
    key = `${r.id}|${r.lat}|${r.lon}`,
    known = favorites.get(list) ?? new Map<string, string | null>();
  favorites.set(list, known);
  let f = known.get(key);
  if (f !== undefined) return f;
  const h = { rng: hash(`${r.id}|favorite`) };
  f = null;
  if (chance(h, 0.55)) {
    const near = list
      .filter((e) => !e.sprint)
      .map((e) => ({ id: e.id, d: crow(r.lat, r.lon, e.lat, e.lon) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 3);
    if (near.length) f = pick(h, near).id;
  }
  known.set(key, f);
  return f;
}
/** How much more or less they want this one than any other rally the same distance away. */
export function wants(g: GameState, r: Rival, ev: RallyEvent, season: number, fav = favorite(g, r, season)) {
  const t = taste(r),
    share = t ? ev.surface[t] : 0;
  return (
    (t ? 0.85 + share * (t === 'gravel' ? 0.3 : 0.9) : 1) *
    (fav === ev.id ? 2.2 : 1) *
    (r.backer && r.backer.until >= season && crow(r.lat, r.lon, ev.lat, ev.lon) < 500 ? 1.5 : 1)
  );
}
const BACKERS = [
  'Bear Hollow Septic',
  'Two Rivers Towing',
  'Gundersen Roofing',
  'Pine Street Dental',
  'Cedar Lake Storage',
  'Big Muddy Excavating',
  'North Forty Feed',
  'Red Barn Coffee',
  'Lucky Seven Auto Glass',
  'Hank and Daughters Plumbing',
];
/** Winter, when businesses decide whether last year was worth the sticker. Uses its own luck. */
function backing(g: GameState, r: Rival, season: number): string | null {
  const h = { rng: hash(`${g.seed}|backer|${r.id}|${season}`) };
  if (r.backer && r.backer.until < season) {
    const was = r.backer.name;
    delete r.backer;
    r.plan = clamp(r.plan - 1, 2, 9);
    return `${r.name} lost ${was} as a sponsor.`;
  }
  if (r.backer || r.national || r.skill < 48 || !chance(h, 0.02 + (r.skill - 48) * 0.0035)) return null;
  r.backer = { name: pick(h, BACKERS), until: season + int(h, 0, 2) };
  r.plan = clamp(r.plan + 1, 2, 9);
  r.bank = bankOf(r) + 2500;
  return `${r.name} has ${r.backer.name} on the doors now.`;
}

/** Who turns up. Close to home, inside their budget for the year, and not already entered at the other level. */
export function fieldFor(g: GameState, h: HasRng, ev: RallyEvent, level: Level, season: number): Rival[] {
  const n = Math.max(6, Math.round(ev.field * (level === 'national' ? 0.38 : ev.national ? 0.62 : 0.95) * range(h, 0.85, 1.1)));
  const starts = new Map<string, number>(),
    busy = new Set<string>();
  for (const r of g.rounds)
    if (r.season === season)
      for (const [id] of r.rows) {
        if (!EVENT_BY_ID[r.event]?.cup || ev.cup) starts.set(id, (starts.get(id) ?? 0) + 1);
        if (r.event === ev.id) busy.add(id);
      }
  return g.rivals
    .filter((r) => r.away <= season && !busy.has(r.id))
    .map((r) => ({
      r,
      w:
        Math.exp(-crow(r.lat, r.lon, ev.lat, ev.lon) / 750) *
        Math.exp(-0.7 * Math.max(0, (starts.get(r.id) ?? 0) - r.plan + 1)) *
        (broke(r) ? 0.3 : 1) *
        (level === 'national' ? (r.national ? 3 : r.skill > 55 ? 0.6 : 0.1) : r.national ? 0.12 : 1) *
        wants(g, r, ev, season) *
        range(h, 0.3, 1.4),
    }))
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((x) => x.r);
}
/** How a round the player is not driving in went. Uses its own seed, so it never disturbs the player's luck. */
function drawRound(g: GameState, ev: RallyEvent, level: Level, season: number) {
  const h: HasRng = { rng: hash(`${g.seed}|${ev.id}|${level}|${season}`) },
    surf = mainGround(ev),
    miles = (level === 'national' ? ev.national! : ev.regional).miles;
  const rows = fieldFor(g, h, ev, level, season).map((r) => ({
    r,
    pace: rivalPace(h, r, surf) + norm(h) * 1.7,
    out: chance(h, 1 - Math.exp(-(miles / 100) * (0.5 - r.reliab * 0.0036))),
  }));
  rows.sort((a, b) => Number(a.out) - Number(b.out) || a.pace - b.pace);
  const round: Round = { event: ev.id, season, level, rows: rows.map(({ r, out }) => [r.id, r.cls, out ? 1 : 0]) };
  return { round, cars: rows.map(({ r, pace, out }) => ({ id: r.id, pace, skill: r.skill, out, miles })) };
}
export const simulateRound = (g: GameState, ev: RallyEvent, level: Level, season: number): Round => drawRound(g, ev, level, season).round;
/** The entry list you are not on, at a national weekend. Nobody is on both. */
export function otherList(g: GameState, ev: RallyEvent, yours: Level, season: number, field: string[]): Rally['others'] {
  if (!ev.national) return undefined;
  const x = drawRound(g, ev, yours === 'national' ? 'regional' : 'national', season);
  x.round.rows = x.round.rows.filter((w) => !field.includes(w[0]));
  return { round: x.round, cars: x.cars.filter((c) => !field.includes(c.id)) };
}
/** Rounds nobody you know was watching: who won, and what it did for their speed factors. */
function runRounds(g: GameState, ev: RallyEvent, levels: Level[], season: number, also: Rally['others'] = undefined) {
  const cars = levels.flatMap((level) => {
    const x = drawRound(g, ev, level, season);
    return record(g, x.round) ? x.cars : [];
  });
  if (!cars.length || !counts(ev)) return;
  const raw = rawFactors({ rng: hash(`${g.seed}|clocks|${ev.id}|${season}`) }, ev, [...cars, ...(also?.cars ?? [])]);
  addMarks(g, ev, season, raw);
}
export function record(g: GameState, round: Round): boolean {
  if (g.rounds.some((r) => r.event === round.event && r.season === round.season && r.level === round.level)) return false;
  g.rounds.push(round);
  const by = new Map(g.rivals.map((r) => [r.id, r])),
    won = new Set<ClassKey>();
  for (const [id, cls, out] of round.rows) {
    const r = by.get(id);
    if (r) {
      r.events++;
      if (!EVENT_BY_ID[round.event]?.cup || out) spend(r, `${round.event}|${round.season}`, !!out);
    }
    if (!out && !won.has(cls)) {
      won.add(cls);
      if (r) r.wins++;
    }
  }
  return true;
}
function endingOn(g: GameState, day: number): RallyEvent[] {
  const y = yearOf(day);
  return datesIn(g, y)
    .filter((x) => x.end === day)
    .map((x) => x.ev);
}
/** Results arrive from every rally that ends today, except the one the player is at. */
export function dailyRounds(g: GameState) {
  for (const ev of endingOn(g, g.day)) {
    if (calledOff(g, ev.id, yearOf(g.day))) continue;
    const e = g.rally && g.entries.find((x) => x.id === g.rally!.entry),
      here = e?.event === ev.id;
    // The list you are not on is settled already. Its speed factors wait for yours, because they are worked out together.
    if (here && g.rally!.others) record(g, g.rally!.others.round);
    else
      runRounds(
        g,
        ev,
        (['national', 'regional'] as const).filter((x) => (x === 'regional' || ev.national) && !(here && e!.level === x)),
        yearOf(g.day),
      );
  }
}
/** Turn the player's finished weekend into a championship round and update head-to-head records. */
export function recordPlayer(g: GameState, rep: EventReport) {
  const r = g.rally!,
    ev = eventIn(g, rep.event, rep.season);
  if (rep.result === 'dns') {
    if (r.others) record(g, r.others.round);
    runRounds(g, ev, [rep.level], rep.season, r.others);
    return;
  }
  const fin = rep.result === 'finished',
    rows = r.field.map((x) => ({ id: x.id, cls: x.cls, out: x.out, t: x.total }));
  rows.push({ id: YOU, cls: rep.cls, out: !fin, t: r.total + r.penalties });
  rows.sort((a, b) => Number(a.out) - Number(b.out) || a.t - b.t);
  const round: Round = { event: rep.event, season: rep.season, level: rep.level, rows: rows.map((x) => [x.id, x.cls, x.out ? 1 : 0]) };
  if (r.others) record(g, r.others.round);
  if (record(g, round)) {
    const quick = speedFactors(g),
      raw = new Map([...rows, ...(r.others?.cars ?? [])].map((x) => [x.id, x.id !== YOU || rep.result !== 'dq' ? quick.event(x.id) : 0]));
    const a = addMarks(g, ev, rep.season, raw);
    if (rep.speed) rep.speed.scaled = Math.round((raw.get(YOU) ?? 0) * a * 10) / 10;
  }
  const me = rows.findIndex((x) => x.id === YOU),
    by = new Map(g.rivals.map((x) => [x.id, x]));
  rows.forEach((x, i) => {
    const v = by.get(x.id);
    if (!v || x.cls !== rep.cls || (x.out && !fin)) return;
    v.met++;
    if (!x.out && (!fin || i < me)) v.beat++;
  });
}
/** Remember something that happened to them. */
export function note(r: Rival, y: number, text: string) {
  const t = text.startsWith(r.name) ? text.slice(r.name.length).trim() : text;
  r.tale = [...(r.tale ?? []), { y, t: t.charAt(0).toUpperCase() + t.slice(1) }].slice(-12);
}
/** Winter: people sell up, come back, change cars and start out. */
export function rivalWinter(g: GameState, season: number) {
  const news: { met: number; text: string }[] = [],
    say = (r: Rival, text: string) => {
      news.push({ met: r.met, text });
      note(r, season, text);
    };
  let gone = 0;
  for (const r of g.rivals) {
    r.skill = clamp(r.skill + range(g, -2, 2) + (r.events > 0 ? 0.5 : 0) + (50 - r.skill) * 0.02, 12, 96);
    if (r.grudge) r.grudge--;
    if (r.away <= season) refill(r, season);
    if (r.away > season) continue;
    if (r.away === season) {
      r.away = 0;
      say(r, `${r.name} is back after time away, in ${an(r.car)}.`);
      continue;
    }
    if (r.away) continue;
    const roll = rand(g),
      poor = !r.national && bankOf(r) < 0,
      quit = poor ? 0.07 : 0.025,
      rest = quit + (broke(r) ? 0.3 : poor ? 0.1 : 0.03);
    if (roll < quit) {
      r.away = 9999;
      gone++;
      say(r, `${r.name} has retired from rally.`);
      sellRivalCar(g, r);
    } else if (roll < rest) {
      r.away = season + int(g, 1, 3);
      gone++;
      say(
        r,
        `${r.name} ${poor ? 'ran out of money' : pick(g, ['has a new baby at home', 'is building a house', 'hurt their back at work', 'is changing jobs'])} and will miss ${season}.`,
      );
      if (chance(g, 0.4)) sellRivalCar(g, r);
    } else if (roll < rest + 0.065 && !r.national) {
      const up = !poor && chance(g, bankOf(r) > 9000 ? 0.9 : 0.5),
        order: ClassKey[] = ['L2WD', 'O2WD', 'NA4WD', 'L4WD', 'O4WD'],
        cls = order[clamp(order.indexOf(r.cls) + (up ? 1 : -1), 0, order.length - 1)],
        was = r.car;
      r.cls = cls;
      r.car = carFor(g, cls, false);
      if (r.car !== was) say(r, `${r.name} sold the ${was} and bought ${an(r.car)}.`);
    }
    const h = { rng: hash(`${g.seed}|seat|${r.id}|${season}`) };
    if (chance(h, 0.08)) {
      const d = range(h, -3, 4);
      r.skill = clamp(r.skill + d, 12, 96);
      say(
        r,
        `${r.name} has a new co-driver${d > 1.5 ? ', and is expected to find time in it' : d < -1 ? ', after the last one stopped returning calls' : ''}.`,
      );
    }
    r.plan = clamp(r.plan + int(g, -1, 1), 2, 9);
    const deal = backing(g, r, season);
    if (deal) say(r, deal);
  }
  // Keep the grid full. Long-gone drivers are dropped once nobody has raced them.
  const nm = namer(g);
  for (let i = 0, racing = g.rivals.filter((r) => r.away <= season).length; i < gone && racing + i < 190; i++)
    g.rivals.push({ ...makeRival(g, nm, true), marks: [] });
  g.rivals = g.rivals.filter((r) => r.away !== 9999 || r.met > 0);
  news.sort((a, b) => b.met - a.met);
  if (news.length)
    mail(
      g,
      'Service park gossip',
      `What changed over the winter`,
      news
        .slice(0, 5)
        .map((n) => n.text)
        .join(' '),
      'info',
    );
}
function sellRivalCar(g: GameState, r: Rival) {
  const m = CARS.find((x) => x.short === r.car && !x.works);
  if (!m || !chance(g, 0.5)) return;
  const l = newListing(g, m);
  l.blurb = `${r.name}'s old car. ${l.blurb}`;
  l.car.history.push({ day: g.day, text: `Campaigned by ${r.name}.` });
  g.market.push(l);
  g.market.sort((a, b) => a.price - b.price);
}
/** The people the player has raced most, most familiar first. */
export const nemeses = (g: GameState) => g.rivals.filter((r) => r.met > 0).sort((a, b) => b.met - a.met || b.beat - a.beat);
