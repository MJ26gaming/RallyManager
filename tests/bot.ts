import { COMPS } from '../src/data/cars';
import { eventsIn } from '../src/sim/editions';
import { yearOf } from '../src/sim/dates';
import { newGame, DEFAULT_SETUP, type Setup } from '../src/sim/newgame';
import { addPlan, ask, askPto, changeTrip, deadlines, draft, estimate, eventOf, live, register, withdraw } from '../src/sim/plan';
import { willing } from '../src/sim/people';
import * as R from '../src/sim/rally';
import { advanceTime, departing, goHome, resolveDecision, startWeekend } from '../src/sim/tick';
import { addTask, bestTires, buyCar, buyTires, orderRepair, quotes, reshell } from '../src/sim/vehicles';
import { STEPS } from '../src/data/builds';
import { fitUpgrade, orderSwap, startStep, upsFor } from '../src/sim/build';
import { boss, laid, Refusal } from '../src/sim/core';
import { apply, hireOdds, openings, openShop, SHOP } from '../src/sim/work';
import type { FaultId } from '../src/data/faults';
import { certified, certify, faultsOf, fixAtRally, moveUp, orderFix, plead } from '../src/sim/tech';
import { applyPassport, needsPassport } from '../src/sim/travel';
import { buyTool, weldBlock } from '../src/sim/workshop';
import { buyWheels, rims } from '../src/sim/wheels';
import { joinWheel } from '../src/sim/tires';
import type { BrandId } from '../src/data/tires';
import type { Aggro, Entry, GameState } from '../src/sim/types';

export interface Policy {
  car: string;
  aggro: Aggro;
  maxEvents: number;
  maintain: number;
  reserve: number;
  series?: string;
  shop?: boolean;
  tire?: BrandId;
  mods?: FaultId[];
  gamble?: boolean;
  build?: string;
  kit?: boolean;
  swap?: boolean;
}
export const SENSIBLE: Policy = { car: 'jetta', aggro: 'normal', maxEvents: 6, maintain: 55, reserve: 1500 };
/** Buy a street car and turn it into a rally car, one step at a time. */
function builder(g: GameState, p: Policy) {
  const c = g.cars.find((x) => x.id === g.activeCar);
  if (!c) {
    const l = g.finds?.find((x) => x.car.model === p.build && x.car.project);
    if (l && g.cash > l.price + l.haul + 3000) buyCar(g, l.id);
    return;
  }
  if (!c.project?.length) {
    if (p.swap && !c.swap && g.cash > 9000 && !g.entries.some((e) => live(e) && e.depart - g.day < 70))
      attempt(() => orderSwap(g, c.id, false));
    else if (p.kit && g.cash > 5500) {
      const u = upsFor(c).find((x) => !c.kit?.includes(x.id));
      if (u) attempt(() => fitUpgrade(g, c.id, u.id));
    }
    return;
  }
  for (const s of STEPS)
    for (const w of s.ways)
      if (g.cash > 2200) {
        if (w.weld && weldBlock(g)) attempt(() => buyTool(g, 'welder'));
        attempt(() => startStep(g, c.id, s.id, w.id));
      }
}
const attempt = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch (e) {
    // The game saying no is an answer. Anything else is a bug, and has to be heard.
    if (e instanceof Refusal) return null;
    throw e;
  }
};

export function playRally(g: GameState, e: Entry, aggro: Aggro) {
  startWeekend(g, e);
  const r = () => g.rally!;
  if (!r().codriver.name) R.hireStandIn(g);
  R.driveOut(g);
  for (const id of [...(r().mustFix ?? [])]) attempt(() => fixAtRally(g, id));
  if (r().mustFix?.length) attempt(() => plead(g));
  if (r().mustFix?.length) attempt(() => moveUp(g));
  if (r().mustFix?.length) R.retire(g);
  else if (r().techIssues.length) R.fixTech(g);
  if (r().phase === 'tech') R.passTech(g);
  if (r().phase === 'recce') R.doRecce(g, r().late ? 'once' : 'twice');
  for (let i = 0; i < 200 && r().phase !== 'finish'; i++) {
    const p = r().phase,
      on = [...r().mounted, ...r().carried];
    if (new Set(on).size !== on.length) throw new Error(`one tire in two places: ${on}`);
    if (p === 'loop') {
      if (!attempt(() => (R.startLoop(g), true))) {
        R.buyAtEvent(g, 'used');
        R.presetTires(g, 'best');
      }
    } else if (p === 'stage') R.runStage(g, aggro);
    else if (p === 'snag')
      R.resolveSnag(
        g,
        r().snag!.kind === 'puncture' ? 'press' : r().snag!.kind === 'stuck' ? 'fix' : r().snag!.kind === 'transit' ? 'tow' : 'nurse',
      );
    else if (p === 'service') {
      R.autoAssign(g);
      R.doService(g);
    }
  }
  return goHome(g);
}
function choose(g: GameState, p: Policy) {
  if (rims(g).ok < 8 && g.cash > 1500) attempt(() => buyWheels(g, 8 - rims(g).ok));
  if (laid(g)) {
    const j = openings()
      .slice()
      .sort((x, y) => hireOdds(g, y).p - hireOdds(g, x).p)[0];
    attempt(() => apply(g, j.id));
  }
  const yr = yearOf(g.day),
    mine = g.entries.filter((e) => e.season === yr && live(e));
  if (mine.length >= 2 || g.reports.filter((r) => r.season === yr).length + mine.length >= p.maxEvents) return;
  const opts = eventsIn(g, yr)
    .filter((e) => !p.series || e.series === p.series)
    .map((ev) => {
      const d = draft(g, ev.id, yr),
        dl = deadlines(ev, d.start);
      if (g.day > dl.close - 6 || d.depart < g.day + 32 || mine.some((m) => Math.abs(m.start - d.start) < 24) || ev.surface.snow > 0.5)
        return null;
      const est = estimate(g, d);
      return { ev, d, est, score: est.total / ev.regional.miles + est.ptoDays * 6 + (d.start - g.day) * 0.06 };
    })
    .filter((x) => x !== null)
    .sort((a, b) => a.score - b.score);
  const held = mine.reduce((s, m) => s + estimate(g, m).cash + estimate(g, m).ptoDays * 0, 0);
  for (const o of opts.slice(0, 4)) {
    const months = Math.max(0, (o.d.depart - g.day) / 30.4);
    if (g.cash + months * (g.job.takeHome - g.job.living) - held - o.est.total < p.reserve) continue;
    if (g.pto + (months * g.job.pto) / 12 - mine.reduce((s, m) => s + estimate(g, m).ptoDays, 0) < o.est.ptoDays) continue;
    attempt(() => addPlan(g, o.ev.id, yr, 'regional'));
    return;
  }
}
export function step(g: GameState, p: Policy) {
  while (g.decisions.length) {
    const d = g.decisions[0];
    const i =
      d.title === 'The bank has called'
        ? 0
        : d.choices.length > 1 && d.choices[0].fx.some((f) => f.t === 'cash' && f.amt < -600) && g.cash < 2500
          ? 1
          : 0;
    resolveDecision(g, d.id, i);
  }
  if (g.over) return;
  const c = g.cars.find((x) => x.id === g.activeCar);
  if (p.build && (!c || c.project?.length || p.kit || p.swap)) builder(g, p);
  if (!c && p.build) {
    /* waiting for the right advert */
  } else if (!c || c.project?.length) {
    const l = g.market.filter((x) => x.car.model === p.car).sort((a, b) => b.car.comps.chassis.known - a.car.comps.chassis.known)[0];
    if (!c && l && g.cash > l.price + l.haul + 2500) {
      buyCar(g, l.id);
      attempt(() => addTask(g, 'inspect'));
    }
  } else {
    if (c.totalled && !g.tasks.some((t) => t.kind === 'reshell') && g.cash > 4500) attempt(() => reshell(g, c.id));
    for (const id of p.mods ?? []) attempt(() => orderFix(g, c.id, id, true));
    for (const f of faultsOf(c)) if (f.known && !p.mods?.includes(f.id)) attempt(() => orderFix(g, c.id, f.id));
    if (!p.gamble && !certified(c, yearOf(g.day)) && !g.tasks.some((t) => t.kind === 'comply')) attempt(() => certify(g, c.id));
    const next = g.entries.find((e) => e.status === 'entered');
    if (!c.totalled && (!next || next.depart - g.day > 24))
      for (const k of COMPS)
        if (c.comps[k].known < (c.hold && k === 'chassis' ? 62 : p.maintain) && g.cash > 2200) {
          if (k === 'chassis' && weldBlock(g) && g.cash > 2600) attempt(() => buyTool(g, 'welder'));
          const q = quotes(g, c, k).filter((x) => !x.disabled);
          const pick =
            q.find((x) => x.method === (c.comps[k].known > p.maintain - 14 ? 'service' : g.cash > 6000 ? 'new' : 'used')) ??
            q.find((x) => x.method === 'used') ??
            (g.cash > 5000 ? q[0] : undefined);
          if (pick) attempt(() => orderRepair(g, c.id, k, pick.method));
        }
    if (bestTires(g, 'gravel', 9).filter((t) => t.tread > 38).length < 6 && g.cash > 1500) {
      if (p.tire === 'wheel') attempt(() => joinWheel(g));
      if (p.tire) buyTires(g, 'new', 4, 1, p.tire);
      else {
        buyTires(g, 'new', 2);
        buyTires(g, 'used', 2);
      }
    }
    if (next && next.depart - g.day < 20 && next.depart - g.day > 5 && !c.prep) attempt(() => addTask(g, 'prep'));
    choose(g, p);
  }
  for (const e of g.entries.filter(live)) {
    if (e.status === 'planned') {
      if (c && c.readyDay <= g.day + 20 && g.day >= deadlines(eventOf(g, e), e.start).open) attempt(() => register(g, e, true));
    }
    if (e.pto === 'none') attempt(() => askPto(g, e));
    if (g.passport == null && needsPassport(g, eventOf(g, e))) attempt(() => applyPassport(g, e.depart - g.day < 75));
    if (e.status === 'entered') {
      if (e.lodging !== 'motel') changeTrip(g, e, { lodging: 'motel' });
      if (
        !e.codriver &&
        !Object.entries(e.invites).some(([id, i]) => i.state === 'asked' && g.people.find((x) => x.id === id)!.role === 'codriver')
      ) {
        const o = g.people
          .filter((x) => x.role === 'codriver' && !e.invites[x.id])
          .sort((a, b) => willing(g, b, e).p - willing(g, a, e).p)[0];
        if (o) attempt(() => ask(g, e, o.id));
      }
      if (e.crew.length < 2 && Object.values(e.invites).filter((i) => i.state === 'asked').length < 3) {
        const o = g.people
          .filter((x) => x.role === 'crew' && x.pay !== 'dayrate' && !e.invites[x.id])
          .sort((a, b) => willing(g, b, e).p - willing(g, a, e).p)[0];
        if (o) attempt(() => ask(g, e, o.id));
      }
    }
  }
  const dep = departing(g);
  if (dep) {
    if (R.startProblems(g, dep).length || g.cash < -3000) withdraw(g, dep);
    else {
      playRally(g, dep, p.aggro);
      return;
    }
  }
  if (p.shop && !boss(g) && g.cash > SHOP.cost + 3500) attempt(() => openShop(g));
  advanceTime(g, 3, false);
}
export function career(setup: Partial<Setup>, policy: Partial<Policy>, years = 1, look?: (g: GameState) => void): GameState {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'a', ...setup }),
    p = { ...SENSIBLE, ...policy };
  for (let i = 0; i < 3000 && yearOf(g.day) < 2027 + years && !g.over; i++) {
    step(g, p);
    look?.(g);
  }
  return g;
}
