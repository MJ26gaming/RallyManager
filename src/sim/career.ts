import { MEDIA_COVERS } from './media';
import { BIZ } from '../data/names';
import { SCHOOLS } from '../data/events';
import { K } from '../data/constants';
import { cityOf, road } from '../data/geo';
import { boss, car as getCar, costIndex, country, mail, pay, post, refuse, uid } from './core';
import { isWeekend, isWorkday, yearOf } from './dates';
import { bestTires, model, reveal } from './vehicles';
import { lockUp } from './work';
import { chance, clamp, int, pick, range } from './rng';
import type { GameState, Skill, Sponsor, Training } from './types';

export const SKILL_NAME: Record<Skill, string> = {
  control: 'Vehicle control', gravel: 'Gravel', snow: 'Snow and ice', tarmac: 'Tarmac', notes: 'Pace notes', sympathy: 'Mechanical sympathy', consistency: 'Consistency', mechanic: 'Wrenching',
};
/** Skill gains shrink as skill rises. */
export function gain(g: GameState, s: Skill, amt: number): number {
  const was = g.skills[s];
  g.skills[s] = clamp(was + amt * Math.pow(1 - was / 100, 1.35) * 1.5);
  return g.skills[s] - was;
}
export const effSkill = (s: Record<Skill, number>, surf: 'gravel' | 'snow' | 'tarmac') => 0.42 * s[surf] + 0.3 * s.control + 0.16 * s.notes + 0.12 * s.consistency;

export function seedSponsors(g: GameState) {
  for (const b of BIZ) g.sponsors.push({ id: uid(g, 's'), name: pick(g, b.names), type: b.type, kind: b.kind, wants: b.wants, pitch: b.pitch, warmth: Math.round(range(g, 0, 14)), cooldown: 0, deal: null });
}
export function pitchOdds(g: GameState, s: Sponsor): { p: number; reasons: string[] } {
  const recent = g.reports.filter((r) => g.day - r.start < 400);
  const fin = recent.filter((r) => r.result === 'finished').length, pods = recent.filter((r) => r.result === 'finished' && r.pos <= 3 && r.of >= 3).length;
  const deals = g.sponsors.filter((x) => x.deal).length;
  let p = 0.03 + g.rep * 0.0065 + s.warmth * 0.005 - deals * 0.05;
  const reasons = [`Reputation ${Math.round(g.rep)}`, `Interest ${Math.round(s.warmth)}`];
  if (s.wants === 'results') { p += pods * 0.09 + fin * 0.02; reasons.push(`${pods} class podium${pods === 1 ? '' : 's'} in the past year`); }
  if (s.wants === 'community') { p += Math.min(fin, 4) * 0.045 + 0.05; reasons.push(`${fin} finish${fin === 1 ? '' : 'es'} in the past year`); }
  if (s.wants === 'exposure') { p += Math.min(recent.length, 6) * 0.03 + (recent.some((r) => r.level === 'national') ? 0.08 : 0); reasons.push(`${recent.length} start${recent.length === 1 ? '' : 's'} in the past year`); }
  if (!g.cars.length) { p *= 0.2; reasons.push('No car to put a sticker on'); }
  return { p: clamp(p, 0.01, 0.85), reasons };
}
export function pitch(g: GameState, id: string) {
  const s = g.sponsors.find((x) => x.id === id)!;
  if (s.deal) refuse('You already have a deal with them.');
  if (s.cooldown > g.day) refuse('Give them some time before asking again.');
  if (g.tasks.some((t) => t.kind === 'pitch' && t.ref === id)) refuse('You are already working on that proposal.');
  g.tasks.push({ id: uid(g, 'task'), kind: 'pitch', title: `Proposal and visit: ${s.name}`, hours: 5, done: 0, ready: g.day, ref: id });
}
export function resolvePitch(g: GameState, id: string) {
  const s = g.sponsors.find((x) => x.id === id);
  if (!s || s.deal) return;
  const { p } = pitchOdds(g, s);
  if (chance(g, p)) { signDeal(g, s); return; }
  s.warmth = clamp(s.warmth + range(g, 8, 17));
  s.cooldown = g.day + int(g, 25, 45);
  mail(g, s.name, 'Thanks for stopping by', pick(g, ['Not this year, but keep us posted on how the season goes.', 'The budget is spoken for. Come back when you have some results to show.', 'We liked the photos. We are not ready to commit yet.']), 'info');
}
export function signDeal(g: GameState, s: Sponsor, bonus = 0) {
  const value = s.kind === 'cash' ? Math.round((250 + g.rep * 11 + range(g, 0, 250) + bonus) / 50) * 50 : s.kind === 'labor' ? int(g, 25, 45) : s.kind === 'tires' ? int(g, 8, 15) : int(g, 8, 16);
  s.deal = { since: g.day, until: g.day + 365, value, events: 0, shows: 0, needEvents: s.wants === 'results' ? 3 : 2, needShows: s.wants === 'results' ? 0 : 1 };
  s.warmth = 60;
  mail(g, s.name, "Let's do it", `${dealText(s)} In return: ${s.deal.needEvents} rally starts in twelve months${s.deal.needShows ? ' and one Saturday with the car out front' : ''}.`, 'good');
  if (s.kind === 'cash') post(g, 'Sponsor', value, `${s.name} sponsorship`);
  if (s.deal.needShows) g.tasks.push({ id: uid(g, 'task'), kind: 'appearance', title: `Car display for ${s.name}`, hours: 5, done: 0, ready: g.day + 7, ref: s.id });
  g.milestones.firstSponsor ??= g.day;
}
export function dealText(s: Sponsor) {
  const v = s.deal!.value;
  return s.kind === 'cash' ? `$${v} for the year.` : s.kind === 'labor' ? `${v}% off professional labor.` : s.kind === 'tires' ? `${v}% off new tires.` : `${v}% off parts and spares.`;
}
export function checkDeals(g: GameState) {
  for (const s of g.sponsors) {
    if (!s.deal || s.deal.until > g.day) continue;
    const seen = s.deal.media ?? 0, short = Math.max(0, s.deal.needEvents - s.deal.events) + Math.max(0, s.deal.needShows - s.deal.shows);
    const met = short === 0 || (short === 1 && seen >= MEDIA_COVERS);
    if (met && short) mail(g, s.name, 'About our agreement', 'You came up one short, but we saw our name all year. Call it even.', 'good');
    s.deal = null;
    if (met) { s.warmth = 72; signDeal(g, s, Math.min(400, seen * 30)); }
    else { s.warmth = 10; s.cooldown = g.day + 150; g.rep = clamp(g.rep - 2); mail(g, s.name, 'We are going to pass this year', 'You did not make the starts or appearances we agreed on. No hard feelings, but we have to move on.', 'bad'); }
  }
}

/* ---------- Training ---------- */
export interface TrainOption { kind: Training['kind']; school?: string; name: string; where: string; cost: number; pto: number; lead: number; days: number; hours: number; gains: Partial<Record<Skill, number>>; detail: string; block?: string }
export function trainingOptions(g: GameState): TrainOption[] {
  const ci = costIndex(g), c = getCar(g);
  const out: TrainOption[] = [
    { kind: 'rallycross', name: 'Local rallycross', where: `Fairgrounds near ${cityOf(g.home).name}`, cost: 85, pto: 0, lead: 0, days: 1, hours: 9, gains: { control: 1.7, consistency: 0.7 }, detail: 'Run your daily driver through cones in a field. The next free Sunday.' },
    { kind: 'test', name: 'Organized test day', where: 'Shared private road, 2 hours away', cost: Math.round(470 * ci), pto: 0, lead: 0, days: 1, hours: 12, gains: { gravel: 2.6, control: 1.6, consistency: 1.2, notes: 0.9 }, detail: 'About 35 miles in the rally car. Costs tread and wear, and shows you what is about to break.', block: !c ? 'Needs a car' : c.hold || c.totalled ? 'The car is not fit to run' : bestTires(g, 'gravel', 4).length < 4 ? 'Needs four usable gravel tires' : undefined },
  ];
  for (const s of SCHOOLS) {
    const r = road(g.home, s.id), fly = r.miles > 500;
    const travel = fly ? Math.round(330 + r.miles * 0.06) + 160 : Math.round((r.miles * 2 / 27) * K.fuel[country(g)]);
    const lead = r.miles < 60 ? 0 : 1;
    const nights = lead ? s.days + 1 : 0;
    const f = s.days / 3;
    out.push({
      kind: 'school', school: s.id, name: s.name, where: `${s.town}, ${s.state}`, cost: Math.round(s.price * 1.07 + travel + nights * 118 + s.days * 40), pto: s.days + lead, lead, days: s.days, hours: 0,
      gains: { control: 11 * f, gravel: 8.5 * f, consistency: 6 * f, notes: 4 * f, sympathy: 5 * f, snow: 2.5 * f }, detail: `${s.days}-day course, ${fly ? 'flight' : 'drive'}, hotel and tax included. Prices are modelled on real schools.`,
    });
  }
  return out;
}
const busy = (g: GameState, a: number, b: number) =>
  g.entries.some((e) => (e.status === 'entered' || e.status === 'planned') && e.depart <= b && e.back >= a) || g.training.some((t) => t.start - t.lead <= b && t.end >= a);
export function trainingSlot(g: GameState, o: TrainOption): number {
  for (let d = g.day + (o.kind === 'school' ? 21 : o.kind === 'test' ? 7 : 2); d < g.day + 150; d++) {
    if (o.kind === 'school') {
      let ok = !busy(g, d - o.lead, d + o.days - 1);
      for (let i = -o.lead; i < o.days; i++) ok &&= isWorkday(d + i, country(g));
      if (ok) return d;
    } else if (isWeekend(d) && isWeekend(d - 1) && !busy(g, d, d) && (o.kind !== 'rallycross' || Math.floor(d / 7) % 2 === 0)) return d;
  }
  return -1;
}
export function bookTraining(g: GameState, o: TrainOption) {
  if (o.block) refuse(o.block);
  if (g.training.some((t) => t.kind === o.kind)) refuse('You already have one of these booked.');
  const d = trainingSlot(g, o);
  if (d < 0) refuse('No free dates in the next few months.');
  const pto = boss(g) ? 0 : g.job.flex === 'High' ? Math.max(0, o.pto - 0.5) : o.pto;
  if (g.pto + ((d - g.day) / 30) * (g.job.pto / 12) < pto) refuse(`You need ${pto} days of PTO by then.`);
  pay(g, 'Training', o.cost, o.name);
  g.training.push({ id: uid(g, 'tr'), kind: o.kind, school: o.school, start: d, end: d + o.days - 1, cost: o.cost, ptoDays: pto, lead: o.lead });
}
export function cancelTraining(g: GameState, id: string) {
  const t = g.training.find((x) => x.id === id)!;
  const back = Math.round(t.cost * (t.start - g.day > 14 ? 0.75 : 0));
  if (back) post(g, 'Training', back, 'Training cancellation refund');
  g.training = g.training.filter((x) => x !== t);
}
export function runTraining(g: GameState) {
  for (const t of g.training.filter((x) => x.end <= g.day)) {
    const o = trainingOptions(g).find((x) => x.kind === t.kind && x.school === t.school)!;
    g.training = g.training.filter((x) => x !== t);
    const c = getCar(g);
    if (t.kind === 'test') {
      const tires = bestTires(g, 'gravel', 4);
      if (!c || c.hold || c.totalled || c.shopUntil > g.day || tires.length < 4) {
        post(g, 'Training', t.cost * 0.5, 'Test day, half refund for no car');
        mail(g, 'Test day organizer', 'Sorry you could not make it', 'You had no running car or tires on the day. We refunded half.', 'bad');
        continue;
      }
      for (const k of Object.keys(c.comps) as (keyof typeof c.comps)[]) c.comps[k].cond = clamp(c.comps[k].cond - range(g, 1.5, 4.5) * model(c).frail, 5);
      for (const x of tires) x.tread = Math.max(0, x.tread - Math.round(range(g, 12, 18) * model(c).tireWear));
      reveal(g, c, 6);
      c.stageMiles += 35;
    }
    if (t.kind === 'school') { if (boss(g)) lockUp(g, o.pto, `Shop closed for ${o.name}`); else g.pto = g.pto - t.ptoDays; }
    const got = (Object.entries(o.gains) as [Skill, number][]).map(([s, v]) => `${SKILL_NAME[s]} +${gain(g, s, v * range(g, 0.8, 1.2)).toFixed(1)}`);
    g.trainingLog.unshift({ day: g.day, text: `${o.name}: ${got.join(', ')}` });
    mail(g, o.name, t.kind === 'school' ? 'Certificate attached' : 'Good day out', got.join(', ') + (t.kind === 'test' ? '. The test also told you more about the car.' : '.'), 'good');
    g.fatigue = clamp(g.fatigue + (t.kind === 'school' ? 10 : 5));
    if (t.kind === 'school') g.milestones.school ??= g.day;
  }
}
export const thisYear = (g: GameState) => yearOf(g.day);
