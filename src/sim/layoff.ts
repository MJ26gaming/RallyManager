import { boss, dayRate, laid, mail, post } from './core';
import { chance, clamp, hash, int } from './rng';
import type { GameState } from './types';

/* ---------- Jobs that end without asking you ---------- */
/** Chance a year that people start whispering. Fewer than half of the whispers come to anything. */
const TALK: Record<string, number> = { engineer: 0.15, tech: 0.11, dev: 0.22, pro: 0.1 };
export const QUIET = 240,
  HELP_WEEKS = 26,
  LET_GO = 0.42;
export const risk = (g: GameState) => (boss(g) || laid(g) ? 0 : (TALK[g.job.id] ?? 0) * clamp(1 + (60 - g.standing) * 0.014, 0.5, 1.8));
export const mood = (g: GameState) =>
  g.rumor
    ? 'People are talking about layoffs'
    : risk(g) === 0
      ? ''
      : risk(g) < 0.1
        ? 'Your job feels safe'
        : risk(g) < 0.17
          ? "Your job feels about as safe as anyone's"
          : 'Nobody there feels entirely safe';
/** Once a month. Uses its own dice, so a quiet month changes nothing else. */
export function jobWeather(g: GameState) {
  const h = { rng: hash(`${g.seed}|jobs|${g.day}`) };
  if (g.rumor) {
    if (!risk(g)) {
      delete g.rumor;
      return;
    }
    if (g.day < g.rumor) return;
    delete g.rumor;
    if (chance(h, clamp(LET_GO + (60 - g.standing) * 0.006, 0.15, 0.75))) letGo(g);
    else {
      g.calm = g.day + 365;
      mail(
        g,
        'Human resources',
        'An update on our structure',
        'The changes are complete. Your role is not affected. Two people you ate lunch with are gone.',
        'info',
      );
    }
    return;
  }
  if (g.day < QUIET || g.day - (g.jobSince ?? -400) < 120 || g.day < (g.calm ?? 0) || !chance(h, risk(g) / 12)) return;
  g.rumor = g.day + int(h, 35, 80);
  mail(
    g,
    'A coworker',
    'Have you heard anything?',
    'They brought in consultants, and the good coffee stopped. I am updating my résumé, and you might want to keep some cash back. Maybe hold off on the gearbox.',
    'bad',
  );
}
export function letGo(g: GameState) {
  const was = { ...g.job },
    years = Math.max(0, (g.day - (g.jobSince ?? -730)) / 365),
    weeks = Math.min(12, 2 + Math.round(years * 1.5)),
    sev = Math.round((((was.takeHome * 12) / 52) * weeks) / 10) * 10,
    left = Math.round(Math.max(0, g.pto) * dayRate(g));
  const help = Math.round(Math.min(was.takeHome * 0.48, 2400) / 25) * 25;
  post(g, 'Paycheck', sev, `Severance, ${weeks} weeks`);
  if (left) post(g, 'Paycheck', left, 'Unused time off, paid out');
  g.laid = { day: g.day, until: g.day + HELP_WEEKS * 7, job: was };
  g.jobCool = g.day;
  g.standingWarn = 0;
  g.pto = 0;
  g.job = { id: 'none', title: 'Between jobs', salary: 0, takeHome: help, living: was.living, pto: 0, flex: 'High', overtime: 0 };
  for (const e of g.entries) if (['planned', 'entered', 'active'].includes(e.status)) e.pto = 'none';
  for (const t of g.training) t.ptoDays = 0;
  g.decisions = g.decisions.filter((d) => !d.choices.some((c) => c.fx.some((f) => f.t === 'standing' || f.t === 'raise')));
  mail(
    g,
    'Human resources',
    'Your role has been eliminated',
    `You get ${weeks} weeks of severance${left ? ' and your unused time off' : ''}. Unemployment pays about $${help.toLocaleString('en-US')} a month for six months. Nobody can refuse you a Friday now.`,
    'bad',
  );
}
/** Monthly benefits, until they stop. */
export function benefits(g: GameState) {
  if (g.job.takeHome > 0 && g.day < g.laid!.until) {
    post(g, 'Paycheck', g.job.takeHome, 'Unemployment benefits');
    return;
  }
  if (g.job.takeHome > 0) {
    g.job.takeHome = 0;
    mail(g, 'State unemployment office', 'Final payment issued', 'Your benefits have run out. Good luck in your search.', 'bad');
  }
}
