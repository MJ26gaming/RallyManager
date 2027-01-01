import { EVENT_BY_ID, SERIES_CODE, type RallyEvent } from '../data/events';
import { COMPS } from '../data/cars';
import { K, type Lodging, type Transport } from '../data/constants';
import { road } from '../data/geo';
import { boss, car as getCar, dayRate, canPay, country, mail, pay, post, refuse, toUsd, uid } from './core';
import { eventDates, fmtDay, isWorkday, yearOf } from './dates';
import { invite, leaveDays, personOf, tripWorkdays } from './people';
import { chance, clamp } from './rng';
import { lender, loans, towMpg, upkeep } from './towing';
import { booked, pitchMedia } from './media';
import { brandPrice, usual } from './tires';
import { model, wearRate } from './vehicles';
import type { Car, Entry, GameState } from './types';

export const eventOf = (e: { event: string }): RallyEvent => EVENT_BY_ID[e.event];
export const route = (ev: RallyEvent, level: Entry['level']) => (level === 'national' && ev.national ? ev.national : ev.regional);
export const live = (e: Entry) => e.status === 'planned' || e.status === 'entered' || e.status === 'active';
export const deadlines = (ev: RallyEvent, start: number) => ({ open: start - 75, late: start - ev.lateDays, close: start - ev.closeDays, refund: start - ev.refundDays });
export const entryFee = (g: GameState, ev: RallyEvent, level: Entry['level'], start: number) => {
  const r = route(ev, level);
  return toUsd(g.day >= deadlines(ev, start).late ? r.late : r.fee, ev.country);
};

/** Towing hours one way, including fuel and rest stops. */
export function towTime(g: GameState, ev: RallyEvent) {
  const r = road(g.home, ev.id);
  const h = r.hours * 1.14;
  const border = ev.country !== country(g) ? 0.8 : 0;
  return { miles: r.miles, hours: h + Math.floor(h / 4) * 0.4 + border };
}
const EVENING = 6, FULL = 13;
/** Hours available before recce opens. Multi-day rallies open recce in the morning, one-day rallies at noon. */
export function outboundHours(start: number, multi: boolean, depart: number, afterWork: boolean): number {
  const recce = start - 1;
  if (depart > recce) return -99;
  let h = multi ? 2 : 5;
  if (depart === recce) return afterWork ? -8 : h;
  for (let d = depart; d < recce; d++) h += d === depart && afterWork ? EVENING : FULL;
  return h;
}
export interface TripCheck { hours: number; miles: number; have: number; slack: number; late: boolean; impossible: boolean; backHave: number; backTight: boolean; backImpossible: boolean; drivers: number; fatigueOut: number; fatigueBack: number }
export function checkTrip(g: GameState, e: Entry): TripCheck {
  const ev = eventOf(e), t = towTime(g, ev), days = route(ev, e.level).days;
  const have = outboundHours(e.start, days > 1, e.depart, e.afterWork);
  const slack = have - t.hours;
  const drivers = 1 + (e.codriver ? 1 : 0) + Math.min(2, e.crew.length);
  const easy = 4 + FULL * (e.back - e.end), hard = 9 + 20 * (e.back - e.end);
  const tired = (h: number, avail: number) => clamp((h * 1.5 / Math.sqrt(drivers)) * (h / Math.max(avail, 0.5) > 0.8 ? 1.5 : 1), 0, 60);
  return {
    hours: t.hours, miles: t.miles, have, slack, late: slack < 0, impossible: slack < -9, backHave: easy, backTight: t.hours > easy, backImpossible: t.hours > hard, drivers,
    fatigueOut: tired(t.hours, have), fatigueBack: tired(t.hours, easy),
  };
}
/** The least time off that still makes recce and gets home without driving through the night. */
export function defaultTrip(g: GameState, ev: RallyEvent, level: Entry['level'], start: number, end: number) {
  const t = towTime(g, ev).hours, multi = route(ev, level).days > 1, c = country(g);
  let depart = start - 1, afterWork = false;
  for (let back = 1; back < 12; back++) {
    const d = start - back;
    if (isWorkday(d, c) && outboundHours(start, multi, d, true) >= t + 0.5) { depart = d; afterWork = true; break; }
    if (outboundHours(start, multi, d, false) >= t + 0.5) { depart = d; afterWork = false; break; }
  }
  let home = end;
  while (4 + FULL * (home - end) < t) home++;
  return { depart, afterWork, back: home };
}

export interface CostLine { key: 'entry' | 'fuel' | 'rig' | 'lodging' | 'food' | 'rallyfuel' | 'tires' | 'maintenance' | 'crew' | 'other' | 'setup'; label: string; amt: number; detail: string }
export interface Estimate {
  lines: CostLine[]; total: number; cash: number; workdays: number; ptoDays: number; check: TripCheck; nights: number; people: number; roundTrip: number; tiresUsed: number; hoursAway: number; fee: number;
}
export const ptoCost = (g: GameState, workdays: number) => (boss(g) ? 0 : g.job.flex === 'High' ? Math.ceil(workdays) / 2 : workdays);
export function lodgingNight(l: Lodging, people: number): number {
  return l === 'truck' ? 0 : l === 'camp' ? K.campNight : l === 'motel' ? Math.ceil(people / 3) * K.motelRoom : people * K.hotelRoom;
}
export function haulCost(g: GameState, ev: RallyEvent, miles: number, days: number, t: Transport) {
  const home = country(g);
  const price = ev.country === home ? K.fuel[home] : (K.fuel.US + K.fuel.CA) / 2;
  const fuel = Math.round((miles * 2 / towMpg(g, t)) * price);
  const rig = Math.round(t === 'owned' ? miles * 2 * upkeep(g) : t === 'borrowed' ? K.borrowThanks : days * K.rentPerDay + miles * 2 * K.rentPerMile);
  return { fuel, rig };
}
export function estimate(g: GameState, e: Entry): Estimate {
  const ev = eventOf(e), r = route(ev, e.level), check = checkTrip(g, e);
  const c = getCar(g, e.car) ?? getCar(g), m = c ? model(c) : null;
  const crew = e.crew.map((id) => personOf(g, id)!).filter(Boolean), co = personOf(g, e.codriver);
  const people = 2 + crew.length;
  const nights = e.back - e.depart, days = nights + 1;
  const workdays = leaveDays(g, e), shut = boss(g) ? tripWorkdays(g, e) : 0;
  const haul = haulCost(g, ev, check.miles, days, e.transport);
  const surge = e.depart - g.day < 14 && e.status !== 'active' ? 1.2 : 1;
  const lodge = Math.round(lodgingNight(e.lodging, people) * nights * surge);
  const food = people * days * K.foodPerDay;
  const share = co ? co.share : 0;
  const listFee = entryFee(g, ev, e.level, e.start);
  const fee = e.paidDay >= 0 ? e.fee : listFee;
  const rallyfuel = Math.round((r.miles / (m?.stageMpg ?? 7) + ev.transit / K.transitMpg) * K.rallyFuel);
  const crewPay = crew.concat(co ? [co] : []).reduce((s, p) => s + (p.pay === 'dayrate' ? p.rate * (r.days + 1) : p.rate), 0);
  const wearT = (r.miles / 100) * (ev.surface.snow > 0.5 ? 34 : ev.surface.sand > 0.5 ? 32 : 40 + ev.rough * 5) * (m?.tireWear ?? 1) * 4;
  const tiresUsed = wearT / 100;
  const tires = Math.round(tiresUsed * (ev.surface.snow > 0.5 ? K.tire.winter : brandPrice(g, usual(g)) * 0.79));
  const maintenance = c && m ? Math.round(COMPS.reduce((s, k) => s + (wearRate(c, k, { rough: ev.rough, sand: ev.surface.sand }) * r.miles / 100 / 100) * m.parts[k], 0)) : Math.round(r.miles * 4);
  const lines: CostLine[] = [
    { key: 'entry', label: 'Entry fee', amt: fee, detail: e.paidDay >= 0 ? 'Paid' : g.day >= deadlines(ev, e.start).late ? 'Late rate' : 'Early rate' },
    { key: 'fuel', label: 'Towing fuel', amt: haul.fuel, detail: `${(check.miles * 2).toLocaleString()} mi at ${towMpg(g, e.transport)} mpg` },
    { key: 'rig', label: e.transport === 'rented' ? 'Truck and trailer rental' : e.transport === 'borrowed' ? 'Thanks for the loan' : 'Tow rig upkeep', amt: haul.rig, detail: e.transport === 'rented' ? `${days} days plus mileage` : e.transport === 'borrowed' ? 'Full tank and a case of beer' : 'Tires, oil, bearings' },
    { key: 'lodging', label: 'Lodging', amt: lodge, detail: `${nights} night${nights === 1 ? '' : 's'}, ${people} people` },
    { key: 'food', label: 'Food', amt: food, detail: `${people} people, ${days} days` },
    { key: 'rallyfuel', label: 'Rally fuel', amt: rallyfuel, detail: `${Math.round(r.miles)} stage, ${ev.transit} transit mi` },
    { key: 'crew', label: 'Crew', amt: crewPay, detail: crewPay ? 'Pay and travel money' : 'Volunteers' },
    ...(booked(e) ? [{ key: 'other' as const, label: 'Media', amt: booked(e)!.price, detail: booked(e)!.who }] : []),
    { key: 'tires', label: 'Tire wear', amt: tires, detail: `About ${tiresUsed.toFixed(1)} tires` },
    { key: 'maintenance', label: 'Expected maintenance', amt: maintenance, detail: c ? 'Wear on this car, no surprises' : 'Typical car' },
    { key: 'other', label: 'Sundries', amt: K.sundries + (ev.country !== country(g) ? 45 : 0), detail: ev.country !== country(g) ? 'Timing kit, border paperwork' : 'Timing kit, tape, ice' },
  ];
  if (share > 0) lines.push({ key: 'crew', label: 'Co-driver contribution', amt: -Math.round(fee * share), detail: `${Math.round(share * 100)}% of entry` });
  if (shut) lines.push({ key: 'other', label: 'Shop closed', amt: shut * dayRate(g), detail: `${shut} workday${shut === 1 ? '' : 's'} of income` });
  const setup = setupCost(g, ev, e);
  if (setup) lines.push({ key: 'setup', label: 'License and safety gear', amt: setup, detail: g.gear ? 'Annual license' : 'Needed before your first entry' });
  if (c && needsRestrictor(g, c, ev) && !c.novice) lines.push({ key: 'setup', label: 'Novice restrictor', amt: K.noviceRestrictor, detail: 'Required on this car until you have four finishes' });
  const total = lines.reduce((s, l) => s + l.amt, 0);
  const paid = e.paidDay >= 0 ? fee : 0;
  return { lines, total, cash: total - paid, workdays, ptoDays: ptoCost(g, workdays), check, nights, people, roundTrip: check.miles * 2, tiresUsed, hoursAway: days * 24, fee };
}
export const licensed = (g: GameState, ev: RallyEvent, start: number) => g.licenses[ev.series] === yearOf(start);
export function setupCost(g: GameState, ev: RallyEvent, e: Pick<Entry, 'start' | 'paidDay'>) {
  if (e.paidDay >= 0) return 0;
  return (g.gear ? 0 : K.safetyGear) + (licensed(g, ev, e.start) ? 0 : K.license[ev.series]);
}

/** A throwaway plan for showing estimates. Never stored. */
export function draft(g: GameState, eventId: string, season: number, level: Entry['level'] = 'regional'): Entry {
  const ev = EVENT_BY_ID[eventId], w = eventDates(ev, season), r = route(ev, level);
  const start = level === 'regional' && r.days < w.end - w.start + 1 ? w.end - r.days + 1 : w.start;
  const end = start + r.days - 1;
  return {
    id: 'draft', event: eventId, season, start, end, status: 'planned', level, car: g.activeCar, fee: 0, paidDay: -1, ...defaultTrip(g, ev, level, start, end),
    transport: g.rig ? 'owned' : 'rented', lodging: 'motel', codriver: null, crew: [], invites: {}, pto: 'none', ptoAsk: -1, bookedDay: -1,
  };
}
export function addPlan(g: GameState, eventId: string, season: number, level: Entry['level']): Entry {
  if (g.entries.some((e) => e.event === eventId && e.season === season && live(e))) refuse('That rally is already in your plan.');
  const e = draft(g, eventId, season, level);
  if (g.day > deadlines(eventOf(e), e.start).close) refuse('Entries for this rally have closed.');
  if (g.entries.some((x) => live(x) && x.depart <= e.back && x.back >= e.depart)) mail(g, 'Calendar', 'Two trips overlap', `${eventOf(e).name} overlaps with another plan. You can only start one of them.`, 'bad');
  e.id = uid(g, 'e');
  g.entries.push(e);
  g.entries.sort((a, b) => a.start - b.start);
  return e;
}
export function setLevel(g: GameState, e: Entry, level: Entry['level']) {
  if (e.status !== 'planned') refuse('You are already entered. Withdraw first.');
  const d = draft(g, e.event, e.season, level);
  Object.assign(e, { level, start: d.start, end: d.end, depart: d.depart, afterWork: d.afterWork, back: d.back, pto: 'none' });
}
/** Rallies that count toward losing the restricted driver endorsement: finished, and at least 30 stage miles long. */
export const counted = (g: GameState) => (g.prior ?? 4) + g.reports.filter((r) => r.result === 'finished' && r.milesTotal >= 30).length;
export const restricted = (g: GameState) => counted(g) < 4;
/** Restricted drivers need a 30 mm restrictor in turbo cars over 1.6 litres, except Limited 2WD. SRU events only. */
export const needsRestrictor = (g: GameState, c: Car, ev: RallyEvent) => ev.series === 'ARA' && restricted(g) && ['L4WD', 'O4WD'].includes(model(c).cls) && model(c).engine.includes('turbo');
export const finishes = (g: GameState) => g.reports.filter((r) => r.result === 'finished').length;
export function register(g: GameState, e: Entry, promo?: boolean) {
  const ev = eventOf(e), dl = deadlines(ev, e.start);
  if (e.status !== 'planned') refuse('You are already entered.');
  if (g.day < dl.open) refuse(`Entries open ${fmtDay(dl.open)}.`);
  if (g.day > dl.close) refuse('Entries have closed.');
  if (ev.series === 'ARA' && (g.suspended ?? 0) >= e.start) refuse(`Your SRU license is suspended until ${fmtDay(g.suspended!)}, ${yearOf(g.suspended!)}.`);
  if (e.level === 'national' && (g.ban ?? 0) > g.day) refuse('The stewards will not accept a national entry from you yet.');
  if (!g.cars.length) refuse('You need a car before you can enter.');
  if (!getCar(g, e.car)) e.car = g.activeCar;
  const fee = entryFee(g, ev, e.level, e.start);
  const setup = setupCost(g, ev, e);
  if (!canPay(g, fee + setup)) refuse('You cannot cover the entry fee.');
  if (!g.gear) { pay(g, 'Safety & license', K.safetyGear, 'Helmet, head restraint, suit, gloves, shoes'); g.gear = true; }
  if (!licensed(g, ev, e.start)) { pay(g, 'Safety & license', K.license[ev.series], `${SERIES_CODE[ev.series]} competition license, ${yearOf(e.start)}`); g.licenses[ev.series] = yearOf(e.start); }
  pay(g, 'Entry fee', fee, `${ev.name}, ${e.level} entry`, { entry: e.id });
  e.fee = fee; e.paidDay = g.day; e.status = 'entered';
  pitchMedia(g, e);
  if (promo) g.promoYear = yearOf(e.start);
}
export function withdraw(g: GameState, e: Entry, quiet = false) {
  const ev = eventOf(e), dl = deadlines(ev, e.start);
  if (e.status === 'planned') { g.entries = g.entries.filter((x) => x !== e); return; }
  if (e.status !== 'entered') refuse('Too late to withdraw.');
  const back = refundNow(g, e);
  if (back > 0) post(g, 'Refund', back, `${ev.name} withdrawal${g.day >= dl.late ? ', less penalty' : ''}`, { entry: e.id });
  for (const id of [...e.crew, e.codriver]) { const p = personOf(g, id); if (p) p.rel = clamp(p.rel - (e.depart - g.day < 10 ? 7 : 2)); }
  e.status = 'withdrawn';
  if (!quiet) g.rep = clamp(g.rep - (g.day > dl.close ? 1.5 : 0));
}
export function refundNow(g: GameState, e: Entry): number {
  const ev = eventOf(e), dl = deadlines(ev, e.start);
  if (g.day > dl.refund) return 0;
  return g.day >= dl.late ? Math.max(0, e.fee - toUsd(ev.refundFee, ev.country)) : e.fee;
}
/** PTO already promised to other approved trips and training, up to a date. */
export function ptoHeld(g: GameState, except?: string): number {
  let n = 0;
  for (const e of g.entries) if (e.id !== except && (e.status === 'entered' || e.status === 'planned') && e.pto === 'approved' && e.depart >= g.day) n += ptoCost(g, tripWorkdays(g, e));
  for (const t of g.training) if (t.start - t.lead >= g.day) n += t.ptoDays;
  return n;
}
export function ptoBy(g: GameState, day: number): number {
  const months = (yearOf(day) - yearOf(g.day)) * 12 + (new Date(Date.UTC(2027, 0, 1 + day)).getUTCMonth() - new Date(Date.UTC(2027, 0, 1 + g.day)).getUTCMonth());
  return g.pto + (Math.max(0, months) * g.job.pto) / 12;
}
export function ptoOdds(g: GameState, e: Entry): number {
  const need = ptoCost(g, tripWorkdays(g, e));
  if (need === 0) return 1;
  const notice = e.depart - g.day;
  const flex = { Low: -0.12, Moderate: 0.05, High: 0.2 }[g.job.flex];
  const recent = g.entries.filter((x) => x.id !== e.id && x.pto === 'approved' && Math.abs(x.depart - e.depart) < 35).length;
  if (g.standingWarn > g.day) return 0.15;
  return clamp(0.62 + flex + (g.standing - 60) * 0.006 + Math.min(notice, 45) * 0.0085 - Math.max(0, need - 3) * 0.07 - recent * 0.1 - (notice < 10 ? 0.3 : 0), 0.05, 0.98);
}
export function askPto(g: GameState, e: Entry) {
  if (leaveDays(g, e) === 0) { e.pto = 'approved'; return; }
  if (e.pto === 'asked') refuse('Your request is already in.');
  if (e.pto === 'denied') g.standing = clamp(g.standing - 5);
  e.pto = 'asked'; e.ptoAsk = g.day + 2;
}
export function processPto(g: GameState) {
  for (const e of g.entries) {
    if (e.pto !== 'asked' || e.ptoAsk > g.day || !live(e)) continue;
    const need = ptoCost(g, tripWorkdays(g, e)), have = ptoBy(g, e.depart) - ptoHeld(g, e.id), name = eventOf(e).name;
    if (chance(g, ptoOdds(g, e))) {
      e.pto = 'approved';
      const short = need - have;
      mail(g, 'Your manager', `Time off approved: ${fmtDay(e.depart)}`, short > 0 ? `Approved for ${name}. You will be about ${short.toFixed(1)} days short, so those will be unpaid.` : `Approved for ${name}. Is this the car thing again?`, short > 0 ? 'info' : 'good');
      if (short > 0) g.standing = clamp(g.standing - short * 2);
    } else {
      e.pto = 'denied';
      mail(g, 'Your manager', `Time off denied: ${fmtDay(e.depart)}`, `We need you here that week. You can ask again, move your dates, or make other plans for ${name}.`, 'bad');
    }
  }
}
export function changeTrip(g: GameState, e: Entry, patch: Partial<Pick<Entry, 'depart' | 'back' | 'afterWork' | 'transport' | 'lodging' | 'car'>>) {
  if (e.status !== 'planned' && e.status !== 'entered') refuse('The trip is already under way.');
  const was = tripWorkdays(g, e);
  const next = { ...e, ...patch };
  if (next.depart < g.day) refuse('That day has passed.');
  if (next.transport === 'owned' && !g.rig) refuse('You do not own a truck and trailer.');
  if (next.transport === 'borrowed' && borrowsLeft(g, e.id) <= 0) refuse(`${lender(g).name.split(' ')[0]} is not lending you the truck again any time soon.`);
  if (!isWorkday(next.depart, country(g))) next.afterWork = false;
  Object.assign(e, next);
  if ((patch.depart !== undefined || patch.back !== undefined || patch.afterWork !== undefined) && tripWorkdays(g, e) !== was && e.pto !== 'none') e.pto = 'none';
}
/** Loans the truck's owner still has patience for, after the ones already planned. */
export const borrowsLeft = (g: GameState, except?: string) =>
  loans(g) - g.entries.filter((x) => x.id !== except && x.transport === 'borrowed' && (x.status === 'planned' || x.status === 'entered')).length;
export function ask(g: GameState, e: Entry, id: string) {
  if (e.invites[id]) refuse('You already asked.');
  if (!live(e)) refuse('That trip is over.');
  invite(g, e, id);
}
export const nextEntry = (g: GameState) => g.entries.find((e) => (e.status === 'entered' || e.status === 'planned') && e.start >= g.day);
