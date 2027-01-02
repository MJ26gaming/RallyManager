import { addPlan } from '../src/sim/plan';
import { DEFAULT_SETUP, newGame } from '../src/sim/newgame';
import { buyCar, buyTires } from '../src/sim/vehicles';

/** A player with a sound car, tires and an entry, on the morning they leave. */
export function stepsFor(seed: string, event: string, season = 2027) {
  const g = newGame({ ...DEFAULT_SETUP, seed, savings: 60000 });
  buyCar(g, g.market.find((l) => l.car.model === 'jetta')!.id);
  Object.assign(g.cars[0], { faults: [], readyDay: 0, hold: false, totalled: false });
  buyTires(g, 'new', 8);
  const e = addPlan(g, event, season, 'regional');
  e.status = 'entered';
  g.day = e.depart;
  return { g, e };
}
