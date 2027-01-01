import { useEffect, useState } from 'react';

/** Stores the game for when there is no connection. tools/sw.js does the work. Only in a built copy. */
export function goOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const start = () => void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
/** Whether a whole copy is stored on this device. */
export function useStored() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let on = true;
    void navigator.serviceWorker?.ready.then(() => on && setOk(true));
    return () => {
      on = false;
    };
  }, []);
  return ok;
}
/** Running from the home screen or as an app. */
export const installed = () => matchMedia('(display-mode: standalone)').matches;
