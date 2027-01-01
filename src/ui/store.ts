import { unfold } from '../sim/unfold';
import { earn, featById } from '../sim/feats';
import { useSyncExternalStore } from 'react';
import type { GameState } from '../sim/types';
import { Refusal } from '../sim/core';
import { saveGame } from './db';
import { noteAct, noteNo } from './Playtest';

export type Screen = 'dashboard' | 'calendar' | 'map' | 'garage' | 'team' | 'finances' | 'rally' | 'standings' | 'career';
interface Ui {
  game: GameState | null;
  screen: Screen;
  event: string | null;
  past: boolean;
  plan: string | null;
  tab: string | null;
  season: number | null;
  report: string | null;
  rival: string | null;
  toast: { text: string; bad: boolean; n: number } | null;
  saveError: string | null;
}
let ui: Ui = {
  game: null,
  screen: 'dashboard',
  event: null,
  past: false,
  plan: null,
  tab: null,
  season: null,
  report: null,
  rival: null,
  toast: null,
  saveError: null,
};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

/** The career on screen, if there is one. */
export const playing = () => ui.game;
export const useUi = () => useSyncExternalStore(sub, () => ui);
export const useGame = () => useUi().game!;
export const set = (p: Partial<Ui>) => {
  ui = { ...ui, ...p };
  emit();
};
export const go = (screen: Screen, p: Partial<Ui> = {}) => {
  set({ screen, tab: null, season: null, toast: ui.toast?.bad ? ui.toast : null, ...p });
  window.scrollTo(0, 0);
};

let n = 0,
  clear = 0,
  won = '';
/** Achievements share the one message line: they join whatever the button was going to say, or speak alone. */
function cheer(ids: string[]) {
  if (!ids.length) return;
  won =
    ids.length > 1
      ? `${ids.length} achievements: ${ids.map((k) => featById(k)!.name).join('; ')}`
      : `Achievement: ${featById(ids[0])!.name}`;
  window.setTimeout(() => {
    if (won) toast('');
  }, 0);
}
export function toast(text: string, bad = false) {
  if (won && !bad) {
    text = [text && `${text.replace(/\.$/, '')}.`, won].filter(Boolean).join(' ');
    won = '';
  }
  set({ toast: { text, bad, n: ++n } });
  clearTimeout(clear);
  clear = window.setTimeout(() => set({ toast: null }), bad ? 5200 : 3200);
}
/** Save after every action. One write runs at a time, and the newest state is always written last. */
let dirty = false,
  writing: Promise<void> | null = null;
async function write() {
  while (dirty && ui.game) {
    dirty = false;
    try {
      await saveGame(ui.game);
      if (ui.saveError) set({ saveError: null });
    } catch {
      set({ saveError: 'Autosave failed. Export your save from the menu so you do not lose it.' });
    }
  }
  writing = null;
}
function persist() {
  dirty = true;
  writing ??= write();
}
export async function flush() {
  persist();
  await writing;
}
/** Run one simulation action on a copy of the state. Refusals leave the game untouched. */
export function act<T>(f: (g: GameState) => T): T | undefined {
  const next = structuredClone(ui.game!);
  try {
    const out = f(next),
      had = ui.game!.feats;
    unfold(next);
    earn(next);
    set({ game: next });
    if (had) cheer(Object.keys(next.feats!).filter((k) => had[k] === undefined));
    persist();
    noteAct();
    return out;
  } catch (e) {
    if (e instanceof Refusal) {
      toast(e.message, true);
      noteNo(e.message);
      return undefined;
    }
    throw e;
  }
}
export function openGame(g: GameState) {
  if (!g.feats) earn(g);
  set({ game: g, screen: g.rally ? 'rally' : 'dashboard', event: null, past: false, plan: null, report: null, rival: null });
  persist();
}
export async function closeGame() {
  await flush();
  set({ game: null });
}
