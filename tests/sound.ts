import { COMPS } from '../src/data/cars';
import { model } from '../src/sim/vehicles';
import type { GameState } from '../src/sim/types';

/** Things that must be true of any career on any day. Returns what is wrong, in words. */
export function unsound(g: GameState): string[] {
  const out: string[] = [],
    say = (ok: boolean, what: string) => {
      if (!ok) out.push(`day ${g.day}: ${what}`);
    };
  const sum = g.ledger.reduce((s, t) => s + t.amt, 0);
  say(sum === g.cash, `cash is ${g.cash} and the ledger adds up to ${sum}`);
  say(Number.isFinite(g.pto) && g.pto >= 0, `PTO is ${g.pto}`);
  say(g.fatigue >= 0 && g.fatigue <= 100 && g.standing >= 0 && g.standing <= 100 && g.rep >= 0 && g.rep <= 100, 'a score left 0 to 100');
  say(g.entries.filter((e) => e.status === 'active').length <= 1, 'two rallies at once');
  for (const e of g.entries.filter((x) => x.status !== 'active')) {
    const held = g.ledger.filter((t) => t.entry === e.id && t.memo.startsWith('Damage deposit')).reduce((s, t) => s + t.amt, 0);
    say(held === 0, `${e.event} still holds a deposit of ${-held}`);
    say(!e.rental || e.status === 'planned' || e.status === 'entered', `${e.event} is ${e.status} and still has a rental`);
  }
  say(new Set(g.tires.map((t) => t.id)).size === g.tires.length, 'one tire is in two places');
  for (const t of g.tires) say(t.tread >= 0 && t.tread <= 100, `a tire has ${t.tread} tread`);
  say(new Set(g.cars.map((c) => c.id)).size === g.cars.length, 'one car is owned twice');
  for (const c of g.cars)
    for (const k of COMPS) {
      const x = c.comps[k];
      say(x.cond >= 0 && x.cond <= 100 && x.known >= 0 && x.known <= 100, `${model(c).short} ${k} is at ${x.cond}, believed ${x.known}`);
    }
  for (const t of g.tasks) say(t.done < t.hours, `"${t.title}" is finished and still on the work list`);
  return out;
}
/** "1 days off work" and its relations. */
export const clumsy = (text: string) =>
  text.match(/(^|[^\d.,])1 (days|hours|nights|miles|weeks|points|rallies|finishes|starts|people|tires|spares)\b[^.]{0,30}/)?.[0];
