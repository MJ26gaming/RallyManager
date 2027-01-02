/**
 * Packs the road distances small. Neighboring cities are about as far from everywhere as each other, so each city is stored
 * as its difference from the nearest one already listed, and the differences are kept a destination at a time.
 * `unpack` in src/data/geo.ts turns it back. Nothing is rounded.
 */
export function pack({ dests, cities }) {
  const far = (a, b) => (cities[a][3] - cities[b][3]) ** 2 + ((cities[a][4] - cities[b][4]) * 0.72) ** 2;
  const order = [0], from = [0], near = cities.map((_, i) => [far(0, i), 0]), left = new Set(cities.map((_, i) => i).slice(1));
  while (left.size) {
    let next = -1;
    for (const i of left) if (next < 0 || near[i][0] < near[next][0]) next = i;
    left.delete(next);
    order.push(next);
    from.push(near[next][1]);
    for (const i of left) {
      const d = far(next, i);
      if (d < near[i][0]) near[i] = [d, next];
    }
  }
  const mi = dests.map(() => []), min = dests.map(() => []);
  order.forEach((i, t) => {
    for (let k = 0; k < dests.length; k++) {
      const a = cities[i][6][k] - (t ? cities[from[t]][6][k] : 0);
      mi[k].push(a);
      min[k].push(cities[i][7][k] - (t ? cities[from[t]][7][k] : 0) - a);
    }
  });
  return { dests, cities: cities.map((c) => c.slice(0, 6)), order, from, mi, min };
}
