import { useSyncExternalStore } from 'react';
import type { GameState } from '../sim/types';
import { Refusal } from '../sim/core';
import { saveGame } from './db';

export type Screen = 'dashboard' | 'calendar' | 'map' | 'garage' | 'team' | 'finances' | 'rally' | 'standings' | 'career';
interface Ui { game: GameState | null; screen: Screen; event: string | null; past: boolean; plan: string | null; report: string | null; rival: string | null; toast: { text: string; bad: boolean; n: number } | null; saveError: string | null }
let ui: Ui = { game: null, screen: 'dashboard', event: null, past: false, plan: null, report: null, rival: null, toast: null, saveError: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const useUi = () => useSyncExternalStore(sub, () => ui);
export const useGame = () => useUi().game!;
export const set = (p: Partial<Ui>) => { ui = { ...ui, ...p }; emit(); };
export const go = (screen: Screen, p: Partial<Ui> = {}) => { set({ screen, toast: ui.toast?.bad ? ui.toast : null, ...p }); window.scrollTo(0, 0); };

let n = 0, clear = 0;
export function toast(text: string, bad = false) {
  set({ toast: { text, bad, n: ++n } });
  clearTimeout(clear);
  clear = window.setTimeout(() => set({ toast: null }), bad ? 5200 : 3200);
}
/** Save after every action. One write runs at a time, and the newest state is always written last. */
let dirty = false, writing: Promise<void> | null = null;
async function write() {
  while (dirty && ui.game) {
    dirty = false;
    try { await saveGame(ui.game); if (ui.saveError) set({ saveError: null }); } catch { set({ saveError: 'Autosave failed. Export your save from the menu so you do not lose it.' }); }
  }
  writing = null;
}
function persist() { dirty = true; writing ??= write(); }
export async function flush() { persist(); await writing; }
/** Run one simulation action on a copy of the state. Refusals leave the game untouched. */
export function act<T>(f: (g: GameState) => T): T | undefined {
  const next = structuredClone(ui.game!);
  try {
    const out = f(next);
    set({ game: next });
    persist();
    return out;
  } catch (e) {
    if (e instanceof Refusal) { toast(e.message, true); return undefined; }
    throw e;
  }
}
export function openGame(g: GameState) { set({ game: g, screen: g.rally ? 'rally' : 'dashboard', event: null, past: false, plan: null, report: null, rival: null }); persist(); }
export async function closeGame() { await flush(); set({ game: null }); }
