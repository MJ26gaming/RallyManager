import type { CompKey } from '../data/cars';
import { hash } from './rng';
import type { Person } from './types';

/** What somebody is good at, mostly because of what they do on weekdays. */
export type Knack = 'motors' | 'boxes' | 'under' | 'metal' | 'wires';
export const KNACK: Record<Knack, { name: string; comps: CompKey[] }> = {
  motors: { name: 'Engines', comps: ['engine', 'cooling'] },
  boxes: { name: 'Gearboxes and axles', comps: ['drivetrain', 'steering'] },
  under: { name: 'Suspension and brakes', comps: ['suspension', 'brakes'] },
  metal: { name: 'Welding and bodywork', comps: ['chassis', 'suspension'] },
  wires: { name: 'Electrics', comps: ['engine', 'brakes'] },
};
const JOB: Record<string, Knack> = {
  Welder: 'metal',
  Carpenter: 'metal',
  Electrician: 'wires',
  'IT support': 'wires',
  'Diesel mechanic': 'motors',
  Farmer: 'motors',
  Machinist: 'boxes',
  'Parts counter': 'under',
};
const of = (p: Pick<Person, 'id' | 'name'>, what: string) => hash(`${p.id}|${p.name}|${what}`) >>> 0;
export const knack = (p: Pick<Person, 'id' | 'name' | 'job'>): Knack => JOB[p.job] ?? (Object.keys(KNACK) as Knack[])[of(p, 'knack') % 5];
/** 0 to 100. How well they work with a clock running. */
export const calm = (p: Pick<Person, 'id' | 'name' | 'job'>) =>
  Math.min(98, 18 + (of(p, 'calm') % 72) + (['Paramedic', 'Nurse', 'Line cook'].includes(p.job) ? 25 : 0));
export const calmWord = (v: number) =>
  v < 35 ? 'Rushes under pressure' : v < 60 ? 'Steady enough' : v < 80 ? 'Calm' : 'Gets calmer as it gets worse';
/** How much quicker they are at their own kind of work. */
export const QUICK = 0.8;
/** Longest a job can run over its estimate. 60 is an ordinary person. */
export const overrun = (nerve: number) => 1.32 + (60 - nerve) * 0.0025;
/** "a WRX", "an Impreza", "an STI": names said as letters go by how the first letter sounds. */
export const an = (w: string) => `${/^[aeio]/i.test(w) || /^[FHLMNRSX][A-Z0-9]/.test(w) ? 'an' : 'a'} ${w}`;
