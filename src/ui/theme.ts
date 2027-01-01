import { useSyncExternalStore } from 'react';

/** The page script in index.html reads the same key, so the first paint is already right. */
const KEY = 'privateer-theme';
export type Theme = 'auto' | 'light' | 'dark';
const device = matchMedia('(prefers-color-scheme: dark)'),
  listeners = new Set<() => void>();
const read = (): Theme => {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
};
let now = read();
const paint = () => {
  const dark = now === 'dark' || (now === 'auto' && device.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0a0e0c' : '#1c2b24');
};
paint();
device.addEventListener('change', paint);
// Another tab changed it.
addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return;
  now = read();
  paint();
  listeners.forEach((f) => f());
});
export function setTheme(t: Theme) {
  now = t;
  try {
    if (t === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* private window: it lasts until the page closes */
  }
  paint();
  listeners.forEach((f) => f());
}
export const useTheme = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => now,
  );
