import { FIRST, LAST } from '../data/names';
import { CITIES, cityOf, crow } from '../data/geo';
import { isWorkday } from './dates';
import { boss, laid, country, mail, uid } from './core';
import { hasBunk } from './towing';
import { chance, clamp, int, norm, pick, rand, range } from './rng';
import type { Entry, GameState, Person } from './types';
import { nDays } from './words';
import { crewPull } from './press';

const JOBS_ = [
  'Welder',
  'High school teacher',
  'Line cook',
  'Electrician',
  'Grad student',
  'Diesel mechanic',
  'Nurse',
  'Surveyor',
  'IT support',
  'Farmer',
  'Machinist',
  'Parts counter',
  'Accountant',
  'Paramedic',
  'Carpenter',
  'Warehouse lead',
];
const NOTES = [
  'Brings a proper toolbox and strong opinions.',
  'Has never been on time, has never let anyone down.',
  'Quiet until something breaks.',
  'Will drive all night if there is coffee.',
  'Keeps a checklist for the checklist.',
  'Did three rallies in the nineties and tells you about it.',
  'Learned to wrench on farm equipment.',
  'Good company at 2 a.m., which is when it matters.',
  'Wants to drive one day.',
  'Hates camping. Truly hates it.',
];
const CONOTES = [
  'Reads calmly, even upside down.',
  'Learned on computer games and is better than you would expect.',
  'Immaculate paperwork. Slightly carsick.',
  'Has sat with faster drivers and is polite about it.',
  'Calls corners early and dinners late.',
  'Never lost a time card.',
];

export function nearbyCity(g: GameState, home: string, within = 160) {
  const h = cityOf(home);
  const near = CITIES.filter((c) => crow(h.lat, h.lon, c.lat, c.lon) < within);
  return near.length ? pick(g, near) : h;
}
export function makePerson(g: GameState, role: Person['role'], rel: number, forcePay?: Person['pay']): Person {
  const used = new Set(g.people.map((p) => p.name));
  let name = '';
  do name = `${pick(g, FIRST)} ${pick(g, LAST)}`;
  while (used.has(name));
  const skill = clamp(Math.round(46 + norm(g) * 17), 14, 92);
  const payKind: Person['pay'] =
    forcePay ?? (skill > 70 ? (chance(g, 0.6) ? 'dayrate' : 'expenses') : chance(g, 0.5) ? 'free' : 'expenses');
  const town = nearbyCity(g, g.home);
  return {
    id: uid(g, 'p'),
    name,
    role,
    town: `${town.name}, ${town.state}`,
    skill,
    org: clamp(Math.round(52 + norm(g) * 18), 12, 95),
    reliable: clamp(Math.round(74 + norm(g) * 13), 38, 98),
    flex: clamp(Math.round(50 + norm(g) * 22), 8, 95),
    pay: payKind,
    rate: payKind === 'dayrate' ? Math.round((90 + skill * 1.9) / 10) * 10 : payKind === 'expenses' ? 45 : 0,
    share: role === 'codriver' && payKind !== 'dayrate' ? pick(g, [0, 0, 0.15, 0.25, 0.33]) : 0,
    rel: Math.round(rel),
    events: 0,
    asks: [],
    job: pick(g, JOBS_),
    note: pick(g, role === 'crew' ? NOTES : CONOTES),
    blackout: 0,
  };
}
export function seedPeople(g: GameState, connections: number) {
  for (let i = 0; i < 9; i++)
    g.people.push(makePerson(g, 'crew', i < 2 ? 52 + connections * 0.35 : range(g, 8, 24) + connections * 0.4, i < 2 ? 'free' : undefined));
  for (let i = 0; i < 6; i++)
    g.people.push(
      makePerson(g, 'codriver', i < 1 ? 42 + connections * 0.4 : range(g, 8, 26) + connections * 0.4, i < 1 ? 'expenses' : undefined),
    );
}
export const personOf = (g: GameState, id: string | null) => g.people.find((p) => p.id === id);
export const firstName = (p: Person) => p.name.split(' ')[0];

/** Days an employer has to approve. */
export const leaveDays = (g: GameState, e: Pick<Entry, 'depart' | 'back' | 'afterWork'>) => (boss(g) || laid(g) ? 0 : tripWorkdays(g, e));
export function tripWorkdays(g: GameState, e: Pick<Entry, 'depart' | 'back' | 'afterWork'>): number {
  let n = 0;
  for (let d = e.depart; d <= e.back; d++) if (isWorkday(d, country(g)) && !(d === e.depart && e.afterWork)) n++;
  return n;
}
/** How likely this person is to say yes, and the main thing holding them back. */
export function willing(g: GameState, p: Person, e: Entry): { p: number; why: string } {
  const clash = g.entries.some(
    (x) =>
      x.id !== e.id && x.status === 'entered' && (x.crew.includes(p.id) || x.codriver === p.id) && x.depart <= e.back && x.back >= e.depart,
  );
  if (clash) return { p: 0, why: 'Already booked with you that weekend' };
  if (p.blackout > e.depart) return { p: 0, why: 'Not free at the moment' };
  const days = tripWorkdays(g, e);
  const recent = p.asks.filter((a) => g.day - a < 120).length;
  const parts: [string, number][] = [
    ['Barely knows you', (p.rel - 40) * 0.009],
    [`${nDays(days)} off work`, -days * (0.17 - p.flex * 0.0013)],
    ['You have asked a lot lately', -recent * (p.pay === 'dayrate' ? 0.03 : 0.11)],
    [
      'Not keen on sleeping in a truck',
      e.lodging === 'truck'
        ? hasBunk(g, e)
          ? -0.05
          : -0.16
        : e.lodging === 'camp'
          ? -0.07
          : e.lodging === 'hotel'
            ? 0.08
            : e.lodging === 'house'
              ? 0.06
              : 0,
    ],
    ['They have read what you say in interviews', crewPull(g)],
    ['Short notice', e.depart - g.day < 14 ? -0.15 : e.depart - g.day < 28 ? -0.04 : 0.04],
  ];
  const base = p.pay === 'dayrate' ? 0.82 : p.role === 'codriver' ? 0.76 : 0.7;
  const total = parts.reduce((s, x) => s + x[1], base);
  const worst = parts.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { p: clamp(total, 0.03, 0.96), why: worst[1] < -0.05 ? worst[0] : 'Sounds up for it' };
}
export function processInvites(g: GameState) {
  for (const e of g.entries) {
    if (e.status !== 'entered' && e.status !== 'planned') continue;
    for (const [id, inv] of Object.entries(e.invites)) {
      if (inv.state !== 'asked' || inv.day > g.day) continue;
      const p = personOf(g, id);
      if (!p) {
        delete e.invites[id];
        continue;
      }
      const w = willing(g, p, e);
      const full = p.role === 'codriver' ? !!e.codriver : e.crew.length >= 5;
      if (!full && chance(g, w.p)) {
        inv.state = 'yes';
        if (p.role === 'codriver') e.codriver = p.id;
        else e.crew.push(p.id);
        mail(
          g,
          p.name,
          `Re: ${eventName(e)}`,
          pick(g, [
            "I'm in. Send me the schedule.",
            'Yes. Who is bringing the good jack?',
            'Count me in. My boss does not know yet.',
            'Sure. I get to pick the music.',
          ]),
          'good',
        );
      } else {
        inv.state = 'no';
        inv.why = full ? 'Seat already filled' : w.why;
        mail(
          g,
          p.name,
          `Re: ${eventName(e)}`,
          full ? 'Looks like you found someone. Next time.' : `Can't make this one. ${w.why}.`,
          'info',
        );
      }
    }
  }
}
import { EVENT_BY_ID } from '../data/events';
const eventName = (e: Entry) => EVENT_BY_ID[e.event].name;
export function invite(g: GameState, e: Entry, id: string) {
  const p = personOf(g, id)!;
  p.asks.push(g.day);
  p.asks = p.asks.filter((a) => g.day - a < 200);
  e.invites[id] = { state: 'asked', day: g.day + int(g, 1, 3) };
}
export function uninvite(g: GameState, e: Entry, id: string) {
  const p = personOf(g, id);
  if (e.codriver === id) e.codriver = null;
  e.crew = e.crew.filter((x) => x !== id);
  if (p && e.invites[id]?.state === 'yes') p.rel = clamp(p.rel - 6);
  delete e.invites[id];
}
export function meetPeople(g: GameState) {
  if (g.people.length > 26 || rand(g) > 0.6) return null;
  const p = makePerson(g, chance(g, 0.35) ? 'codriver' : 'crew', range(g, 26, 44));
  g.people.push(p);
  return p;
}
