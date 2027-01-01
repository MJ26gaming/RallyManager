import type { GameState } from '../sim/types';
import { noteCopy } from './copies';
import { migrate, SAVE_VERSION } from '../sim/migrate';

/** IndexedDB storage. One record per career, keyed by the career id. */
export interface SaveInfo {
  id: string;
  name: string;
  driver: string;
  home: string;
  day: number;
  cash: number;
  events: number;
  savedAt: number;
}
interface Row extends SaveInfo {
  state: GameState;
  /** The tab that is playing it. */
  by?: string;
}
/** This tab. A career belongs to the last one that opened it. */
export const TAB = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
/** Another tab has opened this career since, so this one must not write over it. */
export class Elsewhere extends Error {}

/** `privateer-earlier` is a separate database, so a tab still running an older version can keep using the first one. */
const open = (name = 'privateer') =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>, name?: string): Promise<T> {
  const db = await open(name);
  return new Promise<T>((ok, no) => {
    const tx = db.transaction('saves', mode),
      req = f(tx.objectStore('saves'));
    tx.oncomplete = () => {
      ok(req.result);
      db.close();
    };
    tx.onerror = tx.onabort = () => {
      no(tx.error);
      db.close();
    };
  });
}
const rowOf = (g: GameState): Row => ({
  id: g.id,
  name: g.name,
  driver: g.driver,
  home: g.home,
  day: g.day,
  cash: g.cash,
  events: g.reports.length,
  savedAt: Date.now(),
  by: TAB,
  state: g,
});
/** The check and the write are one transaction, so two tabs cannot slip past each other. `claim` takes the career over. */
export async function saveGame(g: GameState, claim: boolean): Promise<void> {
  const db = await open();
  return new Promise((ok, no) => {
    let taken = false;
    const tx = db.transaction('saves', 'readwrite'),
      s = tx.objectStore('saves'),
      had = s.get(g.id);
    had.onsuccess = () => {
      const by = (had.result as Row | undefined)?.by;
      if (!claim && by && by !== TAB) {
        taken = true;
        tx.abort();
      } else s.put(rowOf(g));
    };
    tx.oncomplete = () => {
      ok();
      db.close();
    };
    tx.onerror = tx.onabort = () => {
      no(taken ? new Elsewhere() : tx.error);
      db.close();
    };
  });
}
const HOUR = 3600e3;
/** How a career was when it was last opened and played without trouble. Only for when the real one will not open. */
export async function keepEarlier(g: GameState) {
  const old = await earlier(g.id);
  if (!old || Date.now() - old.savedAt > HOUR) await run('readwrite', (s) => s.put(rowOf(g)), 'privateer-earlier');
}
export const earlier = async (id: string): Promise<SaveInfo | undefined> =>
  (await run('readonly', (s) => s.get(id), 'privateer-earlier')) as Row | undefined;
/** It comes back as a career of its own, so whatever is wrong with the other one is still there to look at. */
export async function bringBack(id: string): Promise<GameState | null> {
  const row = (await run('readonly', (s) => s.get(id), 'privateer-earlier')) as Row | undefined,
    g = row && migrate(row.state);
  if (g) g.id = ownSlot(g.id);
  return g ?? null;
}
const ownSlot = (id: string) => `${id.replace(/~.*$/, '')}~${Date.now().toString(36)}`;
/** Older saves are upgraded as they are opened. */
export async function loadGame(id: string): Promise<GameState | null> {
  const row = (await run('readonly', (s) => s.get(id))) as Row | undefined;
  return row ? migrate(row.state) : null;
}
export async function deleteGame(id: string) {
  await run('readwrite', (s) => s.delete(id));
  await run('readwrite', (s) => s.delete(id), 'privateer-earlier');
}
export const listGames = async (): Promise<SaveInfo[]> =>
  ((await run('readonly', (s) => s.getAll())) as Row[]).map(({ state: _, by: __, ...i }) => i).sort((a, b) => b.savedAt - a.savedAt);

export function exportGame(g: GameState) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: 'application/json' }));
  a.download = `privateer-${g.name.replace(/[^\w]+/g, '-').toLowerCase()}-day${g.day}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  noteCopy(g, true);
}
export async function importGame(f: File): Promise<GameState> {
  let g: GameState;
  try {
    g = JSON.parse(await f.text());
  } catch {
    throw new Error('That file is not a Privateer save.');
  }
  if (
    !g ||
    typeof g !== 'object' ||
    !Array.isArray(g.ledger) ||
    !Array.isArray(g.rivals) ||
    typeof g.day !== 'number' ||
    typeof g.id !== 'string'
  )
    throw new Error('That file is not a Privateer save.');
  if (!migrate(g)) throw new Error(`That save is from version ${g.version}. This game reads up to version ${SAVE_VERSION}.`);
  // Never overwrite a career already in this browser: the import becomes its own slot.
  if (await loadGame(g.id)) g.id = ownSlot(g.id);
  return g;
}
