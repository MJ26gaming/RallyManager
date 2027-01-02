/**
 * Rebuilds the bundled geography: selectable cities, road distances and the map outline.
 * Usage: npm run geo -- <path to Natural Earth ne_50m_admin_1_states_provinces_lakes.geojson>
 * Distances come from the public OSRM server. Only public place coordinates are sent.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { EVENTS, SCHOOLS } from '../src/data/events.ts';
import { LATER } from '../src/data/later.ts';
import { HOMES } from '../src/data/moves.ts';
import { pack } from './pack-geo.mjs';
import { project } from '../src/data/projection.ts';

const cities = createRequire(import.meta.url)('all-the-cities');
const outDir = new URL('../src/data/geo/', import.meta.url);
fs.mkdirSync(outDir, { recursive: true });

const PROV = { '01': 'AB', '02': 'BC', '03': 'MB', '04': 'NB', '05': 'NL', '07': 'NS', '08': 'ON', '09': 'PE', 10: 'QC', 11: 'SK', 12: 'YT', 13: 'NT', 14: 'NU' };
const pool = cities
  .filter((c) => (c.country === 'US' && !['AK', 'HI'].includes(c.adminCode)) || (c.country === 'CA' && !['12', '13', '14'].includes(c.adminCode)))
  .filter((c) => c.population > 5000 && /^PPL(A\d?|C)?$/.test(c.featureCode))
  .sort((a, b) => b.population - a.population);
const kept = [];
for (const c of pool) {
  const [lon, lat] = c.loc.coordinates;
  const near = kept.some((k) => Math.hypot((k.lat - lat) * 69, (k.lon - lon) * 69 * Math.cos((lat * Math.PI) / 180)) < (c.population > 90000 ? 9 : c.population > 30000 ? 24 : 45));
  if (!near) kept.push({ n: c.name, s: c.country === 'CA' ? PROV[c.adminCode] : c.adminCode, c: c.country, lat, lon, p: c.population });
}
console.log('cities', kept.length);

// Rallies that may appear later, and towns a rally may move to, are stored under their `road` key.
const extra = new Map([...LATER, ...Object.values(HOMES).flat()].filter((p) => p.road && p.lat && !EVENTS.some((e) => e.id === p.road)).map((p) => [p.road, { id: p.road, lat: p.lat, lon: p.lon }]));
const dests = [...EVENTS, ...SCHOOLS, ...extra.values()];
const destStr = dests.map((d) => `${d.lon},${d.lat}`).join(';');
const size = 100 - dests.length;
const batches = [];
for (let i = 0; i < kept.length; i += size) batches.push(kept.slice(i, i + size));
async function run(batch) {
  const n = batch.length;
  const url = `https://router.project-osrm.org/table/v1/driving/${batch.map((c) => `${c.lon.toFixed(4)},${c.lat.toFixed(4)}`).join(';')};${destStr}?sources=${batch.map((_, i) => i).join(';')}&destinations=${dests.map((_, i) => n + i).join(';')}&annotations=distance,duration`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) {
      const j = await r.json();
      batch.forEach((c, i) => {
        c.mi = j.distances[i].map((m) => (m == null ? -1 : Math.round(m / 1609.34)));
        c.min = j.durations[i].map((s) => (s == null ? -1 : Math.round(s / 60)));
      });
      return;
    }
    await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
  }
  throw new Error('routing failed');
}
for (let i = 0; i < batches.length; i += 2) await Promise.all(batches.slice(i, i + 2).map(run));
const good = kept.filter((c) => !c.mi.includes(-1));
console.log('routed', good.length);
good.sort((a, b) => a.n.localeCompare(b.n));
fs.writeFileSync(new URL('cities.json', outDir), JSON.stringify(pack({
  dests: dests.map((d) => d.id),
  cities: good.map((c) => [c.n, c.s, c.c, +c.lat.toFixed(3), +c.lon.toFixed(3), c.p, c.mi, c.min]),
})));

const src = process.argv[2];
if (src) {
  const geo = JSON.parse(fs.readFileSync(src, 'utf8'));
  const shapes = [];
  for (const f of geo.features) {
    const a3 = f.properties.adm0_a3;
    if (!['USA', 'CAN'].includes(a3)) continue;
    const code = f.properties.iso_3166_2.slice(3);
    if (['AK', 'HI', 'NU', 'NT', 'YT'].includes(code)) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let d = '';
    let best = null;
    for (const poly of polys) for (const ring of poly) {
      const pts = ring.map(([lon, lat]) => project(lat, lon));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      if (area < 6) continue;
      if (!best || area > best[0]) best = [area, (Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
      let last = null, seg = '';
      for (const [x, y] of pts) {
        if (last && Math.hypot(x - last[0], y - last[1]) < 0.7) continue;
        seg += `${seg ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
        last = [x, y];
      }
      d += seg + 'Z';
    }
    if (d) shapes.push({ code, c: a3 === 'USA' ? 'US' : 'CA', x: +best[1].toFixed(1), y: +best[2].toFixed(1), d });
  }
  fs.writeFileSync(new URL('outline.json', outDir), JSON.stringify(shapes));
  console.log('shapes', shapes.length);
}
