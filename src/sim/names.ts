import { refuse } from './core';
import type { GameState } from './types';

export const NAME_MAX = 28;
/** Change who you are, or what it says on the trailer. Old results follow you, so nobody appears twice. */
export function rename(g: GameState, driver: string, team: string) {
  const tidy = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX),
    d = tidy(driver),
    t = tidy(team);
  if (!d) refuse('The entry form needs a driver name.');
  if (!t) refuse('The team needs a name.');
  if (d !== g.driver && [...g.rivals, ...g.people].some((x) => x.name.toLowerCase() === d.toLowerCase()))
    refuse(`There is already a ${d} in the service park.`);
  g.driver = d;
  g.team = t;
  g.name = t;
  for (const r of g.reports) for (const x of r.standings) if (x.you) x.name = d;
  for (const c of g.titles) for (const x of c.top) if (x.you) x.name = d;
  for (const w of g.whales ?? []) if (w.you?.pos === 1) w.name = d;
  for (const w of g.whales ?? []) if (w.vol?.yours) w.vol.name = d;
}
