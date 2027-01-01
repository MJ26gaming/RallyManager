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

export type ClassKey = 'L2WD' | 'O2WD' | 'NA4WD' | 'L4WD' | 'O4WD' | 'RC2';
export const CLASS_NAME: Record<ClassKey, string> = {
  L2WD: 'Limited 2WD', O2WD: 'Open 2WD', NA4WD: 'Naturally Aspirated 4WD', L4WD: 'Limited 4WD', O4WD: 'Open 4WD', RC2: 'RC2',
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
  /** Never advertised. Somebody has to introduce you. */
  works?: boolean;
  /** Nobody sells these finished very often. You find a street one and build it. */
  odd?: boolean;
  /** How much a crowd likes to see it. */
  fan?: number;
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
    id: 'golf3', name: 'Volkswagen Golf Mk3', short: 'Golf', years: [1994, 1998], cls: 'L2WD', drive: 'FWD', engine: '2.0L ABA 8V', price: 8200,
    pace: { gravel: 15.8, tarmac: 16.2, snow: 13.8, sand: 17 }, frail: 0.9, weak: { chassis: 1.15, cooling: 1.1 },
    parts: { engine: 1100, drivetrain: 700, suspension: 950, brakes: 280, cooling: 230, steering: 330, chassis: 1400 }, shell: 2700, stageMpg: 8.4, tireWear: 0.82, partsDays: [2, 6], rare: true,
    blurb: 'A Jetta without the trunk. Swaps nearly everything with one, except the rust, which is its own.',
  },
  {
    id: 'mazda2', name: 'Mazda2', short: 'Mazda2', years: [2011, 2014], cls: 'L2WD', drive: 'FWD', engine: '1.5L MZR', price: 11500,
    pace: { gravel: 15.1, tarmac: 14, snow: 13, sand: 16.9 }, frail: 0.82, weak: { engine: 0.75, suspension: 1.1 },
    parts: { engine: 1300, drivetrain: 1100, suspension: 1500, brakes: 380, cooling: 280, steering: 420, chassis: 1700 }, shell: 3400, stageMpg: 9.4, tireWear: 0.78, partsDays: [3, 9], rare: true,
    blurb: 'Related to the Fiesta, a hundred pounds lighter and a little slower. Hardly anybody stocks rally parts for it.',
  },
  {
    id: 'integra', name: 'Acura Integra', short: 'Integra', years: [1994, 2001], cls: 'L2WD', drive: 'FWD', engine: '1.8L B-series', price: 12800,
    pace: { gravel: 13.8, tarmac: 12.1, snow: 13.3, sand: 15.7 }, frail: 0.93, weak: { suspension: 1.2, engine: 0.8 },
    parts: { engine: 1900, drivetrain: 1250, suspension: 1350, brakes: 380, cooling: 260, steering: 430, chassis: 1800 }, shell: 3700, stageMpg: 7.7, tireWear: 0.97, partsDays: [2, 7], rare: true,
    blurb: 'A Civic in a nicer jacket. Clean ones get stolen or collected, sometimes in that order.',
  },
  {
    id: 'celica', name: 'Toyota Celica GT', short: 'Celica', years: [1982, 1985], cls: 'O2WD', drive: 'RWD', engine: '2.4L 22R', price: 9800,
    pace: { gravel: 15.2, tarmac: 14.6, snow: 18.3, sand: 16.2 }, frail: 0.85, weak: { engine: 0.7, steering: 1.15 },
    parts: { engine: 1200, drivetrain: 850, suspension: 1150, brakes: 360, cooling: 240, steering: 460, chassis: 1700 }, shell: 3000, stageMpg: 7.3, tireWear: 1, partsDays: [4, 14], rare: true,
    blurb: 'A truck engine in a coupe with flip-up headlights. Nothing breaks, and nothing for the body has been made since 1986.',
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
  {
    id: 'rally3', name: 'Rally3 hatchback', short: 'Rally3 car', years: [2021, 2025], cls: 'L4WD', drive: 'AWD', engine: '1.5L turbo three', price: 175000,
    pace: { gravel: 1.9, tarmac: 1.6, snow: 1.1, sand: 2.4 }, frail: 0.92, weak: { engine: 1.2, drivetrain: 1.15 },
    parts: { engine: 31000, drivetrain: 24000, suspension: 14500, brakes: 3600, cooling: 1900, steering: 3100, chassis: 13000 }, shell: 36000, stageMpg: 4.8, tireWear: 1.45, partsDays: [10, 28], rare: true, works: true,
    blurb: 'All-wheel drive straight from the factory, with a parts book where every page is a house payment.',
  },
  {
    id: 'rally2', name: 'Rally2 hatchback', short: 'Rally2 car', years: [2020, 2025], cls: 'RC2', drive: 'AWD', engine: '1.6L turbo four', price: 360000,
    pace: { gravel: 0, tarmac: 0, snow: 0, sand: 0.4 }, frail: 1, weak: { engine: 1.3, drivetrain: 1.25 },
    parts: { engine: 62000, drivetrain: 46000, suspension: 26000, brakes: 6800, cooling: 3200, steering: 5600, chassis: 21000 }, shell: 68000, stageMpg: 3.9, tireWear: 1.7, partsDays: [10, 28], rare: true, works: true,
    blurb: 'What the people on television drive, one step down. It does everything you ask, and it sends an invoice every time.',
  },
  {
    id: 'crownvic', name: 'Ford Crown Victoria Police Interceptor', short: 'Crown Vic', years: [2003, 2011], cls: 'L2WD', drive: 'RWD', engine: '4.6L V8', price: 9000, odd: true, fan: 1.5,
    pace: { gravel: 15.6, tarmac: 15.8, snow: 19, sand: 15.4 }, frail: 0.78, weak: { brakes: 1.35, suspension: 1.1, engine: 0.75 },
    parts: { engine: 1200, drivetrain: 750, suspension: 950, brakes: 380, cooling: 260, steering: 330, chassis: 1500 }, shell: 2600, stageMpg: 5.2, tireWear: 1.3, partsDays: [1, 4],
    blurb: 'Two tons, a full frame and a V8 that was built to idle for a decade. It slides like a parade float and never breaks. Spectators wave. Some of them slow down.',
  },
  {
    id: 'mustang', name: 'Ford Mustang 5.0', short: 'Mustang', years: [1987, 1993], cls: 'O2WD', drive: 'RWD', engine: '5.0L V8', price: 12500, odd: true, fan: 1,
    pace: { gravel: 13.1, tarmac: 11.8, snow: 19, sand: 13.2 }, frail: 0.97, weak: { chassis: 1.35, drivetrain: 1.1, engine: 0.85 },
    parts: { engine: 1700, drivetrain: 950, suspension: 1250, brakes: 360, cooling: 280, steering: 360, chassis: 1700 }, shell: 3600, stageMpg: 5.6, tireWear: 1.28, partsDays: [1, 5],
    blurb: 'A live axle, a loud V8 and a shell with the stiffness of a lawn chair. Every small town has somebody with the part you need.',
  },
  {
    id: 'neon', name: 'Dodge Neon', short: 'Neon', years: [1995, 1999], cls: 'L2WD', drive: 'FWD', engine: '2.0L twin cam', price: 6800, odd: true, fan: 0.7,
    pace: { gravel: 15.2, tarmac: 14.2, snow: 13.8, sand: 16.6 }, frail: 1.02, weak: { engine: 1.25, steering: 1.1 },
    parts: { engine: 900, drivetrain: 600, suspension: 850, brakes: 250, cooling: 210, steering: 300, chassis: 1300 }, shell: 2200, stageMpg: 8.3, tireWear: 0.9, partsDays: [2, 7],
    blurb: 'Quicker than anyone remembers and cheaper than anyone believes. Carry a head gasket. Carry two.',
  },
  {
    id: 'metro', name: 'Geo Metro', short: 'Metro', years: [1992, 1997], cls: 'L2WD', drive: 'FWD', engine: '1.0L three cylinder', price: 5200, odd: true, fan: 1.6,
    pace: { gravel: 20.5, tarmac: 20, snow: 15.6, sand: 22.5 }, frail: 0.8, weak: { suspension: 1.2, chassis: 1.15, engine: 0.9 },
    parts: { engine: 550, drivetrain: 420, suspension: 650, brakes: 180, cooling: 150, steering: 220, chassis: 1000 }, shell: 1700, stageMpg: 15, tireWear: 0.55, partsDays: [4, 12],
    blurb: 'Fifty-five horsepower when new, which it is not. A set of tires lasts all year. You will be last, and everyone will know your name.',
  },
  {
    id: 'colorado', name: 'Chevrolet Colorado pickup', short: 'Colorado', years: [2004, 2011], cls: 'O2WD', drive: 'RWD', engine: '2.9L four cylinder', price: 9500, odd: true, fan: 1.2,
    pace: { gravel: 16.4, tarmac: 17.2, snow: 19.8, sand: 15.6 }, frail: 0.79, weak: { suspension: 0.85, chassis: 0.8, drivetrain: 0.95 },
    parts: { engine: 1400, drivetrain: 800, suspension: 950, brakes: 330, cooling: 250, steering: 360, chassis: 1500 }, shell: 3000, stageMpg: 6.8, tireWear: 1.05, partsDays: [1, 5],
    blurb: 'A pickup truck with a roll cage. Nothing over the back wheels, so it is always a little sideways. Carries its own spares, and yours.',
  },
  {
    id: 's240', name: 'Nissan 240SX', short: '240SX', years: [1989, 1994], cls: 'L2WD', drive: 'RWD', engine: '2.4L twin cam', price: 12000, odd: true, fan: 0.6,
    pace: { gravel: 14.4, tarmac: 12.2, snow: 18.4, sand: 16 }, frail: 0.94, weak: { engine: 0.9, chassis: 1.2 },
    parts: { engine: 1500, drivetrain: 1050, suspension: 1250, brakes: 340, cooling: 260, steering: 380, chassis: 1700 }, shell: 4000, stageMpg: 7.4, tireWear: 1.1, partsDays: [3, 9],
    blurb: 'Balanced, simple, and nearly extinct, because everyone who had one already hit a curb with it.',
  },
  {
    id: 'v940', name: 'Volvo 940 Turbo wagon', short: 'Volvo 940', years: [1991, 1995], cls: 'O2WD', drive: 'RWD', engine: '2.3L turbo B230', price: 8200, odd: true, fan: 1.3,
    pace: { gravel: 14.9, tarmac: 14.4, snow: 18.3, sand: 15.8 }, frail: 0.86, weak: { brakes: 1.2, engine: 1.05 },
    parts: { engine: 1500, drivetrain: 850, suspension: 1150, brakes: 330, cooling: 280, steering: 340, chassis: 1400 }, shell: 2400, stageMpg: 6.4, tireWear: 1.08, partsDays: [3, 9],
    blurb: 'A rear-drive turbo wagon. Four spare tires fit inside with the seats folded, and so did somebody\'s childhood.',
  },
  {
    id: 'outback', name: 'Subaru Legacy Outback wagon', short: 'Outback', years: [1996, 1999], cls: 'NA4WD', drive: 'AWD', engine: '2.5L EJ25', price: 9800, odd: true, fan: 0.9,
    pace: { gravel: 12.6, tarmac: 15, snow: 8, sand: 12.4 }, frail: 0.98, weak: { engine: 1.25, suspension: 0.95 },
    parts: { engine: 2100, drivetrain: 1350, suspension: 1500, brakes: 420, cooling: 340, steering: 540, chassis: 1800 }, shell: 2900, stageMpg: 6.9, tireWear: 1.1, partsDays: [2, 6],
    blurb: 'The cheapest way into all-wheel drive, and half the service park owns the parts. The roof rack is not structural.',
  },
];
export const CAR_BY_ID: Record<string, CarModel> = Object.fromEntries(CARS.map((c) => [c.id, c]));
