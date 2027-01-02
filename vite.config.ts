/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Everything in `public`, apart from the page and the bundle, that the game needs when there is no connection. */
const EXTRA = ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.webmanifest'];
/** Writes sw.js with the list of files this build is made of. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const files = Object.keys(bundle).filter((f) => f !== 'index.html'),
        html = bundle['index.html'],
        worker = readFileSync('tools/sw.js', 'utf8');
      if (!html || html.type !== 'asset') throw new Error('offline: there is no index.html in the bundle');
      const hash = createHash('sha256').update(worker).update(html.source).update(files.sort().join());
      for (const f of EXTRA) hash.update(readFileSync(`public/${f}`));
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker
          .replace("'__BUILD__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
          .replace("'__FILES__'", JSON.stringify(['./', ...[...files, ...EXTRA].map((f) => `./${f}`)])),
      });
    },
  },
});

export default defineConfig({ base: './', plugins: [react(), offline()], test: { testTimeout: 30_000, css: true } });
