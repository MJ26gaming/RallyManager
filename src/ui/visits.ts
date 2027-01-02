/** Counts visits with Cloudflare Web Analytics: no cookies, and nothing about the career. */
const SITE = 'privateer.mj26gaming.workers.dev',
  TOKEN = 'f8fa0c48d6d142e79005e79bb177f664';
/* Loaded from here, and not from index.html, so the game never waits for it or misses it. Browsers driven by tests are not visitors. */
export function countVisit() {
  if (!import.meta.env.PROD || location.hostname !== SITE || navigator.webdriver || !navigator.onLine) return;
  const s = document.createElement('script');
  s.type = 'module';
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  // It finds itself by this. A token in the address is ignored when it loads as a module.
  s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  document.head.append(s);
}
