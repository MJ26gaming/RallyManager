/** Deterministic randomness. The whole generator state is one integer stored in the save. */
export interface HasRng {
  rng: number;
}
export function rand(g: HasRng): number {
  g.rng = (g.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(g.rng ^ (g.rng >>> 15), 1 | g.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (g: HasRng, a: number, b: number) => a + rand(g) * (b - a);
export const int = (g: HasRng, a: number, b: number) => Math.floor(range(g, a, b + 1));
export const pick = <T>(g: HasRng, xs: readonly T[]): T => xs[Math.floor(rand(g) * xs.length)];
export const chance = (g: HasRng, p: number) => rand(g) < p;
/** Roughly normal, mean 0, sd 1. */
export const norm = (g: HasRng) => (rand(g) + rand(g) + rand(g) + rand(g) - 2) * 1.732;
export const clamp = (x: number, a = 0, b = 100) => Math.min(b, Math.max(a, x));
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}
