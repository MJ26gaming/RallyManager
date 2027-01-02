import { COMP, type CompKey, COMPS } from '../../data/cars';
import { fieldCar, KIN } from '../../data/entries';
import { rentalPlan } from '../../data/rentals';
import { careCrew, careOf, shopName } from '../care';
import { boss, laid, post, refuse } from '../core';
import { an, calm, KNACK, knack, type Knack, overrun, QUICK } from '../knack';
import { crash, wearOff } from '../drinks';
import { BIG, nightAfter, nightMinutes, nightOf, nightTasks, restFrom, serviceName, sleepFrom } from '../night';
import { personOf } from '../people';
import { nextDoor } from '../pit';
import { eventOf } from '../plan';
import { called, parkSpeeding } from '../protest';
import { chance, clamp, hash, pick, range } from '../rng';
import { benchMinutes } from '../towing';
import type { GameState, SvcTask } from '../types';
import { model } from '../vehicles';
import { swapEnds, wantsSwap } from '../wheels';
import { entryOf, rcar, say } from './base';
import { fromVan, vanPrice } from './start';
import { defaultKind, presetTires, theirSpares } from './fitting';
import { MAX_LATE } from './rejoin';
import { finishOut } from './finish';

/* Service, by day and overnight. */

const isFix = (t: SvcTask) => t.kind === 'fix' || t.kind === 'big';
const svcName = (g: GameState, idx = g.rally!.svc!.idx) => {
  const e = entryOf(g);
  return serviceName(eventOf(g, e), e.level, idx);
};
export function openService(g: GameState, idx: number) {
  const r = g.rally!,
    ev = eventOf(g, entryOf(g)),
    c = rcar(g);
  const tasks: SvcTask[] = [];
  for (const k of COMPS) {
    const x = c.comps[k],
      bad = r.limp[k];
    const base = { engine: 22, drivetrain: 34, suspension: 19, brakes: 11, cooling: 14, steering: 16, chassis: 12 }[k];
    if (bad || x.known < 72)
      tasks.push({
        id: `fix-${k}`,
        label: `${bad ? 'Repair' : 'Freshen'} ${COMP[k].name.toLowerCase()}`,
        kind: 'fix',
        comp: k,
        min: base,
        spare: true,
        who: null,
      });
    if (bad)
      tasks.push({
        id: `patch-${k}`,
        label: `Patch ${COMP[k].name.toLowerCase()}, no spares`,
        kind: 'fix',
        comp: k,
        min: Math.round(base * 0.65),
        spare: false,
        who: null,
      });
  }
  tasks.push({ id: 'check', label: 'Look the whole car over', kind: 'check', min: 9, spare: false, who: null });
  tasks.push({ id: 'bolt', label: 'Bolt check and fluids', kind: 'bolt', min: 11, spare: false, who: null });
  tasks.push({ id: 'rest', label: 'Eat, hydrate, sit down', kind: 'rest', min: 10, spare: false, who: 'you' });
  if (nightAfter(ev, entryOf(g).level, idx)) {
    const night = nightOf(g, entryOf(g), idx),
      list = nightTasks(g, tasks).sort((a, b) => urgency(g, b) - urgency(g, a));
    r.svc = { idx, minutes: nightMinutes(night), tasks: list, asked: [], overrun: 'leave', night };
    r.phase = 'service';
    return;
  }
  tasks.sort((a, b) => urgency(g, b) - urgency(g, a)); // People work down the list, so the worst comes first.
  r.svc = {
    idx,
    minutes: ev.services[idx] + benchMinutes(g, entryOf(g)) + (careOf(entryOf(g))?.mins ?? 0),
    tasks,
    asked: [],
    overrun: 'leave',
  };
  r.phase = 'service';
  if (chance(g, 0.35)) moment(g);
}
/** What a service job is for, judged only on what you can see. */
export type Need = 'must' | 'should' | 'fine';
export function need(g: GameState, t: SvcTask): { level: Need; why: string } {
  const r = g.rally!,
    c = rcar(g);
  if (isFix(t)) {
    const k = t.comp!,
      v = c.comps[k].known;
    if (r.limp[k]) return { level: 'must', why: 'In trouble. Slower, and three times as likely to break' };
    return v < 45
      ? { level: 'must', why: 'Worn enough to fail' }
      : v < 72
        ? { level: 'should', why: 'Worn, still working' }
        : t.comp === 'chassis' && c.twist > 8
          ? { level: 'should', why: 'The shell is not straight' }
          : { level: 'fine', why: 'Good' };
  }
  if (t.kind === 'bolt')
    return r.prepBonus < 0.95
      ? { level: 'should', why: 'Fewer failures for the rest of the rally' }
      : { level: 'fine', why: 'Everything is already tight' };
  if (t.kind === 'check') {
    const k = COMPS.filter((x) => c.comps[x].err > 9);
    return k.length
      ? { level: 'should', why: `You are guessing about the ${k.map((x) => COMP[x].name.toLowerCase()).join(', ')}` }
      : { level: 'fine', why: 'You already know the condition of everything' };
  }
  return g.fatigue >= 30
    ? { level: 'should', why: `Fatigue is ${Math.round(g.fatigue)}. Tired drivers go off more` }
    : { level: 'fine', why: 'You are fresh enough' };
}
function urgency(g: GameState, t: SvcTask) {
  const r = g.rally!,
    n = need(g, t).level,
    base = n === 'must' ? 400 : n === 'should' ? 200 : 0;
  // Keep a repair next to its no-spares patch, and put whichever you can do now first.
  return (
    base +
    (isFix(t)
      ? (r.limp[t.comp!] ? 100 : 0) +
        (100 - rcar(g).comps[t.comp!].known) +
        (t.spare && (r.spares[t.comp!] ?? 0) > 0 ? 0.5 : 0) +
        (t.kind === 'big' ? 0.004 : 0) +
        COMPS.indexOf(t.comp!) * 0.01
      : t.kind === 'bolt'
        ? 20
        : t.kind === 'check'
          ? 10
          : 5)
  );
}
export const byNeed = (g: GameState, level: Need) =>
  g.rally!.svc!.tasks.filter((t) => need(g, t).level === level).sort((a, b) => urgency(g, b) - urgency(g, a));
export interface Worker {
  id: string;
  name: string;
  skill: number;
  speed: number;
  knack?: Knack;
  calm?: number;
}
export function workers(g: GameState): Worker[] {
  const r = g.rally!;
  const hired = entryOf(g).rental,
    out = r.crew.map((id) => {
      const p = personOf(g, id)!;
      return { id, name: p.name, skill: p.skill, speed: 0.72 + p.skill / 190 + p.org / 420, knack: knack(p), calm: calm(p) } as Worker;
    });
  if (hired && rentalPlan(hired.kind).full)
    out.push({ id: 'h1', name: 'Rental mechanic', skill: 82, speed: 1.3 }, { id: 'h2', name: 'Rental apprentice', skill: 60, speed: 1.1 });
  for (const x of careCrew(entryOf(g))) out.push(x);
  if (entryOf(g).shared && !careOf(entryOf(g)) && !(hired && rentalPlan(hired.kind).full) && sharedHere(g))
    out.push({ id: 'shared', name: 'Shared mechanic', skill: 70, speed: 1.1 });
  const by = r.svc?.mate && nextDoor(g);
  if (by)
    out.push({ id: 'pit', name: `${by.rival.name}, next door`, skill: Math.max(45, by.rival.skill), speed: 0.95 + by.rival.skill / 400 });
  out.push({ id: 'you', name: `${g.driver} (you)`, skill: g.skills.mechanic, speed: 0.62 + g.skills.mechanic / 200 });
  if (r.codriver.name) out.push({ id: 'co', name: r.codriver.name, skill: 30, speed: 0.62 });
  // Everybody is slower the day after a short night.
  if (r.slept && !r.svc?.night) for (const w of out) w.speed *= 1 - Math.max(0, 5 - (r.slept[w.id] ?? 8)) * 0.045;
  return out;
}
/** The mechanic you split with another team is at their car for about a third of the services. */
export const sharedHere = (g: GameState) => {
  const r = g.rally!;
  return !r.svc || (hash(`${g.seed}|half|${r.entry}|${r.svc.idx}`) >>> 0) % 100 >= 35;
};
export const taskMinutes = (t: SvcTask, w: Worker) => Math.round(t.kind === 'rest' ? t.min : (t.min / w.speed) * (suits(w, t) ? QUICK : 1));
/** Whether a job is their kind of work. */
export const suits = (w: Worker, t: SvcTask) => !!w.knack && !!t.comp && KNACK[w.knack].comps.includes(t.comp);
export function assign(g: GameState, taskId: string, who: string | null) {
  const s = g.rally!.svc!,
    t = s.tasks.find((x) => x.id === taskId)!;
  if (who && t.comp) for (const o of s.tasks) if (o !== t && o.comp === t.comp) o.who = null;
  t.who = who;
}
/** There is time at night to walk the whole paddock, or to knock on a parts store that has just closed. */
export const askMinutes = (g: GameState) => (g.rally!.svc?.night ? 15 : 3);
export function scrounge(g: GameState, k: CompKey) {
  const r = g.rally!,
    s = r.svc!;
  if (s.asked.includes(k)) refuse('You already asked everyone.');
  s.asked.push(k);
  s.minutes -= askMinutes(g);
  const m = model(rcar(g)),
    here = donors(g);
  if (chance(g, scroungeOdds(g))) {
    // A retired car is the best parts shelf in the paddock.
    const out = here.filter((x) => x.out),
      from = here.length ? pick(g, out.length ? out : here) : null;
    const cost = Math.round(m.parts[k] * (from ? 0.25 : 0.4));
    post(g, 'Spares', -cost, `${COMP[k].name} parts from ${from ? from.name : 'another team'}`, { entry: r.entry });
    r.spares[k] = (r.spares[k] ?? 0) + 1;
    if (!theirSpares(g)) g.spares[k]++;
    say(
      r,
      'Service',
      from
        ? `${from.name} ${from.out ? `is out, and sold you ${COMP[k].name.toLowerCase()} parts off the ${from.car}` : `runs ${an(from.car)} too, and had ${COMP[k].name.toLowerCase()} parts in the trailer`}.`
        : `Somebody had ${COMP[k].name.toLowerCase()} parts that nearly fit. Now they fit.`,
      'good',
    );
  } else
    say(
      r,
      'Service',
      here.length
        ? `${here.length === 1 ? 'The one other team with a car like yours needs' : `${here.length} teams run cars like yours, and all of them need`} their own ${COMP[k].name.toLowerCase()} parts.`
        : `Nobody else here has ever worked on a ${m.short}.`,
      'bad',
    );
}
/** Cars in this rally that share parts with yours. */
export const donors = (g: GameState) => {
  const kin = KIN[model(rcar(g)).id];
  return g.rally!.field.filter((x) => fieldCar(x.car)?.[3] === kin);
};
export function scroungeOdds(g: GameState) {
  const here = donors(g),
    n = here.length + here.filter((x) => x.out).length * 0.5;
  return clamp(
    0.12 + g.rep / 220 + 0.66 * (1 - 0.86 ** n) + (careOf(entryOf(g))?.parts ?? 0) + (g.rally!.svc?.night ? 0.15 : 0),
    0.05,
    0.92,
  );
}
export function servicePlan(g: GameState) {
  const s = g.rally!.svc!;
  return workers(g).map((w) => {
    const ts = s.tasks.filter((t) => t.who === w.id);
    return { w, ts, total: ts.reduce((a, t) => a + taskMinutes(t, w), 0) };
  });
}
/** Crew first, so you can sleep. You only get up for things that would end the rally, unless there is nobody else. */
function autoNight(g: GameState) {
  const r = g.rally!,
    s = r.svc!,
    ws = workers(g),
    load: Record<string, number> = {},
    done = new Set<CompKey>(),
    alone = ws.every((w) => w.id === 'you' || w.id === 'co');
  for (const t of s.tasks) t.who = null;
  for (const t of [...s.tasks].sort((a, b) => urgency(g, b) - urgency(g, a) || Number(b.kind === 'big') - Number(a.kind === 'big'))) {
    const lv = need(g, t).level,
      must = lv === 'must';
    if (lv === 'fine') continue;
    if (t.comp && done.has(t.comp)) continue;
    if (t.spare && (r.spares[t.comp!] ?? 0) < 1) continue;
    // Nobody fits a new engine because the old one is a bit tired. The quick fix will do.
    if (t.kind === 'big' && !must && t.min > 200) continue;
    const best = ws
      .filter((w) => w.id !== 'co' || t.kind === 'check')
      .map((w) => {
        const end = (load[w.id] ?? 0) + taskMinutes(t, w),
          keep = w.id === 'you' ? (must ? 3.5 : alone ? 6.5 : 7.5) : w.id === 'co' ? 7 : must ? 4.5 : 6;
        return {
          w,
          end,
          ok: end <= s.minutes - keep * 60,
          cost: end + (w.id === 'you' && !alone ? 120 : 0) - (isFix(t) ? w.skill * 0.6 : 0),
        };
      })
      .filter((x) => x.ok)
      .sort((a, b) => a.cost - b.cost)[0];
    if (!best) continue;
    t.who = best.w.id;
    load[best.w.id] = best.end;
    if (t.comp) done.add(t.comp);
  }
}
/** How long everybody would sleep if the plan goes to time. */
export const sleepPlan = (g: GameState) => {
  const s = g.rally!.svc!;
  return Object.fromEntries(servicePlan(g).map((p) => [p.w.id, sleepFrom(s.minutes, p.total)])) as Record<string, number>;
};
export const sleepFatigue = (g: GameState, hours: number) => restFrom(g, entryOf(g), hours) + crash(g);
export function autoAssign(g: GameState) {
  if (g.rally!.svc!.night) {
    autoNight(g);
    return;
  }
  const s = g.rally!.svc!,
    ws = workers(g),
    load: Record<string, number> = {},
    used: Partial<Record<CompKey, number>> = {};
  for (const t of s.tasks) t.who = null;
  const c = rcar(g),
    r = g.rally!;
  const score = (t: SvcTask) =>
    t.kind === 'fix'
      ? (r.limp[t.comp!] ? 200 : 0) + (100 - c.comps[t.comp!].known) + (t.spare ? 20 : 0)
      : t.kind === 'bolt'
        ? 45
        : t.kind === 'check'
          ? 35
          : 20;
  for (const t of [...s.tasks].sort((a, b) => score(b) - score(a))) {
    if (t.kind === 'fix' && !r.limp[t.comp!] && c.comps[t.comp!].known > (r.hands ? 66 : 55)) continue;
    if (t.kind === 'fix' && s.tasks.some((o) => o.comp === t.comp && o.who)) continue;
    if (t.spare && (r.spares[t.comp!] ?? 0) <= (used[t.comp!] ?? 0)) continue;
    const opts = ws
      .filter((w) => (t.kind === 'rest' ? w.id === 'you' : w.id !== 'co' || t.kind === 'check'))
      .map((w) => ({ w, end: (load[w.id] ?? 0) + taskMinutes(t, w) }))
      .filter((x) => x.end <= s.minutes - 1)
      .map((x) => ({ ...x, cost: x.end - (t.kind === 'fix' ? x.w.skill * 0.12 : 0) }))
      .sort((a, b) => a.cost - b.cost);
    if (!opts.length) continue;
    t.who = opts[0].w.id;
    load[opts[0].w.id] = opts[0].end;
    if (t.spare) used[t.comp!] = 1;
  }
}
/** The morning after. Short nights show up in the driving, the notes, the next service and the friendship. */
function bed(g: GameState, slept: Record<string, number>) {
  const r = g.rally!,
    e = entryOf(g),
    you = slept.you,
    co = slept.co,
    up: string[] = [];
  r.slept = slept;
  const down = wearOff(g);
  g.fatigue = clamp(g.fatigue + restFrom(g, e, you));
  for (const id of r.crew) {
    const p = personOf(g, id),
      h = slept[id];
    if (!p || h === undefined || h >= 5) continue;
    p.rel = clamp(p.rel - (5 - h) * 1.3);
    up.push(`${p.name}, ${h < 1 ? 'none' : `${h.toFixed(0)}`}`);
  }
  if (co < 5) r.notesQ = clamp(r.notesQ - (5 - co) * 0.018, 0.08, 1);
  say(
    r,
    'Overnight',
    you >= 7
      ? `You were in bed early and slept ${you.toFixed(0)} hours.`
      : you >= 5
        ? `You slept ${you.toFixed(1)} hours, which is normal for a rally.`
        : you >= 2.5
          ? `You slept ${you.toFixed(1)} hours. Coffee is doing some of the driving today.`
          : 'You did not really sleep. The sun came up while you were torquing wheel nuts.',
    you < 5 ? 'bad' : undefined,
  );
  if (down >= 8)
    say(r, 'Overnight', 'The energy drinks wore off at about three in the morning. All of it came back, and then some.', 'bad');
  if (up.length) say(r, 'Overnight', `Hours of sleep: ${up.join('; ')}. They will not say anything about it until the drive home.`, 'bad');
  if (co < 5) say(r, 'Overnight', `${r.codriver.name} was up late too, and is reading the notes through one eye.`, 'bad');
}
export function doService(g: GameState) {
  const r = g.rally!,
    s = r.svc!,
    c = rcar(g);
  const night = s.night,
    label = svcName(g),
    slept: Record<string, number> = {};
  let latest = 0;
  const done: string[] = [],
    missed: string[] = [];
  for (const { w, ts } of servicePlan(g)) {
    let t0 = 0;
    for (const t of ts) {
      if (t.spare && (r.spares[t.comp!] ?? 0) < 1) {
        missed.push(`${t.label}: no spares`);
        continue;
      }
      const took = taskMinutes(t, w) * (t.kind === 'rest' ? 1 : range(g, 0.78, overrun(w.calm ?? 60)));
      if (t0 + took > s.minutes && s.overrun === 'leave') {
        missed.push(night ? `${t.label}: still in pieces at dawn, so the old parts went back on` : `${t.label}: ran out of time`);
        t0 = s.minutes;
        continue;
      }
      t0 += took;
      if (t.kind === 'rest') {
        g.fatigue = clamp(g.fatigue - 9);
        done.push('You sat down for ten minutes');
      }
      if (t.kind === 'check') {
        for (const k of COMPS) {
          const x = c.comps[k],
            e = 13 - w.skill / 12;
          if (x.err > e) {
            x.err = e;
            x.known = clamp(x.cond + range(g, -e, e), 5, 100);
          }
        }
        done.push('Car looked over');
      }
      if (t.kind === 'bolt') {
        r.prepBonus = night ? 1 : Math.min(1, r.prepBonus + 0.45);
        done.push('Bolts and fluids checked');
      }
      if (isFix(t)) {
        // No clock to beat at night, but hands get clumsy after four hours of it.
        const x = c.comps[t.comp!],
          big = t.kind === 'big',
          odds =
            0.5 +
            (suits(w, t) ? 0.07 : 0) +
            w.skill / 170 +
            (t.spare ? 0.12 : -0.12) +
            (night ? 0.06 - Math.max(0, t0 / 60 - 4) * 0.035 : 0),
          ok = chance(g, clamp(odds, 0.2, 0.97));
        if (t.spare) {
          const van = fromVan(r, t.comp!);
          r.spares[t.comp!]!--;
          if (van) {
            r.van![t.comp!]!--;
            post(g, 'Spares', -vanPrice(g, t.comp!), `${COMP[t.comp!].name} parts, ${shopName(g)}`, { entry: r.entry });
          } else if (!theirSpares(g)) g.spares[t.comp!]--;
        }
        if (ok && big) {
          x.cond = Math.max(x.cond, Math.min(97, range(g, 80, 90) + Math.max(0, w.skill - 50) * 0.16));
          x.quality = Math.max(x.quality, 0.95);
          x.known = x.cond;
          x.err = 4;
          delete r.limp[t.comp!];
          if (t.comp === 'chassis') c.twist = Math.round(c.twist * range(g, 0.3, 0.6));
          c.history.push({ day: g.day, text: `${BIG[t.comp!].label}, overnight at ${eventOf(g, entryOf(g)).name}.` });
          done.push(`${COMP[t.comp!].name} rebuilt by ${w.id === 'you' ? 'you' : w.name}`);
        } else if (ok) {
          x.cond = t.spare
            ? Math.max(x.cond, Math.min(92, range(g, 66, 84) + Math.max(0, w.skill - 60) * 0.25))
            : Math.max(x.cond + 6, range(g, 28, 46));
          x.quality = t.spare ? 0.9 : Math.min(x.quality, 0.7);
          x.known = x.cond;
          x.err = 6;
          delete r.limp[t.comp!];
          done.push(`${COMP[t.comp!].name} ${t.spare ? 'repaired' : 'patched'} by ${w.id === 'you' ? 'you' : w.name}`);
        } else {
          x.cond = clamp(x.cond + 4);
          missed.push(`${COMP[t.comp!].name}: the repair did not take`);
        }
      }
      if (w.id === 'you' && t.kind !== 'rest' && !night) g.fatigue = clamp(g.fatigue + 2.5);
    }
    latest = Math.max(latest, t0);
    if (night) slept[w.id] = sleepFrom(s.minutes, t0);
  }
  if (night) bed(g, slept);
  if (latest > s.minutes + 0.5) {
    const m = Math.ceil(latest - s.minutes);
    r.penalties += m * 10;
    say(r, label, `Left ${m} minute${m > 1 ? 's' : ''} late, ${m * 10} seconds of penalties.`, 'bad');
    r.lateMin = (r.lateMin ?? 0) + m;
  }
  if (!night && parkSpeeding(g, s.idx, latest > s.minutes + 0.5)) {
    r.penalties += 120;
    called(g, 'speed', label.toLowerCase(), 120);
    say(r, label, 'The limit in the service park is 15 mph. You were doing 22, past the one marshal with a radar gun. Two minutes.', 'bad');
  }
  if (wantsSwap(g, r, c.model)) {
    swapEnds(r);
    done.push('Front and rear wheels swapped to even out the tires');
  }
  if (done.length) say(r, label, `${done.join('. ')}.`, 'good');
  if (missed.length) say(r, label, `${missed.join('. ')}.`, 'bad');
  if ((r.lateMin ?? 0) > MAX_LATE) {
    finishOut(g, 'retired', `Over the ${MAX_LATE} minute lateness limit`);
    return;
  }
  r.svc = null;
  r.phase = 'loop';
  if (night) r.lateMin = 0;
  const ok = r.mounted.every((id) => {
    const t = g.tires.find((x) => x.id === id);
    return t && t.status === 'ok' && t.tread > 22;
  });
  if (!ok) presetTires(g, defaultKind(g));
}
/** Small things that happen in a service park. None of them decides a rally. */
function moment(g: GameState) {
  const r = g.rally!,
    s = r.svc!,
    c = rcar(g),
    seen = (t: string) => r.log.some((l) => l.t === t);
  const all: { t: string; when?: boolean; do?: () => void }[] = [
    {
      t: 'You need a tarp under the car here, and yours is on the garage floor at home. Somebody drove to the hardware store.',
      when: !r.crew.length || !c.prep,
      do: () => {
        post(g, 'Event sundries', -24, 'A tarp, again', { entry: r.entry });
        s.minutes -= 4;
      },
    },
    {
      t: 'The team next to you borrowed a torque wrench. It came back clean, with sandwiches.',
      do: () => {
        g.rep = clamp(g.rep + 0.4);
        g.fatigue = clamp(g.fatigue - 2);
      },
    },
    { t: 'One wheel nut had backed off half a turn. You check the others twice.' },
    { t: 'You can smell your brakes from two tents away.', when: c.comps.brakes.known < 65 },
    { t: 'You shoveled most of a bucket of gravel out from behind the skid plate.', when: eventOf(g, entryOf(g)).surface.gravel > 0.5 },
    {
      t: 'A kid asked for a team sticker. You had one left.',
      do: () => {
        g.rep = clamp(g.rep + 0.3);
      },
    },
    {
      t: `${r.codriver.name} checked the notice board. The restart has slipped, and you have six more minutes.`,
      when: !!r.codriver.name,
      do: () => {
        s.minutes += 6;
      },
    },
    { t: 'Your phone found one bar of signal and delivered eleven work emails. You put it back in the truck.', when: !boss(g) && !laid(g) },
  ];
  const open = all.filter((x) => x.when !== false && !seen(x.t));
  if (!open.length) return;
  const x = pick(g, open);
  x.do?.();
  say(r, svcName(g), x.t);
}
