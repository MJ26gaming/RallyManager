/** Vehicle archetypes. All prices and rates are balancing estimates, in US dollars. */
export type CompKey = 'engine' | 'drivetrain' | 'suspension' | 'brakes' | 'cooling' | 'steering' | 'chassis';
export const COMPS: CompKey[] = ['engine', 'drivetrain', 'suspension', 'brakes', 'cooling', 'steering', 'chassis'];

export interface CompInfo {
  name: string;
  /** Hours for a full replacement at home. */
  hours: number;
  /** Condition points lost per 100 stage miles, on a middling surface at normal pace. */
  wear: number;
  /** Failure hazard scale per 100 stage miles. */
  hazard: number;
  spare: string;
  low: string;
  worn: string;
}

export const COMP: Record<CompKey, CompInfo> = {
  engine: { name: 'Engine', hours: 22, wear: 7, hazard: 0.014, spare: 'Coil, belts, hoses, sensors', low: 'Knocks when hot and uses oil between fuel stops', worn: 'Compression is down on one cylinder' },
  drivetrain: { name: 'Transmission & diffs', hours: 14, wear: 9, hazard: 0.026, spare: 'Used gearbox and clutch', low: 'Glitter in the gear oil, pops out of third', worn: 'Second gear needs patience' },
  suspension: { name: 'Suspension', hours: 9, wear: 15, hazard: 0.022, spare: 'Strut and control arm', low: 'A damper is weeping and the rear skips over bumps', worn: 'Bushings are getting vague' },
  brakes: { name: 'Brakes', hours: 4, wear: 20, hazard: 0.011, spare: 'Pads, rotors, a caliper', low: 'Pedal goes long by the second corner', worn: 'Vibration under braking' },
  cooling: { name: 'Cooling', hours: 5, wear: 8, hazard: 0.02, spare: 'Radiator and coolant', low: 'Temperature climbs on any long hill', worn: 'Loses a little coolant, nobody knows where' },
  steering: { name: 'Steering & axles', hours: 6, wear: 13, hazard: 0.03, spare: 'Axles, tie rods, hub', low: 'CV clicks on full lock and the wheel has play', worn: 'Torn boot, slightly notchy bearing' },
  chassis: { name: 'Chassis', hours: 26, wear: 3.5, hazard: 0.004, spare: 'Ratchet straps, tape, sheet steel', low: 'Visible cracking near a strut tower', worn: 'Seam sealer is splitting at one mount' },
};

export type ClassKey = 'L2WD' | 'O2WD' | 'NA4WD' | 'L4WD' | 'O4WD';
export const CLASS_NAME: Record<ClassKey, string> = {
  L2WD: 'Limited 2WD', O2WD: 'Open 2WD', NA4WD: 'Naturally Aspirated 4WD', L4WD: 'Limited 4WD', O4WD: 'Open 4WD',
};

export interface CarModel {
  id: string;
  name: string;
  short: string;
  years: [number, number];
  cls: ClassKey;
  drive: 'FWD' | 'RWD' | 'AWD';
  engine: string;
  price: number;
  /** Percent slower than a front-running open car with the same driver. */
  pace: { gravel: number; tarmac: number; snow: number; sand: number };
  /** Wear and failure multiplier. Lower is tougher. */
  frail: number;
  weak: Partial<Record<CompKey, number>>;
  parts: Record<CompKey, number>;
  shell: number;
  stageMpg: number;
  tireWear: number;
  partsDays: [number, number];
  /** Only listed for sale now and then. */
  rare?: boolean;
  blurb: string;
}

export const CARS: CarModel[] = [
  {
    id: 'jetta', name: 'Volkswagen Jetta Mk2 8V', short: 'Jetta 8V', years: [1987, 1992], cls: 'L2WD', drive: 'FWD', engine: '2.0L ABA 8V', price: 7500,
    pace: { gravel: 16.3, tarmac: 17, snow: 14, sand: 17.5 }, frail: 0.86, weak: { cooling: 1.1 },
    parts: { engine: 1100, drivetrain: 650, suspension: 900, brakes: 260, cooling: 220, steering: 320, chassis: 1300 }, shell: 2600, stageMpg: 8.5, tireWear: 0.8, partsDays: [2, 6],
    blurb: 'Slow, tough and cheap. Every junkyard part fits and everyone at service knows how to fix one.',
  },
  {
    id: 'focus', name: 'Ford Focus ZX3', short: 'Focus ZX3', years: [2000, 2004], cls: 'L2WD', drive: 'FWD', engine: '2.0L Zetec', price: 9000,
    pace: { gravel: 15, tarmac: 14.5, snow: 13.6, sand: 16.5 }, frail: 0.93, weak: { steering: 1.15 },
    parts: { engine: 1300, drivetrain: 850, suspension: 1150, brakes: 340, cooling: 260, steering: 400, chassis: 1500 }, shell: 2900, stageMpg: 8, tireWear: 0.88, partsDays: [1, 5],
    blurb: 'Excellent chassis, honest engine, parts at any counter in the country.',
  },
  {
    id: 'civic', name: 'Honda Civic', short: 'Civic', years: [1996, 2000], cls: 'L2WD', drive: 'FWD', engine: '1.8L B-series', price: 12000,
    pace: { gravel: 13.6, tarmac: 12.5, snow: 13, sand: 15.5 }, frail: 0.9, weak: { suspension: 1.2, engine: 0.8 },
    parts: { engine: 1900, drivetrain: 1250, suspension: 1300, brakes: 360, cooling: 260, steering: 420, chassis: 1700 }, shell: 3400, stageMpg: 7.8, tireWear: 0.95, partsDays: [2, 6],
    blurb: 'The class weapon. Revs forever, but short-travel suspension hates rough roads.',
  },
  {
    id: 'impreza', name: 'Subaru Impreza 2.5 RS (NA)', short: 'Impreza NA', years: [1998, 2001], cls: 'NA4WD', drive: 'AWD', engine: '2.5L EJ25', price: 14000,
    pace: { gravel: 10.8, tarmac: 13, snow: 7, sand: 11 }, frail: 1.08, weak: { engine: 1.15, steering: 1.1 },
    parts: { engine: 2500, drivetrain: 1700, suspension: 1900, brakes: 480, cooling: 380, steering: 620, chassis: 2100 }, shell: 3900, stageMpg: 6.8, tireWear: 1.08, partsDays: [2, 7],
    blurb: 'Traction everywhere, without turbo bills. Head gaskets are a when, not an if.',
  },
  {
    id: 'e36', name: 'BMW E36 325i', short: 'E36', years: [1992, 1998], cls: 'O2WD', drive: 'RWD', engine: '2.5L inline six', price: 17000,
    pace: { gravel: 12.2, tarmac: 8.5, snow: 18, sand: 14.5 }, frail: 1.05, weak: { cooling: 1.45, chassis: 1.25 },
    parts: { engine: 2500, drivetrain: 1650, suspension: 1850, brakes: 520, cooling: 450, steering: 560, chassis: 2200 }, shell: 3600, stageMpg: 6.8, tireWear: 1.2, partsDays: [3, 9],
    blurb: 'The crowd favourite. Glorious on gravel, hopeless on snow, and the cooling system is made of plastic.',
  },
  {
    id: 'wrx', name: 'Subaru Impreza WRX', short: 'WRX', years: [2002, 2005], cls: 'L4WD', drive: 'AWD', engine: '2.0L turbo EJ20', price: 22000,
    pace: { gravel: 4.5, tarmac: 5.5, snow: 2.5, sand: 4.5 }, frail: 1.34, weak: { drivetrain: 1.35, engine: 1.2 },
    parts: { engine: 5400, drivetrain: 3600, suspension: 3000, brakes: 850, cooling: 620, steering: 950, chassis: 3000 }, shell: 5600, stageMpg: 5, tireWear: 1.45, partsDays: [3, 10],
    blurb: 'Properly quick, and it knows it. Five-speeds made of glass, and tires by the pallet.',
  },
  {
    id: 'volvo', name: 'Volvo 240', short: 'Volvo 240', years: [1983, 1993], cls: 'O2WD', drive: 'RWD', engine: '2.3L B230', price: 7000,
    pace: { gravel: 16, tarmac: 15.5, snow: 18.5, sand: 17 }, frail: 0.82, weak: { brakes: 1.15, drivetrain: 0.85 },
    parts: { engine: 1300, drivetrain: 800, suspension: 1100, brakes: 320, cooling: 240, steering: 340, chassis: 1400 }, shell: 2400, stageMpg: 7.2, tireWear: 1, partsDays: [3, 9],
    blurb: 'A brick that goes sideways. Nobody has ever beaten one for smiles per dollar, or broken one on purpose.',
  },
  {
    id: 'fiesta', name: 'Ford Fiesta', short: 'Fiesta', years: [2011, 2016], cls: 'L2WD', drive: 'FWD', engine: '1.6L Ti-VCT', price: 13500,
    pace: { gravel: 13.9, tarmac: 13.2, snow: 12.4, sand: 15.8 }, frail: 0.84, weak: { steering: 1.1, engine: 0.75 },
    parts: { engine: 1700, drivetrain: 1400, suspension: 1700, brakes: 420, cooling: 300, steering: 460, chassis: 1900 }, shell: 3800, stageMpg: 9, tireWear: 0.85, partsDays: [1, 4],
    blurb: 'Modern, light and dependable. You pay up front, then it just keeps finishing.',
  },
  {
    id: 'e30', name: 'BMW E30 325i', short: 'E30', years: [1987, 1991], cls: 'O2WD', drive: 'RWD', engine: '2.5L M20', price: 13000,
    pace: { gravel: 13.4, tarmac: 10.5, snow: 18.2, sand: 15.4 }, frail: 0.98, weak: { cooling: 1.25, chassis: 1.15 },
    parts: { engine: 2100, drivetrain: 1350, suspension: 1500, brakes: 420, cooling: 360, steering: 440, chassis: 1900 }, shell: 4200, stageMpg: 7, tireWear: 1.1, partsDays: [3, 10],
    blurb: 'Lighter and simpler than the E36. Clean shells now cost collector money.',
  },
  {
    id: 'evo', name: 'Mitsubishi Lancer Evolution IX', short: 'Evo IX', years: [2005, 2006], cls: 'L4WD', drive: 'AWD', engine: '2.0L turbo 4G63', price: 42000,
    pace: { gravel: 2.6, tarmac: 2.8, snow: 1.6, sand: 2.9 }, frail: 1.28, weak: { drivetrain: 1.25, chassis: 1.1 },
    parts: { engine: 7600, drivetrain: 6200, suspension: 4800, brakes: 1300, cooling: 800, steering: 1300, chassis: 4200 }, shell: 9500, stageMpg: 4.6, tireWear: 1.55, partsDays: [6, 18], rare: true,
    blurb: 'Devastating on any surface. The transfer case costs more than a Jetta, and so does waiting for one.',
  },
  {
    id: 'sti', name: 'Subaru WRX STI, prepared', short: 'STI', years: [2008, 2014], cls: 'O4WD', drive: 'AWD', engine: '2.5L turbo EJ257', price: 45000,
    pace: { gravel: 2, tarmac: 2.6, snow: 1, sand: 2.2 }, frail: 1.36, weak: { engine: 1.45, drivetrain: 0.95 },
    parts: { engine: 9200, drivetrain: 5600, suspension: 5200, brakes: 1400, cooling: 850, steering: 1250, chassis: 4000 }, shell: 8800, stageMpg: 4.4, tireWear: 1.6, partsDays: [3, 10], rare: true,
    blurb: 'A six-speed you can trust attached to an engine you cannot. Front-running pace, front-running invoices.',
  },
  {
    id: 'rally4', name: 'Rally4 hatchback', short: 'Rally4', years: [2020, 2024], cls: 'O2WD', drive: 'FWD', engine: '1.2L turbo three', price: 110000,
    pace: { gravel: 7.2, tarmac: 5, snow: 8.5, sand: 9 }, frail: 0.9, weak: { engine: 1.3, drivetrain: 1.15 },
    parts: { engine: 21000, drivetrain: 11500, suspension: 9800, brakes: 2600, cooling: 1400, steering: 2100, chassis: 9000 }, shell: 24000, stageMpg: 5.5, tireWear: 1.35, partsDays: [8, 21], rare: true,
    blurb: 'A factory-built race car with a parts catalogue and a payment plan. Embarrasses turbo Subarus driven badly.',
  },
];
export const CAR_BY_ID: Record<string, CarModel> = Object.fromEntries(CARS.map((c) => [c.id, c]));
