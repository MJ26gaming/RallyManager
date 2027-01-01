import { COMP, type CompKey, COMPS } from '../../data/cars';
import { post, refuse } from '../core';
import { nextDoor } from '../pit';
import { eventOf } from '../plan';
import { chance, clamp, hash, int, pick, rand, range } from '../rng';
import { weekendClass } from '../tech';
import type { GameState, Surf } from '../types';
import { addTires } from '../vehicles';
import { clock, entryOf, rcar, say } from './base';
import { skyOf } from './pace';
import { advance, onward } from './stage';
import { finishOut } from './finish';

/* Trouble on the road. */

export interface SnagChoice {
  id: 'nurse' | 'fix' | 'retire' | 'press' | 'beg' | 'tow';
  label: string;
  note: string;
}
export function snagChoices(g: GameState): SnagChoice[] {
  const r = g.rally!,
    s = r.snag!;
  if (s.kind === 'puncture')
    return [
      { id: 'press', label: 'Carry on and beg a tire', note: 'Buy one from another team, 1 minute penalty' },
      { id: 'retire', label: 'Retire', note: 'Go home with the car in one piece' },
    ];
  if (s.kind === 'transit')
    return [
      ...(s.tried?.includes('fix')
        ? []
        : [
            {
              id: 'fix' as const,
              label: 'Fix it at the roadside',
              note: `${Math.round(fixOdds(g) * 100)}% chance. You have ten minutes in hand, then 10 seconds a minute`,
            },
          ]),
      ...(s.tried?.includes('beg')
        ? []
        : [
            {
              id: 'beg' as const,
              label: 'Wave down another competitor',
              note: `About ${Math.round(strapOdds(g) * 100)}% will stop with a strap. Towed by a competitor, no penalty`,
            },
          ]),
      { id: 'tow', label: 'Get towed in by anybody else', note: '10 minutes of penalties, and you are still in the rally' },
      { id: 'retire', label: 'Retire', note: 'Wait for the trailer' },
    ];
  const p = Math.round(fixOdds(g) * 100),
    have = (r.spares[s.comp!] ?? 0) > 0;
  const fix: SnagChoice = {
    id: 'fix',
    label: 'Stop and fix it',
    note: `${p}% chance, 4 to 14 minutes lost${have ? ', but your spares are at service' : ''}`,
  };
  if (s.kind === 'stuck') return [fix, { id: 'retire', label: 'Call sweep', note: 'Retire from the rally' }];
  return [
    { id: 'nurse', label: 'Nurse it to service', note: 'Slower, and three times as likely to break' },
    fix,
    { id: 'retire', label: 'Retire', note: 'Save what is left of it' },
  ];
}
/** Between two stages of a loop the weather can turn, or the start can be held up. Tires are already on. */
export function turn(g: GameState) {
  const r = g.rally!,
    st = r.stages[r.next],
    was = r.stages[r.next - 1];
  if (st.loop !== was.loop) return;
  const h = { rng: hash(`${g.seed}|sky|${r.entry}|${r.next}`) },
    held = chance(h, 0.04);
  if (!chance(h, held ? 0.45 : 0.05) && !held) return;
  const old = skyOf(r, st),
    ev = eventOf(g, entryOf(g)),
    other = (['dry', 'wet', 'snow', 'ice'] as Surf[]).filter((k) => k !== old && ev.weather[k] >= 0.1);
  let to: Surf | null = null;
  if (other.length && (!held || chance(h, 0.45))) {
    let x = rand(h) * other.reduce((a, k) => a + ev.weather[k], 0);
    to = other[other.length - 1];
    for (const k of other) {
      x -= ev.weather[k];
      if (x < 0) {
        to = k;
        break;
      }
    }
  }
  if (to) for (const s of r.stages) if (s.loop === st.loop && s.n >= st.n) s.sky = to;
  const sky = to
    ? { dry: 'The road is drying out', wet: 'It has started to rain', snow: 'It is snowing now', ice: 'The road has frozen' }[to]
    : '';
  if (held) {
    const m = int(h, 15, 50);
    g.fatigue = clamp(g.fatigue - 1);
    say(
      r,
      `Before SS${st.n}`,
      `The start is held for ${m} minutes ${pick(h, ['while they look for a marshal who went to look for a bathroom', 'for an ambulance that was needed somewhere else', 'because a family drove onto the stage to pick berries', 'and nobody at the line knows why'])}. ${to ? `${sky}, and you are on the tires you chose this morning.` : 'You eat a sandwich in your helmet.'}`,
      to ? 'bad' : undefined,
    );
  } else if (to) say(r, `Before SS${st.n}`, `${sky}. You have the tires you have.`, 'bad');
}
/** A limping car may not make it back to service. */
const STALL = 0.11;
export function stall(g: GameState): boolean {
  const r = g.rally!,
    h = { rng: hash(`${g.seed}|stall|${r.entry}|${r.next}`) },
    bad = COMPS.filter((k) => r.limp[k]);
  if (!bad.length || !chance(h, 1 - (1 - STALL) ** bad.length)) return false;
  r.snag = {
    kind: 'transit',
    comp: pick(h, bad),
    stage: r.stages[r.next - 1].n,
    text: pick(h, [
      'It quit at a stop sign, four miles short of service, in front of a church that was letting out.',
      'It coasted to a stop in a gas station. You did not plan that, but you will take credit for it.',
      'It died on the transit, half in a driveway. The owner came out to see, and then went back for a chair.',
    ]),
  };
  r.phase = 'snag';
  return true;
}
export const strapOdds = (g: GameState) => clamp(0.3 + g.rep / 220 + ((nextDoor(g)?.rival.pal ?? 0) >= 12 ? 0.2 : 0), 0.1, 0.85);
function resolveStall(g: GameState, id: SnagChoice['id']) {
  const r = g.rally!,
    s = r.snag!,
    c = rcar(g),
    on = `Transit after SS${s.stage}`,
    late = (m: number) => {
      const x = Math.max(0, m - 10);
      r.penalties += x * 10;
      r.lateMin = (r.lateMin ?? 0) + x;
      return x ? ` ${x} minute${x > 1 ? 's' : ''} late.` : ' You still checked in on your minute.';
    };
  if (id === 'fix' || id === 'beg') {
    if (s.tried?.includes(id)) refuse('You already tried that.');
    const ok = chance(g, id === 'fix' ? fixOdds(g) : strapOdds(g)),
      m = int(g, id === 'fix' ? 6 : 3, id === 'fix' ? 20 : 9);
    if (!ok) {
      (s.tried ??= []).push(id);
      r.penalties += id === 'fix' ? 60 : 0;
      r.lateMin = (r.lateMin ?? 0) + (id === 'fix' ? 6 : 0);
      s.text = id === 'fix' ? 'No good. That took the ten minutes you had in hand, and six more.' : 'Three cars went by. They all waved.';
      say(r, on, s.text, 'bad');
      return;
    }
    if (id === 'fix') {
      delete r.limp[s.comp!];
      c.comps[s.comp!].cond = Math.max(c.comps[s.comp!].cond, 32);
      say(r, on, `Running again, by the side of the road.${late(m)}`, 'good');
    } else say(r, on, `Another crew stopped, had a strap on you in a minute, and towed you to service.${late(m)}`, 'good');
  } else {
    r.penalties += 600;
    say(
      r,
      on,
      'Towed to service by somebody who is not in the rally. Ten minutes of penalties, but the car is on stands and you are still classified.',
      'bad',
    );
  }
  r.snag = null;
  delete r.broke;
  onward(g);
}
export function fixOdds(g: GameState) {
  const r = g.rally!,
    s = r.snag!;
  const hard: Record<CompKey, number> = {
    engine: 0.5,
    drivetrain: 0.55,
    suspension: 0.75,
    brakes: 0.9,
    cooling: 0.9,
    steering: 0.8,
    chassis: 0.95,
  };
  return clamp((0.25 + g.skills.mechanic / 145) * hard[s.comp ?? 'chassis'] * (s.kind === 'stuck' ? 0.85 : 1), 0.08, 0.9);
}
export function resolveSnag(g: GameState, id: SnagChoice['id']) {
  const r = g.rally!,
    s = r.snag!,
    c = rcar(g),
    res = r.results[r.results.length - 1];
  if (s.comp) r.broke = s.comp; // Forgotten again below if you get going.
  if (s.kind === 'transit' && id !== 'retire') return resolveStall(g, id);
  if (id === 'retire') {
    r.snag = null;
    finishOut(
      g,
      s.kind === 'stuck' || s.kind === 'transit' ? 'broke' : 'retired',
      s.comp ? `${COMP[s.comp].name} on SS${s.stage}` : `Out of tires on SS${s.stage}`,
    );
    return;
  }
  if (id === 'press') {
    addTires(g, 1, eventOf(g, entryOf(g)).surface.snow > 0.5 ? 'winter' : 'gravel', 'used', int(g, 30, 55), 90);
    post(g, 'Tires', -90, 'Used tire from another team', { entry: r.entry });
    const t = g.tires[g.tires.length - 1];
    r.taken.push(t.id);
    r.mounted = r.mounted.map((x) => (g.tires.find((y) => y.id === x)!.status === 'ok' ? x : t.id));
    r.penalties += 60;
    res.lines.push('Someone sold you a used tire at the regroup. One minute of road penalties.');
  }
  if (id === 'fix') {
    const p = fixOdds(g);
    const lost = range(g, 240, 840);
    r.total += lost;
    r.lateMin = (r.lateMin ?? 0) + Math.max(0, Math.round(lost / 60) - 10);
    if (res.time !== null) {
      res.time += lost;
      res.gap += lost;
    }
    const pool = r.field
      .filter((x) => x.cls === weekendClass(g))
      .map((x) => x.times[x.times.length - 1])
      .filter((t): t is number => t !== null);
    res.pos = 1 + pool.filter((t) => t < res.time!).length;
    if (chance(g, p)) {
      delete r.limp[s.comp!];
      c.comps[s.comp!].cond = Math.max(c.comps[s.comp!].cond, 32);
      res.lines.push(`Fixed at the roadside with zip ties and bad language. ${clock(lost)} lost.`);
    } else if (s.kind === 'stuck') {
      res.lines.push(`You tried for ${clock(lost)}. It is not going to happen here.`);
      r.snag = null;
      finishOut(g, 'broke', `${COMP[s.comp!].name} on SS${s.stage}`);
      return;
    } else res.lines.push(`${clock(lost)} spent and no better for it. You carry on as you were.`);
  }
  r.snag = null;
  delete r.broke;
  advance(g);
}
export const retire = (g: GameState) => finishOut(g, 'retired', `Withdrew after SS${g.rally!.next}`);
