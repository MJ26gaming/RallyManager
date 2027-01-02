import raw from './geo/cities.json';

export interface City {
  id: string;
  name: string;
  state: string;
  country: 'US' | 'CA';
  lat: number;
  lon: number;
  pop: number;
  mi: number[];
  min: number[];
}
type Row = [string, string, 'US' | 'CA', number, number, number];
interface Packed {
  dests: string[];
  cities: Row[];
  /** Cities in the order they were packed, and the one each is measured against. */
  order: number[];
  from: number[];
  /** Differences in miles and in minutes, a destination at a time. */
  mi: number[][];
  min: number[][];
}
const data = raw as unknown as Packed;
/** Undoes tools/pack-geo.mjs. */
function unpack(d: Packed): City[] {
  const out: City[] = d.cities.map(([name, state, country, lat, lon, pop]) => ({
    id: `${name}|${state}`,
    name,
    state,
    country,
    lat,
    lon,
    pop,
    mi: [],
    min: [],
  }));
  d.order.forEach((i, t) => {
    const c = out[i],
      near = t ? out[d.from[t]] : null;
    for (let k = 0; k < d.dests.length; k++) {
      c.mi.push((near?.mi[k] ?? 0) + d.mi[k][t]);
      c.min.push((near?.min[k] ?? 0) + d.mi[k][t] + d.min[k][t]);
    }
  });
  return out;
}
export const CITIES: City[] = unpack(data);
const byId = new Map(CITIES.map((c) => [c.id, c]));
const destIndex = new Map(data.dests.map((d, i) => [d, i]));
// The Ranch Cup is held next door to the rally school.
for (const id of ['ranch1', 'ranch2', 'ranch3', 'ranch4']) destIndex.set(id, destIndex.get('rallyready')!);

export const cityOf = (id: string): City => byId.get(id) ?? byId.get('Kansas City|MO')!;

/** One-way road distance and car driving time, precomputed from OpenStreetMap routing. */
export function road(cityId: string, dest: string): { miles: number; hours: number } {
  const c = cityOf(cityId);
  const i = destIndex.get(dest)!;
  return { miles: Math.max(5, c.mi[i]), hours: Math.max(0.2, c.min[i] / 60) };
}
/** The same, to wherever the rally is being held this year. */
export const roadTo = (cityId: string, ev: { id: string; road?: string }) => road(cityId, ev.road ?? ev.id);
/** Great-circle miles, inflated for roads. Used only for market listings and people, never for towing estimates. */
export function crow(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h)) * 1.2;
}
