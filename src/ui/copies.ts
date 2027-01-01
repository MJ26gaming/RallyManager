import type { GameState } from '../sim/types';

/** Saves live in the browser, and a browser can lose them. This is the part that nags, quietly. */
const KEY = 'privateer-copies';
/** `n` is how many rallies there were when the player last exported the career or said not now. `day` is the last export. */
type Copies = Record<string, { n: number; day?: number }>;
const read = (): Copies => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Copies) ?? {};
  } catch {
    return {};
  }
};
/** Rallies between reminders. */
export const EVERY = 5;
export const copyOf = (g: GameState) => read()[g.id];
export const copyDue = (g: GameState) => !g.rally && g.reports.length - (copyOf(g)?.n ?? 0) >= EVERY;
export function noteCopy(g: GameState, exported: boolean) {
  const all = read();
  all[g.id] = { n: g.reports.length, day: exported ? g.day : all[g.id]?.day };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private window */
  }
}

/** Whether the browser has promised not to clear this site by itself. Null when it cannot say. */
export const promised = async (): Promise<boolean | null> => {
  try {
    return (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    return null;
  }
};
export const askPromise = async (): Promise<boolean> => {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
};
/** Firefox answers with a question of its own, so there it waits for the button under Save and menu. */
export const askQuietly = () => {
  if (!/firefox/i.test(navigator.userAgent)) void askPromise();
};
