/** Plays many automated careers and prints averages. Usage: node tools/balance.mjs [runs] [years] */
import { createServer } from 'vite';
const runs = +(process.argv[2] ?? 30), years = +(process.argv[3] ?? 1);
const s = await createServer({ server: { middlewareMode: true }, logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { career } = await s.ssrLoadModule('/tests/bot.ts');
const { careerStats } = await s.ssrLoadModule('/src/sim/forecast.ts');
const cases = [
  ['KC jetta', {}, {}], ['KC civic', {}, { car: 'civic' }], ['KC impreza', {}, { car: 'impreza' }], ['KC wrx', { savings: 28000 }, { car: 'wrx' }], ['KC jetta max', {}, { aggro: 'max' }], ['KC jetta conserv', {}, { aggro: 'conservative' }], ['KC jetta neglect', {}, { maintain: 0 }],
  ['Corvallis jetta', { home: 'Corvallis|OR' }, {}], ['Burlington jetta', { home: 'Burlington|VT' }, {}], ['Calgary focus', { home: 'Calgary|AB' }, { car: 'focus' }], ['KC tech jetta', { job: 'tech', salary: 55000, takeHome: 3650, living: 2700, pto: 10, flex: 'Low', wrench: 'experienced' }, {}],
  ['build crownvic', {}, { build: 'crownvic' }], ['build metro', {}, { build: 'metro' }], ['build neon', {}, { build: 'neon' }], ['build outback', {}, { build: 'outback' }], ['build volvo kit', {}, { build: 'volvo', kit: true }], ['build v940 V8', {}, { build: 'v940', swap: true }],
];
const only = process.argv[4];
const rows = [];
for (const [name, a, b] of cases) {
  if (only && !name.includes(only)) continue;
  const t = { starts: 0, fin: 0, crash: 0, broke: 0, other: 0, total: 0, cash: 0, pto: 0, cost: 0, podium: 0, pct: 0, neg: 0, spend: 0, repairs: 0, rep: 0, grav: 0, over: 0 }; const ids = {};
  for (let i = 0; i < runs; i++) {
    const g = career({ seed: `s${i}`, ...a }, b, years), c = careerStats(g);
    t.starts += c.entered; t.fin += c.finished; t.podium += c.podiums; t.cash += g.cash; t.neg += g.cash < 0; t.rep += g.rep; t.grav += g.skills.gravel; t.repairs += c.repairs; t.spend += c.lifetime; t.over += !!g.over;
    for (const r of g.reports) { ids[r.event] = (ids[r.event] ?? 0) + 1; t.cost += r.total; t.pto += r.pto; if (r.result === 'crashed') t.crash++; else if (r.result === 'broke') t.broke++; else if (r.result !== 'finished') t.other++; if (r.result === 'finished') t.pct += r.pos / r.of; }
    t.total += g.reports.filter((r) => r.why.startsWith('Car written')).length;
  }
  const n = runs, y = runs * years;
  rows.push({ name, 'starts/yr': +(t.starts / y).toFixed(1), 'fin%': Math.round(100 * t.fin / t.starts), 'crash%': Math.round(100 * t.crash / t.starts), 'mech%': Math.round(100 * t.broke / t.starts), oth: t.other, totals: t.total, 'cost/ev': Math.round(t.cost / t.starts), 'pto/ev': +(t.pto / t.starts).toFixed(1), 'pos%': Math.round(100 * t.pct / t.fin), pod: t.podium, endCash: Math.round(t.cash / n), neg: t.neg, 'rep$/yr': Math.round(t.repairs / y), rep: Math.round(t.rep / n), grav: Math.round(t.grav / n), fav: Object.entries(ids).sort((p, q) => q[1] - p[1]).slice(0, 5).map((x) => x[0]).join(' ') });
}
console.table(rows);
await s.close();
