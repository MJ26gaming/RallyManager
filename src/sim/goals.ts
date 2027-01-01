import { remember } from './story';
import { stamp } from './labels';
import { STEPS } from '../data/builds';
import { CAR_BY_ID } from '../data/cars';
import type { Scenario } from '../data/scenarios';
import { contested } from './champ';
import { mail } from './core';
import { yearOf } from './dates';
import { signDeal } from './career';
import { addTires, carName, makeCar } from './vehicles';
import { clamp } from './rng';
import type { GameState } from './types';

/** Hand the player everything the scenario card promised. */
export function applyScenario(g: GameState, sc: Scenario) {
  if (sc.car) {
    const c = makeCar(g, CAR_BY_ID[sc.car.model], sc.car.level, 6, sc.car.err);
    c.year = sc.car.year;
    c.twist = sc.car.twist ?? 0;
    for (const [k, v] of Object.entries(sc.car.comps ?? {})) {
      const x = c.comps[k as keyof typeof c.comps];
      x.cond = v;
      x.known = clamp(v + (sc.car.err > 20 ? 12 : 0), 5, 100);
    }
    if (sc.car.street) c.project = STEPS.map((x) => x.id);
    else if (sc.car.err > 20)
      c.faults = [
        { id: 'belts', known: false },
        { id: 'firewall', known: false },
      ];
    else c.cert = yearOf(g.day);
    stamp(c, g.day);
    c.history.push({ day: g.day, text: sc.car.text });
    remember(c);
    if (sc.coOwner) {
      const p = g.people.filter((x) => x.role === 'codriver').sort((a, b) => b.rel - a.rel)[0];
      p.pay = 'free';
      p.rate = 0;
      p.share = sc.coOwner;
      p.rel = 84;
      p.flex = 80;
      p.reliable = 92;
      p.job = 'Fellow student';
      p.note = 'Owns half the car';
      c.coOwner = { person: p.id, share: sc.coOwner };
    }
    g.cars.push(c);
    g.activeCar = c.id;
    g.milestones.firstCar = g.day;
  }
  if (sc.gear !== undefined) g.gear = sc.gear;
  if (sc.place) g.place = structuredClone(sc.place);
  if (sc.tow) g.tow = { ...sc.tow };
  if (sc.rep !== undefined) g.rep = sc.rep;
  for (const t of sc.tires ?? []) addTires(g, t.n, 'gravel', t.tread > 95 ? 'new' : 'used', t.tread, 0);
  for (const k of sc.spares ?? []) g.spares[k]++;
  g.goal = { ...sc.goal, done: null };
  mail(g, 'You', sc.name, `${sc.story} The goal: ${sc.goal.text.charAt(0).toLowerCase()}${sc.goal.text.slice(1)}.`, 'good');
  if (sc.deal) {
    const s = g.sponsors.find((x) => x.kind === sc.deal);
    if (s) signDeal(g, s);
  }
}
/** Called after every rally and every season. */
export function checkGoal(g: GameState) {
  const q = g.goal;
  if (!q || q.done !== null) return;
  const fin = g.reports.filter((r) => r.result === 'finished'),
    by: Record<number, number> = {};
  for (const r of fin) by[r.season] = (by[r.season] ?? 0) + 1;
  const ok =
    q.id === 'finish'
      ? fin.length > 0
      : q.id === 'three'
        ? Object.values(by).some((n) => n >= 3)
        : q.id === 'revive'
          ? fin.some((r) => r.carName.includes('WRX'))
          : q.id === 'own'
            ? g.milestones.homebuilt !== undefined
            : g.titles.some((t) => t.top[0].you && contested(t) && t.cat !== 'overall' && t.champ !== 'ara-nat' && t.champ !== 'crc');
  if (!ok) return;
  q.done = g.day;
  g.rep = clamp(g.rep + 3);
  g.milestones.goal ??= g.day;
  mail(
    g,
    'You',
    'You did it',
    `${q.text}. That was the whole plan. ${g.cars.length ? `The ${carName(g.cars[0])} does not seem to think it is over.` : 'Now what?'}`,
    'good',
  );
}
