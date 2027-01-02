import { offerDeal } from './linked';
import type { CarModel } from '../data/cars';
import { rentalPlan } from '../data/rentals';
import { cancelRental } from './rental';
import { canCross, needsPassport, carTrip, lodgingBlock, pulls, roomSurge, tolls, transportBlock } from './travel';
import { ranchRules, SERIES_CODE, type RallyEvent } from '../data/events';
import { COMPS } from '../data/cars';
import { K, type Lodging, type Transport } from '../data/constants';
import { roadTo } from '../data/geo';
import { boss, car as getCar, dayRate, canPay, country, mail, pay, post, refuse, toUsd, uid } from './core';
import { calledOff, eventIn } from './editions';
import { DETOUR, RESTED, roomBill, stopBlock, stopsBack } from './road';
import { freshGear } from './gear';
import { lineFor } from './waitlist';
import { eventDates, fmtDay, isWorkday, yearOf } from './dates';
import { invite, leaveDays, personOf, tripWorkdays } from './people';
import { chance, clamp } from './rng';
import { DRIVER, lender, loans, needsDriver, semi, towMpg, upkeep } from './towing';
import { careOf, carePrice, dropCare, joinCare, shopName } from './care';
import { committed, leaveFor, ptoCost, tripUses } from './leave';
import { nDays } from './words';
import { bringRegulars, regularRate } from './pact';
import { booked, pitchMedia } from './media';
import { brandPrice, usual } from './tires';
import { model, wearRate } from './vehicles';
import type { Car, Entry, GameState } from './types';

/** The rally an entry is for, as it is that season. */
export const eventOf = (g: GameState, e: { event: string; season: number }): RallyEvent => eventIn(g, e.event, e.season);
export const route = (ev: RallyEvent, level: Entry['level']) => (level === 'national' && ev.national ? ev.national : ev.regional);
export const live = (e: Entry) => e.status === 'planned' || e.status === 'entered' || e.status === 'active';
export const deadlines = (ev: RallyEvent, start: number) => ({
  open: start - 75,
  late: start - ev.lateDays,
  close: start - ev.closeDays,
  refund: start - ev.refundDays,
});
/** Organizers knock a fifth off for people who stood in the woods for them. Good for one entry within 14 months. */
export const volunteered = (g: GameState, event: string) => g.vols?.[event] !== undefined && g.day - g.vols[event] < 430;
export { calledOff };
export const entryFee = (g: GameState, ev: RallyEvent, level: Entry['level'], start: number) => {
  const r = route(ev, level);
  return Math.round(toUsd(g.day >= deadlines(ev, start).late ? r.late : r.fee, ev.country) * (volunteered(g, ev.id) ? 0.8 : 1));
};

/** Towing hours one way, including fuel and rest stops. */
export function towTime(g: GameState, ev: RallyEvent, t: Transport = 'owned') {
  const r = roadTo(g.home, ev);
  const h = pulls(t) ? r.hours * (t === 'owned' && semi(g) ? 1.2 : 1.14) : t === 'plated' ? r.hours * 1.1 : carTrip(g, ev).hours;
  const border = ev.country !== country(g) ? 0.8 : 0;
  return { miles: r.miles, hours: h + Math.floor(h / 4) * 0.4 + border };
}
const EVENING = 6,
  FULL = 13;
/** Hours available before recce opens. Multi-day rallies open recce in the morning, one-day rallies at noon. */
export function outboundHours(start: number, multi: boolean, depart: number, afterWork: boolean): number {
  const recce = start - 1;
  if (depart > recce) return -99;
  let h = multi ? 2 : 5;
  if (depart === recce) return afterWork ? -8 : h;
  for (let d = depart; d < recce; d++) h += d === depart && afterWork ? EVENING : FULL;
  return h;
}
export interface TripCheck {
  hours: number;
  miles: number;
  have: number;
  slack: number;
  late: boolean;
  impossible: boolean;
  backHave: number;
  backTight: boolean;
  backImpossible: boolean;
  stopNo?: string;
  nights: number;
  drivers: number;
  hired: boolean;
  fatigueOut: number;
  fatigueBack: number;
}
export function checkTrip(g: GameState, e: Entry): TripCheck {
  const ev = eventOf(g, e),
    t = towTime(g, ev, e.transport),
    days = route(ev, e.level).days;
  const have = outboundHours(e.start, days > 1, e.depart, e.afterWork);
  const people = 2 + e.crew.length,
    easy = 4 + FULL * (e.back - e.end),
    leg = { hours: t.hours, slack: have - t.hours, fly: e.transport === 'car' && carTrip(g, ev).fly, people };
  const stopNo = stopBlock(e, leg),
    out = !!e.stop && !stopNo,
    home = out && stopsBack(e, leg, easy);
  const slack = leg.slack - (out ? DETOUR : 0);
  // Nobody else in the team can drive a tractor trailer, and a hired driver does all of it while you sleep in the back.
  const big = e.transport === 'owned' && semi(g),
    hired = needsDriver(g, e.transport),
    drivers = big ? 1 : 1 + (e.codriver ? 1 : 0) + Math.min(2, e.crew.length);
  const hard = 9 + 20 * (e.back - e.end);
  const tired = (h: number, avail: number) =>
    clamp(((h * 1.5) / Math.sqrt(drivers)) * (h / Math.max(avail, 0.5) > 0.8 ? 1.5 : 1) * (hired ? 0.35 : 1), 0, 60);
  return {
    hours: t.hours,
    miles: t.miles,
    have,
    slack,
    late: slack < 0,
    impossible: slack < -9,
    backHave: easy,
    backTight: t.hours > easy,
    backImpossible: t.hours > hard,
    stopNo,
    nights: Number(out) + Number(home),
    drivers,
    hired,
    fatigueOut: tired(t.hours, have) * (out ? RESTED : 1),
    fatigueBack: tired(t.hours, easy) * (home ? RESTED : 1),
  };
}
/** The least time off that still makes recce and gets home without driving through the night. */
export function defaultTrip(g: GameState, ev: RallyEvent, level: Entry['level'], start: number, end: number) {
  const t = towTime(g, ev).hours,
    multi = route(ev, level).days > 1,
    c = country(g);
  let depart = start - 1,
    afterWork = false;
  for (let back = 1; back < 12; back++) {
    const d = start - back;
    if (isWorkday(d, c) && outboundHours(start, multi, d, true) >= t + 0.5) {
      depart = d;
      afterWork = true;
      break;
    }
    if (outboundHours(start, multi, d, false) >= t + 0.5) {
      depart = d;
      afterWork = false;
      break;
    }
  }
  let home = end;
  while (4 + FULL * (home - end) < t) home++;
  return { depart, afterWork, back: home };
}

export interface CostLine {
  key: 'entry' | 'rental' | 'fuel' | 'rig' | 'lodging' | 'food' | 'rallyfuel' | 'tires' | 'maintenance' | 'crew' | 'other' | 'setup';
  label: string;
  amt: number;
  detail: string;
  /** Paid with the entry, and not again at the next rally. */
  once?: true;
}
export interface Estimate {
  lines: CostLine[];
  total: number;
  cash: number;
  workdays: number;
  ptoDays: number;
  check: TripCheck;
  nights: number;
  people: number;
  roundTrip: number;
  tiresUsed: number;
  hoursAway: number;
  fee: number;
}
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const RIG_LINE: Record<Transport, [string, string]> = {
  owned: ['Tow rig upkeep', 'Tires, oil, bearings'],
  borrowed: ['Thanks for the loan', 'Full tank and a case of beer'],
  rented: ['Truck and trailer rental', ''],
  shared: ['Share of their trailer', 'Tires and bearings, split'],
  hauler: ['Transporter', 'Door to door, both ways'],
  plated: ['Upkeep', ''],
  car: ['Upkeep', ''],
};
export function lodgingNight(l: Lodging, people: number): number {
  return l === 'truck'
    ? 0
    : l === 'friends'
      ? K.hostGift
      : l === 'house'
        ? Math.ceil(people / 7) * K.houseNight
        : l === 'camp'
          ? K.campNight
          : l === 'motel'
            ? Math.ceil(people / 3) * K.motelRoom
            : people * K.hotelRoom;
}
export function haulCost(g: GameState, ev: RallyEvent, miles: number, days: number, t: Transport, people = 2) {
  if (t === 'car' || t === 'hauler')
    return { fuel: carTrip(g, ev, people).cost, rig: t === 'car' ? 0 : Math.round(260 + miles * 2 * 1.35) };
  const home = country(g);
  const price = ev.country === home ? K.fuel[home] : (K.fuel.US + K.fuel.CA) / 2;
  if (t === 'shared') return { fuel: Math.round((((miles * 2) / 9.5) * price) / 2), rig: Math.round(60 + miles * 2 * 0.1) };
  if (t === 'plated') return { fuel: Math.round(((miles * 2) / K.transitMpg) * price), rig: 0 };
  const fuel = Math.round(((miles * 2) / towMpg(g, t)) * price);
  const rig = Math.round(
    t === 'owned'
      ? miles * 2 * upkeep(g) + (needsDriver(g, t) ? miles * 2 * DRIVER.mile + days * DRIVER.day : 0)
      : t === 'borrowed'
        ? K.borrowThanks
        : days * K.rentPerDay + miles * 2 * K.rentPerMile,
  );
  return { fuel, rig };
}
export function estimate(g: GameState, e: Entry): Estimate {
  const ev = eventOf(g, e),
    r = route(ev, e.level),
    check = checkTrip(g, e);
  const c = getCar(g, e.car) ?? getCar(g),
    m = c ? model(c) : null;
  const crew = e.crew.map((id) => personOf(g, id)!).filter(Boolean),
    co = personOf(g, e.codriver);
  const people = (co || !ranchRules(ev) ? 2 : 1) + crew.length;
  const nights = e.back - e.depart,
    days = nights + 1;
  const workdays = leaveDays(g, e),
    shut = boss(g) ? tripWorkdays(g, e) : 0;
  const haul = haulCost(g, ev, check.miles, days, e.transport, people),
    full = !!e.rental && rentalPlan(e.rental.kind).full;
  const surge =
    e.lodging === 'camp' || e.lodging === 'friends'
      ? 1
      : roomSurge(e.depart - (e.bookedDay >= 0 ? e.bookedDay : Math.min(g.day, e.depart - (e.status === 'active' ? 45 : 0))));
  const lodge = Math.round(lodgingNight(e.lodging, people) * nights * surge);
  const food = people * days * K.foodPerDay;
  const share = co ? co.share : 0;
  const listFee = entryFee(g, ev, e.level, e.start);
  const fee = e.paidDay >= 0 ? e.fee : listFee;
  const rallyfuel = full ? 0 : Math.round((r.miles / (m?.stageMpg ?? 7) + ev.transit / K.transitMpg) * K.rallyFuel);
  const crewPay = crew.concat(co ? [co] : []).reduce((s, p) => s + (p.pay === 'dayrate' ? regularRate(g, p, e) * (r.days + 1) : p.rate), 0);
  const wearT = (r.miles / 100) * (ev.surface.snow > 0.5 ? 34 : ev.surface.sand > 0.5 ? 32 : 40 + ev.rough * 5) * (m?.tireWear ?? 1) * 4;
  const tiresUsed = wearT / 100;
  const tires = full ? 0 : Math.round(tiresUsed * (ev.surface.snow > 0.5 ? K.tire.winter : brandPrice(g, usual(g)) * 0.79));
  const maintenance = e.rental
    ? 0
    : c && m
      ? Math.round(
          COMPS.reduce((s, k) => s + ((wearRate(c, k, { rough: ev.rough, sand: ev.surface.sand }) * r.miles) / 100 / 100) * m.parts[k], 0),
        )
      : Math.round(r.miles * 4);
  const lines: CostLine[] = [
    {
      key: 'entry',
      label: 'Entry fee',
      amt: fee,
      detail:
        e.paidDay >= 0
          ? 'Paid'
          : volunteered(g, ev.id)
            ? 'With a fifth off for volunteering'
            : g.day >= deadlines(ev, e.start).late
              ? 'Late rate'
              : 'Early rate',
    },
    ...(e.rental
      ? [
          {
            key: 'rental' as const,
            label: 'Car rental',
            amt: e.rental.price,
            detail: `${money(e.rental.paid)} paid. ${money(e.rental.deposit)} deposit on top`,
          },
        ]
      : []),
    {
      key: 'fuel',
      label: pulls(e.transport)
        ? 'Towing fuel'
        : carTrip(g, ev).fly && e.transport !== 'plated'
          ? 'Flights and a hire car'
          : 'Fuel to get there',
      amt: haul.fuel,
      detail:
        pulls(e.transport) && e.transport !== 'shared'
          ? `${(check.miles * 2).toLocaleString()} mi at ${towMpg(g, e.transport)} mpg`
          : e.transport === 'shared'
            ? 'Your half of the diesel'
            : `${(check.miles * 2).toLocaleString()} mi`,
    },
    {
      key: 'rig',
      label: needsDriver(g, e.transport) ? 'Tow rig upkeep and a driver' : RIG_LINE[e.transport][0],
      amt: haul.rig,
      detail: needsDriver(g, e.transport)
        ? 'Somebody with a commercial license'
        : e.transport === 'rented'
          ? `${nDays(days)} plus mileage`
          : RIG_LINE[e.transport][1],
    },
    {
      key: 'lodging',
      label: 'Lodging',
      amt: lodge,
      detail: `${nights} night${nights === 1 ? '' : 's'}, ${people} people${surge > 1 ? `, booked late, ${Math.round((surge - 1) * 100)}% extra` : ''}`,
    },
    { key: 'food', label: 'Food', amt: food, detail: `${people} people, ${nDays(days)}` },
    { key: 'rallyfuel', label: 'Rally fuel', amt: rallyfuel, detail: `${Math.round(r.miles)} stage, ${ev.transit} transit mi` },
    { key: 'crew', label: 'Crew', amt: crewPay, detail: crewPay ? 'Pay and travel money' : 'Volunteers' },
    ...(booked(e) ? [{ key: 'other' as const, label: 'Media', amt: booked(e)!.price, detail: booked(e)!.who }] : []),
    { key: 'tires', label: 'Tire wear', amt: tires, detail: `About ${tiresUsed.toFixed(1)} tires` },
    { key: 'maintenance', label: 'Expected maintenance', amt: maintenance, detail: c ? 'Wear on this car, no surprises' : 'Typical car' },
    {
      key: 'other',
      label: 'Sundries',
      amt: K.sundries + (ev.country !== country(g) ? 45 : 0),
      detail: ev.country !== country(g) ? 'Timing kit, border paperwork' : 'Timing kit, tape, ice',
    },
  ];
  if (check.nights)
    lines.push({
      key: 'lodging',
      label: 'Motel on the way',
      amt: roomBill(people) * check.nights,
      detail: check.nights > 1 ? 'One night each way' : 'One night, on the way there',
    });
  const care = careOf(e);
  if (care)
    lines.push({ key: 'crew', label: 'Prep shop', amt: carePrice(g, e, care.id), detail: `${shopName(g)}, ${care.name.toLowerCase()}` });
  if (e.shared && !care && !full)
    lines.push({ key: 'crew', label: 'Shared mechanic', amt: K.sharedCrew, detail: 'Half of somebody, when their own car is not on fire' });
  const toll = tolls(g, ev, e.transport);
  if (toll) lines.push({ key: 'other', label: 'Tolls', amt: toll, detail: 'Both ways, estimated' });
  if (share > 0)
    lines.push({
      key: 'crew',
      label: 'Co-driver contribution',
      amt: -Math.round(fee * share),
      detail: `${Math.round(share * 100)}% of entry`,
    });
  if (shut)
    lines.push({ key: 'other', label: 'Shop closed', amt: shut * dayRate(g), detail: `${shut} workday${shut === 1 ? '' : 's'} of income` });
  if (e.paidDay < 0 && !licensed(g, ev, e.start))
    lines.push({
      key: 'setup',
      label: `${SERIES_CODE[ev.series]} license`,
      amt: K.license[ev.series],
      detail: `Once a year, for every ${SERIES_CODE[ev.series]} rally in ${yearOf(e.start)}`,
      once: true,
    });
  if (e.paidDay < 0 && !g.gear)
    lines.push({
      key: 'setup',
      label: 'Your safety gear',
      amt: K.safetyGear,
      detail: 'Helmet, head restraint, suit, gloves, shoes. Yours to keep',
      once: true,
    });
  // Bought for this trip and paid for, so it stays part of what the trip costs.
  const bought = e.paidDay >= 0 ? (e.bill ?? []).slice(1) : [];
  for (const b of bought)
    lines.push({
      key: 'setup',
      label: b.what === 'safety gear' ? 'Your safety gear' : b.what,
      amt: b.amt,
      detail: b.what === 'safety gear' ? 'Paid. Yours to keep' : `Paid. Good for the rest of ${yearOf(e.start)}`,
      once: true,
    });
  if (c && needsRestrictor(g, c, ev) && !c.novice)
    lines.push({
      key: 'setup',
      label: 'Novice restrictor',
      amt: K.noviceRestrictor,
      detail: 'Required on this car until you have four finishes',
    });
  const total = lines.reduce((s, l) => s + l.amt, 0);
  const paid = (e.paidDay >= 0 ? fee : 0) + bought.reduce((s, b) => s + b.amt, 0) + (e.rental?.paid ?? 0);
  for (let i = lines.length; i--;)
    if (!lines[i].amt && ['rig', 'tires', 'maintenance', 'rallyfuel'].includes(lines[i].key)) lines.splice(i, 1);
  return {
    lines,
    total,
    cash: total - paid,
    workdays,
    ptoDays: ptoCost(g, workdays),
    check,
    nights,
    people,
    roundTrip: check.miles * 2,
    tiresUsed,
    hoursAway: days * 24,
    fee,
  };
}
export const licensed = (g: GameState, ev: RallyEvent, start: number) => g.licenses[ev.series] === yearOf(start);
export function setupCost(g: GameState, ev: RallyEvent, e: Pick<Entry, 'start' | 'paidDay'>) {
  if (e.paidDay >= 0) return 0;
  return (g.gear ? 0 : K.safetyGear) + (licensed(g, ev, e.start) ? 0 : K.license[ev.series]);
}

/** What a trip would buy that the next one does not have to: gear once, a license once a year for each series, a restrictor once for each car. */
export function oneOffs(g: GameState, e: Entry): { key: string; amt: number }[] {
  const ev = eventOf(g, e),
    c = getCar(g, e.car) ?? getCar(g),
    out: { key: string; amt: number }[] = [];
  if (e.paidDay < 0 && !g.gear) out.push({ key: 'gear', amt: K.safetyGear });
  if (e.paidDay < 0 && !licensed(g, ev, e.start)) out.push({ key: `license:${ev.series}:${yearOf(e.start)}`, amt: K.license[ev.series] });
  if (c && needsRestrictor(g, c, ev) && !c.novice) out.push({ key: `restrictor:${c.id}`, amt: K.noviceRestrictor });
  return out;
}

/** A throwaway plan for showing estimates, with whoever has promised you the season already in it. Never stored. */
export function draft(g: GameState, eventId: string, season: number, level: Entry['level'] = 'regional'): Entry {
  const ev = eventIn(g, eventId, season),
    w = eventDates(ev, season),
    r = route(ev, level);
  const start = level === 'regional' && r.days < w.end - w.start + 1 ? w.end - r.days + 1 : w.start;
  const end = start + r.days - 1;
  const e: Entry = {
    id: 'draft',
    event: eventId,
    season,
    start,
    end,
    status: 'planned',
    level,
    car: g.activeCar,
    fee: 0,
    paidDay: -1,
    ...defaultTrip(g, ev, level, start, end),
    transport: g.rig ? 'owned' : 'rented',
    lodging: 'motel',
    codriver: null,
    crew: [],
    invites: {},
    pto: 'none',
    ptoAsk: -1,
    bookedDay: -1,
  };
  bringRegulars(g, e);
  joinCare(g, e);
  return e;
}
export function addPlan(g: GameState, eventId: string, season: number, level: Entry['level'], quiet = false): Entry {
  if (g.entries.some((e) => e.event === eventId && e.season === season && live(e))) refuse('That rally is already in your plan.');
  const e = draft(g, eventId, season, level);
  if (calledOff(g, eventId, season)) refuse('This rally is not running.');
  if (g.day > deadlines(eventOf(g, e), e.start).close) refuse('Entries for this rally have closed.');
  if (!quiet && g.entries.some((x) => live(x) && x.depart <= e.back && x.back >= e.depart))
    mail(g, 'Calendar', 'Two trips overlap', `${eventOf(g, e).name} overlaps with another plan. You can only start one of them.`, 'bad');
  e.id = uid(g, 'e');
  g.entries.push(e);
  g.entries.sort((a, b) => a.start - b.start);
  bringRegulars(g, e);
  joinCare(g, e);
  return e;
}
export function setLevel(g: GameState, e: Entry, level: Entry['level']) {
  if (e.status !== 'planned') refuse('You are already entered. Withdraw first.');
  if (level === e.level) return;
  if (e.rental) refuse(`${e.rental.who} priced the car for the ${e.level} entry. Cancel the rental first, then book it again.`);
  const d = draft(g, e.event, e.season, level);
  Object.assign(e, { level, start: d.start, end: d.end, depart: d.depart, afterWork: d.afterWork, back: d.back, pto: 'none' });
}
/** Rallies that count toward losing the restricted driver endorsement: finished, and at least 30 stage miles long. */
export const counted = (g: GameState) => (g.prior ?? 4) + g.reports.filter((r) => r.result === 'finished' && r.milesTotal >= 30).length;
export const restricted = (g: GameState) => counted(g) < 4;
/** Under 1.6 litres is exempt, apart from the quickest international cars, which are named in the rule. */
export const restrictable = (m: CarModel) => ['L4WD', 'O4WD', 'RC2'].includes(m.cls) && m.id !== 'rally3' && m.engine.includes('turbo');
/** Restricted drivers need a 30 mm restrictor in turbo cars over 1.6 litres, except Limited 2WD. USRA events only, and not at the ranch. */
export const needsRestrictor = (g: GameState, c: Car, ev: RallyEvent) =>
  ev.series === 'ARA' && !ranchRules(ev) && restricted(g) && restrictable(model(c));
export const finishes = (g: GameState) => g.reports.filter((r) => r.result === 'finished').length;
export function register(g: GameState, e: Entry, promo?: boolean) {
  const ev = eventOf(g, e),
    dl = deadlines(ev, e.start);
  if (e.status !== 'planned') refuse('You are already entered.');
  if (g.day < dl.open) refuse(`Entries open ${fmtDay(dl.open)}.`);
  if (g.day > dl.close) refuse('Entries have closed.');
  if (calledOff(g, e.event, e.season)) refuse('This rally is not running.');
  if (ev.series === 'ARA' && (g.suspended ?? 0) >= e.start)
    refuse(`Your USRA license is suspended until ${fmtDay(g.suspended!)}, ${yearOf(g.suspended!)}.`);
  if (e.level === 'national' && (g.ban ?? 0) > g.day) refuse('The stewards will not accept a national entry from you yet.');
  if (!g.cars.length && !e.rental) refuse('You need a car before you can enter.');
  if (!getCar(g, e.car)) e.car = g.activeCar;
  const line = lineFor(g, e);
  if (line && line.day <= g.day) refuse('The entry list is full and there is no time left for the waiting list.');
  const fee = entryFee(g, ev, e.level, e.start);
  const setup = setupCost(g, ev, e);
  if (!canPay(g, fee + setup)) refuse('You cannot cover the entry fee.');
  const bill: NonNullable<Entry['bill']> = [{ what: 'entry fee', amt: fee }];
  if (!licensed(g, ev, e.start)) bill.push({ what: `${SERIES_CODE[ev.series]} license`, amt: K.license[ev.series] });
  if (!g.gear) bill.push({ what: 'safety gear', amt: K.safetyGear });
  if (!g.gear) {
    pay(g, 'Safety & license', K.safetyGear, 'Helmet, head restraint, suit, gloves, shoes');
    g.gear = true;
    freshGear(g);
  }
  if (!licensed(g, ev, e.start)) {
    pay(g, 'Safety & license', K.license[ev.series], `${SERIES_CODE[ev.series]} competition license, ${yearOf(e.start)}`);
    g.licenses[ev.series] = yearOf(e.start);
  }
  pay(g, 'Entry fee', fee, `${ev.name}, ${e.level} entry`, { entry: e.id });
  if (volunteered(g, ev.id)) delete g.vols![ev.id];
  e.fee = fee;
  e.bill = bill;
  e.paidDay = g.day;
  e.status = 'entered';
  if (line) e.wait = line;
  if (e.bookedDay < 0) e.bookedDay = g.day;
  pitchMedia(g, e);
  if (needsPassport(g, ev) && !canCross(g, e.depart))
    mail(
      g,
      ev.name,
      'Bring a passport',
      g.passport
        ? 'Yours may not arrive before you leave. Check the trip on your calendar.'
        : 'This rally is across the border and you do not have one. You can apply from the trip on your calendar. It takes weeks.',
      'bad',
    );
  if (promo) g.promoYear = yearOf(e.start);
}
export function withdraw(g: GameState, e: Entry, quiet = false) {
  const ev = eventOf(g, e),
    dl = deadlines(ev, e.start);
  if (e.rental && (e.status === 'planned' || e.status === 'entered')) cancelRental(g, e);
  if (e.status === 'planned') {
    g.entries = g.entries.filter((x) => x !== e);
    return;
  }
  if (e.status !== 'entered') refuse('Too late to withdraw.');
  const back = refundNow(g, e);
  if (e.care) dropCare(g, e);
  if (back > 0) post(g, 'Refund', back, `${ev.name} withdrawal${g.day >= dl.late ? ', less penalty' : ''}`, { entry: e.id });
  for (const id of [...e.crew, e.codriver]) {
    const p = personOf(g, id);
    if (p) p.rel = clamp(p.rel - (e.depart - g.day < 10 ? 7 : 2));
  }
  e.status = 'withdrawn';
  if (!quiet) g.rep = clamp(g.rep - (g.day > dl.close ? 1.5 : 0));
}
export function refundNow(g: GameState, e: Entry): number {
  const ev = eventOf(g, e),
    dl = deadlines(ev, e.start);
  if (e.wait) return e.fee;
  if (g.day > dl.refund) return 0;
  return g.day >= dl.late ? Math.max(0, e.fee - toUsd(ev.refundFee, ev.country)) : e.fee;
}
export function ptoOdds(g: GameState, e: Entry): number {
  const need = ptoCost(g, tripWorkdays(g, e));
  if (need === 0) return 1;
  const notice = e.depart - g.day;
  const flex = { Low: -0.12, Moderate: 0.05, High: 0.2 }[g.job.flex];
  const recent = g.entries.filter((x) => x.id !== e.id && x.pto === 'approved' && Math.abs(x.depart - e.depart) < 35).length;
  if (g.standingWarn > g.day) return 0.15;
  return clamp(
    0.62 +
      flex +
      (g.standing - 60) * 0.006 +
      Math.min(notice, 45) * 0.0085 -
      Math.max(0, need - 3) * 0.07 -
      recent * 0.1 -
      (notice < 10 ? 0.3 : 0),
    0.05,
    0.98,
  );
}
export function askPto(g: GameState, e: Entry) {
  if (leaveDays(g, e) === 0) {
    e.pto = 'approved';
    return;
  }
  if (e.pto === 'asked') refuse('Your request is already in.');
  if (e.pto === 'denied') g.standing = clamp(g.standing - 5);
  e.pto = 'asked';
  e.ptoAsk = g.day + 2;
}
export function processPto(g: GameState) {
  for (const e of g.entries) {
    if (e.pto !== 'asked' || e.ptoAsk > g.day || !live(e)) continue;
    const name = eventOf(g, e).name;
    if (chance(g, ptoOdds(g, e))) {
      e.pto = 'approved';
      const { short } = leaveFor(g, tripUses(g, e), committed(g, e.id));
      mail(
        g,
        'Your manager',
        `Time off approved: ${fmtDay(e.depart)}`,
        short > 0
          ? `Approved for ${name}. You will be about ${nDays(short)} short, and that part will be unpaid.`
          : `Approved for ${name}. Is this the car thing again?`,
        short > 0 ? 'info' : 'good',
      );
      if (short > 0) g.standing = clamp(g.standing - short * 2);
    } else {
      e.pto = 'denied';
      if (offerDeal(g, e)) continue;
      mail(
        g,
        'Your manager',
        `Time off denied: ${fmtDay(e.depart)}`,
        `We need you here that week. You can ask again, move your dates, or make other plans for ${name}.`,
        'bad',
      );
    }
  }
}
export function changeTrip(
  g: GameState,
  e: Entry,
  patch: Partial<Pick<Entry, 'depart' | 'back' | 'afterWork' | 'transport' | 'lodging' | 'car' | 'stop' | 'shared'>>,
) {
  if (e.status !== 'planned' && e.status !== 'entered') refuse('The trip is already under way.');
  const was = tripWorkdays(g, e);
  const next = { ...e, ...patch };
  if (next.depart < g.day) refuse('That day has passed.');
  if (patch.car && e.rental && patch.car !== e.car) refuse('Cancel the rental first.');
  if (patch.transport && patch.transport !== e.transport) {
    const no = transportBlock(g, e, eventOf(g, e), patch.transport);
    if (no) refuse(`${no}.`);
  }
  if (patch.lodging && patch.lodging !== e.lodging) {
    const no = lodgingBlock(g, next, eventOf(g, e), patch.lodging);
    if (no) refuse(`${no}.`);
    next.bookedDay = e.status === 'entered' ? g.day : -1;
  }
  if (next.lodging === 'truck' && lodgingBlock(g, next, eventOf(g, e), 'truck')) next.lodging = 'motel';
  if (patch.transport === 'borrowed' && e.transport !== 'borrowed' && borrowsLeft(g, e.id) <= 0)
    refuse(`${lender(g).name.split(' ')[0]} is not lending you the truck again any time soon.`);
  if (!isWorkday(next.depart, country(g))) next.afterWork = false;
  Object.assign(e, next);
  if (
    (patch.depart !== undefined || patch.back !== undefined || patch.afterWork !== undefined) &&
    tripWorkdays(g, e) !== was &&
    e.pto !== 'none'
  )
    e.pto = 'none';
}
/** Loans the truck's owner still has patience for, after the ones already planned. */
export const borrowsLeft = (g: GameState, except?: string) =>
  loans(g) -
  g.entries.filter((x) => x.id !== except && x.transport === 'borrowed' && (x.status === 'planned' || x.status === 'entered')).length;
export function ask(g: GameState, e: Entry, id: string) {
  if (e.invites[id]) refuse('You already asked.');
  if (!live(e)) refuse('That trip is over.');
  invite(g, e, id);
}
/** The rally everything on screen means by "next": one you have entered, and only then one you are thinking about. */
export const nextEntry = (g: GameState) =>
  g.entries.find((e) => (e.status === 'entered' && e.start >= g.day) || e.status === 'active') ??
  g.entries.find((e) => e.status === 'planned' && e.start >= g.day);
export type TripPatch = Partial<Pick<Entry, 'depart' | 'back' | 'afterWork' | 'transport' | 'lodging'>>;
/** What a change to a trip would do to its price and the days off it needs, without making it. */
export function whatIf(g: GameState, e: Entry, patch: TripPatch, now = estimate(g, e)): { cost: number; pto: number } {
  const next = { ...e, ...patch };
  if (patch.lodging && patch.lodging !== e.lodging) next.bookedDay = e.status === 'entered' ? g.day : -1;
  if (!isWorkday(next.depart, country(g))) next.afterWork = false;
  const x = estimate(g, next);
  return { cost: x.total - now.total, pto: x.ptoDays - now.ptoDays };
}
