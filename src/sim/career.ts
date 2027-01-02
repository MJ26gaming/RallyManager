import { closed, podiumPay, spotOf, wantsTop } from './decals';
import { presence } from './look';
import { fans, pullOf, WANT_POSTS } from './posts';
import { MEDIA_COVERS } from './media';
import { BIZ } from '../data/names';
import { EVENTS, SCHOOLS } from '../data/events';
import { K } from '../data/constants';
import { cityOf, road } from '../data/geo';
import { boss, laid, car as getCar, costIndex, country, dayRate, mail, pay, post, refuse, uid, promised } from './core';
import { calledOff, eventsIn } from './editions';
import { eventDates, isWeekend, isWorkday, yearOf, ymd, fmtDay } from './dates';
import { bestTires, model, reveal } from './vehicles';
import { meetPeople } from './people';
import { lockUp } from './work';
import { committed, leaveFor, takeLeave } from './leave';
import { nDays } from './words';
import { image, sponsorPull } from './press';
import { VOICE } from '../data/press';
import { chance, clamp, int, pick, range } from './rng';
import type { GameState, Skill, Sponsor, Training } from './types';

export const SKILL_NAME: Record<Skill, string> = {
  control: 'Vehicle control',
  gravel: 'Gravel',
  snow: 'Snow and ice',
  tarmac: 'Tarmac',
  notes: 'Pace notes',
  sympathy: 'Mechanical sympathy',
  consistency: 'Consistency',
  mechanic: 'Wrenching',
  wet: 'Wet roads',
  stamina: 'Stamina',
  setup: 'Car setup',
  judgment: 'Risk assessment',
  adapt: 'Adaptability',
};
/** Skill gains shrink as skill rises. */
export function gain(g: GameState, s: Skill, amt: number): number {
  const was = g.skills[s];
  g.skills[s] = clamp(was + amt * Math.pow(1 - was / 100, 1.35) * 1.5);
  return g.skills[s] - was;
}
export const effSkill = (s: Record<Skill, number>, surf: 'gravel' | 'snow' | 'tarmac') =>
  0.42 * s[surf] + 0.3 * s.control + 0.16 * s.notes + 0.12 * s.consistency;

export function seedSponsors(g: GameState) {
  for (const b of BIZ)
    g.sponsors.push({
      id: uid(g, 's'),
      name: pick(g, b.names),
      type: b.type,
      kind: b.kind,
      wants: b.wants,
      pitch: b.pitch,
      warmth: Math.round(range(g, 0, 14)),
      cooldown: 0,
      deal: null,
    });
}
export function pitchOdds(g: GameState, s: Sponsor): { p: number; reasons: string[] } {
  const recent = g.reports.filter((r) => g.day - r.start < 400);
  const fin = recent.filter((r) => r.result === 'finished').length,
    pods = recent.filter((r) => r.result === 'finished' && r.pos <= 3 && r.of >= 3).length;
  const deals = g.sponsors.filter((x) => x.deal).length;
  let p = 0.005 + g.rep * 0.0022 + s.warmth * 0.0013 - deals * 0.03;
  const reasons = [`Reputation ${Math.round(g.rep)}`, `Interest ${Math.round(s.warmth)}`];
  if (s.wants === 'results') {
    p += Math.min(pods, 4) * 0.04 + Math.min(fin, 6) * 0.005;
    reasons.push(`${pods} class podium${pods === 1 ? '' : 's'} in the past year`);
  }
  if (s.wants === 'community') {
    p += Math.min(fin, 4) * 0.008 + 0.01;
    reasons.push(`${fin} finish${fin === 1 ? '' : 'es'} in the past year`);
  }
  if (s.wants === 'exposure') {
    p += Math.min(recent.length, 6) * 0.006 + (recent.some((r) => r.level === 'national') ? 0.04 : 0);
    reasons.push(`${recent.length} start${recent.length === 1 ? '' : 's'} in the past year`);
    p += pullOf(g);
    reasons.push(`${fans(g).toLocaleString('en-US')} followers`);
    const own = g.cars.find((x) => x.id === g.activeCar) ?? g.cars[0],
      look = own && presence(own);
    if (look) {
      p += look.p;
      reasons.push(look.why);
    }
  }
  const known = image(g),
    pull = sponsorPull(g, s);
  if (known && Math.abs(pull) >= 0.005) {
    p += pull;
    reasons.push(`Known for: ${VOICE[known.v].known.toLowerCase()}${pull < 0 ? ', which does not help' : ''}`);
  }
  if (!g.cars.length) {
    p *= 0.2;
    reasons.push('No car to put a sticker on');
  }
  return { p: clamp(p, 0.01, 0.85), reasons };
}
export function pitch(g: GameState, id: string) {
  const s = g.sponsors.find((x) => x.id === id)!;
  if (s.deal) refuse('You already have a deal with them.');
  const no = closed(g, s);
  if (no) refuse(`${no}.`);
  if (s.cooldown > g.day) refuse('Give them some time before asking again.');
  if (g.tasks.some((t) => t.kind === 'pitch' && t.ref === id)) refuse('You are already working on that proposal.');
  g.tasks.push({ id: uid(g, 'task'), kind: 'pitch', title: `Proposal and visit: ${s.name}`, hours: 5, done: 0, ready: g.day, ref: id });
}
export function resolvePitch(g: GameState, id: string) {
  const s = g.sponsors.find((x) => x.id === id);
  if (!s || s.deal) return;
  const no = closed(g, s);
  if (no) {
    mail(g, s.name, 'About your proposal', `They liked it. Then they walked around the car. ${no}.`, 'info');
    return;
  }
  const { p } = pitchOdds(g, s);
  if (chance(g, p)) {
    signDeal(g, s);
    return;
  }
  s.warmth = clamp(s.warmth + range(g, 8, 17));
  s.cooldown = g.day + int(g, 75, 130);
  mail(
    g,
    s.name,
    'Thanks for stopping by',
    pick(g, [
      'Not this year, but keep us posted on how the season goes.',
      'The budget is spoken for. Come back when you have some results to show.',
      'We liked the photos. We are not ready to commit yet.',
    ]),
    'info',
  );
}
export function signDeal(g: GameState, s: Sponsor, bonus = 0) {
  const value =
    s.kind === 'cash'
      ? Math.round((250 + g.rep * 11 + range(g, 0, 250) + bonus) / 50) * 50
      : s.kind === 'labor'
        ? int(g, 25, 45)
        : s.kind === 'tires'
          ? int(g, 8, 15)
          : int(g, 8, 16);
  s.deal = {
    since: g.day,
    until: g.day + 365,
    value,
    events: 0,
    shows: 0,
    needEvents: s.wants === 'results' ? 3 : 2,
    needShows: s.wants === 'results' ? 0 : 1,
    ...(s.wants === 'exposure' ? { needPosts: WANT_POSTS } : {}),
  };
  const free = (['high', 'mid', 'sill'] as const).filter((k) => !g.sponsors.some((x) => x !== s && x.deal && spotOf(g, x) === k));
  if (free.length) s.deal.spot = wantsTop(s) ? free[0] : free[free.length > 1 ? 1 : 0];
  s.warmth = 60;
  mail(
    g,
    s.name,
    "Let's do it",
    `${dealText(s)} In return: ${s.deal.needEvents} rally starts in twelve months${s.deal.needShows ? ' and one Saturday with the car out front' : ''}${s.deal.needPosts ? `, and ${s.deal.needPosts} posts with our name in them` : ''}.${podiumPay(s) ? ` A class podium is worth $${podiumPay(s)} to us.` : ''}${wantsTop(s) ? ' We would like the top of the door.' : ''}`,
    'good',
  );
  if (s.kind === 'cash') post(g, 'Sponsor', value, `${s.name} sponsorship`);
  if (s.deal.needShows)
    g.tasks.push({
      id: uid(g, 'task'),
      kind: 'appearance',
      title: `Car display for ${s.name}`,
      hours: 5,
      done: 0,
      ready: g.day + 7,
      ref: s.id,
    });
  g.milestones.firstSponsor ??= g.day;
}
export function dealText(s: Sponsor) {
  const v = s.deal!.value;
  return s.kind === 'cash'
    ? `$${v} for the year.`
    : s.kind === 'labor'
      ? `${v}% off professional labor.`
      : s.kind === 'tires'
        ? `${v}% off new tires.`
        : `${v}% off parts and spares.`;
}
export function checkDeals(g: GameState) {
  for (const s of g.sponsors) {
    if (!s.deal || s.deal.until > g.day) continue;
    const seen = s.deal.media ?? 0,
      short =
        Math.max(0, s.deal.needEvents - s.deal.events) +
        Math.max(0, s.deal.needShows - s.deal.shows) +
        ((s.deal.posts ?? 0) < (s.deal.needPosts ?? 0) ? 1 : 0);
    const met = short === 0 || (short === 1 && seen >= MEDIA_COVERS);
    if (met && short) mail(g, s.name, 'About our agreement', 'You came up one short, but we saw our name all year. Call it even.', 'good');
    const at = spotOf(g, s),
      low = wantsTop(s) && at !== 'high';
    s.deal = null;
    if (met) {
      s.warmth = 72;
      signDeal(g, s, Math.min(400, seen * 30));
      if (at) s.deal!.spot = at;
      if (low) {
        s.deal!.value = Math.max(1, Math.round(s.deal!.value * 0.75));
        mail(
          g,
          s.name,
          'One thing',
          `Our name was on the ${at === 'sill' ? 'sill, under the mud' : "door, under somebody else's"}. It is worth a quarter less to us there.`,
          'info',
        );
      }
    } else {
      s.warmth = 10;
      s.cooldown = g.day + 150;
      g.rep = clamp(g.rep - 2);
      mail(
        g,
        s.name,
        'We are going to pass this year',
        'You did not do everything we agreed on. No hard feelings, but we have to move on.',
        'bad',
      );
    }
  }
}

/* ---------- Training ---------- */
export interface TrainOption {
  kind: Training['kind'];
  school?: string;
  name: string;
  where: string;
  cost: number;
  pto: number;
  lead: number;
  days: number;
  hours: number;
  gains: Partial<Record<Skill, number>>;
  detail: string;
  block?: string;
  at?: number;
}
export function trainingOptions(g: GameState): TrainOption[] {
  const ci = costIndex(g),
    c = getCar(g);
  const out: TrainOption[] = [
    {
      kind: 'rallycross',
      name: 'Local rallycross',
      where: `Fairgrounds near ${cityOf(g.home).name}`,
      cost: 85,
      pto: 0,
      lead: 0,
      days: 1,
      hours: 9,
      gains: { control: 1.7, adapt: 1, consistency: 0.7 },
      detail: 'Run your daily driver through cones in a field. The next free Sunday.',
    },
    {
      kind: 'test',
      name: 'Organized test day',
      where: 'Shared private road, 2 hours away',
      cost: Math.round(470 * ci),
      pto: 0,
      lead: 0,
      days: 1,
      hours: 12,
      gains: { gravel: 2.6, control: 1.6, setup: 2.6, consistency: 1.2, notes: 0.9 },
      detail: 'About 35 miles in the rally car. Costs tread and wear, and shows you what is about to break.',
      block: !c
        ? 'Needs a car'
        : c.hold || c.totalled
          ? 'The car is not fit to run'
          : bestTires(g, 'gravel', 4).length < 4
            ? 'Needs four usable gravel tires'
            : undefined,
    },
  ];
  out.push({
    kind: 'sprint',
    name: 'Rallysprint',
    where: 'Gravel pit, about 2 hours away',
    cost: Math.round(265 * ci),
    pto: 0,
    lead: 0,
    days: 1,
    hours: 12,
    gains: { gravel: 1.7, control: 1.2, notes: 0.7, consistency: 0.6 },
    detail: 'Six timed runs of one short stage in your own car, with a class result at the end. The usual step before a first full rally.',
    block: out.find((o) => o.kind === 'test')!.block,
  });
  const own = out.find((o) => o.kind === 'test')!.block,
    lat = cityOf(g.home).lat,
    mate = navigator(g);
  out.push({
    kind: 'autocross',
    name: 'Autocross',
    where: `Parking lot near ${cityOf(g.home).name}`,
    cost: 60,
    pto: 0,
    lead: 0,
    days: 1,
    hours: 8,
    gains: { tarmac: 1.8, control: 0.9, consistency: 0.5 },
    detail: 'Your daily driver, four runs of fifty seconds, and six hours of picking up cones.',
  });
  out.push({
    kind: 'ice',
    name: 'Ice driving',
    where: 'A frozen lake, January and February',
    cost: 140,
    pto: 0,
    lead: 0,
    days: 1,
    hours: 11,
    gains: { snow: 3.4, control: 1.5, adapt: 1.2, wet: 0.8, consistency: 0.4 },
    detail: 'A plowed course, a loud hole in the ice nobody mentions, and more sliding than a year of rallies.',
    block: lat < 41 ? 'No lake freezes that hard near you' : undefined,
  });
  out.push({
    kind: 'coach',
    name: 'A day with an instructor',
    where: 'Private gravel road, one student',
    cost: Math.round(980 * ci),
    pto: 0,
    lead: 0,
    days: 1,
    hours: 12,
    gains: { control: 3, gravel: 2.9, consistency: 2.2, setup: 2, judgment: 2, notes: 1.2, sympathy: 1 },
    detail: 'Your own car, with a retired champion in the right seat who has been scared by better drivers than you.',
    block: own,
  });
  out.push({
    kind: 'recce',
    name: 'Recce practice',
    where: 'Empty forest roads at legal speed',
    cost: 45,
    pto: 0,
    lead: 0,
    days: 1,
    hours: 7,
    gains: { notes: 2.1, consistency: 0.3 },
    detail: mate
      ? `You and ${mate.name} write notes in a normal car, then read them back. You also get to know each other.`
      : 'Write notes in a normal car, then read them back.',
    block: mate ? undefined : 'Needs a co-driver who likes you enough to get up early',
  });
  for (const s of SCHOOLS) {
    const r = road(g.home, s.id),
      fly = r.miles > 500;
    const travel = fly ? Math.round(330 + r.miles * 0.06) + 160 : Math.round(((r.miles * 2) / 27) * K.fuel[country(g)]);
    const lead = r.miles < 60 ? 0 : 1;
    const nights = lead ? s.days + 1 : 0;
    const f = s.days / 3;
    out.push({
      kind: 'school',
      school: s.id,
      name: s.name,
      where: `${s.town}, ${s.state}`,
      cost: Math.round(s.price * 1.07 + travel + nights * 118 + s.days * 40),
      pto: s.days + lead,
      lead,
      days: s.days,
      hours: 0,
      gains: {
        control: 11 * f,
        gravel: 8.5 * f,
        consistency: 6 * f,
        notes: 4 * f,
        sympathy: 5 * f,
        snow: 2.5 * f,
        wet: 4 * f,
        setup: 4 * f,
        judgment: 5 * f,
        adapt: 4 * f,
      },
      detail: `${s.days}-day course, ${fly ? 'flight' : 'drive'}, hotel and tax included. Prices are modelled on real schools.`,
    });
  }
  const vol = nextVolunteer(g);
  if (vol) out.splice(1, 0, vol);
  return out;
}
/** The nearest rally in the next few months that you could work instead of driving. */
function nextVolunteer(g: GameState): TrainOption | null {
  let best: { o: TrainOption; score: number } | null = null;
  for (const y of [yearOf(g.day), yearOf(g.day) + 1])
    for (const ev of eventsIn(g, y)) {
      if (calledOff(g, ev.id, y)) continue;
      const { start, end } = eventDates(ev, y);
      if (start < g.day + 5 || start > g.day + 120) continue;
      const r = road(g.home, ev.id);
      if (r.miles > 420 || busy(g, start, end)) continue;
      let pto = 0;
      for (let d = start; d <= end; d++) if (isWorkday(d, country(g))) pto++;
      const score = r.miles + (start - g.day) * 2;
      if (best && best.score <= score) continue;
      const far = r.miles > 90,
        cost = Math.round(((r.miles * 2) / 27) * K.fuel[country(g)] + 25 + (far ? 55 : 0));
      best = {
        score,
        o: {
          kind: 'volunteer',
          school: `${ev.id}:${y}`,
          name: `Volunteer at ${ev.name}`,
          where: `${ev.town}, ${ev.state}, ${r.miles} miles away`,
          cost,
          pto,
          lead: 0,
          days: end - start + 1,
          hours: 0,
          at: start,
          gains: { judgment: 1.5, notes: 1.1, sympathy: 0.6 },
          detail:
            'A radio, a vest and a folding chair at a stage control. You see how every team does it, and people remember who showed up.',
        },
      };
    }
  return best?.o ?? null;
}
/** The co-driver most likely to give up a Sunday for you. */
const navigator = (g: GameState) =>
  g.people.filter((p) => p.role === 'codriver' && p.rel >= 38 && p.blackout <= g.day).sort((a, b) => b.rel - a.rel)[0];
const busy = (g: GameState, a: number, b: number) =>
  g.entries.some((e) => (e.status === 'entered' || e.status === 'planned') && e.depart <= b && e.back >= a) ||
  g.training.some((t) => t.start - t.lead <= b && t.end >= a) ||
  promised(g).some((d) => d >= a && d <= b);
export function trainingSlot(g: GameState, o: TrainOption): number {
  if (o.at !== undefined) return o.at;
  const pto = coursePto(g, o),
    others = pto ? committed(g) : [],
    afford = (d: number) => !pto || leaveFor(g, [{ day: d + o.days - 1, days: pto }], others).short === 0;
  // A date you have no days off for is only offered when there is no better one.
  let poor = -1;
  for (
    let d = g.day + (o.kind === 'school' ? 21 : o.kind === 'test' || o.kind === 'sprint' || o.kind === 'coach' ? 7 : 2);
    d < g.day + (o.kind === 'ice' ? 365 : 150);
    d++
  ) {
    if (o.kind === 'school') {
      let ok = !busy(g, d - o.lead, d + o.days - 1);
      for (let i = -o.lead; i < o.days; i++) ok &&= isWorkday(d + i, country(g));
      if (ok && afford(d)) return d;
      if (ok && poor < 0) poor = d;
    } else if (
      isWeekend(d) &&
      isWeekend(d - 1) &&
      !busy(g, d, d) &&
      (o.kind !== 'rallycross' || Math.floor(d / 7) % 2 === 0) &&
      (o.kind !== 'sprint' || Math.floor(d / 7) % 6 === 3) &&
      (o.kind !== 'autocross' || (Math.floor(d / 7) % 2 === 1 && ymd(d).m > 2 && ymd(d).m < 10)) &&
      (o.kind !== 'ice' || ymd(d).m < 2)
    )
      return d;
  }
  return poor;
}
/** What a course takes off the balance. Flexible jobs let you work the first morning from the hotel. */
export const coursePto = (g: GameState, o: Pick<TrainOption, 'pto'>) =>
  boss(g) || laid(g) ? 0 : g.job.flex === 'High' ? Math.max(0, o.pto - 0.5) : o.pto;
export function bookTraining(g: GameState, o: TrainOption) {
  if (o.block) refuse(o.block);
  if (g.training.some((t) => t.kind === o.kind)) refuse('You already have one of these booked.');
  const d = trainingSlot(g, o);
  if (d < 0) refuse('No free dates in the next few months.');
  const owed = promised(g).find((x) => x >= d - o.lead && x <= d + o.days - 1);
  if (owed !== undefined) refuse(`You promised to work ${fmtDay(owed)}.`);
  const pto = coursePto(g, o);
  if (pto) {
    const x = leaveFor(g, [{ day: d + o.days - 1, days: pto }], committed(g));
    if (x.short > 0) refuse(`You need ${nDays(pto)} of PTO by ${fmtDay(d)}, and would have ${nDays(x.have)} free.`);
  }
  pay(g, 'Training', o.cost, o.name);
  g.training.push({
    id: uid(g, 'tr'),
    kind: o.kind,
    school: o.school,
    start: d,
    end: d + o.days - 1,
    cost: o.cost,
    ptoDays: pto,
    lead: o.lead,
  });
}
export function cancelTraining(g: GameState, id: string) {
  const t = g.training.find((x) => x.id === id)!;
  const back = Math.round(t.cost * (t.start - g.day > 14 ? 0.75 : 0));
  if (back) post(g, 'Training', back, 'Training cancellation refund');
  g.training = g.training.filter((x) => x !== t);
}
/** The days a course costs. Any you no longer have, because you changed jobs or went to a wedding, are unpaid. */
function useCourse(g: GameState, need: number, name: string) {
  if (boss(g) || laid(g)) return;
  const gap = need - takeLeave(g, need);
  if (gap > 0.01) post(g, 'Training', -dayRate(g) * gap, `Unpaid days off, ${name}`);
}
export function runTraining(g: GameState) {
  for (const t of g.training.filter((x) => x.end <= g.day)) {
    if (t.kind === 'volunteer') {
      (g.vols ??= {})[t.school!.split(':')[0]] = g.day;
      const ev = EVENTS.find((e) => e.id === t.school!.split(':')[0])!;
      g.training = g.training.filter((x) => x !== t);
      useCourse(g, t.ptoDays, ev.name);
      g.fatigue = clamp(g.fatigue + 6);
      gain(g, 'notes', 1.1);
      gain(g, 'sympathy', 0.6);
      const rep = 2.2 * (1 - g.rep / 100);
      g.rep = clamp(g.rep + rep);
      const met = meetPeople(g) ?? meetPeople(g),
        pal = met ? null : pick(g, g.people);
      if (pal) pal.rel = clamp(pal.rel + 8);
      g.trainingLog.unshift({ day: g.day, text: `Volunteered at ${ev.name}: reputation +${rep.toFixed(1)}` });
      mail(
        g,
        ev.name,
        'Thank you for working the rally',
        `${pick(g, ['You held a stop board in the dust for nine hours and waved at sixty cars.', 'You worked a finish control, and learned which crews say thank you.', 'You logged car numbers on the radio until sweep came through.'])} Enter within 14 months and the fee is a fifth off. ${met ? `You shared a tailgate lunch with ${met.name}, a ${met.job.toLowerCase()} who ${met.role === 'crew' ? 'would like to crew for somebody' : 'is looking for a seat to co-drive in'}.` : `You ran into ${pal!.name} and caught up.`}`,
        'good',
      );
      continue;
    }
    const o = trainingOptions(g).find((x) => x.kind === t.kind && x.school === t.school)!;
    g.training = g.training.filter((x) => x !== t);
    const c = getCar(g);
    const hard = t.kind === 'sprint' ? 0.45 : t.kind === 'coach' ? 0.8 : 1;
    let placed = '';
    if (t.kind === 'recce') {
      const p = navigator(g);
      if (p) {
        p.rel = clamp(p.rel + 4);
        p.skill = clamp(p.skill + 0.5);
      }
    }
    if (t.kind === 'test' || t.kind === 'sprint' || t.kind === 'coach') {
      const tires = bestTires(g, 'gravel', 4);
      if (!c || c.hold || c.totalled || c.project?.length || c.shopUntil > g.day || tires.length < 4) {
        post(g, 'Training', t.cost * 0.5, `${o.name}, half refund for no car`);
        mail(
          g,
          `${o.name} organizer`,
          'Sorry you could not make it',
          'You had no running car or tires on the day. We refunded half.',
          'bad',
        );
        continue;
      }
      for (const k of Object.keys(c.comps) as (keyof typeof c.comps)[])
        c.comps[k].cond = clamp(c.comps[k].cond - range(g, 1.5, 4.5) * hard * model(c).frail, 5);
      for (const x of tires) x.tread = Math.max(0, x.tread - Math.round(range(g, 12, 18) * hard * model(c).tireWear));
      reveal(g, c, 6 * hard);
      c.stageMiles += t.kind === 'sprint' ? 12 : 35;
      if (t.kind === 'sprint') {
        // Local novices, so a decent driver in a slow car can still do well.
        const of = int(g, 9, 21),
          mine = effSkill(g.skills, 'gravel') + range(g, -9, 9),
          pos = 1 + Array.from({ length: of - 1 }, () => range(g, 12, 62)).filter((x) => x > mine).length;
        placed = `P${pos} of ${of}`;
        if (pos <= 3) g.rep = clamp(g.rep + 1.2 * (1 - g.rep / 100));
      }
    }
    if (t.kind === 'school') {
      if (boss(g)) lockUp(g, o.pto, `Shop closed for ${o.name}`);
      else useCourse(g, t.ptoDays, o.name);
    }
    const got = (Object.entries(o.gains) as [Skill, number][]).map(
      ([s, v]) => `${SKILL_NAME[s]} +${gain(g, s, v * range(g, 0.8, 1.2)).toFixed(1)}`,
    );
    g.trainingLog.unshift({ day: g.day, text: `${o.name}: ${placed ? `${placed}. ` : ''}${got.join(', ')}` });
    mail(
      g,
      o.name,
      t.kind === 'school' ? 'Certificate attached' : placed ? `You finished ${placed}` : 'Good day out',
      got.join(', ') + (t.kind === 'test' || placed ? '. The day also told you more about the car.' : '.'),
      'good',
    );
    g.fatigue = clamp(g.fatigue + (t.kind === 'school' ? 10 : 5));
    if (t.kind === 'school') g.milestones.school ??= g.day;
  }
}
export const thisYear = (g: GameState) => yearOf(g.day);
