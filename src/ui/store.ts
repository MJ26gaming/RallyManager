import { unfold } from '../sim/unfold';
import { earn, featById } from '../sim/feats';
import { useSyncExternalStore } from 'react';
import type { GameState } from '../sim/types';
import { Refusal } from '../sim/core';
import { Elsewhere, keepEarlier, loadGame, saveGame, TAB } from './db';
import { askQuietly } from './copies';
import { noteAct, noteNo } from './Playtest';

export type Screen = 'dashboard' | 'calendar' | 'map' | 'garage' | 'team' | 'finances' | 'rally' | 'standings' | 'career';
interface Ui {
  game: GameState | null;
  screen: Screen;
  event: string | null;
  past: boolean;
  /** On a phone, rallies as a list instead of a map. */
  list: boolean;
  plan: string | null;
  tab: string | null;
  season: number | null;
  /** Somebody came to this screen to see one rally or trip, so open it. */
  arrive: boolean;
  report: string | null;
  rival: string | null;
  toast: { text: string; bad: boolean; n: number } | null;
  saveError: string | null;
  /** Another tab has this career now. Nothing here is saved any more. */
  taken: boolean;
}
let ui: Ui = {
  game: null,
  screen: 'dashboard',
  event: null,
  past: false,
  list: false,
  plan: null,
  tab: null,
  season: null,
  arrive: false,
  report: null,
  rival: null,
  toast: null,
  saveError: null,
  taken: false,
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
  set({ screen, tab: null, season: null, arrive: !!(p.event || p.plan), toast: ui.toast?.bad ? ui.toast : null, ...p });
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
  claim = false,
  writing: Promise<void> | null = null;
/** Tells the other tabs at once, before anybody plays on in the wrong one. */
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('privateer');
tabs?.addEventListener('message', (e: MessageEvent<{ id: string; tab: string }>) => {
  if (e.data.tab !== TAB && e.data.id === ui.game?.id) set({ taken: true });
});
/** The career as it was opened, until it has been played a little and is known to work. */
let opened: GameState | null = null,
  acts = 0;
async function write() {
  while (dirty && ui.game) {
    dirty = false;
    const mine = claim,
      id = ui.game.id;
    claim = false;
    try {
      await saveGame(ui.game, mine);
      if (mine) tabs?.postMessage({ id, tab: TAB });
      if (ui.saveError) set({ saveError: null });
    } catch (e) {
      if (e instanceof Elsewhere) {
        set({ taken: true });
        break;
      }
      claim ||= mine;
      set({ saveError: 'Autosave failed. Export your save so you do not lose it.' });
    }
  }
  writing = null;
}
function persist() {
  if (ui.taken) return;
  dirty = true;
  writing ??= write();
}
export async function flush() {
  persist();
  await writing;
}
/** Run one simulation action on a copy of the state. Refusals leave the game untouched. */
export function act<T>(f: (g: GameState) => T): T | undefined {
  if (ui.taken) return undefined;
  const next = structuredClone(ui.game!);
  try {
    const out = f(next),
      had = ui.game!.feats;
    unfold(next);
    earn(next);
    set({ game: next });
    if (had) cheer(Object.keys(next.feats!).filter((k) => had[k] === undefined));
    persist();
    if (opened && ++acts === 3) {
      void keepEarlier(opened).catch(() => {});
      opened = null;
    }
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
  set({ game: g, screen: g.rally ? 'rally' : 'dashboard', event: null, past: false, plan: null, report: null, rival: null, taken: false });
  opened = g;
  acts = 0;
  claim = true;
  persist();
  askQuietly();
}
/** Take the career back from the other tab, as that tab left it. */
export async function playHere() {
  const g = await loadGame(ui.game!.id);
  if (g) openGame(g);
  else set({ game: null, taken: false });
}
export async function closeGame() {
  if (!ui.taken) await flush();
  set({ game: null, taken: false });
}
