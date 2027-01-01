import { letGo, pastOf, remember } from './story';
import { quietListing } from './works';
import { CARS, CAR_BY_ID, COMP, COMPS, type CarModel, type CompKey } from '../data/cars';
import { CITIES, cityOf, crow } from '../data/geo';
import { COMMON, KIN } from '../data/entries';
import { DONOR, STEPS, SWAP_BY_ID, swapFor, UP, UPS, type Upgrade } from '../data/builds';
import { bent } from './body';
import { diagnosed, rot, rustOf, seized, weakPart, weather } from './parts';
import { hardness } from './rubber';
import type { FaultId } from '../data/faults';
import { K } from '../data/constants';
import { brand, type BrandId } from '../data/tires';
import { brandOf, brandPrice } from './tires';
import { atHome, car as getCar, dealFactor, mail, pay, post, refuse, uid } from './core';
import { fmtDay, yearOf } from './dates';
import { hasTool, jobHours, weldBlock, where } from './workshop';
import { stamp } from './labels';
import { expose, usedFaults } from './tech';
import { chance, clamp, hash, int, pick, range } from './rng';
import type { Car, Comp, GameState, Listing, Method, Tire } from './types';

type Pace = CarModel['pace'];
/** What a part is worth on this car. A quick car has less left to find. */
export const paceGain = (base: CarModel, p: Partial<Pace>): Partial<Pace> =>
  Object.fromEntries(
    (Object.keys(p) as (keyof Pace)[]).map((k) => [
      k,
      p[k]! < 0 ? Math.round(p[k]! * clamp(base.pace[k] / 14, 0.45, 1.1) * 10) / 10 : p[k]!,
    ]),
  );
const made = new Map<string, CarModel>();
/** The car as it stands, with its swap and upgrades. */
export function model(c: Pick<Car, 'model' | 'swap' | 'kit'>): CarModel {
  const base = CAR_BY_ID[c.model];
  if (!c.swap && !c.kit?.length) return base;
  const key = `${c.model}|${c.swap ?? ''}|${(c.kit ?? []).join()}`,
    old = made.get(key);
  if (old) return old;
  const m: CarModel = { ...base, pace: { ...base.pace }, weak: { ...base.weak }, parts: { ...base.parts } };
  const mix = (raw: Partial<Pace>, weak: CarModel['weak'] = {}) => {
    const pace = paceGain(base, raw);
    for (const k of Object.keys(pace) as (keyof CarModel['pace'])[]) m.pace[k] = Math.round((m.pace[k] + pace[k]!) * 10) / 10;
    for (const k of Object.keys(weak) as CompKey[]) m.weak[k] = (m.weak[k] ?? 1) * weak[k]!;
  };
  const s = c.swap ? SWAP_BY_ID[c.swap] : undefined;
  if (s) {
    mix(s.pace, s.weak);
    m.cls = s.cls[m.cls] ?? m.cls;
    m.engine = s.engine;
    m.short = s.short(base);
    m.frail *= s.frail;
    m.stageMpg *= s.mpg;
    m.tireWear *= s.tire;
    m.parts.engine = s.part;
    m.fan = (m.fan ?? 0) + s.fan;
    m.price += s.cost * 0.5;
  }
  for (const id of c.kit ?? []) {
    mix(UP[id].pace, UP[id].weak);
    m.price += upPrice(base, UP[id]) * 0.5;
  }
  made.set(key, m);
  return m;
}
const CHEAP: Partial<Record<CompKey, number>> = { suspension: 900, drivetrain: 650, engine: 1100, brakes: 260, cooling: 220 };
/** List price of an upgrade for this car. */
export const upPrice = (base: CarModel, u: Upgrade) =>
  Math.round((u.cost * clamp(Math.sqrt(base.parts[u.scale] / CHEAP[u.scale]!), 0.8, 2.2)) / 10) * 10;
export const carName = (c: Car) => `${c.year} ${model(c).name}`;

function comp(g: GameState, cond: number, err: number): Comp {
  return { cond: clamp(cond, 4, 100), known: clamp(cond + range(g, -err, err), 5, 100), err, quality: 1, miles: 0 };
}
export function makeCar(g: GameState, m: CarModel, level: number, spread = 16, err = 18): Car {
  const comps = Object.fromEntries(
    COMPS.map((k) => [k, comp(g, level + range(g, -spread, spread) - ((m.weak[k] ?? 1) - 1) * 20, err)]),
  ) as Car['comps'];
  const twist = Math.max(0, Math.round(range(g, -12, 26 - level / 5)));
  const c: Car = {
    id: uid(g, 'car'),
    model: m.id,
    year: int(g, m.years[0], m.years[1]),
    nick: '',
    comps,
    twist,
    totalled: false,
    hold: false,
    prep: 0,
    stageMiles: 0,
    paid: 0,
    bought: g.day,
    shopUntil: 0,
    readyDay: g.day,
    history: [],
    saleListed: null,
  };
  stamp(c, g.day);
  return c;
}
/** Value on the open market, using true condition. */
export function carValue(c: Car): number {
  const m = model(c);
  const avg = COMPS.reduce((s, k) => s + c.comps[k].cond * m.parts[k], 0) / COMPS.reduce((s, k) => s + m.parts[k], 0);
  if (c.totalled) return Math.round((m.price * 0.16) / 50) * 50;
  if (c.project?.length) {
    const d = DONOR[c.model].price;
    return Math.round((d * 0.85 + (m.price - d) * 0.5 * (1 - c.project.length / STEPS.length)) / 50) * 50;
  }
  // Nobody trusts a home-built car until it has finished something.
  const v =
    m.price *
    (c.built && c.stageMiles < 100 ? 0.85 : 1) *
    (0.42 + (avg / 100) * 0.78) *
    (1 - c.twist * 0.006) *
    (1 - Math.min(0.16, bent(c) * 0.0009)) *
    (1.02 - rustOf(c) * 0.0022) *
    (c.hold ? 0.6 : 1);
  return Math.round(v / 50) * 50;
}

const SELLERS = [
  'is moving across the country',
  'bought a newer car',
  'is out of rally for a while',
  'has a baby due',
  'lost the garage',
  'is thinning the herd',
  'wants to go road racing',
];
export function newListing(g: GameState, m: CarModel): Listing {
  const level = range(g, 48, 86);
  const c = makeCar(g, m, level);
  const home = cityOf(g.home);
  let place = pick(g, CITIES);
  for (let i = 0; i < 6; i++) {
    const p = pick(g, CITIES);
    if (crow(home.lat, home.lon, p.lat, p.lon) < crow(home.lat, home.lon, place.lat, place.lon)) place = p;
    if (chance(g, 0.25)) break;
  }
  const miles = Math.round(crow(home.lat, home.lon, place.lat, place.lon));
  weather(c, place.state);
  c.faults = usedFaults(g, c, level);
  stamp(c, g.day);
  if (chance(g, level > 74 ? 0.85 : 0.5)) c.cert = yearOf(g.day);
  for (const u of UPS) if (u.fits(m) && chance(g, level > 74 ? 0.16 : 0.07)) (c.kit ??= []).push(u.id);
  const sw = swapFor(m.id);
  if (sw && chance(g, m.odd ? 0.18 : 0.05)) c.swap = sw.id;
  const price = Math.round((carValue(c) * range(g, 0.9, 1.16) * (c.cert ? 1 : 0.94)) / 100) * 100;
  const how =
    level > 74
      ? 'Fresh and sorted. Drive it to scrutineering.'
      : level > 60
        ? 'Ran its last event without drama. Needs the usual.'
        : 'Honest project-grade car. Priced to go.';
  const twistNote = c.twist > 14 ? ' Has had "a small off", straightened.' : '';
  const events = int(g, 3, 24);
  c.history.push({ day: g.day, text: `Logbook shows ${events} events before you.` });
  if (c.twist > 14) c.history.push({ day: g.day, text: 'Previous front-end crash repair noted in the logbook.' });
  pastOf(g, c, events);
  return {
    id: uid(g, 'ad'),
    car: c,
    price,
    city: `${place.name}, ${place.state}`,
    miles,
    haul: Math.round(120 + miles * 0.62),
    blurb: how + twistNote + (c.swap ? ` ${SWAP_BY_ID[c.swap].name}, and yes, it is loud.` : ''),
    seller: `Seller ${pick(g, SELLERS)}.`,
    expires: g.day + int(g, 18, 55),
    inspected: false,
  };
}
export function refreshMarket(g: GameState) {
  g.market = g.market.filter((l) => l.expires > g.day);
  refreshFinds(g);
  quietListing(g);
  for (const m of CARS) if (!m.rare && !m.odd && !g.market.some((l) => l.car.model === m.id)) g.market.push(newListing(g, m));
  while (g.market.length < 12) {
    const rare = chance(g, 0.3);
    g.market.push(
      newListing(
        g,
        pick(
          g,
          CARS.filter((m) => !m.works && !!(m.rare || m.odd) === rare),
        ),
      ),
    );
  }
  g.market.sort((a, b) => a.price - b.price);
  g.marketDay = g.day + 14;
}
/** Street cars: police auctions, estate sales and things behind barns. */
export function refreshFinds(g: GameState) {
  g.finds = (g.finds ?? []).filter((l) => l.expires > g.day);
  const home = cityOf(g.home),
    odd = CARS.filter((m) => m.odd),
    plain = CARS.filter((m) => DONOR[m.id] && !m.odd);
  const near = CITIES.map((p) => ({ p, d: crow(home.lat, home.lon, p.lat, p.lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 14);
  for (let i = 0; i < 20 && g.finds.filter((l) => l.car.project?.length === STEPS.length).length < 6; i++) {
    const m = pick(g, g.finds.filter((l) => CAR_BY_ID[l.car.model].odd).length < 4 ? odd : plain);
    if (g.finds.some((l) => l.car.model === m.id && l.car.project?.length === STEPS.length)) continue;
    const c = makeCar(g, m, range(g, 42, 70)),
      d = DONOR[m.id];
    c.twist = 0;
    c.project = STEPS.map((s) => s.id);
    c.history.push({ day: g.day, text: 'A street car, with a plate and a cup holder.' });
    const at = pick(g, near),
      miles = Math.max(6, Math.round(at.d));
    weather(c, at.p.state);
    g.finds.push({
      id: uid(g, 'find'),
      car: c,
      price: Math.round((d.price * range(g, 0.75, 1.25)) / 50) * 50,
      city: `${at.p.name}, ${at.p.state}`,
      miles,
      haul: Math.round(60 + miles * 0.5),
      blurb: pick(g, d.from),
      seller: 'Street car, sold as it sits.',
      expires: g.day + int(g, 20, 60),
      inspected: false,
    });
  }
  // One car somebody gave up on, and one that somebody hit a tree with.
  const at = () => {
    const p = pick(g, near),
      miles = Math.max(6, Math.round(p.d));
    return { city: `${p.p.name}, ${p.p.state}`, miles, haul: Math.round(60 + miles * 0.5) };
  };
  if (!g.finds.some((l) => l.car.project && l.car.project.length < STEPS.length)) {
    const m = pick(
        g,
        CARS.filter((x) => DONOR[x.id]),
      ),
      c = makeCar(g, m, range(g, 45, 75)),
      n = int(g, 2, 4);
    c.twist = int(g, 0, 8);
    c.project = STEPS.slice(n).map((s) => s.id);
    c.comps.chassis.cond = Math.max(c.comps.chassis.cond, 64);
    c.faults = (
      [
        ['cage', 0.35],
        ['firewall', 0.4],
        ['brace', 0.3],
        ...(n > 2
          ? [
              ['belts', 0.5],
              ['ext', 0.5],
            ]
          : []),
      ] as [FaultId, number][]
    )
      .filter(([, p]) => chance(g, p))
      .map(([id]) => ({ id, known: false }));
    stamp(c, g.day);
    const d = DONOR[m.id].price;
    g.finds.push({
      id: uid(g, 'find'),
      car: c,
      price: Math.round(((d * 0.7 + (m.price - d) * 0.14 * n) * range(g, 0.85, 1.15)) / 50) * 50,
      ...at(),
      blurb: pick(g, [
        '90% done, 90% to go.',
        'Lost interest. Lost the bolts too, but they are in a coffee can.',
        'I know what I have. I also know what my spouse said.',
        'Started in 2019. Life happened.',
      ]),
      seller: 'Unfinished project.',
      expires: g.day + int(g, 25, 70),
      inspected: false,
    });
  }
  if (!g.finds.some((l) => l.car.totalled)) {
    const m = pick(
        g,
        CARS.filter((x) => !x.rare),
      ),
      c = makeCar(g, m, range(g, 50, 82));
    c.totalled = true;
    c.hold = true;
    c.twist = 60;
    c.comps.chassis.cond = 3;
    c.comps.chassis.known = 5;
    c.comps.chassis.err = 0;
    const whole = m.price * (0.42 + 0.66 * 0.78);
    g.finds.push({
      id: uid(g, 'find'),
      car: c,
      price: Math.round((Math.max(m.price * 0.14, whole * 0.85 - m.shell - 1900) * range(g, 0.9, 1.15)) / 50) * 50,
      ...at(),
      blurb: pick(g, [
        'Everything behind the windshield is perfect.',
        'The tree is fine.',
        'Both of us walked away. I am not walking back.',
        'Ran great until the last quarter second.',
      ]),
      seller: 'Crashed rally car. The shell is finished, the running gear is not.',
      expires: g.day + int(g, 20, 60),
      inspected: false,
    });
  }
  g.finds.sort((a, b) => a.price - b.price);
}
const advert = (g: GameState, id: string) =>
  [...g.market, ...(g.finds ?? [])].find((x) => x.id === id) ?? refuse('That car has been sold.');
export function inspectListing(g: GameState, id: string) {
  const l = advert(g, id);
  if (l.inspected) refuse('You already have a report on this one.');
  pay(g, 'Car purchase', 220, `Pre-purchase inspection, ${carName(l.car)}`);
  for (const k of COMPS) {
    const c = l.car.comps[k];
    c.err = 4;
    c.known = clamp(c.cond + range(g, -4, 4));
  }
  expose(g, l.car);
  l.inspected = true;
}
export function buyCar(g: GameState, id: string) {
  atHome(g);
  const l = advert(g, id);
  if (g.cars.length >= where(g).cars)
    refuse(`There is only room for ${where(g).cars === 1 ? 'one car' : `${where(g).cars} cars`} where you work.`);
  pay(g, 'Car purchase', l.price, `${carName(l.car)} from ${l.city}`, { car: l.car.id });
  post(g, 'Car purchase', -l.haul, `Fetching the ${model(l.car).short}, ${l.miles} miles away`, { car: l.car.id });
  l.car.paid = l.price;
  l.car.bought = g.day;
  l.car.readyDay = g.day + Math.max(2, Math.ceil(l.miles / 450) + 1);
  l.car.history.push({ day: g.day, text: `Bought for $${l.price.toLocaleString()} in ${l.city}.` });
  if (!l.car.project && !l.car.totalled) addTires(g, int(g, 4, 6), 'gravel', 'used', null, 0);
  if (l.car.totalled)
    mail(
      g,
      'The seller',
      'Bring a big trailer',
      `The ${model(l.car).short} should be in your driveway around ${fmtDay(l.car.readyDay)}. The glass is mostly in the footwells.`,
      'good',
    );
  else if (l.car.project)
    mail(
      g,
      'The seller',
      'No refunds',
      `The ${model(l.car).short} should be in your driveway around ${fmtDay(l.car.readyDay)}. You are going to do what with it?`,
      'good',
    );
  else
    mail(
      g,
      l.seller.replace('Seller ', 'The seller, who ').replace(/\.$/, ''),
      'It is yours',
      `The ${model(l.car).short} should be in your driveway around ${fmtDay(l.car.readyDay)}. I threw in the worn tires that were in the garage.`,
      'good',
    );
  remember(l.car);
  g.cars.push(l.car);
  g.activeCar = l.car.id;
  g.market = g.market.filter((x) => x.id !== id);
  g.finds = g.finds?.filter((x) => x.id !== id);
  g.milestones.firstCar ??= g.day;
}
/* ---------- Owning a car with somebody else ---------- */
export interface Partner {
  id: string;
  name: string;
  share: number;
  pays: number;
  odds: number;
}
/** Friends who might buy into the car, and what it is worth to them. */
export function partners(g: GameState, c: Car): Partner[] {
  if (c.coOwner || c.totalled) return [];
  return g.people
    .filter((p) => p.rel >= 52)
    .sort((a, b) => b.rel - a.rel)
    .slice(0, 3)
    .map((p) => {
      const share = p.rel > 70 ? 0.5 : 0.33;
      return {
        id: p.id,
        name: p.name,
        share,
        pays: Math.round((carValue(c) * share * 0.95) / 50) * 50,
        odds: clamp((p.rel - 42) / 60 - Math.max(0, carValue(c) * share - 5000) / 25000, 0.03, 0.85),
      };
    });
}
export function offerShare(g: GameState, id: string, who: string): boolean {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.'),
    p = partners(g, c).find((x) => x.id === who) ?? refuse('They are not interested.'),
    f = g.people.find((x) => x.id === who)!;
  if ((g.asked ?? 0) > g.day) refuse('Let it rest for a while before you ask anybody else.');
  g.asked = g.day + 45;
  if (!chance(g, p.odds)) {
    f.rel = clamp(f.rel - 2);
    mail(g, f.name, 'About the car', 'I thought about it for two days. I like you, and I would like to keep liking you. No.');
    return false;
  }
  c.coOwner = { person: who, share: p.share };
  f.rel = clamp(f.rel + 6);
  f.reliable = clamp(f.reliable + 4);
  post(g, 'Car sale', p.pays, `${f.name} bought ${Math.round(p.share * 100)}% of the ${model(c).short}`, { car: c.id });
  c.history.push({ day: g.day, text: `${f.name} bought in for ${Math.round(p.share * 100)}%.` });
  mail(
    g,
    f.name,
    'We own a rally car',
    `I have sent the money. I get a vote on the color, and ${Math.round(p.share * 100)}% of every repair.`,
    'good',
  );
  return true;
}
export const ownerName = (g: GameState, c: Car) =>
  g.people.find((p) => p.id === c.coOwner?.person)?.name ?? c.coOwner?.name ?? 'Your co-owner';
export const buyoutPrice = (c: Car) => Math.round((carValue(c) * (c.coOwner?.share ?? 0) * 1.05) / 50) * 50;
export function buyOut(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.'),
    o = c.coOwner ?? refuse('You own all of it.'),
    f = g.people.find((x) => x.id === o.person);
  pay(g, 'Car purchase', buyoutPrice(c), `Bought back ${Math.round(o.share * 100)}% of the ${model(c).short}`, { car: id });
  delete c.coOwner;
  if (f) f.rel = clamp(f.rel - 3);
}
export const quickOffer = (c: Car) => Math.round((carValue(c) * 0.8) / 50) * 50;
export function removeCar(g: GameState, id: string) {
  g.cars = g.cars.filter((c) => c.id !== id);
  g.tasks = g.tasks.filter((t) => t.car !== id);
  g.shop = g.shop.filter((s) => s.car !== id);
  for (const e of g.entries) if (e.car === id) e.car = null;
  if (g.activeCar === id) g.activeCar = g.cars[0]?.id ?? null;
}
/** Bank a sale, paying out anyone who owns part of the car. */
export function sellTo(g: GameState, c: Car, amt: number, memo: string) {
  post(g, 'Car sale', amt, memo, { car: c.id });
  if (c.coOwner) post(g, 'Car sale', -amt * c.coOwner.share, `${ownerName(g, c)}'s share of the ${model(c).short}`, { car: c.id });
  letGo(g, c, Math.round(amt * (1 - (c.coOwner?.share ?? 0))));
  removeCar(g, c.id);
}
export function sellNow(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (onShow(g, c)) refuse(onShow(g, c)!);
  if (c.shopUntil > g.day) refuse('It is in pieces at the shop. Wait until it comes back.');
  sellTo(g, c, quickOffer(c), `Quick sale, ${carName(c)}`);
}
export function listForSale(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  c.saleListed = c.saleListed ? null : { ask: Math.round((carValue(c) * 1.02) / 50) * 50, until: g.day + int(g, 12, 45) };
}

/* ---------- Workshop ---------- */
/** Parked outside a sponsor as it is. Nobody touches it until it comes home. */
export const onShow = (g: GameState, c: Car): string | undefined =>
  c.shown && c.shown.until > g.day ? `It is on display outside ${c.shown.at} until ${fmtDay(c.shown.until)}.` : undefined;
export const inShop = (g: GameState, c: Car) => c.shopUntil > g.day;
/** Used parts for popular cars turn up sooner. 1 for an oddball, about 0.5 for a Subaru. */
const usedWait = (m: CarModel) => 1 - Math.min(0.5, Math.sqrt(COMMON[KIN[m.id]] / 1000) * 0.85);
export interface Quote {
  method: Method;
  label: string;
  cost: number;
  hours: number;
  days: number;
  result: string;
  disabled?: string;
}
export function quotes(g: GameState, c: Car, k: CompKey): Quote[] {
  const m = model(c),
    info = COMP[k],
    base = m.parts[k] * dealFactor(g, 'parts');
  const slow = (1.45 - g.skills.mechanic / 140) * seized(c, k),
    weak = weakPart(c, k);
  const ch = k === 'chassis';
  const cap = Math.round(70 + g.skills.mechanic * 0.14 - (1 - Math.min(1, c.comps[k].quality)) * 60);
  const dead = c.totalled && ch ? 'The shell is finished. It needs a new one.' : undefined;
  const weld = ch ? weldBlock(g) : undefined;
  const r50 = (x: number) => Math.max(10, Math.round(x / 5) * 5);
  const top = Math.round(82 + g.skills.mechanic * 0.15);
  return [
    {
      method: 'service',
      label: ch ? 'Straighten and weld at home' : 'Service and adjust',
      cost: r50(base * (ch ? 0.16 : 0.13)),
      hours: jobHours(g, info.hours * 0.35 * slow, k),
      days: 0,
      result: `Up to +16, no higher than ${cap}`,
      disabled: dead ?? weld ?? (c.comps[k].known >= cap - 1 ? 'Servicing will not improve it further' : undefined),
    },
    ...(ch || c.comps[k].known >= 72
      ? []
      : [
          {
            method: 'part' as const,
            label: diagnosed(c, k) ? `Replace just the ${weak.name}` : 'Replace just the bad part',
            cost: r50(base * weak.cost),
            hours: jobHours(g, info.hours * weak.hours * slow, k),
            days: 3,
            result: 'Up to +30, no higher than 80',
            disabled: dead ?? (diagnosed(c, k) ? undefined : 'You do not know which one it is yet'),
          },
        ]),
    {
      method: 'used',
      label: ch ? 'Graft in cut sections' : 'Fit used parts',
      cost: r50(base * 0.42),
      hours: jobHours(g, info.hours * slow, k),
      days: Math.round(((m.partsDays[0] + m.partsDays[1]) / 2) * usedWait(m)) + 2,
      result: '55 to 84, luck of the draw',
      disabled: dead ?? weld,
    },
    {
      method: 'new',
      label: ch ? 'New sections and seam weld' : 'Fit new parts',
      cost: r50(base),
      hours: jobHours(g, info.hours * slow, k),
      days: m.partsDays[1],
      result: `About ${top - 6} to ${Math.min(100, top + 4)}`,
      disabled: dead ?? weld,
    },
    {
      method: 'pro',
      label: ch ? 'Frame rack and certified welding' : 'Rally shop rebuild',
      cost: r50(base * 1.1 + info.hours * 0.8 * K.shopRate * dealFactor(g, 'labor')),
      hours: 0,
      days: Math.round(7 + info.hours * 0.55),
      result: ch ? '93 to 99, straightened' : '93 to 99',
      disabled: dead,
    },
  ];
}
export function orderRepair(g: GameState, carId: string, k: CompKey, method: Method) {
  atHome(g);
  const c = getCar(g, carId) ?? refuse('No such car.');
  const q = quotes(g, c, k).find((x) => x.method === method)!;
  if (onShow(g, c)) refuse(onShow(g, c)!);
  if (q.disabled) refuse(q.disabled);
  if (g.tasks.some((t) => t.car === carId && t.comp === k) || g.shop.some((s) => s.car === carId && s.comp === k))
    refuse('That job is already under way.');
  pay(g, 'Repairs', q.cost, `${COMP[k].name}: ${q.label.toLowerCase()}`, { car: carId });
  if (c.coOwner) post(g, 'Repairs', q.cost * c.coOwner.share, `${ownerName(g, c)} pays their share`, { car: carId });
  if (method === 'pro') {
    const done = Math.max(g.day, c.readyDay) + q.days;
    g.shop.push({ id: uid(g, 'shop'), car: carId, comp: k, done });
    c.shopUntil = Math.max(c.shopUntil, done);
  } else {
    const days =
      method === 'service'
        ? 0
        : method === 'part'
          ? 3
          : method === 'used'
            ? Math.round(int(g, model(c).partsDays[0], model(c).partsDays[1]) * usedWait(model(c))) + 1
            : int(g, model(c).partsDays[0], model(c).partsDays[1]);
    g.tasks.push({
      id: uid(g, 'task'),
      kind: 'repair',
      title: `${COMP[k].name}: ${q.label.toLowerCase()}`,
      hours: q.hours,
      done: 0,
      ready: Math.max(g.day, c.readyDay) + days,
      car: carId,
      comp: k,
      method,
    });
  }
}
export function finishRepair(g: GameState, c: Car, k: CompKey, method: Method) {
  const x = c.comps[k],
    mech = g.skills.mechanic,
    was = Math.round(x.known);
  x.miles = method === 'service' || method === 'part' ? x.miles : 0;
  if (method === 'pro') {
    x.cond = range(g, 93, 99);
    x.quality = 1.06;
    x.known = x.cond;
    x.err = 2;
  } else {
    const botch = method !== 'service' && chance(g, clamp((58 - mech) / 230, 0.015, 0.25) * (hasTool(g, 'scan') ? 0.65 : 1));
    if (method === 'service') {
      const cap = 70 + mech * 0.14 - (1 - Math.min(1, x.quality)) * 60;
      x.cond = Math.max(x.cond, Math.min(cap, x.cond + range(g, 9, 16)));
      x.quality -= 0.035;
    }
    if (method === 'part') {
      x.cond = Math.max(x.cond, Math.min(80, x.cond + range(g, 22, 30)));
      x.quality -= 0.012;
    }
    if (method === 'used') {
      x.cond = range(g, 55, 84);
      x.quality = range(g, 0.82, 0.96);
    }
    if (method === 'new') {
      x.cond = Math.min(100, range(g, 76, 86) + mech * 0.15);
      x.quality = range(g, 0.9, 1.04);
    }
    x.err = method === 'service' || method === 'part' ? 7 : 5;
    x.known = x.cond;
    if (botch) {
      x.cond -= range(g, 14, 26);
      x.quality -= 0.12;
    }
    g.skills.mechanic = clamp(mech + (method === 'service' ? 0.25 : 0.7) * (1 - mech / 100) * 1.6);
  }
  if (method !== 'pro' && (k === 'suspension' || k === 'steering') && hasTool(g, 'align')) x.cond = x.known = Math.min(100, x.cond + 4);
  x.known = clamp(x.known, 5, 100);
  const shell = c.comps.chassis;
  if (method !== 'pro' && (k === 'suspension' || k === 'steering') && shell.known - shell.cond > 7) {
    shell.known = shell.cond;
    shell.err = 4;
    mail(
      g,
      'Garage',
      'Something behind the control arm',
      `With everything off you could finally see the mount. The chassis is at about ${Math.round(shell.cond)}, not what you thought. Better here than on a stage.`,
      'bad',
    );
  }
  if (k === 'chassis') {
    const before = c.twist;
    if (method === 'pro') c.twist = Math.min(c.twist, int(g, 0, 4));
    else if (method === 'service') c.twist = Math.round(c.twist + range(g, -4, 8 - mech / 14));
    else c.twist = Math.round(c.twist * (1 - clamp(mech / 130, 0.1, 0.7)));
    if (hasTool(g, 'align')) c.twist = Math.min(c.twist, before);
    c.twist = clamp(c.twist, 0, 60);
    if (c.hold && x.cond >= 60) {
      c.hold = false;
      post(g, 'Safety & license', -150, 'Logbook reinspection after structural repair', { car: c.id });
      mail(
        g,
        'Technical inspector',
        'Structural inspection passed',
        `The ${model(c).short} is cleared to compete again. ${c.twist > 12 ? 'I noted that it is not straight. Expect it to eat tires.' : 'Nice welds.'}`,
        'good',
      );
    } else if (c.hold)
      mail(
        g,
        'Technical inspector',
        'Structural inspection failed',
        `The repaired shell still is not sound enough. The chassis has to reach 60 before I will sign the logbook.`,
        'bad',
      );
    if (method !== 'pro' && c.twist > before)
      mail(
        g,
        'Alignment rack',
        'It is not quite square',
        'The welds are holding, but the measurements moved the wrong way. Tire wear and handling will suffer.',
        'bad',
      );
  }
  c.history.push({
    day: g.day,
    text: `${COMP[k].name} ${method === 'pro' ? 'rebuilt by a rally shop' : method === 'service' ? 'serviced' : method === 'part' ? 'fixed, one part at a time' : `replaced with ${method} parts`}, ${was} to ${Math.round(x.known)}.`,
  });
}
export function addTask(g: GameState, kind: 'inspect' | 'prep' | 'practice' | 'side' | 'fit') {
  atHome(g);
  const c = getCar(g);
  const needsCar = kind === 'inspect' || kind === 'prep';
  if (needsCar && !c) refuse('You need a car first.');
  if (g.tasks.some((t) => t.kind === kind)) refuse('That is already on the list.');
  const def = {
    inspect: { title: `Full inspection, ${c && model(c).short}`, hours: 4 },
    prep: { title: `Nut-and-bolt preparation, ${c && model(c).short}`, hours: 9 },
    practice: { title: 'Pace note and simulator practice', hours: 6 },
    side: { title: 'Side work for cash', hours: 8 },
    fit: { title: 'Run before work', hours: 6 },
  }[kind];
  if (needsCar) def.hours = jobHours(g, def.hours);
  g.tasks.push({
    id: uid(g, 'task'),
    kind,
    ...def,
    done: 0,
    ready: Math.max(g.day, needsCar ? c!.readyDay : g.day),
    car: needsCar ? c!.id : undefined,
  });
}
export function proInspect(g: GameState) {
  atHome(g);
  const c = getCar(g) ?? refuse('You need a car first.');
  if (c.readyDay > g.day) refuse('The car has not arrived yet.');
  pay(g, 'Repairs', K.proInspection, `Rally shop inspection, ${model(c).short}`, { car: c.id });
  reveal(g, c, 2);
  expose(g, c);
}
export function reveal(g: GameState, c: Car, err: number) {
  for (const k of COMPS) {
    const x = c.comps[k];
    if (x.err >= err) {
      x.err = err;
      x.known = clamp(x.cond + range(g, -err, err));
    }
  }
}
export function reshell(g: GameState, id: string) {
  atHome(g);
  const c = getCar(g, id) ?? refuse('No such car.');
  if (g.tasks.some((t) => t.kind === 'reshell')) refuse('You are already building a shell.');
  pay(g, 'Repairs', model(c).shell, `Caged replacement shell, ${model(c).short}`, { car: id });
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'reshell',
    title: `Move everything into the new shell`,
    hours: Math.round(130 - g.skills.mechanic * 0.5),
    done: 0,
    ready: g.day + int(g, 14, 28),
    car: id,
  });
}

/* ---------- Tires and spares ---------- */
export type TireDeal = 'new' | 'used' | 'winter';
export const tirePrice = (g: GameState, k: TireDeal, b: BrandId = 'lake') =>
  k === 'new' ? brandPrice(g, b) : Math.round(K.tire[k] * (k === 'used' ? 1 : dealFactor(g, 'tires')));
const TAKEOFFS: BrandId[] = ['lake', 'lake', 'corsa', 'corsa', 'auvergne', 'wheel'];
/** Takeoffs have been hot before. */
const cycles0 = (tread: number | null, origin: Tire['origin']) => (origin === 'used' ? Math.round((100 - (tread ?? 55)) / 6) : 0);
export function addTires(
  g: GameState,
  n: number,
  kind: Tire['kind'],
  origin: Tire['origin'],
  tread: number | null,
  cost: number,
  promo = false,
  brand?: BrandId,
): Tire[] {
  const out: Tire[] = [];
  for (let i = 0; i < n; i++) {
    const id = uid(g, 't');
    out.push({
      id,
      kind,
      origin,
      tread: Math.round(tread ?? range(g, ...K.tire.takeoffTread)),
      status: 'ok',
      bought: g.day,
      cost,
      promo,
      heat: cycles0(tread, origin),
      brand: brand ?? (kind === 'gravel' && origin === 'used' ? TAKEOFFS[(hash(`${g.seed}${id}`) >>> 0) % TAKEOFFS.length] : undefined),
    });
  }
  g.tires.push(...out);
  return out;
}
export function buyTires(g: GameState, k: TireDeal, n: number, markup = 1, b: BrandId = 'lake') {
  if (markup === 1) atHome(g);
  const p = Math.round(tirePrice(g, k, b) * markup);
  pay(g, 'Tires', p * n, `${n} ${k === 'new' ? brand(b).name : k === 'used' ? 'used gravel' : 'winter'} tire${n > 1 ? 's' : ''}`);
  // A discounted invoice voids a Crossroads claim, as in the real program.
  addTires(
    g,
    n,
    k === 'winter' ? 'winter' : 'gravel',
    k === 'used' ? 'used' : 'new',
    k === 'used' ? null : 100,
    p,
    k === 'new' && (b !== 'lake' || dealFactor(g, 'tires') === 1),
    k === 'new' ? b : undefined,
  );
}
export const tireResale = (t: Tire) =>
  t.status === 'dead' || t.origin === 'award'
    ? 0
    : Math.round(
        (t.tread / 100) *
          (t.kind === 'winter' && t.brand !== 'kitano' ? K.tire.winter : brandOf(t).price) *
          (1 - (t.heat ?? 0) * 0.008) *
          (t.brand === 'kitano' ? 0.9 : t.tread > 95 ? 0.4 : 0.18),
      );
export function sellTire(g: GameState, id: string) {
  atHome(g);
  const t = g.tires.find((x) => x.id === id) ?? refuse('No such tire.');
  const v = tireResale(t);
  if (v > 0) post(g, 'Tire sale', v, `Sold a ${t.tread}% ${t.kind} tire`);
  g.tires = g.tires.filter((x) => x.id !== id);
}
export function patchTire(g: GameState, id: string) {
  atHome(g);
  const t = g.tires.find((x) => x.id === id) ?? refuse('No such tire.');
  pay(g, 'Tires', 25, 'Tire repair');
  if (chance(g, 0.75)) t.status = 'ok';
  else {
    t.status = 'dead';
    mail(g, 'Tire shop', 'That one is done', 'The puncture is in the sidewall. We threw it on the pile.', 'bad');
  }
}
export const sparePrice = (g: GameState, c: Car | undefined, k: CompKey) =>
  Math.round(((c ? model(c).parts[k] : 800) * (k === 'chassis' ? 0.06 : k === 'engine' ? 0.14 : 0.36) * dealFactor(g, 'parts')) / 5) * 5;
export function buySpare(g: GameState, k: CompKey) {
  atHome(g);
  pay(g, 'Spares', sparePrice(g, getCar(g), k), `Spares: ${COMP[k].spare.toLowerCase()}`);
  g.spares[k]++;
}

/** Chance that a component causes trouble in the next 100 stage miles at normal pace. */
export function failChance(c: Car, k: CompKey, cond = c.comps[k].known, rough = 5, aggr = 1): number {
  const m = model(c);
  const h =
    COMP[k].hazard *
    2.5 *
    m.frail *
    (m.weak[k] ?? 1) *
    (0.35 + Math.exp((55 - cond) / 13)) *
    (0.5 + rough * 0.1) *
    aggr *
    (1 - c.prep * 0.3);
  return 1 - Math.exp(-h);
}
export function wearRate(c: Car, k: CompKey, e: { rough: number; hot?: number; sand?: number } = { rough: 5 }): number {
  const m = model(c);
  const rough = ['suspension', 'steering', 'chassis'].includes(k) ? 0.4 + e.rough * 0.12 : 0.75 + e.rough * 0.05;
  const heat = k === 'engine' || k === 'cooling' ? 1 + (e.sand ?? 0) * 0.6 + (e.hot ?? 0) * 0.5 : 1;
  return (
    ((COMP[k].wear * m.frail * (m.weak[k] ?? 1) * rough * heat * (k === 'chassis' ? rot(c) : 1)) / clamp(c.comps[k].quality, 0.5, 1.1)) *
    (k === 'steering' || k === 'suspension' ? 1 + c.twist * 0.008 : 1)
  );
}
/** Mean known condition weighted by how much each system matters, 0 to 100. */
export function readiness(c: Car): number {
  if (c.totalled || c.hold || c.project?.length) return 0;
  const v = COMPS.map((k) => c.comps[k].known);
  return Math.round(0.55 * (v.reduce((a, b) => a + b, 0) / v.length) + 0.45 * Math.min(...v));
}
/** Tread left, marked down for slow rubber. */
export const tireScore = (t: Tire, day = t.bought) =>
  t.tread - hardness(t, day) * 30 - (t.kind === 'gravel' ? brandOf(t).pace * 8 : t.brand === 'kitano' ? -25 : 0);
export function bestTires(g: GameState, kind: 'gravel' | 'winter', n: number, from = g.tires): Tire[] {
  return from
    .filter((t) => t.kind === kind && t.status === 'ok' && t.tread > 5)
    .sort((a, b) => tireScore(b, g.day) - tireScore(a, g.day))
    .slice(0, n);
}
