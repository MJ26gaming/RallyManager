import { describe, expect, it } from 'vitest';
import { eventsIn } from '../src/sim/editions';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { migrate } from '../src/sim/migrate';
import { addPlan, estimate } from '../src/sim/plan';
import { clashes, dropPlans, GROUPS, inGroup, openTo, planAll, plansIn, slateCost } from '../src/sim/slate';

const start = () => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'slate', savings: 60000 });
  g.passport = 0;
  return g;
};
describe('planning a whole series or region', () => {
  it('puts every rally in exactly the groups it belongs to', () => {
    const g = start();
    for (const y of [2027, 2030])
      for (const ev of eventsIn(g, y)) {
        const ids = GROUPS.filter((x) => inGroup(ev, x.id)).map((x) => x.id);
        expect(ids).toContain('all');
        expect(ids.filter((i) => ['usra', 'acr', 'space'].includes(i))).toHaveLength(1);
        expect(ids.includes('ranch')).toBe(!!ev.cup);
        if (ev.series !== 'NRS' && !ev.cup) expect(ids.filter((i) => /west|central|east/.test(i))).toHaveLength(1);
        expect(ids.some((i) => i.endsWith('-nat'))).toBe(!!ev.national && ev.series !== 'NRS');
      }
  });
  it('plans them all for free, once, and can drop them again', () => {
    const g = start(),
      cash = g.cash,
      mail = g.mail.length,
      list = openTo(g, 'usra-west', 2027),
      ids = list.map((x) => x.ev.id);
    expect(ids.length).toBeGreaterThan(3);
    expect(planAll(g, ids, 'usra-west', 2027)).toBe(ids.length);
    expect(g.cash).toBe(cash);
    expect(g.mail.length).toBe(mail);
    expect(openTo(g, 'usra-west', 2027)).toHaveLength(0);
    expect(() => planAll(g, ids, 'usra-west', 2027)).toThrow();
    expect(new Set(g.entries.map((e) => e.id)).size).toBe(ids.length);
    g.entries[0].status = 'entered';
    expect(dropPlans(g, 'usra-west', 2027)).toBe(ids.length - 1);
    expect(g.entries).toHaveLength(1);
    expect(plansIn(g, 'usra-west', 2027)).toHaveLength(0);
    expect(() => dropPlans(g, 'usra-west', 2027)).toThrow();
  });
  it('leaves out what you unticked and keeps what you had', () => {
    const g = start(),
      own = addPlan(g, 'acre', 2027, 'regional'),
      all = openTo(g, 'usra-nat', 2027);
    expect(all.some((x) => x.ev.id === 'acre')).toBe(false);
    expect(all.every((x) => x.e.level === 'national')).toBe(true);
    planAll(g, [all[0].ev.id], 'usra-nat', 2027);
    expect(g.entries).toHaveLength(2);
    expect(g.entries).toContain(own);
    expect(g.entries.find((e) => e !== own)!.level).toBe('national');
  });
  it('does not offer rallies that are closed or over', () => {
    const g = start(),
      n = openTo(g, 'usra', 2027).length;
    g.day = 200;
    const later = openTo(g, 'usra', 2027);
    expect(later.length).toBeLessThan(n);
    expect(later.every((x) => x.e.depart > 200)).toBe(true);
    expect(openTo(g, 'usra', 2028).length).toBeGreaterThan(later.length);
  });
  it('counts gear and licenses once, and finds clashes', () => {
    const g = start(),
      list = openTo(g, 'usra', 2027),
      c = slateCost(g, list),
      sum = list.reduce((s, x) => s + estimate(g, x.e).total, 0);
    expect(c.total).toBeLessThan(sum);
    expect(slateCost(g, [list[0]]).total).toBe(estimate(g, list[0].e).total);
    expect(slateCost(g, [])).toEqual({ total: 0, pto: 0 });
    const a = list[0].e,
      b = { ...list[1].e, depart: a.depart, back: a.back };
    expect(clashes(g, a, [a, b])).toEqual([b.event]);
  });
});
describe('series names', () => {
  it('are the new ones in a save from before they changed', () => {
    const g = newGame({ ...DEFAULT_SETUP, seed: 'names' }),
      m = g.mail[0];
    g.ledger.push({ ...g.ledger[0], memo: 'SRU competition license, 2027' });
    Object.assign(m, { from: 'Stage Rally Union', body: 'An SRU win, a TNR start and Gravel Roots Rally. USRC, U.S. Rally Championship.' });
    migrate(g);
    expect(g.ledger[g.ledger.length - 1].memo).toBe('USRA competition license, 2027');
    expect(m.from).toBe('U.S. Rally Association');
    expect(m.body).toBe('A USRA win, an ACR start and SPACE. USRA, U.S. Rally Association.');
  });
});
