import type { CompKey } from '../data/cars';

/** Where each system sits on the car drawing. */
export const SPOT: Record<CompKey, [number, number]> = {
  cooling: [74, 134],
  engine: [150, 112],
  steering: [142, 166],
  chassis: [300, 128],
  drivetrain: [236, 172],
  suspension: [452, 116],
  brakes: [452, 166],
};
/** The part somebody meant to press, if they came close to one. */
export function nearest(x: number, y: number, reach = 60): CompKey | null {
  const [k, d] = (Object.keys(SPOT) as CompKey[])
    .map((c) => [c, Math.hypot(SPOT[c][0] - x, SPOT[c][1] - y)] as const)
    .sort((a, b) => a[1] - b[1])[0];
  return d <= reach ? k : null;
}
