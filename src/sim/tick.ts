import { closeWhale } from './whale';
import { unfold } from './unfold';
import { creep, nextYear, raiseFor, trimmed } from './household';
import { applyLinked, isLinked, laterDay } from './linked';
import { closing, review } from './review';
import { clockIn, seenAgain } from './story';
import { presence } from './look';
import { finishBuild } from './build';
import { K } from '../data/constants';
import { boss, laid, car as getCar, dayRate, country, disposable, mail, post, refuse, uid, rentNow } from './core';
import { isWeekend, isWorkday, fmtDay, ymd, holidayOn, yearOf, dayFrom } from './dates';
import { checkDeals, gain, resolvePitch, runTraining, signDeal, SKILL_NAME } from './career';
import { leaveDays, processInvites, tripWorkdays } from './people';
import { deadlines, eventOf, processPto, withdraw } from './plan';
import { earned, ptoCost, rolled, ROLLOVER, takeLeave } from './leave';
import { nDays } from './words';
import { beginRally, closeRally } from './rally';
import { addTires, carValue, finishRepair, model, refreshMarket, reveal, sellTo } from './vehicles';
import { dropRig, finishCdl, finishFavor, moodLender, rigValue } from './towing';
import { hasTool, helpToday, where } from './workshop';
import { mediaDay } from './media';
import { wearOff } from './drinks';
import { LAST } from './heart';
import { skyDay } from './outlook';
import { pressDay, speak } from './press';
import { doorDay } from './works';
import { earn } from './feats';
import { finishPost, type Topic } from './posts';
import { labelNotice } from './labels';
import { clean, finishFix } from './tech';
import { fileClaim, tireDay } from './tires';
import { lockUp, payday, resolveApply, takeJob } from './work';
import { maybeLife } from './life';
import { finishBody } from './body';
import { gearNotice } from './gear';
import { jobWeather } from './layoff';
import { finishRust, rustYear } from './parts';
import { trailerYear } from './trailer';
import { storage } from './core';
import { careDay, settleCare } from './care';
import { processPacts, settlePacts } from './pact';
import { hearList } from './waitlist';
import { payLoan, payRig } from './loan';
import { cancelRental } from './rental';
import { organizers } from './calls';
import { closeSeason } from './champ';
import { dailyRounds, rivalWinter } from './rivals';
import { checkGoal } from './goals';
import { clamp, range } from './rng';
import type { Choice, Entry, EventReport, GameState, Task } from './types';

export const EFFORT = {
  light: { name: 'Light', mult: 0.55, tired: -1.5, note: 'Evenings mostly free' },
  steady: { name: 'Steady', mult: 1, tired: -0.85, note: 'A few nights and most Saturdays' },
  allin: { name: 'All in', mult: 1.4, tired: 0.35, note: 'Every night. You will wear down' },
};
/** Hours available for the garage and everything else rally on a given day. */
export function freeHours(g: GameState, day: number): number {
  if (g.training.some((t) => day >= t.start - t.lead && day <= t.end)) return 0;
  if (g.duty === day) return 0;
  const base = isWeekend(day) || holidayOn(day, country(g)) ? 7 : laid(g) ? 5 : 2.1;
  return Math.round(base * EFFORT[g.effort].mult * (1 - Math.max(0, g.fatigue - 40) / 130) * 10) / 10;
}

function finishTask(g: GameState, t: Task) {
  const c = t.car ? getCar(g, t.car) : undefined;
  if (t.kind === 'repair' && c) {
    finishRepair(g, c, t.comp!, t.method!);
    mail(g, 'Garage', `Done: ${t.title}`, `The ${model(c).short} is back together.`, 'good');
  }
  if (t.kind === 'inspect' && c) {
    reveal(g, c, Math.max(3, 9 - g.skills.mechanic / 14) * (hasTool(g, 'scan') ? 0.6 : 1));
    gain(g, 'mechanic', 0.25);
    mail(g, 'Garage', 'Inspection finished', 'You have a much better idea of what the car needs.', 'good');
  }
  if (t.kind === 'prep' && c) {
    c.prep = 1;
    delete c.mud;
    mail(
      g,
      'Garage',
      'Preparation finished',
      'Every fastener marked, every line checked. Mechanical trouble is less likely at the next event.',
      'good',
    );
  }
  if (t.kind === 'practice') {
    gain(g, 'notes', 0.9);
    gain(g, 'consistency', 0.3);
    mail(g, 'Practice', 'Evening session done', `${SKILL_NAME.notes} now ${g.skills.notes.toFixed(0)}.`);
  }
  if (t.kind === 'side') {
    const a = Math.round((110 + g.skills.mechanic * 1.3) / 5) * 5;
    post(g, 'Side work', a, 'Side job');
    g.fatigue = clamp(g.fatigue + 4);
  }
  if (t.kind === 'comply' && c) {
    if (t.ref === 'body:all') finishBody(g, c);
    else if (t.ref === 'rust:all') finishRust(g, c);
    else finishFix(g, c, t.ref!);
  }
  if (t.kind === 'build' && c) finishBuild(g, c, t.ref!);
  if (t.kind === 'favor') finishFavor(g);
  if (t.kind === 'cdl') finishCdl(g);
  if (t.kind === 'content') finishPost(g, t.ref as Topic);
  if (t.kind === 'fit') {
    gain(g, 'stamina', 1.6);
    g.fatigue = clamp(g.fatigue + 2);
    mail(
      g,
      'Training',
      'A week of early runs',
      `${SKILL_NAME.stamina} now ${g.skills.stamina.toFixed(0)}. Your co-driver says you have stopped panting into the intercom.`,
    );
  }
  if (t.kind === 'apply') resolveApply(g, t.ref!);
  if (t.kind === 'pitch') resolvePitch(g, t.ref!);
  if (t.kind === 'appearance') {
    const s = g.sponsors.find((x) => x.id === t.ref);
    if (s?.deal) {
      s.deal.shows++;
      const c = g.cars.find((x) => x.id === g.activeCar) ?? g.cars[0],
        rough = !!c && (c.totalled || (presence(c)?.p ?? 0) < -0.05);
      g.rep = clamp(g.rep + (rough ? 0.2 : 0.6));
      if (rough) s.warmth = clamp(s.warmth - 10);
      mail(
        g,
        s.name,
        rough ? 'About Saturday' : 'Great Saturday',
        rough
          ? 'People asked whether everybody was all right. Maybe bring it with both headlights next time.'
          : 'Kids loved the car. Thank you.',
        rough ? 'info' : 'good',
      );
    }
  }
  if (t.kind === 'reshell' && c) {
    delete c.dents;
    delete c.odd;
    delete c.mud;
    delete c.deco;
    c.rust = 2;
    const s = c.comps.chassis;
    s.cond = s.known = Math.min(98, 86 + g.skills.mechanic * 0.1);
    s.err = 3;
    s.quality = 1;
    s.miles = 0;
    c.twist = 0;
    c.totalled = false;
    c.hold = false;
    clean(c, 'cage');
    clean(c, 'firewall');
    c.cert = yearOf(g.day);
    c.history.push({ day: g.day, text: 'Everything moved into a new caged shell. New logbook issued.' });
    post(g, 'Safety & license', -150, 'New logbook inspection', { car: c.id });
    mail(g, 'Garage', 'The new shell is done', `The ${model(c).short} lives again, and it is straight.`, 'good');
  }
}
function work(g: GameState) {
  let h =
    freeHours(g, g.day) +
    helpToday(
      g,
      g.tasks.some((t) => t.car && t.ready <= g.day),
    );
  for (const t of [...g.tasks]) {
    if (h <= 0) break;
    if (t.ready > g.day) continue;
    const c = t.car ? getCar(g, t.car) : undefined;
    if (t.car && (!c || c.shopUntil > g.day || c.readyDay > g.day)) continue;
    const use = Math.min(h, t.hours - t.done);
    t.done += use;
    h -= use;
    g.wrenched = Math.round(((g.wrenched ?? 0) + use) * 10) / 10;
    if (c) clockIn(g, c, use);
    if (t.done >= t.hours - 0.01) {
      g.tasks = g.tasks.filter((x) => x !== t);
      finishTask(g, t);
    }
  }
}
function awayDay(g: GameState, e: Entry, day: number): number {
  if (!isWorkday(day, country(g)) || (day === e.depart && e.afterWork)) return 0;
  if (laid(g)) return 0;
  if (boss(g)) {
    lockUp(g, 1, `Shop closed, ${fmtDay(day)}`, e.id);
    return 0;
  }
  const need = ptoCost(g, 1);
  if (e.pto !== 'approved') {
    post(g, 'Unpaid leave', -dayRate(g) * need, `Unapproved day off, ${fmtDay(day)}`, { entry: e.id });
    return 0;
  }
  const paid = takeLeave(g, need);
  if (need - paid > 0.001) post(g, 'Unpaid leave', -dayRate(g) * (need - paid), `Out of PTO, ${fmtDay(day)}`, { entry: e.id });
  return paid;
}
/** Living costs for the month, after any cutting back. */
export function cutBack(g: GameState) {
  const living = trimmed(g, g.job, g.day);
  if (living === g.job.living) return;
  if (!g.mail.some((m) => m.subject === 'The household budget' && g.day - m.day < 300))
    mail(
      g,
      'Home',
      'The household budget',
      'We are spending like you still have the old paycheck. The streaming services are gone, the good cheese is gone, and we are looking at a smaller place. It will take a few months to show.',
      'info',
    );
  g.job.living = living;
}
function newYear(g: GameState, y: number) {
  const reps = g.reports.filter((r) => r.season === y - 1),
    fin = reps.filter((r) => r.result === 'finished');
  const best = fin.length ? fin.reduce((a, b) => (b.pos / b.of < a.pos / a.of ? b : a)) : null;
  g.seasons.push({
    year: y - 1,
    cash: g.cash,
    events: reps.length,
    finishes: fin.length,
    spend: rallySpend(g, y - 1),
    miles: reps.reduce((s, r) => s + r.miles, 0),
    best: best ? `P${best.pos} of ${best.of}, ${best.name}` : '',
    close: closing(g),
  });
  labelNotice(g, y);
  rustYear(g);
  gearNotice(g, y);
  trailerYear(g, y);
  settlePacts(g, y);
  settleCare(g, y);
  const before = g.job.takeHome,
    next = nextYear(g, g.job);
  g.job.living = next.living;
  if (boss(g)) {
    mail(
      g,
      'Your accountant',
      `Your ${y} numbers`,
      `The shop is on track for about $${g.job.takeHome.toLocaleString('en-US')} a month. Living costs rose about 2%. Please stop paying for brake pads from the business account.`,
      'info',
    );
  } else if (!laid(g)) {
    const raise = raiseFor(g.standing);
    g.job.salary = Math.round((g.job.salary * (1 + raise)) / 100) * 100;
    g.job.takeHome = next.takeHome;
    const lost = Math.max(0, g.pto - ROLLOVER);
    g.pto = rolled(g.pto);
    mail(
      g,
      'Human resources',
      `Your ${y} statement`,
      `Your pay changes by ${(raise * 100).toFixed(1)}%, from $${before.toLocaleString('en-US')} to $${g.job.takeHome.toLocaleString('en-US')} a month after tax. Living costs rose about 2%${creep(g.job.takeHome - before * 1.022) >= 15 ? ', and the household found a use for some of the rest' : ''}.${lost > 0.2 ? ` ${nDays(lost)} of PTO over the ${ROLLOVER}-day rollover limit expired.` : ''}`,
      raise > 0.02 ? 'good' : 'info',
    );
  }
  mail(g, g.team, `${y - 1} season in review`, review(g, y - 1).text.join(' '), 'good');
  if (reps.length) g.review = y - 1;
  for (const p of g.people) {
    p.rel = clamp(p.rel + (40 - p.rel) * 0.08);
    if (p.events === 0 && p.rel < 20) p.rel += 4;
  }
  // A name fades a little every winter, unless there is not much of one yet.
  g.rep = clamp(g.rep - Math.max(0, g.rep - 30) * 0.1);
  closeWhale(g, y - 1);
  closeSeason(g, y - 1);
  checkGoal(g);
  rivalWinter(g, y);
}
export const RALLY_CATS = [
  'Car purchase',
  'Tow rig',
  'Safety & license',
  'Entry fee',
  'Towing',
  'Lodging',
  'Food',
  'Rally fuel',
  'Crew',
  'Tires',
  'Spares',
  'Repairs',
  'Build',
  'Car rental',
  'Training',
  'Event sundries',
  'Medical',
  'Unpaid leave',
];
const RALLY_BACK = ['Refund', 'Car sale', 'Tire sale', 'Sponsor'];
/** Net rally spending for a calendar year, after refunds, resale and sponsor cash. */
export function rallySpend(g: GameState, y: number): number {
  return -g.ledger
    .filter((t) => ymd(t.day).y === y && (RALLY_CATS.includes(t.cat) || RALLY_BACK.includes(t.cat)))
    .reduce((s, t) => s + t.amt, 0);
}

/** Money in and out by month, newest first. The opening balance is not income. */
export function flow(g: GameState, n = 12) {
  const out: { y: number; m: number; pay: number; home: number; rally: number; other: number; net: number }[] = [],
    now = ymd(g.day);
  for (let i = 0, y = now.y, m = now.m; i < n && dayFrom(y, m, 1) + 31 > g.startDay; i++) {
    out.push({ y, m, pay: 0, home: 0, rally: 0, other: 0, net: 0 });
    if (--m < 0) {
      m = 11;
      y--;
    }
  }
  for (const t of g.ledger) {
    if (t.cat === 'Opening balance') continue;
    const d = ymd(t.day),
      r = out.find((x) => x.y === d.y && x.m === d.m);
    if (!r) continue;
    r.net += t.amt;
    if (RALLY_CATS.includes(t.cat) || RALLY_BACK.includes(t.cat)) r.rally += t.amt;
    else if (t.cat === 'Paycheck') r.pay += t.amt;
    else if (t.cat === 'Living' || t.cat === 'Household') r.home += t.amt;
    else r.other += t.amt;
  }
  return out;
}
/** Advance exactly one day. `away` is the entry being attended, if any. */
export function tick(g: GameState, away: Entry | null = null): number {
  g.day++;
  const d = ymd(g.day);
  let used = 0;
  if (d.d === 1) {
    payday(g);
    jobWeather(g);
    if (g.lender && g.lender.mood < 65) moodLender(g, 1.5);
    cutBack(g);
    post(g, 'Living', -g.job.living, 'Rent, food, insurance, everything else');
    if (rentNow(g)) post(g, 'Workshop', -rentNow(g), `Rent, ${where(g).name.toLowerCase()}`);
    if (storage(g)) post(g, 'Workshop', -storage(g), g.tow?.truck === 'tractor' ? 'Somewhere to park the truck' : 'Trailer storage lot');
    payLoan(g);
    payRig(g);
    if (g.cash < 0) post(g, 'Interest', Math.min(-1, g.cash * K.creditMonthly), 'Credit card interest');
    g.pto = earned(g, g.pto);
    g.standing = clamp(g.standing + (72 - g.standing) * 0.07);
  }
  if (d.d === 1 && d.m === 0) newYear(g, d.y);
  if (d.w === 1) seenAgain(g);
  if (d.d === 20 && d.m === 4) {
    const cost = Math.round((g.job.living * 0.22) / 10) * 10;
    g.decisions.push({
      id: uid(g, 'd'),
      day: g.day,
      title: 'The family reunion is this summer',
      body: 'It is the same week every year. You have missed it before, and it was mentioned.',
      choices: [
        {
          label: 'Go for the whole week',
          note: `4 days of PTO and $${cost}. You come back rested`,
          fx: [
            { t: 'pto', d: -4 },
            { t: 'cash', amt: -cost, cat: 'Household', memo: 'Family reunion' },
            { t: 'fatigue', d: -45 },
          ],
        },
        {
          label: 'Fly in for the weekend',
          note: `1 day of PTO and $${cost + 260}`,
          fx: [
            { t: 'pto', d: -1 },
            { t: 'cash', amt: -cost - 260, cat: 'Household', memo: 'Flights to the family reunion' },
            { t: 'fatigue', d: -8 },
          ],
        },
        { label: 'Tell them there is a rally', note: 'Costs nothing except how you feel about it', fx: [{ t: 'fatigue', d: 24 }] },
      ],
    });
  }
  if (away) used = awayDay(g, away, g.day);
  else {
    work(g);
    g.fatigue = clamp(g.fatigue + EFFORT[g.effort].tired - (g.fatigue > 40 ? 0.9 : 0));
  }
  if (!g.rally) {
    wearOff(g);
    if (g.habit) g.habit = g.habit < 0.2 ? undefined : g.habit * 0.9;
    if (g.heart && g.heart.n > 1) g.over ??= LAST;
    if (g.heart?.ok === g.day && !g.over)
      mail(
        g,
        'Your cardiologist',
        'You can race again',
        'Your tests look good. I have signed the form. Water exists, and it is very cheap.',
        'good',
      );
  }

  tireDay(g);
  mediaDay(g);
  doorDay(g);
  if (g.day === dayFrom(2027, 9, 1) && g.cars.some((c) => !c.totalled))
    mail(
      g,
      'U.S. Rally Championship',
      'Roll cage rule for 2028',
      'From January 1, 2028, a roll cage without windshield support braces cannot start, whoever signed it. If you are not sure about yours, an annual inspection or a shop will tell you. Welders get busy in December.',
      'info',
    );
  for (const s of g.shop.filter((x) => x.done <= g.day)) {
    const c = getCar(g, s.car);
    g.shop = g.shop.filter((x) => x !== s);
    if (c) {
      finishRepair(g, c, s.comp, 'pro');
      mail(g, 'Rally shop', 'Your car is ready', `${model(c).short}: the work is finished.`, 'good');
    }
  }
  for (const c of [...g.cars]) {
    if (c.readyDay === g.day && c.bought < g.day)
      mail(
        g,
        'Driveway',
        `The ${model(c).short} has arrived`,
        'It is a little worse than the photos, as always. Inspect it before you plan anything big.',
        'good',
      );
    if (c.saleListed && g.day >= c.saleListed.until && c.shopUntil <= g.day) {
      const price = Math.round((Math.min(c.saleListed.ask, carValue(c) * 1.05) * range(g, 0.92, 1)) / 50) * 50;
      if (g.entries.some((e) => e.car === c.id && e.status === 'active')) continue;
      g.decisions.push({
        id: uid(g, 'd'),
        day: g.day,
        title: `An offer on the ${model(c).short}`,
        body: `Someone drove three hours to look at it and is standing in your driveway with $${price.toLocaleString()} in cash.`,
        choices: [
          { label: `Sell for $${price.toLocaleString()}`, fx: [{ t: 'sellcar', car: c.id, amt: price }] },
          { label: 'Keep it', fx: [] },
        ],
      });
      c.saleListed = null;
    }
  }
  organizers(g);
  hearList(g);
  dailyRounds(g);
  if (g.passport === g.day)
    mail(
      g,
      'Passport office',
      'Your passport is here',
      'The photo makes you look like a customs problem. You can cross the border to rally now.',
      'good',
    );
  if (!away) skyDay(g);
  if (!away) pressDay(g);
  processInvites(g);
  processPacts(g);
  if (!away) careDay(g);
  processPto(g);
  runTraining(g);
  checkDeals(g);
  if (g.day >= g.marketDay) refreshMarket(g);
  for (const e of g.entries) {
    const ev = eventOf(g, e),
      dl = deadlines(ev, e.start);
    if (e.status === 'planned') {
      if (g.day === dl.open) mail(g, ev.name, 'Entries are open', `The early rate runs until ${fmtDay(dl.late - 1)}.`, 'info');
      if (g.day === dl.late - 2) mail(g, ev.name, 'Early entry closes in two days', 'After that the late fee applies.', 'bad');
      if (g.day === dl.close - 1) mail(g, ev.name, 'Entries close tomorrow', 'You are planning this rally but have not entered.', 'bad');
      if (g.day > dl.close) {
        if (e.rental) cancelRental(g, e);
        e.status = 'missed';
        mail(g, ev.name, 'Entries closed', 'You did not enter in time, so the plan was dropped.', 'bad');
      }
    }
    if (e.status === 'entered' && g.day > e.depart && !away) {
      if (e.rental) cancelRental(g, e);
      e.status = 'missed';
      g.rep = clamp(g.rep - 2);
      mail(g, ev.name, 'Did not start', 'You never left home. The entry fee is gone.', 'bad');
    }
  }
  g.entries = g.entries.filter((e) => !(e.status === 'missed' && e.paidDay < 0 && g.day - e.start > 30));
  if (!away) {
    laterDay(g);
    maybeLife(g);
  }
  if (!boss(g) && !laid(g) && g.standing < 22 && g.standingWarn < g.day) {
    g.standingWarn = g.day + 90;
    g.standing = 30;
    mail(
      g,
      'Your manager',
      'Formal warning',
      'We need to talk about your attendance. I will not be approving much time off for the next three months.',
      'bad',
    );
  }
  unfold(g);
  if (g.feats) earn(g);
  if (g.cash < -K.creditLimit && !g.decisions.some((x) => x.title === 'The bank has called')) collapse(g);
  return used;
}
function collapse(g: GameState) {
  const c = [...g.cars].sort((a, b) => carValue(b) - carValue(a))[0];
  const amt = c ? Math.round((carValue(c) * 0.72) / 50) * 50 : 0;
  const choices: Choice[] = [];
  if (c) choices.push({ label: `Sell the ${model(c).short} today for $${amt.toLocaleString()}`, fx: [{ t: 'sellcar', car: c.id, amt }] });
  if (g.rig)
    choices.push({
      label: `Sell the truck and trailer, $${rigValue(g).toLocaleString()}`,
      fx: [{ t: 'cash', amt: 0, cat: 'Tow rig', memo: 'rig' }],
    });
  if (!choices.length && disposable(g) > 0) return;
  choices.push({ label: 'Hang up the helmet', note: 'Ends this career', fx: [{ t: 'endcareer' }] });
  g.decisions.push({
    id: uid(g, 'd'),
    day: g.day,
    title: 'The bank has called',
    body: `You are past your $${K.creditLimit.toLocaleString()} credit line. Something has to go.`,
    choices,
  });
}

/* ---------- Player-facing time controls ---------- */
export const departing = (g: GameState) => g.entries.find((e) => e.status === 'entered' && e.depart <= g.day);
export interface Advance {
  days: number;
  why: string;
}
/** Advance up to `max` days, stopping early for anything the player has to answer. */
export function advanceTime(g: GameState, max: number, untilNews: boolean): Advance {
  if (g.over) refuse('This career has ended.');
  if (g.rally) refuse('Finish the rally weekend first.');
  if (g.decisions.length) return { days: 0, why: 'A decision is waiting' };
  const dep = departing(g);
  if (dep) return { days: 0, why: `Today is departure day for ${eventOf(g, dep).name}` };
  for (let i = 1; i <= max; i++) {
    const top = g.mail[0]?.id ?? 0;
    const busy = g.tasks.length + g.shop.length > 0;
    tick(g);
    if (g.decisions.length) return { days: i, why: g.decisions[0].title };
    const dd = departing(g);
    if (dd) return { days: i, why: `Departure day for ${eventOf(g, dd).name}` };
    if (untilNews) {
      const fresh = g.mail.filter((m) => m.id > top && m.tone !== 'info');
      if (fresh.length) return { days: i, why: fresh[fresh.length - 1].subject };
      const open = g.entries.find((e) => e.status === 'planned' && g.day === deadlines(eventOf(g, e), e.start).open);
      if (open) return { days: i, why: `Entries open for ${eventOf(g, open).name}` };
      if (busy && g.tasks.length + g.shop.length === 0) return { days: i, why: 'The work list is empty' };
      const soon = g.entries.find((e) => e.status === 'entered' && e.depart - g.day === 7);
      if (soon) return { days: i, why: `${eventOf(g, soon).name} is a week away` };
    }
  }
  return { days: max, why: '' };
}
export function startWeekend(g: GameState, e: Entry) {
  if (g.day !== e.depart) refuse(`You leave on ${fmtDay(e.depart)}.`);
  beginRally(g, e);
  if (leaveDays(g, e) > 0 && e.pto !== 'approved') {
    const unpaid = tripWorkdays(g, e);
    g.standing = clamp(g.standing - 9 - unpaid * 4);
    mail(
      g,
      'Your manager',
      'Where are you?',
      'You did not have approval for these days. They are unpaid, and we will talk when you are back.',
      'bad',
    );
  }
}
export function goHome(g: GameState): EventReport {
  const e = g.entries.find((x) => x.id === g.rally!.entry)!;
  let used = awayDay(g, e, g.day);
  while (g.day < e.end) used += tick(g, e);
  const rep = closeRally(g);
  while (g.day < e.back) used += tick(g, e);
  // Unpaid days on the way home belong to the event too.
  const unpaid = -g.ledger.filter((t) => t.entry === e.id && t.cat === 'Unpaid leave').reduce((s, t) => s + t.amt, 0);
  const had = rep.costs.find((c) => c.cat === 'Unpaid leave');
  if (unpaid && !had) rep.costs.push({ cat: 'Unpaid leave', amt: unpaid });
  else if (had) had.amt = unpaid;
  rep.total = rep.costs.reduce((s, c) => s + c.amt, 0);
  rep.pto = used;
  if (rep.real) rep.real.pto = Math.round(used * dayRate(g));
  checkGoal(g);
  return rep;
}
export function resolveDecision(g: GameState, id: string, choice: number) {
  const d = g.decisions.find((x) => x.id === id)!;
  g.decisions = g.decisions.filter((x) => x !== d);
  for (const f of d.choices[choice].fx) {
    if (f.t === 'press') {
      speak(g, f);
      continue;
    }
    if (isLinked(f)) {
      applyLinked(g, f);
      continue;
    }
    if (f.t === 'cash') {
      if (f.cat === 'Tow rig' && f.memo === 'rig') dropRig(g, 'Forced sale of the truck and trailer');
      else post(g, f.cat, f.amt, f.memo);
    }
    if (f.t === 'rel') {
      const p = g.people.find((x) => x.id === f.id);
      if (p) p.rel = clamp(p.rel + f.d);
    }
    if (f.t === 'fatigue') g.fatigue = clamp(g.fatigue + f.d);
    if (f.t === 'standing') g.standing = clamp(g.standing + f.d);
    if (f.t === 'rep') g.rep = clamp(g.rep + f.d);
    if (f.t === 'pto') {
      if (boss(g)) lockUp(g, -f.d, 'Shop closed for family');
      else if (f.d > 0) g.pto = laid(g) ? g.pto : g.pto + f.d;
      else if (!laid(g)) {
        const gap = -f.d - takeLeave(g, -f.d);
        if (gap > 0.01) post(g, 'Household', -dayRate(g) * gap, `Unpaid days off, ${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}`);
      }
    }
    if (f.t === 'clients' && boss(g)) g.clients = clamp((g.clients ?? 0) + f.d, 0, 92);
    if (f.t === 'twist') {
      const c = getCar(g, f.car);
      if (c) {
        c.twist = clamp(c.twist + f.d, 0, 60);
        c.history.push({ day: g.day, text: 'Put on an alignment rack by a friendly shop.' });
      }
    }
    if (f.t === 'delay') {
      const t = g.tasks.find((x) => x.id === f.task);
      if (t) t.ready += f.d;
    }
    if (f.t === 'lodging') {
      const e = g.entries.find((x) => x.id === f.entry);
      if (e && e.status === 'entered') {
        e.lodging = f.to;
        e.bookedDay = g.day;
      }
    }
    if (f.t === 'raise') {
      const j = g.job;
      j.salary = Math.round((j.salary * f.k) / 100) * 100;
      const had = j.takeHome;
      j.takeHome = Math.round((j.takeHome * f.k) / 5) * 5;
      j.living = Math.round((j.living + creep(j.takeHome - had)) / 5) * 5;
      j.flex = f.flex;
      g.promoted = g.day;
    }
    if (f.t === 'job') takeJob(g, f.job);
    if (f.t === 'tires') addTires(g, f.n, f.kind, 'used', f.tread, 0);
    if (f.t === 'claim') fileClaim(g, f.pos, f.ahead);
    if (f.t === 'spare') g.spares[f.comp] += f.n;
    if (f.t === 'mail') mail(g, f.from, f.subject, f.body, f.tone);
    if (f.t === 'withdraw') {
      const e = g.entries.find((x) => x.id === f.entry);
      if (e?.status === 'entered') withdraw(g, e);
    }
    if (f.t === 'sellcar') {
      const c = getCar(g, f.car);
      if (c) {
        sellTo(g, c, f.amt, `Sold the ${model(c).short}`);
      }
    }
    if (f.t === 'renew') {
      const s = g.sponsors.find((x) => x.id === f.sponsor);
      if (s) signDeal(g, s);
    }
    if (f.t === 'away') {
      const p = g.people.find((x) => x.id === f.id);
      if (p) {
        p.blackout = f.until;
        for (const e of g.entries)
          if (['planned', 'entered'].includes(e.status) && e.codriver === p.id && e.depart < f.until) {
            e.codriver = null;
            e.invites[p.id] = { state: 'no', day: g.day, why: 'Sitting with somebody else' };
          }
      }
    }
    if (f.t === 'share') {
      const p = g.people.find((x) => x.id === f.id);
      if (p) p.share = f.to;
    }
    if (f.t === 'endcareer') g.over = 'You sold the last of the spares, paid off the cards, and kept the helmet on a shelf.';
  }
}
