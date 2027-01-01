import type { GameState } from '../sim/types';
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
}

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('privateer', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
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
export const saveGame = (g: GameState) =>
  run('readwrite', (s) =>
    s.put({
      id: g.id,
      name: g.name,
      driver: g.driver,
      home: g.home,
      day: g.day,
      cash: g.cash,
      events: g.reports.length,
      savedAt: Date.now(),
      state: g,
    } satisfies Row),
  );
/** Older saves are upgraded as they are opened. */
export async function loadGame(id: string): Promise<GameState | null> {
  const row = (await run('readonly', (s) => s.get(id))) as Row | undefined;
  return row ? migrate(row.state) : null;
}
export const deleteGame = (id: string) => run('readwrite', (s) => s.delete(id));
export const listGames = async (): Promise<SaveInfo[]> =>
  ((await run('readonly', (s) => s.getAll())) as Row[]).map(({ state: _, ...i }) => i).sort((a, b) => b.savedAt - a.savedAt);

export function exportGame(g: GameState) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(g)], { type: 'application/json' }));
  a.download = `privateer-${g.name.replace(/[^\w]+/g, '-').toLowerCase()}-day${g.day}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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
  if (await loadGame(g.id)) g.id = `${g.id.replace(/~.*$/, '')}~${Date.now().toString(36)}`;
  return g;
}
