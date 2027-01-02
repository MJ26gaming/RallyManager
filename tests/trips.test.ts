import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID } from '../src/data/events';
import { CAR_BY_ID } from '../src/data/cars';
import { RENTALS } from '../src/data/rentals';
import { car, disposable } from '../src/sim/core';
import { eventDates, ymd } from '../src/sim/dates';
import { careerStats, forecast } from '../src/sim/forecast';
import { trials } from '../src/sim/lab';
import { clearLoan, LOAN_MONTHS, loanBlock, loanPayment, takeLoan } from '../src/sim/loan';
import { maybeLife } from '../src/sim/life';
import { DEFAULT_SETUP, newGame, type Setup } from '../src/sim/newgame';
import { organizers } from '../src/sim/calls';
import { fire } from '../src/sim/editions';
import { hash } from '../src/sim/rng';
import { addPlan, changeTrip, checkTrip, entryFee, estimate, eventOf, register, withdraw } from '../src/sim/plan';
import * as R from '../src/sim/rally';
import { bookRental, cancelRental, rentalBlock, rentalDue, rentalOffers } from '../src/sim/rental';
import { bookTraining, trainingOptions, trainingSlot } from '../src/sim/career';
import { goHome, resolveDecision, startWeekend, tick } from '../src/sim/tick';
import { applyPassport, canCross, host, lodgingBlock, transportBlock } from '../src/sim/travel';
import { buyCar, buyOut, makeCar, offerShare, partners } from '../src/sim/vehicles';
import { addTires } from '../src/sim/vehicles';
import { migrate } from '../src/sim/migrate';
import type { Entry, GameState } from '../src/sim/types';

const fresh = (s: Partial<Setup> = {}) => newGame({ ...DEFAULT_SETUP, seed: 'trip', savings: 60000, driving: 'experienced', ...s });
const quiet = (g: GameState, to: number) => {
  while (g.day < to) {
    g.lifeDay = g.day + 99;
    tick(g);
    g.decisions = [];
  }
};
const sum = (g: GameState) => g.ledger.reduce((a, t) => a + t.amt, 0);
/** A Jetta in good order with eight new tires. */
function own(g: GameState) {
  const c = makeCar(g, CAR_BY_ID.jetta, 85);
  c.faults = [];
  c.cert = 2027;
  g.cars.push(c);
  g.activeCar = c.id;
  addTires(g, 8, 'gravel', 'new', 100, 0);
  return c;
}
/** Enter the Missouri rally and wait for departure day. */
function entered(g: GameState, event = 'acre'): Entry {
  const e = addPlan(g, event, 2027, 'regional');
  if (!g.cars.length) own(g);
  quiet(g, e.start - 60);
  register(g, e);
  e.pto = 'approved';
  return e;
}
function finishOff(g: GameState, e: Entry, aggro: 'conservative' | 'max' = 'conservative') {
  quiet(g, e.depart);
  startWeekend(g, e);
  const r = g.rally!;
  if (!r.codriver.name) R.hireStandIn(g);
  R.driveOut(g);
  if (r.techIssues.length) R.fixTech(g);
  if (r.phase === 'tech') R.passTech(g);
  if (r.phase === 'recce') R.doRecce(g, r.late ? 'once' : 'twice');
  r.aggro = aggro;
  for (let i = 0; i < 200 && r.phase !== 'finish'; i++) {
    if (r.phase === 'snag') R.resolveSnag(g, r.snag!.kind === 'puncture' ? 'press' : r.snag!.kind === 'stuck' ? 'fix' : 'nurse');
    else if (r.phase === 'service') {
      R.autoAssign(g);
      R.doService(g);
    } else R.drive(g, 'loop');
  }
  return goHome(g);
}

describe('renting a car', () => {
  it('runs a whole rally without owning a car, and leaves nothing behind', () => {
    for (const kind of ['team', 'quick'] as const) {
      const g = fresh({ seed: `r${kind}` }),
        e = addPlan(g, 'acre', 2027, 'regional'),
        spares = { ...g.spares };
      bookRental(g, e, kind);
      quiet(g, e.start - 50);
      register(g, e);
      e.pto = 'approved';
      const rep = finishOff(g, e);
      expect(g.cars).toHaveLength(0);
      expect(g.tires).toHaveLength(0);
      expect(g.spares).toEqual(spares);
      expect(e.rental).toBeUndefined();
      expect(sum(g)).toBe(g.cash);
      const rent = rep.costs.find((c) => c.cat === 'Car rental')!.amt,
        plan = RENTALS.find((p) => p.id === kind)!;
      expect(rent).toBeGreaterThanOrEqual(plan.regional);
      expect(rent).toBeLessThanOrEqual(plan.regional + plan.cap);
      expect(rep.costs.some((c) => c.cat === 'Tires' && c.amt > 400)).toBe(false);
    }
  });
  it('never charges more for a crash than the contract says, and charges for a crash', () => {
    let hurt = 0;
    for (let i = 0; i < 40; i++) {
      const g = fresh({ seed: `c${i}` }),
        e = addPlan(g, 'acre', 2027, 'regional');
      bookRental(g, e, 'team');
      quiet(g, e.start - 50);
      register(g, e);
      e.pto = 'approved';
      const rep = finishOff(g, e, 'max'),
        over = rep.costs.find((c) => c.cat === 'Car rental')!.amt - 9000;
      expect(over).toBeGreaterThanOrEqual(0);
      expect(over).toBeLessThanOrEqual(15000);
      expect(sum(g)).toBe(g.cash);
      if (rep.result === 'crashed') {
        hurt++;
        expect(over).toBeGreaterThan(0);
      }
    }
    expect(hurt).toBeGreaterThan(2);
  });
  it('wants experience first, shows the same offers twice, and refunds an early cancellation', () => {
    const n = fresh({ driving: 'novice' }),
      e = addPlan(n, 'acre', 2027, 'regional');
    expect(RENTALS.every((p) => rentalBlock(n, p))).toBe(true);
    expect(() => bookRental(n, e, 'team')).toThrow();
    n.milestones.school = 1;
    expect(rentalBlock(n, RENTALS[1])).toBeUndefined();
    expect(rentalBlock(n, RENTALS[2])).toBeDefined();
    expect(rentalOffers(n, e)).toEqual(rentalOffers(n, e));
    const cash = n.cash;
    bookRental(n, e, 'team');
    expect(car(n, e.car)).toBeDefined();
    expect(rentalDue(e)).toBe(4500 + 5000);
    expect(transportBlock(n, e, EVENT_BY_ID.acre, 'owned')).toBeDefined();
    cancelRental(n, e);
    expect(n.cash).toBe(cash);
    expect(e.car).toBeNull();
    expect(e.transport).toBe('owned');
    bookRental(n, e, 'team');
    withdraw(n, e);
    expect(n.cash).toBe(cash);
  });
  it('blocks the start when the deposit cannot be covered', () => {
    const g = fresh(),
      e = addPlan(g, 'acre', 2027, 'regional');
    bookRental(g, e, 'quick');
    g.cash = 0;
    expect(R.startProblems(g, e).some((x) => x.includes('deposit'))).toBe(true);
  });
  it('survives a save and load in the middle', () => {
    const g = fresh(),
      e = addPlan(g, 'acre', 2027, 'regional');
    bookRental(g, e, 'team');
    const h = JSON.parse(JSON.stringify(g)) as GameState;
    expect(car(h, h.entries[0].car)?.model).toBe('fiesta');
  });
});

describe('getting there', () => {
  it('prices every way of travelling and every bed', () => {
    const g = fresh(),
      e = entered(g);
    g.rep = 90;
    for (const r of g.rivals) r.met = 3;
    const base = estimate(g, e);
    for (const t of ['owned', 'rented', 'shared', 'hauler', 'plated'] as const) {
      e.transport = t;
      const x = estimate(g, e);
      expect(Number.isFinite(x.total), t).toBe(true);
      expect(x.total).toBeGreaterThan(500);
      expect(x.lines.reduce((a, l) => a + l.amt, 0)).toBe(x.total);
    }
    e.transport = 'hauler';
    expect(estimate(g, e).total).toBeGreaterThan(base.total);
    expect(checkTrip(g, e).hours).toBeLessThan(base.check.hours);
    e.transport = 'owned';
    const cost = (l: Entry['lodging'], crew = 0) => {
      e.lodging = l;
      e.crew = g.people
        .filter((p) => p.role === 'crew')
        .slice(0, crew)
        .map((p) => p.id);
      return estimate(g, e).lines.find((x) => x.label === 'Lodging')!.amt;
    };
    expect(cost('friends')).toBeLessThan(cost('motel'));
    expect(cost('house', 4)).toBeLessThan(cost('hotel', 4));
    expect(cost('house')).toBeGreaterThan(cost('motel'));
  });
  it('holds the price you booked at, and charges more for leaving it late', () => {
    const g = fresh(),
      e = entered(g),
      early = estimate(g, e).lines.find((x) => x.label === 'Lodging')!.amt;
    quiet(g, e.depart - 5);
    expect(estimate(g, e).lines.find((x) => x.label === 'Lodging')!.amt).toBe(early);
    changeTrip(g, e, { lodging: 'hotel' });
    const late = estimate(g, e).lines.find((x) => x.label === 'Lodging')!;
    expect(late.detail).toContain('booked late');
    expect(lodgingBlock(g, e, EVENT_BY_ID.acre, 'house')).toBeDefined();
    expect(host(g, EVENT_BY_ID.acre)).toBeNull();
  });
  it('sends a flatbed when a car that was driven there cannot drive home', () => {
    let seen = 0;
    for (let i = 0; i < 30 && !seen; i++) {
      const g = fresh({ seed: `p${i}`, home: 'Springfield|MO', rig: false }),
        e = entered(g);
      changeTrip(g, e, { transport: 'plated' });
      const rep = finishOff(g, e, 'max');
      expect(sum(g)).toBe(g.cash);
      const flat = g.ledger.some((t) => t.memo.startsWith('Flatbed'));
      expect(flat).toBe(rep.result === 'crashed' || rep.result === 'broke');
      if (flat) seen++;
    }
    expect(seen).toBe(1);
  });
  it('needs a passport to cross the border', () => {
    const g = fresh({ home: 'Burlington|VT' });
    own(g);
    const e = addPlan(g, 'beauce', 2027, 'regional');
    expect(R.startProblems(g, e).some((x) => x.includes('passport'))).toBe(true);
    applyPassport(g, false);
    expect(canCross(g, g.day + 10)).toBe(false);
    expect(() => applyPassport(g, true)).toThrow();
    quiet(g, g.day + 70);
    expect(canCross(g, g.day)).toBe(true);
    expect(R.startProblems(g, e).some((x) => x.includes('passport'))).toBe(false);
  });
  it('gives careers from before passports one', () => {
    const g = fresh();
    delete g.passport;
    expect(migrate(g)!.passport).toBe(0);
    const h = fresh();
    expect(migrate(h)!.passport).toBeNull();
  });
  it('does not take a rental back in the middle of a rally', () => {
    const g = fresh({ savings: 60000 }),
      e = addPlan(g, 'acre', 2027, 'regional');
    bookRental(g, e, 'team');
    e.status = 'active';
    const id = e.car;
    expect(() => cancelRental(g, e)).toThrow();
    expect(e.rental?.car.id).toBe(id);
  });
  it('runs short days when the forest is dry, and now and then calls it off and refunds it', () => {
    const { start } = eventDates(EVENT_BY_ID.colorado, 2027),
      n = { short: 0, off: 0 },
      first: Record<string, string> = {};
    for (let i = 0; i < 4000; i++) {
      const how = fire({ seed: hash(`f${i}`), vary: 2027 }, EVENT_BY_ID.colorado, 2027, start);
      if (how) {
        n[how]++;
        first[how] ??= `f${i}`;
      }
    }
    expect(n.short / 4000).toBeGreaterThan(0.03);
    expect(n.short / 4000).toBeLessThan(0.08);
    expect(n.off / 4000).toBeGreaterThan(0.001);
    expect(n.off / 4000).toBeLessThan(0.01);
    for (const how of ['short', 'off'] as const) {
      const g = fresh({ seed: first[how] });
      expect(fire(g, eventOf(g, { event: 'colorado', season: 2027 }), 2027, start)).toBe(how);
      const e = addPlan(g, 'colorado', 2027, 'regional'),
        was = eventOf(g, e).regional.miles;
      e.status = 'entered';
      e.fee = 700;
      e.paidDay = start - 40;
      const cash = g.cash;
      g.day = start - 6;
      organizers(g);
      if (how === 'off') {
        expect(g.off?.['colorado:2027']).toContain('fire');
        expect(e.status).toBe('cancelled');
        expect(g.cash).toBe(cash + 700);
        expect(() => addPlan(g, 'colorado', 2027, 'regional')).toThrow();
      } else {
        expect(e.status).toBe('entered');
        expect(eventOf(g, e).regional.miles).toBeLessThan(was);
      }
    }
  });
});

describe('money', () => {
  it('pays a loan off in three years and no sooner', () => {
    const g = fresh();
    expect(loanBlock(g, 10000)).toBeUndefined();
    const cash = g.cash;
    takeLoan(g, 10000);
    expect(g.cash).toBe(cash + 10000);
    const m = loanPayment(10000, g.loan!.rate);
    expect(m).toBeGreaterThan(320);
    expect(m).toBeLessThan(350);
    expect(() => takeLoan(g, 5000)).toThrow();
    expect(disposable(g)).toBe(g.job.takeHome - g.job.living - m);
    let n = 0;
    while (g.loan && n < 2000) {
      g.lifeDay = g.day + 99;
      tick(g);
      g.decisions = [];
      n++;
    }
    expect(Math.round(n / 30.4)).toBe(LOAN_MONTHS);
    expect(sum(g)).toBe(g.cash);
    expect(careerStats(g).lifetime).toBeCloseTo(0);
    takeLoan(g, 5000);
    clearLoan(g);
    expect(g.loan).toBeUndefined();
  });
  it('sells part of a car to a friend and buys it back', () => {
    const g = fresh();
    buyCar(g, g.market[0].id);
    const c = g.cars[0];
    g.people[0].rel = 95;
    expect(partners(g, c)[0].share).toBe(0.5);
    let i = 0;
    while (!c.coOwner && i++ < 40) {
      g.asked = 0;
      g.people[0].rel = 95;
      offerShare(g, c.id, g.people[0].id);
    }
    expect(c.coOwner?.share).toBe(0.5);
    expect(() => offerShare(g, c.id, g.people[1].id)).toThrow();
    buyOut(g, c.id);
    expect(c.coOwner).toBeUndefined();
    expect(sum(g)).toBe(g.cash);
  });
  it('takes a fifth off for volunteers, once', () => {
    const g = fresh(),
      e = addPlan(g, 'acre', 2027, 'regional');
    quiet(g, e.start - 60);
    const ev = EVENT_BY_ID.acre,
      full = entryFee(g, ev, 'regional', e.start);
    g.vols = { acre: g.day };
    expect(entryFee(g, ev, 'regional', e.start)).toBe(Math.round(full * 0.8));
    buyCar(g, g.market[0].id);
    register(g, e);
    expect(e.fee).toBe(Math.round(full * 0.8));
    expect(g.vols.acre).toBeUndefined();
  });
  it('starts the two new jobs on sensible money', () => {
    const shop = fresh({ job: 'shop', takeHome: 3750, living: 2750, pto: 0, wrench: 'experienced' });
    quiet(shop, 400);
    expect(shop.job.takeHome).toBeGreaterThan(2400);
    expect(shop.job.takeHome).toBeLessThan(6500);
    expect(Number.isFinite(forecast(shop).end)).toBe(true);
    const pro = fresh({ job: 'pro', takeHome: 8700, living: 6900, pto: 25 });
    expect(disposable(pro)).toBe(1800);
  });
});

describe('practice and ordinary life', () => {
  it('finds a date for every kind of practice and only freezes lakes in winter', () => {
    const g = fresh({ home: 'Duluth|MN' });
    buyCar(g, g.market[0].id);
    addTires(g, 6, 'gravel', 'new', 100, 0);
    for (const p of g.people) p.rel = 60;
    quiet(g, 130);
    for (const o of trainingOptions(g)) if (!o.block) expect(trainingSlot(g, o), o.name).toBeGreaterThan(g.day);
    const ice = trainingOptions(g).find((o) => o.kind === 'ice')!;
    expect(ymd(trainingSlot(g, ice)).m).toBeLessThan(2);
    for (const kind of ['autocross', 'recce', 'coach'] as const)
      bookTraining(
        g,
        trainingOptions(g).find((o) => o.kind === kind)!,
      );
    const notes = g.skills.notes;
    quiet(g, g.day + 90);
    expect(g.training).toHaveLength(0);
    expect(g.skills.notes).toBeGreaterThan(notes);
    expect(trainingOptions(fresh({ home: 'Austin|TX' })).find((o) => o.kind === 'ice')!.block).toBeDefined();
  });
  it('can take every choice in every life event and keep the books straight', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const g = fresh({ seed: `l${i}`, job: i % 5 ? 'engineer' : 'pro' });
      buyCar(g, g.market[0].id);
      const c = g.cars[0];
      c.twist = 20;
      g.rep = 30;
      g.standing = 90;
      for (const p of g.people) p.rel = 60;
      g.jobSince = -900;
      const e = addPlan(g, 'acre', 2027, 'regional');
      g.day = e.depart - 20;
      c.readyDay = 0;
      e.status = 'entered';
      g.tasks.push({
        id: 'x',
        kind: 'repair',
        title: 'Axle',
        hours: 5,
        done: 0,
        ready: g.day + 3,
        car: c.id,
        comp: 'steering',
        method: 'new',
      });
      g.lifeDay = 0;
      const mail = g.mail.length;
      maybeLife(g);
      expect(g.decisions.length + g.mail.length).toBeGreaterThan(mail);
      const d = g.decisions[0];
      if (d) {
        seen.add(d.title.replace(/\$?\d+/g, '#'));
        resolveDecision(g, d.id, i % d.choices.length);
      }
      expect(sum(g)).toBe(g.cash);
      expect(JSON.stringify(g)).not.toContain('null,null,null');
    }
    for (const t of ['The motel gave your rooms away', 'The axle has the wrong spline count', 'A work trip', 'They want to promote you'])
      expect([...seen], t).toContain(t);
  });
});

describe('the developer view', () => {
  it('runs a rally many times without touching the career', () => {
    const g = fresh(),
      e = entered(g);
    const was = JSON.stringify(g),
      t = trials(g, e, 'normal', 40);
    expect(typeof t).toBe('object');
    if (typeof t === 'string') return;
    expect(JSON.stringify(g)).toBe(was);
    expect(t.n).toBe(40);
    expect(Object.values(t.results).reduce((a, b) => a + b, 0)).toBe(40);
    expect(t.results.finished).toBeGreaterThan(15);
    expect(Math.min(...t.bill)).toBeGreaterThan(100);
  });
});
