/**
 * Fictional North American stage rallies, modelled on the regulations of real ones.
 * Names are invented. Which real event each was modelled on, and the source, is in docs/SOURCES.md.
 *
 * Dates are the organisers' published 2027 dates unless `est` contains "date".
 * Every field named in `est` is an estimate made for the game. Everything else was read from
 * the source (usually the 2025 or 2026 supplemental regulations, the latest available).
 * Later seasons are projected onto the same weekend of the year by `eventDates()`.
 */
/** Internal codes, kept because saves use them. Players see SERIES_CODE and SERIES_NAME. */
export type Series = 'ARA' | 'NRS' | 'CRC';
export type EstField =
  | 'date' | 'fee' | 'late' | 'miles' | 'stages' | 'transit' | 'services' | 'refund' | 'deadlines' | 'field' | 'national';

export interface Route { miles: number; stages: number; days: number; fee: number; late: number }
export interface Weather { dry: number; wet: number; snow: number; ice: number }

export interface RallyEvent {
  id: string;
  name: string;
  series: Series;
  region: string;
  town: string;
  state: string;
  country: 'US' | 'CA';
  lat: number;
  lon: number;
  /** 2027 competition dates, ISO. */
  start: string;
  end: string;
  /** Entry offered to regional competitors. Fees are in the event's own currency. */
  regional: Route;
  national?: Route;
  transit: number;
  /** Service lengths in minutes, in order. There is one stage loop before each, plus a final loop. */
  services: number[];
  surface: { gravel: number; tarmac: number; snow: number; sand: number };
  /** 1 = smooth, 10 = car-breaking. */
  rough: number;
  /** Typical average stage speed of a front-running car, mph. */
  speed: number;
  weather: Weather;
  temp: [number, number];
  /** Days before the start: late fee begins, entries close, refunds end. */
  lateDays: number;
  closeDays: number;
  refundDays: number;
  refundFee: number;
  field: number;
  est: EstField[];
  blurb: string;
  /** One road run several times. Scores toward no championship. */
  sprint?: boolean;
  /** A series of its own, held on one property. Rounds count toward its table and nothing else. */
  cup?: 'ranch';
  /** Passes over each short course, one course to a loop. */
  courses?: number[];
  /** Set on a season's own version of the event. See src/sim/editions.ts. */
  at?: { start: number; end: number };
  notes?: string[];
  dark?: boolean;
  tbc?: boolean;
}


export const EVENTS: RallyEvent[] = [
  {
    id: 'ridge', name: 'Wind Farm Rally', series: 'ARA', region: 'SRU West', town: 'Tehachapi', state: 'CA', country: 'US', lat: 35.132, lon: -118.449,
    start: '2027-01-09', end: '2027-01-10',
    regional: { miles: 88, stages: 10, days: 2, fee: 950, late: 1200 }, transit: 120, services: [30, 45, 30],
    surface: { gravel: 0.85, tarmac: 0, snow: 0, sand: 0.15 }, rough: 6, speed: 54, weather: { dry: 0.75, wet: 0.17, snow: 0.05, ice: 0.03 }, temp: [32, 58],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 200, field: 34, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'High-desert opener with flat-out roads, big elevation change and mountain switchbacks.',
  },
  {
    id: 'snodrift', name: 'Snowbank Rally', series: 'ARA', region: 'SRU National / East', town: 'Atlanta', state: 'MI', country: 'US', lat: 45.0047, lon: -84.1439,
    start: '2027-02-05', end: '2027-02-06',
    regional: { miles: 103, stages: 15, days: 2, fee: 1100, late: 1400 }, national: { miles: 107, stages: 16, days: 2, fee: 1500, late: 1800 }, transit: 113, services: [30, 30, 30],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 3, speed: 50, weather: { dry: 0.05, wet: 0.05, snow: 0.55, ice: 0.35 }, temp: [5, 26],
    lateDays: 21, closeDays: 7, refundDays: 7, refundFee: 150, field: 43, est: [],
    blurb: 'Snow and ice on winter tires, and studs are banned. Kind to parts, brutal on confidence. Snowbanks catch the lucky ones.',
  },
  {
    id: 'percneige', name: 'Rallye Tempête Blanche', series: 'CRC', region: 'TNR National / East', town: 'Maniwaki', state: 'QC', country: 'CA', lat: 46.3755, lon: -75.9661,
    start: '2027-02-05', end: '2027-02-06',
    regional: { miles: 91, stages: 9, days: 1, fee: 1025, late: 1125 }, national: { miles: 120, stages: 13, days: 2, fee: 1500, late: 1600 }, transit: 149, services: [30, 45],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 4, speed: 52, weather: { dry: 0.04, wet: 0.03, snow: 0.6, ice: 0.33 }, temp: [-8, 20],
    lateDays: 15, closeDays: 7, refundDays: 8, refundFee: 200, field: 42, est: ['stages', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'More than sixty years of deep-cold Quebec forest. Long stages, polished ice, and a car that has to start at -20.',
  },
  {
    id: 'sandblast', name: 'Sugar Sand Rally', series: 'NRS', region: 'Gravel Roots Rally', town: 'Cheraw', state: 'SC', country: 'US', lat: 34.6977, lon: -79.8834,
    start: '2027-02-27', end: '2027-02-27',
    regional: { miles: 86.7, stages: 9, days: 1, fee: 685, late: 885 }, transit: 126, services: [30, 30, 60],
    surface: { gravel: 0.15, tarmac: 0, snow: 0, sand: 0.85 }, rough: 5, speed: 56, weather: { dry: 0.62, wet: 0.36, snow: 0.01, ice: 0.01 }, temp: [36, 62],
    lateDays: 16, closeDays: 5, refundDays: 2, refundFee: 100, field: 26, est: ['deadlines'],
    blurb: 'Fast one-day rally on deep sand. Loads engines and cooling systems hard, but leaves tires nearly alone.',
  },
  {
    id: 'wildwest', name: 'Clearcut Rally', series: 'ARA', region: 'SRU West', town: 'Raymond', state: 'WA', country: 'US', lat: 46.6865, lon: -123.733,
    start: '2027-02-28', end: '2027-02-28',
    regional: { miles: 52, stages: 6, days: 1, fee: 600, late: 750 }, transit: 85, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 50, weather: { dry: 0.18, wet: 0.75, snow: 0.05, ice: 0.02 }, temp: [36, 50],
    lateDays: 15, closeDays: 5, refundDays: 5, refundFee: 100, field: 38, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'field'],
    blurb: 'Potholed Willapa Hills logging roads in late-winter rain. Short, cheap and muddy.',
  },
  {
    id: 'cochrane', name: 'Chinook Winter Rally', series: 'CRC', region: 'TNR West', town: 'Cochrane', state: 'AB', country: 'CA', lat: 51.189, lon: -114.467,
    start: '2027-03-06', end: '2027-03-07',
    regional: { miles: 58, stages: 8, days: 2, fee: 750, late: 950 }, transit: 110, services: [30, 45],
    surface: { gravel: 0.25, tarmac: 0, snow: 0.75, sand: 0 }, rough: 4, speed: 50, weather: { dry: 0.15, wet: 0.05, snow: 0.45, ice: 0.35 }, temp: [8, 32],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 150, field: 26, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'Foothills snow, gravel showing through, and a chinook that can change the tire call overnight.',
  },
  {
    id: 'acre', name: 'Rally of the Lost Hollows', series: 'ARA', region: 'SRU National / Central', town: 'Salem', state: 'MO', country: 'US', lat: 37.6456, lon: -91.536,
    start: '2027-03-12', end: '2027-03-13',
    regional: { miles: 116, stages: 16, days: 2, fee: 975, late: 1175 }, national: { miles: 128, stages: 18, days: 2, fee: 1500, late: 1800 }, transit: 314, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 63, weather: { dry: 0.55, wet: 0.42, snow: 0.02, ice: 0.01 }, temp: [34, 60],
    lateDays: 21, closeDays: 9, refundDays: 9, refundFee: 250, field: 67, est: ['stages', 'services'],
    blurb: 'Smooth, very fast Ozark gravel. The marbles are easy on suspension and terrible when you leave the road at speed.',
  },
  {
    id: 'prescott', name: 'Juniper Mesa Rally', series: 'ARA', region: 'SRU West', town: 'Prescott Valley', state: 'AZ', country: 'US', lat: 34.61, lon: -112.3157,
    start: '2027-03-20', end: '2027-03-21',
    regional: { miles: 125, stages: 13, days: 2, fee: 1000, late: 1400 }, transit: 290, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 7, speed: 52, weather: { dry: 0.86, wet: 0.12, snow: 0.02, ice: 0 }, temp: [36, 66],
    lateDays: 15, closeDays: 8, refundDays: 8, refundFee: 400, field: 34, est: ['services', 'field'],
    blurb: 'Dust, rock and 125 stage miles for a regional fee. Excellent value if the car survives it.',
  },
  {
    id: 'olympus', name: 'Rain Shadow Rally', series: 'ARA', region: 'SRU National / West', town: 'Shelton', state: 'WA', country: 'US', lat: 47.2151, lon: -123.1007,
    start: '2027-04-17', end: '2027-04-18',
    regional: { miles: 195, stages: 16, days: 2, fee: 1100, late: 1300 }, national: { miles: 201, stages: 17, days: 2, fee: 1750, late: 1950 }, transit: 337, services: [40, 30, 30, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 55, weather: { dry: 0.38, wet: 0.6, snow: 0.02, ice: 0 }, temp: [40, 58],
    lateDays: 26, closeDays: 11, refundDays: 9, refundFee: 200, field: 97, est: ['stages'],
    blurb: 'The longest rally on the calendar, with stages over 15 miles. Unbeatable cost per mile and a proper test of machinery.',
  },
  {
    id: 'mccreary', name: 'Moonshine Gravel Rally', series: 'NRS', region: 'Gravel Roots Rally', town: 'Whitley City', state: 'KY', country: 'US', lat: 36.7234, lon: -84.4697,
    start: '2027-04-30', end: '2027-05-01',
    regional: { miles: 55, stages: 8, days: 1, fee: 600, late: 750 }, transit: 90, services: [30, 45],
    surface: { gravel: 0.95, tarmac: 0.05, snow: 0, sand: 0 }, rough: 5, speed: 48, weather: { dry: 0.56, wet: 0.44, snow: 0, ice: 0 }, temp: [48, 72],
    lateDays: 21, closeDays: 5, refundDays: 7, refundFee: 100, field: 21, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines'],
    blurb: 'Tight, friendly club rally in the Daniel Boone forest. A sensible place to finish your first one.',
  },
  {
    id: 'otr', name: 'Wagon Rut Rally', series: 'ARA', region: 'SRU National / West', town: 'Goldendale', state: 'WA', country: 'US', lat: 45.8207, lon: -120.8217,
    start: '2027-05-14', end: '2027-05-16',
    regional: { miles: 100, stages: 14, days: 2, fee: 1000, late: 1150 }, national: { miles: 125, stages: 18, days: 3, fee: 1500, late: 1750 }, transit: 240, services: [30, 45, 30],
    surface: { gravel: 0.75, tarmac: 0.25, snow: 0, sand: 0 }, rough: 4, speed: 58, weather: { dry: 0.72, wet: 0.28, snow: 0, ice: 0 }, temp: [44, 72],
    lateDays: 15, closeDays: 4, refundDays: 4, refundFee: 250, field: 70, est: ['stages', 'transit', 'services', 'field', 'national'],
    blurb: 'Open farmland, blind crests and real tarmac at Maryhill. The surface changes under you mid-loop.',
  },
  {
    id: 'headwaters', name: 'First Creek Rally', series: 'ARA', region: 'SRU Central', town: 'Walker', state: 'MN', country: 'US', lat: 47.1013, lon: -94.5872,
    start: '2027-05-22', end: '2027-05-22',
    regional: { miles: 62, stages: 6, days: 1, fee: 675, late: 725 }, transit: 85, services: [30, 30],
    surface: { gravel: 0.7, tarmac: 0, snow: 0, sand: 0.3 }, rough: 4, speed: 52, weather: { dry: 0.64, wet: 0.36, snow: 0, ice: 0 }, temp: [42, 66],
    lateDays: 23, closeDays: 9, refundDays: 9, refundFee: 200, field: 14, est: ['miles', 'transit', 'services'],
    blurb: 'Compact one-day event on tight, sandy, tree-lined Minnesota forest road.',
  },
  {
    id: 'rmr', name: 'Larch Valley Rally', series: 'CRC', region: 'TNR National / West', town: 'Cranbrook', state: 'BC', country: 'CA', lat: 49.5097, lon: -115.7688,
    start: '2027-05-29', end: '2027-05-30',
    regional: { miles: 63, stages: 8, days: 1, fee: 975, late: 1300 }, national: { miles: 112, stages: 14, days: 2, fee: 1600, late: 1900 }, transit: 117, services: [45, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 7, speed: 54, weather: { dry: 0.6, wet: 0.38, snow: 0.02, ice: 0 }, temp: [40, 68],
    lateDays: 14, closeDays: 7, refundDays: 8, refundFee: 200, field: 38, est: ['refund', 'deadlines', 'field'],
    blurb: 'Rocky East Kootenay roads with drops you do not want to look at during recce.',
  },
  {
    id: 'blackriver', name: 'Tannin Creek Stages', series: 'NRS', region: 'Gravel Roots Rally', town: 'Harrisville', state: 'NY', country: 'US', lat: 44.152, lon: -75.321,
    start: '2027-05-29', end: '2027-05-29',
    regional: { miles: 62, stages: 9, days: 1, fee: 650, late: 800 }, transit: 80, services: [30, 45],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 6, speed: 49, weather: { dry: 0.58, wet: 0.42, snow: 0, ice: 0 }, temp: [46, 70],
    lateDays: 21, closeDays: 5, refundDays: 7, refundFee: 100, field: 8, est: ['date', 'fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines'],
    blurb: 'Rough, narrow Adirondack forest roads.',
  },
  {
    id: 'sofr', name: 'Buckeye Hollow Rally', series: 'ARA', region: 'SRU National / East', town: 'Chillicothe', state: 'OH', country: 'US', lat: 39.3331, lon: -82.9824,
    start: '2027-06-10', end: '2027-06-12',
    regional: { miles: 118, stages: 19, days: 3, fee: 1100, late: 1375 }, national: { miles: 123, stages: 20, days: 3, fee: 1700, late: 1975 }, transit: 107, services: [45, 30, 45, 20],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 3, speed: 57, weather: { dry: 0.62, wet: 0.38, snow: 0, ice: 0 }, temp: [62, 84],
    lateDays: 27, closeDays: 7, refundDays: 5, refundFee: 500, field: 69, est: [],
    blurb: 'Smooth, technical, partly paved and hot. Three competition days cost more PTO than anything else in the East.',
  },
  {
    id: 'cupr', name: 'Camp Road Rally', series: 'NRS', region: 'Gravel Roots Rally', town: 'Hardwood', state: 'MI', country: 'US', lat: 45.97, lon: -87.68,
    start: '2027-06-19', end: '2027-06-19',
    regional: { miles: 48, stages: 8, days: 1, fee: 450, late: 550 }, transit: 50, services: [30, 30],
    surface: { gravel: 0.65, tarmac: 0, snow: 0, sand: 0.35 }, rough: 5, speed: 48, weather: { dry: 0.64, wet: 0.36, snow: 0, ice: 0 }, temp: [48, 74],
    lateDays: 14, closeDays: 4, refundDays: 5, refundFee: 75, field: 14, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines'],
    blurb: 'About as grassroots as stage rally gets: small field, small fee, everyone eats together after.',
  },
  {
    id: 'bdc', name: 'Rallye de la Côte Rouge', series: 'CRC', region: 'TNR National / East', town: 'New Richmond', state: 'QC', country: 'CA', lat: 48.1601, lon: -65.8582,
    start: '2027-07-02', end: '2027-07-04',
    regional: { miles: 72, stages: 9, days: 2, fee: 950, late: 1050 }, national: { miles: 130, stages: 16, days: 3, fee: 1500, late: 1600 }, transit: 160, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 8, speed: 58, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [54, 76],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 200, field: 46, est: ['miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'A Gaspé legend. Fast, rocky, a very long way from anywhere, and loved by everyone who makes the tow.',
  },
  {
    id: 'stpr', name: 'Hemlock Tunnel Rally', series: 'ARA', region: 'SRU East', town: 'Wellsboro', state: 'PA', country: 'US', lat: 41.7487, lon: -77.3005,
    start: '2027-07-08', end: '2027-07-10',
    regional: { miles: 133, stages: 17, days: 2, fee: 1200, late: 1400 }, transit: 293, services: [60, 40, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 5, speed: 53, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [58, 82],
    lateDays: 13, closeDays: 6, refundDays: 5, refundFee: 300, field: 28, est: ['deadlines'],
    blurb: 'Tight, technical Pennsylvania state-forest gravel under a green tunnel. An institution.',
  },
  {
    id: 'mor', name: 'Sinkhole Rally', series: 'ARA', region: 'SRU Central', town: 'Steelville', state: 'MO', country: 'US', lat: 37.9681, lon: -91.3549,
    start: '2027-07-10', end: '2027-07-10',
    regional: { miles: 62, stages: 8, days: 1, fee: 450, late: 550 }, transit: 88, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 60, weather: { dry: 0.7, wet: 0.3, snow: 0, ice: 0 }, temp: [68, 92],
    lateDays: 12, closeDays: 5, refundDays: 2, refundFee: 100, field: 34, est: ['late', 'stages', 'services', 'field'],
    blurb: 'Lost Hollows roads for a third of the money, in July heat that finds every weak radiator.',
  },
  {
    id: 'colorado', name: 'Oil Patch Rally', series: 'ARA', region: 'SRU National / West', town: 'Rangely', state: 'CO', country: 'US', lat: 40.0875, lon: -108.8048,
    start: '2027-07-24', end: '2027-07-25',
    regional: { miles: 127, stages: 12, days: 2, fee: 1100, late: 1600 }, national: { miles: 137, stages: 13, days: 2, fee: 1500, late: 2000 }, transit: 220, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 8, speed: 55, weather: { dry: 0.78, wet: 0.22, snow: 0, ice: 0 }, temp: [58, 94],
    lateDays: 24, closeDays: 9, refundDays: 10, refundFee: 600, field: 64, est: ['services'],
    blurb: 'Rocky, high and hot, with a reputation for attrition. Bring spares.',
  },
  {
    id: 'blackbear', name: 'Cottage Road Rally', series: 'CRC', region: 'TNR East / Ontario', town: 'Catchacoma', state: 'ON', country: 'CA', lat: 44.74, lon: -78.33,
    start: '2027-08-07', end: '2027-08-07',
    regional: { miles: 48, stages: 8, days: 1, fee: 650, late: 700 }, transit: 14, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 46, weather: { dry: 0.66, wet: 0.34, snow: 0, ice: 0 }, temp: [58, 80],
    lateDays: 18, closeDays: 4, refundDays: 7, refundFee: 100, field: 28, est: ['services', 'refund', 'field'],
    blurb: 'Eight runs over a handful of tight cottage-country roads with almost no transit. By the last pass it is all ruts.',
  },
  {
    id: 'ojibwe', name: 'Ten Thousand Potholes Rally', series: 'ARA', region: 'SRU Central', town: 'Bemidji', state: 'MN', country: 'US', lat: 47.4736, lon: -94.8803,
    start: '2027-09-10', end: '2027-09-11',
    regional: { miles: 117, stages: 15, days: 2, fee: 950, late: 1100 }, transit: 260, services: [30, 45, 30],
    surface: { gravel: 0.7, tarmac: 0, snow: 0, sand: 0.3 }, rough: 4, speed: 57, weather: { dry: 0.62, wet: 0.38, snow: 0, ice: 0 }, temp: [44, 68],
    lateDays: 21, closeDays: 8, refundDays: 7, refundFee: 100, field: 42, est: ['fee', 'late', 'transit', 'services', 'deadlines'],
    blurb: 'Fast, flowing, sandy north-woods roads. A favourite for finding a rhythm.',
  },
  {
    id: 'beauce', name: 'Rallye des Érables', series: 'CRC', region: 'TNR National / East', town: 'Saint-Victor', state: 'QC', country: 'CA', lat: 46.15, lon: -70.9,
    start: '2027-09-10', end: '2027-09-11',
    regional: { miles: 68, stages: 9, days: 1, fee: 975, late: 1100 }, national: { miles: 112, stages: 14, days: 2, fee: 1500, late: 1650 }, transit: 150, services: [30, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 5, speed: 57, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [44, 68],
    lateDays: 18, closeDays: 7, refundDays: 8, refundFee: 200, field: 40, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'],
    blurb: 'Quick farm-and-forest gravel south of Quebec City, with crowds that know what they are watching.',
  },
  {
    id: 'pfr', name: 'Slash Pile Rally', series: 'CRC', region: 'TNR National / West', town: 'Merritt', state: 'BC', country: 'CA', lat: 50.1123, lon: -120.7862,
    start: '2027-10-01', end: '2027-10-02',
    regional: { miles: 66, stages: 7, days: 1, fee: 950, late: 1200 }, national: { miles: 118, stages: 12, days: 2, fee: 1550, late: 1850 }, transit: 160, services: [45, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 58, weather: { dry: 0.52, wet: 0.42, snow: 0.05, ice: 0.01 }, temp: [34, 58],
    lateDays: 14, closeDays: 7, refundDays: 8, refundFee: 200, field: 36, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'],
    blurb: 'Long, high-speed Nicola Valley stages between ranch country and timber.',
  },
  {
    id: 'tourdeforest', name: 'Wet Fern Rally', series: 'ARA', region: 'SRU West', town: 'Shelton', state: 'WA', country: 'US', lat: 47.2151, lon: -123.1007,
    start: '2027-10-03', end: '2027-10-03',
    regional: { miles: 35, stages: 4, days: 1, fee: 750, late: 900 }, transit: 75, services: [45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 53, weather: { dry: 0.42, wet: 0.58, snow: 0, ice: 0 }, temp: [44, 60],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 150, field: 44, est: ['fee', 'late', 'transit', 'services', 'refund', 'deadlines'],
    blurb: 'Rain Shadow roads, one day, regional money. The season closer for half of Washington.',
  },
  {
    id: 'lspr', name: 'Copper Gale Rally', series: 'ARA', region: 'SRU National / Central', town: 'Marquette', state: 'MI', country: 'US', lat: 46.5436, lon: -87.3954,
    start: '2027-10-08', end: '2027-10-09',
    regional: { miles: 129, stages: 13, days: 2, fee: 950, late: 1250 }, national: { miles: 135, stages: 14, days: 2, fee: 1450, late: 1650 }, transit: 296, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 7, speed: 54, weather: { dry: 0.32, wet: 0.55, snow: 0.11, ice: 0.02 }, temp: [32, 52],
    lateDays: 24, closeDays: 7, refundDays: 3, refundFee: 100, field: 88, est: ['stages', 'services', 'deadlines'],
    blurb: 'Fall in the U.P.: mud, rocks, standing water and possibly snow, all on the same Saturday.',
  },
  {
    id: 'charlevoix', name: 'Rallye des Caps', series: 'CRC', region: 'TNR National / East', town: 'La Malbaie', state: 'QC', country: 'CA', lat: 47.6539, lon: -70.1526,
    start: '2027-10-29', end: '2027-10-31',
    regional: { miles: 70, stages: 9, days: 2, fee: 975, late: 1100 }, national: { miles: 118, stages: 15, days: 3, fee: 1500, late: 1650 }, transit: 170, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 6, speed: 54, weather: { dry: 0.38, wet: 0.42, snow: 0.15, ice: 0.05 }, temp: [28, 46],
    lateDays: 18, closeDays: 7, refundDays: 8, refundFee: 200, field: 38, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'],
    blurb: 'Steep Laurentian hills above the St. Lawrence at the exact time of year when it might snow.',
  },
  {
    id: 'showme', name: 'Prove It Rally', series: 'ARA', region: 'SRU Central', town: 'Potosi', state: 'MO', country: 'US', lat: 37.9364, lon: -90.7879,
    start: '2027-11-06', end: '2027-11-06',
    regional: { miles: 60, stages: 8, days: 1, fee: 550, late: 675 }, transit: 95, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 60, weather: { dry: 0.6, wet: 0.39, snow: 0.01, ice: 0 }, temp: [36, 60],
    lateDays: 14, closeDays: 5, refundDays: 5, refundFee: 100, field: 30, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines'],
    blurb: 'One more day of Missouri gravel before winter, with leaves hiding the edge of the road.',
  },
  {
    id: 'boone', name: 'Coalfield Rally', series: 'ARA', region: 'SRU National / East', town: 'McKee', state: 'KY', country: 'US', lat: 37.4145, lon: -83.962,
    start: '2027-11-11', end: '2027-11-13',
    regional: { miles: 95, stages: 13, days: 2, fee: 950, late: 1200 }, national: { miles: 115, stages: 16, days: 3, fee: 1500, late: 1800 }, transit: 210, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 4, speed: 52, weather: { dry: 0.55, wet: 0.42, snow: 0.02, ice: 0.01 }, temp: [34, 58],
    lateDays: 16, closeDays: 7, refundDays: 8, refundFee: 150, field: 60, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'],
    blurb: 'A small coal-country regional that suddenly hosts the national finale. Nobody in town has enough parking.',
  },
  {
    id: 'pines', name: 'White Spruce Rally', series: 'CRC', region: 'TNR National / East', town: 'Bancroft', state: 'ON', country: 'CA', lat: 45.0575, lon: -77.857,
    start: '2027-11-19', end: '2027-11-20',
    regional: { miles: 70, stages: 8, days: 1, fee: 950, late: 1100 }, national: { miles: 118, stages: 14, days: 1, fee: 1500, late: 1700 }, transit: 190, services: [30, 45],
    surface: { gravel: 0.7, tarmac: 0, snow: 0.3, sand: 0 }, rough: 8, speed: 50, weather: { dry: 0.2, wet: 0.35, snow: 0.3, ice: 0.15 }, temp: [20, 38],
    lateDays: 19, closeDays: 7, refundDays: 8, refundFee: 200, field: 52, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'],
    blurb: 'Dark by five, rocks the size of toasters, and a forecast that changes hourly. Carnage is traditional.',
  },
  {
    id: 'bigwhite', name: 'Powder Day Rally', series: 'CRC', region: 'TNR National / West', town: 'Kelowna', state: 'BC', country: 'CA', lat: 49.7214, lon: -118.9266,
    start: '2027-12-03', end: '2027-12-04',
    regional: { miles: 78, stages: 6, days: 1, fee: 850, late: 1150 }, national: { miles: 109, stages: 12, days: 2, fee: 1500, late: 1800 }, transit: 26, services: [45, 45],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 3, speed: 50, weather: { dry: 0.03, wet: 0.02, snow: 0.65, ice: 0.3 }, temp: [6, 24],
    lateDays: 12, closeDays: 5, refundDays: 8, refundFee: 200, field: 36, est: ['refund', 'field'],
    blurb: 'Ski-resort snow rally on long stages with hardly any transit. Beautiful, slippery and steep.',
  },
  {
    id: 'nemadji', name: 'Clay Banks Winter Rally', series: 'ARA', region: 'SRU Central', town: 'Duquette', state: 'MN', country: 'US', lat: 46.37, lon: -92.55,
    start: '2027-12-04', end: '2027-12-04',
    regional: { miles: 33.2, stages: 6, days: 1, fee: 600, late: 750 }, transit: 38, services: [30, 30],
    surface: { gravel: 0.35, tarmac: 0, snow: 0.65, sand: 0 }, rough: 5, speed: 47, weather: { dry: 0.12, wet: 0.08, snow: 0.45, ice: 0.35 }, temp: [8, 28],
    lateDays: 18, closeDays: 5, refundDays: 5, refundFee: 100, field: 8, est: ['date', 'stages', 'services'],
    blurb: 'Short winter sprint on frozen gravel and ice. Bring a battery that works.',
  },
  {
    id: 'mnrs', name: 'Old Friends Rallysprint', series: 'ARA', region: 'SRU West, no points', town: 'St. Helens', state: 'OR', country: 'US', lat: 45.864, lon: -122.8064,
    start: '2027-11-07', end: '2027-11-07', sprint: true,
    regional: { miles: 39, stages: 4, days: 1, fee: 600, late: 600 }, transit: 138, services: [45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 5, speed: 46, weather: { dry: 0.3, wet: 0.68, snow: 0.02, ice: 0 }, temp: [38, 54],
    lateDays: 14, closeDays: 6, refundDays: 7, refundFee: 200, field: 36, est: [],
    blurb: 'One ten-mile forest road, run four times. A rallysprint in name only, and nobody is here for points.',
  },
  {
    id: 'ranch1', name: 'Ranch Opener Rallysprint', series: 'ARA', region: 'Ranch Cup', town: 'Dale', state: 'TX', country: 'US', lat: 29.9261, lon: -97.5653,
    start: '2027-02-20', end: '2027-02-20', sprint: true, cup: 'ranch', courses: [3, 3, 3, 1],
    regional: { miles: 37.6, stages: 10, days: 1, fee: 450, late: 450 }, transit: 8, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 4, speed: 42, weather: { dry: 0.7, wet: 0.3, snow: 0, ice: 0 }, temp: [42, 66],
    lateDays: 11, closeDays: 2, refundDays: 14, refundFee: 225, field: 18, est: ['stages', 'miles', 'fee', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'The first round of the cup. Cool air, soft ground, and everybody finding out what broke over the winter.',
  },
  {
    id: 'ranch2', name: 'Hill Country Rallysprint', series: 'ARA', region: 'Ranch Cup', town: 'Dale', state: 'TX', country: 'US', lat: 29.9261, lon: -97.5653,
    start: '2027-05-22', end: '2027-05-22', sprint: true, cup: 'ranch', courses: [3, 3, 3, 1],
    regional: { miles: 37.6, stages: 10, days: 1, fee: 450, late: 450 }, transit: 8, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 4, speed: 42, weather: { dry: 0.72, wet: 0.28, snow: 0, ice: 0 }, temp: [68, 90],
    lateDays: 11, closeDays: 2, refundDays: 14, refundFee: 225, field: 18, est: ['stages', 'miles', 'fee', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'Hot, dusty and done by dinner. Watch the temperature gauge, and drink more water than you want to.',
  },
  {
    id: 'ranch3', name: 'Loblolly Rallysprint', series: 'ARA', region: 'Ranch Cup', town: 'Dale', state: 'TX', country: 'US', lat: 29.9261, lon: -97.5653,
    start: '2027-10-23', end: '2027-10-23', sprint: true, cup: 'ranch', courses: [3, 3, 3, 1],
    regional: { miles: 37.6, stages: 10, days: 1, fee: 450, late: 450 }, transit: 8, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 4, speed: 42, weather: { dry: 0.78, wet: 0.22, snow: 0, ice: 0 }, temp: [56, 80],
    lateDays: 11, closeDays: 2, refundDays: 14, refundFee: 225, field: 18, est: ['stages', 'miles', 'fee', 'transit', 'services', 'refund', 'deadlines', 'field'],
    blurb: 'The same four courses with the summer worn into them. The last one is run in the dark.',
  },
  {
    id: 'ranch4', name: 'Last Dust Rallysprint', series: 'ARA', region: 'Ranch Cup', town: 'Dale', state: 'TX', country: 'US', lat: 29.9261, lon: -97.5653,
    start: '2027-12-11', end: '2027-12-11', sprint: true, cup: 'ranch', courses: [3, 3, 3, 1],
    regional: { miles: 37.6, stages: 10, days: 1, fee: 450, late: 450 }, transit: 8, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 4, speed: 42, weather: { dry: 0.72, wet: 0.27, snow: 0, ice: 0.01 }, temp: [42, 64],
    lateDays: 11, closeDays: 2, refundDays: 14, refundFee: 225, field: 18, est: ['transit', 'services', 'refund', 'field'],
    blurb: 'The season ender. Ten stages, a bonfire, and the last one under lights.',
  },
];

export const EVENT_BY_ID: Record<string, RallyEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export const SERIES_CODE: Record<Series, string> = { ARA: 'SRU', NRS: 'GRR', CRC: 'TNR' };
export const SERIES_NAME: Record<Series, string> = {
  ARA: 'Stage Rally Union',
  NRS: 'Gravel Roots Rally',
  CRC: 'True North Rally Series',
};

/** Rally schools. Names are invented. Prices are modelled on real schools in late 2026, before tax. */
export const SCHOOLS = [
  { id: 'oneil', name: 'North Woods Rally School', town: 'Dalton', state: 'NH', country: 'US' as const, lat: 44.4169, lon: -71.688, days: 3, price: 5100, est: false },
  { id: 'dirtfish', name: 'Wet Gravel Rally School', town: 'Snoqualmie', state: 'WA', country: 'US' as const, lat: 47.5287, lon: -121.8254, days: 3, price: 6999, est: false },
  { id: 'rallyready', name: 'Hill Country Rally School', town: 'Dale', state: 'TX', country: 'US' as const, lat: 29.9261, lon: -97.5653, days: 2, price: 3200, est: true },
];
