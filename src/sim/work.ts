import { jobMoved } from './workshop';
import { JOBS, type Job } from '../data/constants';
import { benefits } from './layoff';
import { boss, laid, costIndex, dayRate, mail, post, refuse, uid, quitPromises } from './core';
import { chance, clamp, hash, norm, range } from './rng';
import type { GameState } from './types';

/* ---------- Changing jobs ---------- */
export const APPLY_HOURS = 6,
  WAIT = 12;
const moved = (g: GameState) => g.day - (g.jobSince ?? -400);
/** Chance that an application turns into an offer, and why. */
export function hireOdds(g: GameState, j: Job): { p: number; why: string } {
  const trade = g.laid?.job.id ?? g.job.id,
    same = trade === j.id,
    m = g.skills.mechanic;
  let p = same ? 0.42 : 0.3,
    why = same ? 'You already do this work' : 'A change of trade';
  if (j.id === 'tech') {
    p = same ? 0.5 : clamp((m - 25) / 75, 0.05, 0.75);
    why = m < 45 ? 'They want someone who can wrench' : 'Your wrenching speaks for itself';
  }
  if (j.id === 'engineer' && !same) {
    p = trade === 'student' ? 0.5 : trade === 'dev' ? 0.35 : 0.16;
    why = trade === 'student' ? 'They hire graduates' : 'Most want a degree on the wall';
  }
  if (j.id === 'dev' && !same) {
    p = trade === 'engineer' ? 0.24 : trade === 'student' ? 0.2 : 0.07;
    why = 'Hundreds of people applied';
  }
  if (j.id === 'pro' && !same) {
    p = g.job.id === 'engineer' || trade === 'dev' ? 0.08 : 0.02;
    why = 'They want somebody who already has the job';
  }
  if (laid(g)) {
    p = Math.min(0.42, p * 0.8);
    why += '. They take weeks to call back';
  } else if (moved(g) < 365) {
    p *= 0.5;
    why = 'You only just changed jobs';
  }
  return { p, why };
}
export const openings = () => JOBS.filter((j) => j.id !== 'student' && j.id !== 'shop');
export function apply(g: GameState, id: string) {
  if (g.tasks.some((t) => t.kind === 'apply')) refuse('One application at a time. Your evenings are full enough.');
  if ((g.jobCool ?? 0) > g.day) refuse('You have sent out enough résumés for now.');
  const j = openings().find((x) => x.id === id) ?? refuse('Nobody is hiring for that.');
  g.tasks.push({
    id: uid(g, 'task'),
    kind: 'apply',
    title: `Apply: ${j.title.toLowerCase()}`,
    hours: APPLY_HOURS,
    done: 0,
    ready: g.day + (laid(g) ? WAIT + ((hash(`${g.seed}|call|${g.day}`) >>> 0) % 15) : 0),
    ref: id,
  });
}
export function resolveApply(g: GameState, id: string) {
  const j = JOBS.find((x) => x.id === id)!;
  g.jobCool = g.day + (laid(g) ? 7 : 21);
  if (!chance(g, hireOdds(g, j).p)) {
    mail(
      g,
      'Recruiting',
      'We went with someone else',
      'Thank you for your interest. We will keep your résumé on file, next to all the others.',
      'info',
    );
    return;
  }
  const w = 0.5 + 0.5 * costIndex(g),
    k =
      g.laid?.job.id === id
        ? (g.laid.job.takeHome / (j.takeHome * w)) * range(g, 0.92, 1.06)
        : g.job.id === id
          ? (g.job.takeHome / (j.takeHome * w)) * range(g, 1.03, 1.13)
          : range(g, 0.94, 1.1);
  const takeHome = Math.round((j.takeHome * w * k) / 25) * 25,
    salary = Math.round((j.salary * w * k) / 500) * 500,
    pto = j.pto + (chance(g, 0.3) ? 3 : 0);
  // Better pay quietly raises the cost of living too.
  const living = Math.round((g.job.living + Math.max(0, takeHome - (g.laid?.job.takeHome ?? g.job.takeHome)) * 0.3) / 5) * 5;
  const booked = g.entries.filter((e) => e.status === 'entered' && e.pto === 'approved' && e.depart > g.day).length;
  g.decisions.push({
    id: uid(g, 'd'),
    day: g.day,
    title: `An offer: ${j.title.toLowerCase()}`,
    body: `$${takeHome.toLocaleString('en-US')} a month after tax, ${pto} days of PTO, ${j.flex.toLowerCase()} flexibility. You take home $${g.job.takeHome.toLocaleString('en-US')} now${boss(g) ? ', and would have to close the shop' : ''}.${booked ? ` Your new boss has not approved ${booked === 1 ? 'the trip' : `the ${booked} trips`} you have booked.` : ''}`,
    choices: [
      {
        label: 'Take the job',
        note: 'You start with two days off',
        fx: [{ t: 'job', job: { id: j.id, title: j.title, salary, takeHome, living, pto, flex: j.flex, overtime: j.overtime } }],
      },
      { label: 'Stay where you are', fx: [] },
    ],
  });
}
export function takeJob(g: GameState, job: GameState['job']) {
  if (boss(g)) closeShop(g, true);
  delete g.laid;
  delete g.rumor;
  quitPromises(g);
  g.job = { ...job };
  g.pto = 2;
  g.standing = 60;
  g.standingWarn = 0;
  g.jobSince = g.day;
  for (const e of g.entries) if (e.status === 'planned' || e.status === 'entered') e.pto = 'none';
  mail(
    g,
    'Human resources',
    'Welcome aboard',
    'Your laptop, badge and parking pass are ready. Time off is requested through the portal.',
    'good',
  );
  jobMoved(g);
}

/* ---------- Your own shop ---------- */
export const SHOP = { cost: 7500, skill: 50, resale: 3000 };
/** What the shop would clear each month with a full book of customers. */
export const shopPotential = (g: GameState) => (2300 + g.skills.mechanic * 44 + g.rep * 18) * (0.5 + 0.5 * costIndex(g));
const expected = (g: GameState) => Math.round((shopPotential(g) * (0.42 + 0.0068 * (g.clients ?? 0))) / 25) * 25;
export function shopBlock(g: GameState): string | undefined {
  if (g.skills.mechanic < SHOP.skill) return `Needs wrenching ${SHOP.skill}. You are at ${Math.floor(g.skills.mechanic)}.`;
  if (g.cash < SHOP.cost) return `Needs $${SHOP.cost.toLocaleString('en-US')} in savings. No bank will lend you this.`;
  if (moved(g) < 180 && !laid(g)) return 'Settle into the new job first.';
  return undefined;
}
export function openShop(g: GameState) {
  const no = shopBlock(g);
  if (no) refuse(no);
  if (boss(g)) refuse('You already have a shop.');
  post(g, 'Shop', -SHOP.cost, 'Lift, welder, deposit and insurance');
  delete g.laid;
  delete g.rumor;
  quitPromises(g);
  g.clients = 18;
  g.closed = 0;
  g.jobSince = g.day;
  g.pto = 0;
  g.standingWarn = 0;
  g.standing = 72;
  g.milestones.ownBoss ??= g.day;
  g.tasks = g.tasks.filter((t) => t.kind !== 'apply');
  g.job = {
    id: 'shop',
    title: 'Self-employed fabricator',
    salary: 0,
    takeHome: 0,
    living: g.job.living,
    pto: 0,
    flex: 'High',
    overtime: 0,
  };
  price(g);
  jobMoved(g);
  mail(
    g,
    'You',
    'Open for business',
    'The sign is crooked and the phone has not rung yet. Nobody can tell you no when you ask for a Friday off. Nobody will pay you for it either.',
    'good',
  );
}
const price = (g: GameState) => {
  g.job.takeHome = expected(g);
  g.job.salary = Math.round((g.job.takeHome * 12) / 0.76 / 500) * 500;
};
export function closeShop(g: GameState, quiet = false) {
  post(g, 'Shop', SHOP.resale, 'Sold the lift and tools');
  delete g.clients;
  delete g.closed;
  if (!quiet) mail(g, 'You', 'The sign came down', 'You sold the lift to another dreamer.', 'info');
}
/** Monthly pay. A shop never pays the same twice, and customers drift when the door is locked. */
export function payday(g: GameState) {
  if (laid(g)) {
    benefits(g);
    return;
  }
  if (!boss(g)) {
    post(g, 'Paycheck', g.job.takeHome, `${g.job.title}, after tax`);
    return;
  }
  const was = g.clients ?? 0,
    take = Math.round((g.job.takeHome * clamp(1 + norm(g) * 0.2, 0.5, 1.6)) / 5) * 5;
  post(
    g,
    'Paycheck',
    take,
    take > g.job.takeHome * 1.2
      ? 'Shop income, a good month'
      : take < g.job.takeHome * 0.8
        ? 'Shop income, a slow month'
        : 'Shop income, after tax',
  );
  g.clients = clamp(was + 1 + g.skills.mechanic * 0.07 - (g.closed ?? 0) * 0.9, 0, 92);
  g.closed = 0;
  price(g);
}
/** A workday with the door locked. */
export function lockUp(g: GameState, n: number, memo: string, entry?: string) {
  if (n <= 0) return;
  post(g, 'Unpaid leave', -dayRate(g) * n, memo, entry ? { entry } : {});
  g.closed = (g.closed ?? 0) + n;
}
export const clientWord = (n: number) => (n > 75 ? 'Booked solid' : n > 50 ? 'Steady work' : n > 28 ? 'Word is getting around' : 'Quiet');
