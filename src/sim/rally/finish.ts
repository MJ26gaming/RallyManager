import { CLASS_NAME, COMPS } from '../../data/cars';
import { spirit } from '../build';
import { careOf } from '../care';
import { gain } from '../career';
import { pointsEarned } from '../champ';
import { country, mail, post, uid } from '../core';
import { payPodium } from '../decals';
import { wearOff } from '../drinks';
import { shootRally } from '../media';
import { noticedBy } from '../press';
import { meetPeople, personOf } from '../people';
import { checkTrip, estimate, eventOf, haulCost, route } from '../plan';
import { closeBoard, lookedAt, openBoard } from '../protest';
import { usedUp } from '../reckon';
import { returnRental } from '../rental';
import { recordPlayer } from '../rivals';
import { chance, clamp, range } from '../rng';
import { markLife } from '../story';
import { teardown, weekendClass } from '../tech';
import { contingency } from '../tires';
import { hasBunk, needsDriver, wearRig } from '../towing';
import { pulls } from '../travel';
import type { EventReport, GameState, Skill } from '../types';
import { carName, carValue, model } from '../vehicles';
import { entryOf, rcar } from './base';
import { fightOf } from './fight';
import { speedFactors, tenths } from './speed';
import { standings } from './stage';

/* The end, and the report. */

export function finishOut(g: GameState, result: EventReport['result'], why: string) {
  const r = g.rally!;
  r.out = result === 'finished' ? null : { result, why };
  r.snag = null;
  r.svc = null;
  r.phase = 'finish';
  if (!r.out) openBoard(g);
}
export function buildReport(g: GameState): EventReport {
  const r = g.rally!,
    e = entryOf(g),
    ev = eventOf(g, e),
    c = rcar(g),
    rt = route(ev, e.level),
    ref = { entry: e.id };
  const k = weekendClass(g),
    notices = closeBoard(g);
  if (!r.out && !lookedAt(g)) {
    const why = teardown(g, e, c, standings(g, k).findIndex((x) => x.you) + 1);
    if (why) r.out = { result: 'dq', why };
  }
  const result: EventReport['result'] = r.out?.result ?? 'finished';
  const quick = speedFactors(g);
  const cls = standings(g, k),
    all = standings(g),
    pos = cls.findIndex((x) => x.you) + 1,
    overall = all.findIndex((x) => x.you) + 1;
  const doneMiles = r.results.filter((x) => x.time !== null && x.note !== 'given').reduce((s, x) => s + r.stages[x.n - 1].miles, 0);
  const frac = Math.max(0.1, doneMiles / rt.miles);
  const est = estimate(g, { ...e, crew: r.crew, codriver: r.codriver.id });
  const ln = (k: string) => est.lines.filter((l) => l.key === k && l.amt > 0).reduce((s, l) => s + l.amt, 0);
  post(g, 'Rally fuel', -ln('rallyfuel') * (result === 'dns' ? 0.1 : frac), 'Rally fuel', ref);
  for (const l of est.lines)
    if (l.key === 'crew' && l.amt > 0)
      post(g, 'Crew', -l.amt, l.label === 'Crew' ? 'Crew pay and travel money' : l.label === 'Prep shop' ? l.detail : l.label, ref);
  const share = est.lines.find((l) => l.amt < 0);
  if (share && r.codriver.id) post(g, 'Crew', -share.amt, `${r.codriver.name}'s share of the entry`, ref);
  // Reputation, sponsors, relationships.
  let rep =
    result === 'finished'
      ? 2.2 + (pos <= 3 && cls.length >= 4 ? 4 - pos : 0) + (e.level === 'national' ? 1.5 : 0)
      : result === 'dns'
        ? -0.5
        : result === 'dq'
          ? 0
          : 0.6;
  if (result === 'finished') rep += (model(c).fan ?? 0) * 0.6 + (c.built ? 0.3 : 0);
  rep *= 1 - g.rep / 130;
  g.rep = clamp(g.rep + rep);
  for (const s of g.sponsors) if (s.deal) s.deal.events++;
  if (result === 'finished' && pos <= 3 && cls.length >= 4) payPodium(g, ev.name);
  for (const id of [...r.crew, r.codriver.id]) {
    const p = personOf(g, id);
    if (!p) continue;
    const mood = { camp: -2, truck: hasBunk(g, e) ? -2 : -7, friends: 2, motel: 1, house: 4, hotel: 4 }[e.lodging],
      tired = p.asks.filter((a) => g.day - a < 100).length;
    p.rel = clamp(
      p.rel +
        4 +
        mood * (p.note.includes('camping') ? 1.6 : 1) +
        (result === 'finished' ? 3 : result === 'dns' ? -3 : 0) -
        Math.max(0, tired - 1) * 3.2,
    );
    p.events++;
    p.skill = clamp(p.skill + (1 - p.skill / 100) * 2.2);
  }
  const teach = [...r.crew.map((id) => personOf(g, id)!)].sort((a, b) => b.skill - a.skill)[0],
    lessons: string[] = [];
  if (teach && result !== 'dns') {
    const kids = r.crew.map((id) => personOf(g, id)!).filter((p) => teach.skill - p.skill > 15);
    for (const p of kids) p.skill = clamp(p.skill + 1.6);
    if (kids.length) lessons.push(`${teach.name} spent the weekend showing ${kids.map((p) => p.name).join(' and ')} how it is done.`);
    if (teach.skill - g.skills.mechanic > 15) {
      gain(g, 'mechanic', 0.5);
      lessons.push(`You held the light for ${teach.name}, and learned something.`);
    }
  }
  shootRally(g, e, result, pos, cls.length, r.results.length);
  const award = contingency(g, e, result, cls, all);
  c.prep = 0;
  for (const id of r.mounted) {
    const t = g.tires.find((x) => x.id === id);
    if (t && t.tread < 6) t.status = 'dead';
  }
  for (const t of g.tires) t.tread = Math.round(t.tread);
  const costs: Record<string, number> = {};
  for (const x of g.ledger) if (x.entry === e.id) costs[x.cat] = (costs[x.cat] ?? 0) - x.amt;
  const skills: EventReport['skills'] = {};
  for (const k of Object.keys(g.skills) as Skill[]) {
    const d = g.skills[k] - r.skillsBefore[k];
    if (Math.abs(d) > 0.05) skills[k] = Math.round(d * 10) / 10;
  }
  if (result === 'finished') {
    g.milestones.finish ??= g.day;
    if (pos <= 3 && cls.length >= 4) g.milestones.podium ??= g.day;
    if (pos === 1 && cls.length >= 4) g.milestones.win ??= g.day;
    if (e.level === 'national') g.milestones.national ??= g.day;
    if (ev.country !== country(g)) g.milestones.abroad ??= g.day;
  }
  if (result === 'finished') spirit(g, c, ev.name);
  const rep_: EventReport = {
    id: uid(g, 'rep'),
    entry: e.id,
    event: ev.id,
    name: ev.name,
    start: e.start,
    season: e.season,
    level: e.level,
    cls: k,
    carName: carName(c),
    car: c.id,
    codriver: r.codriver.name,
    crew: r.crew.map((id) => personOf(g, id)!.name),
    result,
    why: r.out?.why ?? '',
    pos: result === 'finished' ? pos : 0,
    of: cls.length,
    overall: result === 'finished' ? overall : 0,
    overallOf: all.length,
    time: r.total + r.penalties,
    penalties: r.penalties,
    miles: Math.round(doneMiles * 10) / 10,
    milesTotal: rt.miles,
    stagesDone: r.results.filter((x) => x.time !== null && x.note !== 'given').length,
    stagesTotal: r.stages.length,
    costs: Object.entries(costs)
      .filter((x) => x[1] !== 0)
      .map(([cat, amt]) => ({ cat, amt })),
    total: 0,
    before: r.before,
    after: Object.fromEntries(COMPS.map((k) => [k, Math.round(c.comps[k].known)])) as EventReport['after'],
    hired: careOf(e)?.id,
    skills,
    rep: Math.round(rep * 10) / 10,
    award,
    log: [
      ...r.results.flatMap((x) => [
        ...r.log.filter((l) => l.h === `Before SS${x.n}`).map((l) => `${l.h}: ${l.t}`),
        `SS${x.n}: ${x.lines.join(' ')}`,
      ]),
      ...notices,
      ...lessons,
    ],
    pto: 0,
    fight: fightOf(g),
    worth: r.worth ?? carValue(c),
    standings: cls.slice(0, 12).map(({ name, car, time, you, id }) => ({ name, car, time, you, sf: tenths(quick.event(id)) })),
    speed: {
      stages: quick.stages.map((x) => (x.has('you') ? tenths(x.get('you')!) : null)),
      event: tenths(quick.event('you')),
    },
  };
  c.history.push({
    day: g.day,
    text: result === 'finished' ? `Finished ${ev.name}, P${pos} of ${cls.length} in ${CLASS_NAME[k]}.` : `${ev.name}: ${r.out!.why}.`,
  });
  if (!e.rental) markLife(g, c, rep_.miles);
  return rep_;
}
/** Charge the drive home and close the books on the event. */
export function closeRally(g: GameState): EventReport {
  const e = entryOf(g),
    ev = eventOf(g, e),
    rep = buildReport(g),
    chk = checkTrip(g, e),
    ref = { entry: e.id };
  const haul = haulCost(g, ev, chk.miles, e.back - e.depart + 1, e.transport, 2 + e.crew.length),
    dead = e.transport === 'plated' && (rep.result === 'crashed' || rep.result === 'broke');
  const gone = returnRental(g, e);
  if (gone) {
    rep.log.push(gone.text);
    mail(g, ev.name, 'Handing the car back', gone.text, gone.bill ? 'bad' : 'good');
  }
  if (dead) {
    post(g, 'Towing', -Math.round(150 + chk.miles * 2.1), `Flatbed home, ${chk.miles} mi`, ref);
    rep.log.push('You drove it there. A flatbed drove it home.');
  } else
    post(g, 'Towing', (-haul.fuel / 2) * range(g, 0.95, 1.08), `${pulls(e.transport) ? 'Tow fuel' : 'Travel'} home, ${chk.miles} mi`, ref);
  if (e.transport === 'owned') {
    post(g, 'Towing', -haul.rig, needsDriver(g, 'owned') ? 'Tow rig upkeep and a hired driver' : 'Tow rig upkeep', ref);
    wearRig(g, chk.miles * 2);
  }
  if (wearOff(g) >= 8) rep.log.push('The energy drinks wore off on the drive home.');
  g.fatigue = clamp(g.fatigue + chk.fatigueBack * (chk.backTight ? 1.5 : 1));
  if (chk.backTight && chance(g, 0.12)) {
    post(g, 'Towing', -420, 'Fell asleep, clipped a guardrail, bent the trailer fender', ref);
    rep.log.push('The overnight drive home nearly went very wrong.');
  }
  const met = result(rep) ? meetPeople(g) : null;
  if (met)
    mail(
      g,
      met.name,
      'Good meeting you at service',
      `If you ever need ${met.role === 'crew' ? 'a hand at service' : 'someone in the right seat'}, let me know. I am in ${met.town}.`,
      'good',
    );
  const costs: Record<string, number> = {};
  for (const x of g.ledger) if (x.entry === e.id) costs[x.cat] = (costs[x.cat] ?? 0) - x.amt;
  rep.costs = Object.entries(costs)
    .filter((x) => x[1] !== 0)
    .map(([cat, amt]) => ({ cat, amt }));
  rep.total = rep.costs.reduce((s, x) => s + x.amt, 0);
  recordPlayer(g, rep);
  const round = g.rounds.find((x) => x.event === rep.event && x.season === rep.season && x.level === rep.level);
  if (round && rep.result !== 'dns') rep.points = pointsEarned(g, rep, round);
  rep.real = usedUp(g, rep);
  e.status = 'done';
  g.reports.push(rep);
  g.rally = null;
  noticedBy(g, rep);
  return rep;
}
const result = (r: EventReport) => r.result !== 'dns';
