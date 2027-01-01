/* Privateer, without a connection. The build fills in the two lines below. See vite.config.ts. */
const BUILD = '__BUILD__';
const FILES = '__FILES__';
const NAME = `privateer-${BUILD}`;
/** How long a slow connection gets before the stored page is used. */
const PATIENCE = 4000;

/* Every version is stored whole, or not at all, so a page never meets the wrong script. */
self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(NAME);
      try {
        await c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
        // Right after an update the server can still hand out the last page for a moment.
        const page = await (await c.match('./')).text();
        if (!page.includes(FILES.find((f) => /index-.*\.js$/.test(f)))) throw new Error('The page is from another version');
      } catch (err) {
        await caches.delete(NAME);
        throw err;
      }
      await self.skipWaiting();
    })(),
  );
});
/* The version before is kept for tabs that are still running it. */
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((k) => k.startsWith('privateer-') && k !== NAME);
      await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});
const stored = async (req) =>
  (await (await caches.open(NAME)).match(req, { ignoreSearch: true })) ?? caches.match(req, { ignoreSearch: true });
/* The page itself always comes from the network when there is one. */
async function page(req) {
  const net = fetch(req).then((r) => {
    if (r.status >= 500) throw new Error(String(r.status));
    return r;
  });
  net.catch(() => {});
  const late = new Promise((_, no) => setTimeout(() => no(new Error('slow')), PATIENCE));
  try {
    return await Promise.race([net, late]);
  } catch {
    return (await stored('./')) ?? net;
  }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // Only the game. Any other address is the server's business.
    if (u.pathname === new URL('./', location.href).pathname) e.respondWith(page(e.request));
    return;
  }
  e.respondWith(stored(e.request).then((r) => r ?? fetch(e.request)));
});
