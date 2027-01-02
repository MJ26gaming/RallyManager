import { describe, expect, it } from 'vitest';
import { eventsIn } from '../src/sim/editions';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { AHEAD, needsWinter, outlook, skies, skyDay, snowSoon } from '../src/sim/outlook';
import { addPlan, draft } from '../src/sim/plan';
import { beginRally } from '../src/sim/rally/start';
import { outstanding } from '../src/sim/todo';
import { buyCar, buyTires } from '../src/sim/vehicles';
import { legAt } from '../src/sim/night';
import { eventOf } from '../src/sim/plan';
import type { Entry, GameState } from '../src/sim/types';

const fresh = (seed: string) => newGame({ ...DEFAULT_SETUP, seed, home: 'Detroit|MI', savings: 40000 });
/** The October rally in Michigan where this went wrong for somebody. */
const autumn = (g: GameState) => eventsIn(g, 2027).find((e) => e.name === 'Copper Gale Rally')!.id;
const entered = (g: GameState): Entry => {
  const e = addPlan(g, autumn(g), 2027, 'regional');
  e.status = 'entered';
  return e;
};
const own = (g: GameState, e: Entry) => {
  const day = g.day;
  buyCar(g, g.market.find((l) => !l.car.project?.length && !l.car.totalled && !l.car.hold)!.id);
  g.cars[0].readyDay = 0;
  e.car = g.cars[0].id;
  g.day = day;
};
/** A career where it snows there, or does not. */
function find(want: (g: GameState, e: Entry) => boolean) {
  for (let i = 0; i < 400; i++) {
    const g = fresh(`sky${i}`),
      e = entered(g);
    g.day = e.start - 4;
    if (want(g, e)) return { g, e };
  }
  throw new Error('no such weather in 400 careers');
}

describe('the weather', () => {
  it('is the weather that was coming all along', () => {
    const { g, e } = find((x, y) => skies(x, y).includes('snow'));
    own(g, e);
    buyTires(g, 'new', 4);
    g.day = e.depart;
    const said = skies(g, e);
    beginRally(g, e);
    expect(g.rally!.weather).toEqual(said);
  });
  it('is not forecast until ten days out, and adds up to a hundred', () => {
    const g = fresh('sky'),
      e = entered(g);
    g.day = e.start - AHEAD - 1;
    expect(outlook(g, e)).toBeNull();
    while (g.day < e.start) {
      g.day++;
      const o = outlook(g, e)!;
      expect(o).toHaveLength(e.end - e.start + 1);
      for (const d of o) expect(Math.abs(d.dry + d.wet + d.snow - 100)).toBeLessThanOrEqual(2);
      expect(outlook(g, e)).toEqual(o);
    }
  });
  it('is forecast honestly: 70% means about 70%', () => {
    for (const lead of [8, 2]) {
      const bins: Record<number, { said: number; got: number; n: number }> = {},
        g = fresh('x'),
        e = draft(g, autumn(g), 2027);
      for (let i = 0; i < 2500; i++) {
        g.seed = i * 7919;
        const ev = eventOf(g, e),
          real = skies(g, e);
        g.day = e.start - lead;
        for (const d of outlook(g, e)!) {
          const loops = real.filter((_, l) => legAt(ev, e.level, l) === d.day - e.start),
            b = (bins[Math.floor(d.wet / 25)] ??= { said: 0, got: 0, n: 0 });
          b.said += d.wet;
          b.got += (100 * loops.filter((w) => w === 'wet').length) / loops.length;
          b.n++;
        }
      }
      for (const b of Object.values(bins)) if (b.n > 250) expect(Math.abs(b.said - b.got) / b.n).toBeLessThan(6);
    }
  });
  it('gets better as the rally gets closer', () => {
    const hit = (lead: number) => {
      let n = 0;
      const g = fresh('x'),
        e = draft(g, autumn(g), 2027);
      for (let i = 0; i < 600; i++) {
        g.seed = i * 104729;
        g.day = e.start - lead;
        const o = outlook(g, e)![0],
          top = Math.max(o.dry, o.wet, o.snow),
          w = skies(g, e)[0];
        if ((w === 'dry' ? o.dry : w === 'wet' ? o.wet : o.snow) === top) n++;
      }
      return n / 600;
    };
    expect(hit(1)).toBeGreaterThan(hit(9) + 0.1);
    expect(hit(1)).toBeGreaterThan(0.8);
  });
  it('tells somebody with only gravel tires that it might snow, once, while there is time to buy some', () => {
    const { g, e } = find((x, y) => snowSoon(x, y));
    buyTires(g, 'new', 8);
    g.gear = true;
    own(g, e);
    const before = g.mail.length;
    skyDay(g);
    skyDay(g);
    expect(g.mail.length).toBe(before + 1);
    expect(g.mail[0].body).toContain('no winter tires');
    expect(g.mail[0].tone).toBe('bad');
    expect(outstanding(g).some((t) => t.text.includes('winter tires') && t.urgent)).toBe(true);
    buyTires(g, 'winter', 4);
    expect(needsWinter(g, e)).toBe(false);
    // And they are in the trailer without having to be asked.
    g.day = e.depart;
    if (snowSoon(g, e)) {
      beginRally(g, e);
      expect(g.rally!.taken.filter((id) => g.tires.find((t) => t.id === id)!.kind === 'winter')).toHaveLength(4);
    }
  });
  it('keeps quiet when there is no snow coming', () => {
    const { g } = find((x, y) => !snowSoon(x, y)),
      n = g.mail.length;
    skyDay(g);
    expect(g.mail.length).toBe(n);
  });
});
