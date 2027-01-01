/** Lambert conformal conic projection for North America, scaled to the map's SVG units. */
const RAD = Math.PI / 180;
const P1 = 33 * RAD,
  P2 = 50 * RAD,
  P0 = 42 * RAD,
  L0 = -96 * RAD;
const t = (p: number) => Math.tan(Math.PI / 4 + p / 2);
const n = Math.log(Math.cos(P1) / Math.cos(P2)) / Math.log(t(P2) / t(P1));
const F = (Math.cos(P1) * Math.pow(t(P1), n)) / n;
const rho0 = F / Math.pow(t(P0), n);
const SCALE = 1000;

export const MAP_VIEW = { x: 0, y: 0, w: 1000, h: 640 };

export function project(lat: number, lon: number): [number, number] {
  const rho = F / Math.pow(t(lat * RAD), n);
  const th = n * (lon * RAD - L0);
  return [480 + SCALE * 1.1 * rho * Math.sin(th), 282 - SCALE * 1.1 * (rho0 - rho * Math.cos(th))];
}
