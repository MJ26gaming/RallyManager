import { car as getCar } from '../core';
import type { Aggro, Car, Entry, GameState, Rally, Surf } from '../types';

/* What every part of a rally needs: whose entry it is, which car, and how to say what happened. */

export const AGGRO: Record<Aggro, { name: string; pace: number; wear: number; risk: number; note: string }> = {
  preserve: { name: 'Preserve', pace: 5.5, wear: 0.6, risk: 0.2, note: 'Just get it home' },
  conservative: { name: 'Conservative', pace: 2.7, wear: 0.8, risk: 0.48, note: 'Brake early, finish' },
  normal: { name: 'Normal', pace: 0, wear: 1, risk: 1, note: 'Drive to the notes' },
  push: { name: 'Push', pace: -1.9, wear: 1.38, risk: 2, note: 'Commit over crests' },
  max: { name: 'Maximum attack', pace: -3.1, wear: 1.95, risk: 4.2, note: 'Win it or bin it' },
};
export const SURF_NAME: Record<Surf, string> = { dry: 'Dry', wet: 'Wet', snow: 'Snow', ice: 'Ice' };
export const rcar = (g: GameState): Car => getCar(g, entryOf(g).car)!;
export const entryOf = (g: GameState): Entry => g.entries.find((e) => e.id === g.rally!.entry)!;
export const say = (r: Rally, h: string, t: string, tone?: 'good' | 'bad') => {
  r.log.push({ h, t, tone });
};
export const clock = (s: number) => {
  const x = Math.round(Math.max(0, s) * 10) / 10,
    h = Math.floor(x / 3600),
    m = Math.floor((x % 3600) / 60),
    q = (x % 60).toFixed(1).padStart(4, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`;
};
