import type { ClassKey } from './cars';
/** What an inspector can find. Costs, hours and odds are estimates. */
export type FaultId =
  | 'belts'
  | 'seat'
  | 'ext'
  | 'firewall'
  | 'cage'
  | 'fuel'
  | 'kill'
  | 'flaps'
  | 'lights'
  | 'cams'
  | 'diff'
  | 'ballast'
  | 'restrictor'
  | 'brace'
  | 'kit';
export interface Fault {
  id: FaultId;
  name: string;
  detail: string;
  kind: 'safety' | 'class';
  /** To put it right at home. `site` is false when it cannot be done in a service park. */
  cost: number;
  hours: number;
  site: boolean;
  /** Share of used cars that have it, and how easily an inspector spots it. */
  odds: number;
  seen: number;
  /** Nobody starts with this, however friendly the event. */
  must?: boolean;
  /** Illegal parts only: percent quicker, price to fit, and the classes where it breaks a rule. */
  gain?: number;
  fit?: number;
  cls?: ClassKey[];
  /** First day the rule applies. */
  from?: number;
  /** Needs a welder, or a shop that has one. */
  weld?: boolean;
}
export const FAULTS: Fault[] = [
  {
    id: 'belts',
    name: 'Harnesses out of date',
    detail: 'The tags expired. The belts look fine, which is not the point.',
    kind: 'safety',
    cost: 340,
    hours: 1,
    site: true,
    odds: 0.24,
    seen: 1,
    must: true,
  },
  {
    id: 'ext',
    name: 'Extinguisher needs recertifying',
    detail: 'The gauge is green. The sticker is from two owners ago.',
    kind: 'safety',
    cost: 130,
    hours: 1,
    site: true,
    odds: 0.22,
    seen: 0.95,
    must: true,
  },
  {
    id: 'seat',
    name: 'Seat shell is cracked',
    detail: 'A hairline by the belt slot. It was hidden by the cushion, and possibly by the last owner.',
    kind: 'safety',
    cost: 780,
    hours: 3,
    site: true,
    odds: 0.14,
    seen: 0.7,
  },
  {
    id: 'cage',
    name: 'Cage needs a gusset and a reweld',
    detail: 'One bar has a bead on three sides. There are four sides.',
    kind: 'safety',
    cost: 520,
    hours: 12,
    site: false,
    odds: 0.09,
    seen: 0.6,
    weld: true,
  },
  {
    id: 'firewall',
    name: 'Holes in the firewall',
    detail: 'Light comes through. So would everything else.',
    kind: 'safety',
    cost: 40,
    hours: 3,
    site: true,
    odds: 0.22,
    seen: 0.7,
  },
  {
    id: 'fuel',
    name: 'Fuel line unprotected in the cabin',
    detail: 'It runs next to your co-driver, who has opinions.',
    kind: 'safety',
    cost: 140,
    hours: 4,
    site: true,
    odds: 0.13,
    seen: 0.65,
  },
  {
    id: 'kill',
    name: 'Kill switch does not kill it',
    detail: 'The engine keeps running on the alternator. Common, and a real problem.',
    kind: 'safety',
    cost: 70,
    hours: 3,
    site: true,
    odds: 0.16,
    seen: 0.8,
    must: true,
  },
  {
    id: 'flaps',
    name: 'Missing mud flaps',
    detail: 'The last owner left them on a stage somewhere.',
    kind: 'safety',
    cost: 60,
    hours: 1,
    site: true,
    odds: 0.25,
    seen: 0.75,
  },
  {
    id: 'lights',
    name: 'A brake light that comes and goes',
    detail: 'You still transit on public roads.',
    kind: 'safety',
    cost: 30,
    hours: 2,
    site: true,
    odds: 0.25,
    seen: 0.7,
  },
  {
    id: 'brace',
    name: 'No windshield braces in the cage',
    detail: 'Legal until the end of 2027. From January 1, 2028, a cage without them cannot start.',
    kind: 'safety',
    cost: 180,
    hours: 9,
    site: false,
    odds: 0.16,
    seen: 0.95,
    must: true,
    from: 365,
    weld: true,
  },
  {
    id: 'kit',
    name: 'Triangles and spill kit missing',
    detail: 'Three triangles and a bag of absorbent pads. The last owner used both, which is its own story.',
    kind: 'safety',
    cost: 65,
    hours: 1,
    site: true,
    odds: 0.2,
    seen: 0.85,
    must: true,
  },
  {
    id: 'cams',
    name: 'Ported cylinder head',
    detail: 'Cams are free in this class. Porting the head is not, and somebody has been in there with a grinder.',
    kind: 'class',
    cost: 260,
    hours: 7,
    site: false,
    odds: 0.06,
    seen: 0.25,
    gain: 0.9,
    fit: 720,
    cls: ['L2WD', 'L4WD'],
  },
  {
    id: 'diff',
    name: 'Control arms that widen the track',
    detail: 'The front wheels are further apart than the factory ever put them.',
    kind: 'class',
    cost: 180,
    hours: 8,
    site: false,
    odds: 0.06,
    seen: 0.3,
    gain: 1.1,
    fit: 950,
    cls: ['L2WD', 'L4WD'],
  },
  {
    id: 'restrictor',
    name: 'Oversized turbo restrictor',
    detail: 'Two millimetres is a lot of air.',
    kind: 'class',
    cost: 90,
    hours: 2,
    site: true,
    odds: 0.08,
    seen: 0.45,
    gain: 1.4,
    fit: 120,
    cls: ['L4WD', 'O4WD'],
  },
  {
    id: 'ballast',
    name: 'Under the minimum weight',
    detail: 'The ballast is at home, holding a door open.',
    kind: 'class',
    cost: 50,
    hours: 1,
    site: true,
    odds: 0.05,
    seen: 0.35,
    gain: 0.5,
    fit: 0,
  },
];
export const FAULT = Object.fromEntries(FAULTS.map((f) => [f.id, f])) as Record<FaultId, Fault>;
