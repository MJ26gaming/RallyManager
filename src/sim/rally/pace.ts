import { COMP, type CompKey, COMPS } from '../../data/cars';
import { FAULT } from '../../data/faults';
import { effSkill } from '../career';
import { shakes } from '../drinks';
import { eventOf, needsRestrictor } from '../plan';
import { hardPace } from '../rubber';
import { faultsOf, gainOf } from '../tech';
import { brandPace } from '../tires';
import type { Aggro, GameState, Rally, Stage, Surf } from '../types';
import { model } from '../vehicles';
import { AGGRO, entryOf, rcar } from './base';
import { loopStages } from './fitting';

/* How fast, and how risky. */

/** Passes over this road before yours, two at most. Gravel and sand do not heal at lunch. */
export const ruts = (st: Stage) =>
  st.surface === 'gravel' || st.surface === 'sand'
    ? Math.min(2, Math.max(0, Number(st.name.slice(st.name.lastIndexOf(' ') + 1)) - 1 || 0))
    : 0;
export const surfKey = (st: Stage, w: Surf): 'gravel' | 'snow' | 'tarmac' | 'sand' =>
  st.surface === 'snow' || w === 'snow' || w === 'ice' ? 'snow' : st.surface;
/** Everything that decides the player's pace on a stage, as percent off a perfect run in the fastest car. */
/** The weather on a stage. It can turn partway through a loop, when the tires are already chosen. */
export const skyOf = (r: Rally, st: Stage): Surf => st.sky ?? r.weather[st.loop];
/** Whether a stage asks for something the last one did not. */
export function strange(r: Rally, st: Stage) {
  const was = r.stages[st.n - 2];
  return !!was && (skyOf(r, was) !== skyOf(r, st) || was.surface !== st.surface || was.night !== st.night);
}
/** What the weather and the dark do to everybody's time, and to yours without lights. */
export const going = (w: Surf) => (w === 'wet' ? 1.03 : w === 'snow' ? 1.05 : w === 'ice' ? 1.09 : 1);
export const ground = (g: GameState, st: Stage) => going(skyOf(g.rally!, st)) * (st.night ? (rcar(g).lights ? 1.01 : 1.035) : 1);
export function paceFactors(g: GameState, st: Stage, aggro: Aggro): { label: string; v: number }[] {
  const r = g.rally!,
    c = rcar(g),
    m = model(c),
    w = skyOf(r, st),
    sk = surfKey(st, w),
    skSkill = sk === 'sand' ? 'gravel' : sk;
  const tires = r.mounted.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
  const tr = tires.reduce((s, t) => s + t.tread, 0) / Math.max(1, tires.length);
  const wint = tires.filter((t) => t.kind === 'winter').length / 4;
  const snowy = sk === 'snow';
  const tire =
    (snowy ? (1 - wint) * (w === 'ice' ? 17 : 13) : wint * 4) +
    Math.max(0, 62 - tr) * (w === 'wet' || snowy ? 0.1 : 0.055) +
    (tires.length < 4 ? 30 : 0) +
    brandPace(tires, snowy) +
    hardPace(tires, g.day, snowy || w === 'wet');
  const cond = COMPS.reduce((s, k) => s + Math.max(0, 72 - c.comps[k].cond) * (k === 'engine' || k === 'suspension' ? 0.045 : 0.018), 0);
  const limp = Object.values(r.limp).reduce((a, b) => a + (b ?? 0), 0);
  return [
    { label: m.short, v: m.pace[sk] },
    { label: 'Driver', v: (100 - effSkill(g.skills, skSkill)) * 0.17 },
    { label: 'Pace notes', v: (1 - r.notesQ) * 4.2 },
    { label: 'Tires', v: tire },
    { label: 'Car condition', v: cond + c.twist * 0.06 },
    { label: 'Setup', v: settingPace(r.setup ?? 'std', sk, w, eventOf(g, entryOf(g)).rough) + (40 - g.skills.setup) * 0.012 },
    ...(w === 'wet' ? [{ label: 'Wet roads', v: (45 - g.skills.wet) * 0.02 }] : []),
    ...(strange(r, st) ? [{ label: 'New conditions', v: (45 - g.skills.adapt) * 0.03 }] : []),
    { label: 'Fatigue', v: Math.max(0, g.fatigue - 25) * 0.05 },
    { label: 'Problems', v: limp },
    { label: 'Empty seat', v: r.codriver.name ? 0 : -0.3 },
    { label: 'Novice restrictor', v: needsRestrictor(g, c, eventOf(g, entryOf(g))) ? NOVICE_PACE : 0 },
    { label: faultsOf(c).some((f) => f.known && FAULT[f.id].gain) ? 'Illegal parts' : 'Something about this car', v: -gainOf(c) },
    { label: AGGRO[aggro].name, v: AGGRO[aggro].pace * (0.65 + effSkill(g.skills, skSkill) / 200) },
  ];
}
export function incidentRisk(g: GameState, st: Stage, aggro: Aggro): number {
  const r = g.rally!,
    c = rcar(g),
    ev = eventOf(g, entryOf(g)),
    w = skyOf(r, st),
    sk = surfKey(st, w),
    skSkill = sk === 'sand' ? 'gravel' : sk;
  const tires = r.mounted.map((id) => g.tires.find((t) => t.id === id)!).filter(Boolean);
  const bad = sk === 'snow' ? tires.filter((t) => t.kind !== 'winter').length * 0.22 : 0;
  const tr = tires.reduce((s, t) => s + t.tread, 0) / Math.max(1, tires.length);
  const per =
    0.0031 *
    g.settings.risk *
    AGGRO[aggro].risk *
    (1.95 - (1.5 * effSkill(g.skills, skSkill)) / 100) *
    (1.5 - 0.7 * r.notesQ) *
    (sk === 'snow' ? 1.45 - 0.05 * tires.filter((t) => t.brand === 'kitano').length : 1) *
    (w === 'wet' ? 1.3 - g.skills.wet * 0.0033 : 1) *
    (1 + bad) *
    (1 + Math.max(0, 45 - tr) * 0.012) *
    (1 + Math.max(0, g.fatigue - 35) * 0.012) *
    shakes(g) *
    (0.7 + ev.speed / 180) *
    (1 + c.twist * 0.008) *
    (st.night ? (c.lights ? 1.15 : 1.45) : 1) *
    (1 + Math.max(0, 40 - Math.min(c.comps.brakes.cond, c.comps.suspension.cond)) * 0.02) *
    (0.97 + 0.06 * ruts(st));
  return 1 - Math.exp(-per * st.miles);
}
export function mechRisk(g: GameState, st: Stage, aggro: Aggro, k: CompKey): number {
  const c = rcar(g),
    m = model(c),
    ev = eventOf(g, entryOf(g)),
    r = g.rally!;
  const heat = k === 'cooling' || k === 'engine' ? 1 + Math.max(0, r.roadTemp - 72) * 0.02 + (st.surface === 'sand' ? 0.45 : 0) : 1;
  const h =
    COMP[k].hazard *
    2.5 *
    m.frail *
    (m.weak[k] ?? 1) *
    (0.35 + Math.exp((55 - c.comps[k].cond) / 13)) *
    (0.5 + ev.rough * 0.1) *
    AGGRO[aggro].wear *
    heat *
    (1 - r.prepBonus * 0.3) *
    (1.15 - g.skills.sympathy / 330) *
    (r.limp[k] ? 3 : 1) *
    setWear(r, k) *
    (LEGS.includes(k) ? 0.94 + 0.12 * ruts(st) : 1);
  return 1 - Math.exp((-h * st.miles) / 100);
}
export type Setting = 'soft' | 'std' | 'stiff';
/** Estimates. Soft protects the car and finds grip, stiff is quicker where the road is smooth. */
export const SETTING: Record<Setting, { name: string; note: string; wear: number; punct: number }> = {
  soft: { name: 'Soft and tall', note: 'Kind to the car on rough roads', wear: 0.87, punct: 0.88 },
  std: { name: 'Standard', note: 'Where the last owner left it', wear: 1, punct: 1 },
  stiff: { name: 'Stiff and low', note: 'Sharp on smooth roads, hard on everything', wear: 1.16, punct: 1.15 },
};
/** Percent lost on this surface. Negative is quicker. */
export function settingPace(s: Setting, sk: Surf | string, w: Surf, rough: number): number {
  if (s === 'std') return 0;
  const grip = sk === 'snow' ? 0.5 : w === 'wet' ? 0.3 : 0,
    road = sk === 'tarmac' ? -0.7 : sk === 'snow' ? 0 : (rough - 4.5) * 0.28;
  return s === 'stiff' ? road + grip : -road * 0.9 - grip * 0.8 + 0.25;
}
const LEGS: CompKey[] = ['suspension', 'steering', 'chassis'];
export const setWear = (r: Rally, k: CompKey) => (LEGS.includes(k) ? SETTING[r.setup ?? 'std'].wear : 1);
/** What a setting does to this loop: percent off the pace, averaged over its miles and the forecast. */
export function settingFor(g: GameState, s: Setting): number {
  const r = g.rally!,
    ev = eventOf(g, entryOf(g)),
    st = loopStages(r).filter((x) => x.n > r.next),
    miles = st.reduce((a, x) => a + x.miles, 0) || 1;
  return (
    st.reduce(
      (a, x) =>
        a +
        (Object.entries(r.forecast[x.loop]) as [Surf, number][]).reduce(
          (b, [w, p]) => b + (p / 100) * settingPace(s, surfKey(x, w), w, ev.rough),
          0,
        ) *
          x.miles,
      0,
    ) / miles
  );
}
/** Percent off the pace with the small restrictor fitted. An estimate. */
const NOVICE_PACE = 2.2;
