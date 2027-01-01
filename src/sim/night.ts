import { COMP, COMPS, type CompKey } from '../data/cars';
import type { RallyEvent } from '../data/events';
import { hasBunk } from './towing';
import { route } from './plan';
import { clamp, hash, range } from './rng';
import type { Entry, GameState, SvcTask } from './types';

/**
 * Between two days of a rally nobody times the service. The car is yours from the last control in the evening to the
 * first one in the morning, and every hour under it is an hour you do not sleep.
 */
/** Which day of the rally a loop belongs to. */
export function legAt(ev: RallyEvent, level: Entry['level'], loop: number) {
  const days = route(ev, level).days;
  return Math.min(days - 1, Math.floor((loop * days) / (ev.services.length + 1)));
}
/** Whether the service after this loop runs until morning. */
export const nightAfter = (ev: RallyEvent, level: Entry['level'], loop: number) =>
  loop < ev.services.length && legAt(ev, level, loop) !== legAt(ev, level, loop + 1);
/** Timed services are numbered. The one that lasts all night is not. */
export function serviceName(ev: RallyEvent, level: Entry['level'], loop: number) {
  if (nightAfter(ev, level, loop)) return 'Overnight';
  let n = 1;
  for (let i = 0; i < loop; i++) if (!nightAfter(ev, level, i)) n++;
  return `Service ${n}`;
}
export const serviceWords = (ev: RallyEvent, level: Entry['level']) =>
  ev.services.map((m, i) => (nightAfter(ev, level, i) ? 'overnight' : `${m} min`));

/** Hours of work and sleep to share out, in at `start` and out at `out`, both hours on the clock. */
export interface Night {
  start: number;
  out: number;
  site: boolean;
}
const at = (h: number) => Math.round(h * 6) / 6;
/** When the last car of the day gets in, and when the first control opens. Two events' published schedules give 11 to 13 hours between them. */
export function nightOf(g: GameState, e: Entry, idx: number): Night {
  const h = { rng: hash(`${g.seed}|night|${e.id}|${idx}`) };
  return { start: at(range(h, 19.5, 22)), out: at(range(h, 8, 10)), site: e.lodging === 'camp' || e.lodging === 'truck' };
}
/** Minutes left once everybody has eaten, washed, driven to a bed and back, and been to the morning meeting. */
export const nightMinutes = (n: Night) => Math.round(((24 - n.start + n.out) * 60 - (n.site ? 75 : 125)) / 5) * 5;
export const FULL_SLEEP = 8;
export const sleepFrom = (minutes: number, worked: number) => Math.round(clamp((minutes - worked) / 60, 0, FULL_SLEEP) * 10) / 10;
/** How well you sleep where you are staying. */
const BED: Record<Entry['lodging'], number> = { camp: 0.7, truck: 0.6, friends: 0.95, motel: 1, house: 1.05, hotel: 1.15 };
/** What a night does to fatigue. Five hours is about where you stop paying for it. */
export function restFrom(g: GameState, e: Entry, sleep: number) {
  const bed = e.lodging === 'truck' && hasBunk(g, e) ? 0.9 : BED[e.lodging];
  return sleep >= 5 ? -(sleep - 5) * 3.2 * bed : (5 - sleep) * 5.5;
}

/** What you can do to a car with a whole night and a jack. */
export const BIG: Record<CompKey, { label: string; min: number }> = {
  engine: { label: 'Pull the engine and go through it', min: 330 },
  drivetrain: { label: 'Swap the gearbox and clutch', min: 230 },
  suspension: { label: 'Change the struts and arms, all four corners', min: 170 },
  brakes: { label: 'Rotors, pads, lines and fluid', min: 80 },
  cooling: { label: 'New radiator and every hose', min: 95 },
  steering: { label: 'Axles, hubs and the steering rack', min: 140 },
  chassis: { label: 'Weld the cracks and pull the shell straight', min: 240 },
};
export const BOLTS = 45;
/** The list for the night: the big jobs, the quick fixes for whoever would rather be asleep, and the bolts. */
export function nightTasks(g: GameState, quick: SvcTask[]): SvcTask[] {
  const r = g.rally!,
    c = g.cars.find((x) => x.id === g.entries.find((e) => e.id === r.entry)!.car) ?? g.entries.find((e) => e.id === r.entry)!.rental!.car;
  const big = COMPS.filter((k) => r.limp[k] || c.comps[k].known < 80 || (k === 'chassis' && c.twist > 4)).map((k): SvcTask => ({
    id: `big-${k}`,
    label: BIG[k].label,
    kind: 'big',
    comp: k,
    min: BIG[k].min,
    spare: true,
    who: null,
  }));
  return [
    ...big,
    ...quick
      .filter((t) => t.kind !== 'rest')
      .map((t) =>
        t.kind === 'bolt'
          ? { ...t, label: 'Nut and bolt the whole car', min: BOLTS }
          : t.kind === 'check'
            ? { ...t, min: 25 }
            : t.spare
              ? { ...t, label: `Quick fix: ${COMP[t.comp!].name.toLowerCase()}` }
              : t,
      ),
  ];
}
export const clockAt = (h: number) => {
  const t = Math.round((h % 24) * 60),
    hh = Math.floor(t / 60) % 24,
    m = t % 60;
  return `${hh % 12 || 12}:${String(m).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
};
export const spell = (min: number) => {
  const h = Math.floor(min / 60),
    m = Math.round(min % 60);
  return h ? `${h} h${m ? ` ${m}` : ''}` : `${m} min`;
};
