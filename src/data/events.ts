/**
 * Real North American stage rallies.
 *
 * Dates are the organisers' published 2027 dates unless `est` contains "date".
 * Every field named in `est` is an estimate made for the game. Everything else was read from
 * the linked source (usually the 2025 or 2026 supplemental regulations, the latest available).
 * Later seasons are projected onto the same weekend of the year by `eventDates()`.
 */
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
  source: string;
  blurb: string;
}

const ARA27 = 'https://www.americanrallyassociation.org/post/ara-announces-full-2027-calendar-with-23-events-across-12-states';
const NRS = 'https://www.nasarallysport.com/main/schedule';
const CRC = 'https://carsrally.ca/crc-info/event-calendar/';
const SP = 'https://app-cdn.sportity.com/';

export const EVENTS: RallyEvent[] = [
  {
    id: 'ridge', name: 'Ridge Rally', series: 'ARA', region: 'ARA West', town: 'Tehachapi', state: 'CA', country: 'US', lat: 35.132, lon: -118.449,
    start: '2027-01-09', end: '2027-01-10',
    regional: { miles: 88, stages: 10, days: 2, fee: 950, late: 1200 }, transit: 120, services: [30, 45, 30],
    surface: { gravel: 0.85, tarmac: 0, snow: 0, sand: 0.15 }, rough: 6, speed: 54, weather: { dry: 0.75, wet: 0.17, snow: 0.05, ice: 0.03 }, temp: [32, 58],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 200, field: 34, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: ARA27,
    blurb: 'High-desert opener with flat-out roads, big elevation change and mountain switchbacks.',
  },
  {
    id: 'snodrift', name: 'Sno*Drift Rally', series: 'ARA', region: 'ARA National / East', town: 'Atlanta', state: 'MI', country: 'US', lat: 45.0047, lon: -84.1439,
    start: '2027-02-05', end: '2027-02-06',
    regional: { miles: 103, stages: 15, days: 2, fee: 1100, late: 1400 }, national: { miles: 107, stages: 16, days: 2, fee: 1500, late: 1800 }, transit: 113, services: [30, 30, 30],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 3, speed: 50, weather: { dry: 0.05, wet: 0.05, snow: 0.55, ice: 0.35 }, temp: [5, 26],
    lateDays: 21, closeDays: 7, refundDays: 7, refundFee: 150, field: 55, est: ['field'], source: SP + 'f510e98d-2784-485f-9c87-7de3d72cb4ba/da39ccde-c241-4d86-bd9b-f0185b9da725_2026%20S-D%20Supps%20FINAL.pdf',
    blurb: 'Snow and ice on winter tires, and studs are banned. Kind to parts, brutal on confidence. Snowbanks catch the lucky ones.',
  },
  {
    id: 'percneige', name: 'Rallye Perce-Neige', series: 'CRC', region: 'CRC / ECRC', town: 'Maniwaki', state: 'QC', country: 'CA', lat: 46.3755, lon: -75.9661,
    start: '2027-02-05', end: '2027-02-06',
    regional: { miles: 91, stages: 9, days: 1, fee: 1025, late: 1125 }, national: { miles: 120, stages: 13, days: 2, fee: 1500, late: 1600 }, transit: 149, services: [30, 45],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 4, speed: 52, weather: { dry: 0.04, wet: 0.03, snow: 0.6, ice: 0.33 }, temp: [-8, 20],
    lateDays: 15, closeDays: 7, refundDays: 8, refundFee: 200, field: 42, est: ['stages', 'services', 'refund', 'deadlines', 'field'], source: SP + '3b903d33-819d-4f38-b61e-6e213d3aabf7/81efe78c-6953-4b4b-b345-37cad2a16b7b_Reglement%20Particulier_Supplementary%20Regulation_RPN2025_V1.0.pdf',
    blurb: 'More than sixty years of deep-cold Quebec forest. Long stages, polished ice, and a car that has to start at -20.',
  },
  {
    id: 'sandblast', name: 'Sandblast Rally', series: 'NRS', region: 'NASA Rally Sport', town: 'Cheraw', state: 'SC', country: 'US', lat: 34.6977, lon: -79.8834,
    start: '2027-02-27', end: '2027-02-27',
    regional: { miles: 86.7, stages: 9, days: 1, fee: 685, late: 885 }, transit: 126, services: [30, 30, 60],
    surface: { gravel: 0.15, tarmac: 0, snow: 0, sand: 0.85 }, rough: 5, speed: 56, weather: { dry: 0.62, wet: 0.36, snow: 0.01, ice: 0.01 }, temp: [36, 62],
    lateDays: 16, closeDays: 5, refundDays: 2, refundFee: 100, field: 60, est: ['field', 'deadlines'], source: SP + '08f189af-b108-4fd6-973b-e924182ea498/1116121a-8d14-4a5c-a53a-3e8831915fb1_2026%20Sandblast%20Supplemental%20Regulations.pdf',
    blurb: 'Fast one-day rally on deep sand. Loads engines and cooling systems hard, but leaves tires nearly alone.',
  },
  {
    id: 'wildwest', name: 'Wild West Rally', series: 'ARA', region: 'ARA West', town: 'Raymond', state: 'WA', country: 'US', lat: 46.6865, lon: -123.733,
    start: '2027-02-28', end: '2027-02-28',
    regional: { miles: 52, stages: 6, days: 1, fee: 600, late: 750 }, transit: 85, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 50, weather: { dry: 0.18, wet: 0.75, snow: 0.05, ice: 0.02 }, temp: [36, 50],
    lateDays: 15, closeDays: 5, refundDays: 5, refundFee: 100, field: 38, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'field'], source: ARA27,
    blurb: 'Potholed Willapa Hills logging roads in late-winter rain. Short, cheap and muddy.',
  },
  {
    id: 'cochrane', name: 'Cochrane Winter Rally', series: 'CRC', region: 'WCRC', town: 'Cochrane', state: 'AB', country: 'CA', lat: 51.189, lon: -114.467,
    start: '2027-03-06', end: '2027-03-07',
    regional: { miles: 58, stages: 8, days: 2, fee: 750, late: 950 }, transit: 110, services: [30, 45],
    surface: { gravel: 0.25, tarmac: 0, snow: 0.75, sand: 0 }, rough: 4, speed: 50, weather: { dry: 0.15, wet: 0.05, snow: 0.45, ice: 0.35 }, temp: [8, 32],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 150, field: 26, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: CRC,
    blurb: 'Foothills snow, gravel showing through, and a chinook that can change the tire call overnight.',
  },
  {
    id: 'acre', name: 'Rally in the 100 Acre Wood', series: 'ARA', region: 'ARA National / Central', town: 'Salem', state: 'MO', country: 'US', lat: 37.6456, lon: -91.536,
    start: '2027-03-12', end: '2027-03-13',
    regional: { miles: 116, stages: 16, days: 2, fee: 975, late: 1175 }, national: { miles: 128, stages: 18, days: 2, fee: 1500, late: 1800 }, transit: 314, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 63, weather: { dry: 0.55, wet: 0.42, snow: 0.02, ice: 0.01 }, temp: [34, 60],
    lateDays: 21, closeDays: 9, refundDays: 9, refundFee: 250, field: 78, est: ['stages', 'services', 'field'], source: SP + '4cf6adc2-541f-4324-9da0-a10ce5060a61/af32a837-3306-493b-841f-bbc078646715_100%20Acre%20Wood%20Supps%202026%20FINAL.pdf',
    blurb: 'Smooth, very fast Ozark gravel. The marbles are easy on suspension and terrible when you leave the road at speed.',
  },
  {
    id: 'prescott', name: 'Prescott Rally', series: 'ARA', region: 'ARA West', town: 'Prescott Valley', state: 'AZ', country: 'US', lat: 34.61, lon: -112.3157,
    start: '2027-03-20', end: '2027-03-21',
    regional: { miles: 125, stages: 13, days: 2, fee: 1000, late: 1400 }, transit: 290, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 7, speed: 52, weather: { dry: 0.86, wet: 0.12, snow: 0.02, ice: 0 }, temp: [36, 66],
    lateDays: 15, closeDays: 8, refundDays: 8, refundFee: 400, field: 34, est: ['services', 'field'], source: SP + 'e9c04171-efc0-4e3e-a0ef-2edab56fb766/51fde3be-dab6-4450-b79f-4707dfe2267c_Prescott%202026%20Supps_FINAL_V2%20reduced.pdf',
    blurb: 'Dust, rock and 125 stage miles for a regional fee. Excellent value if the car survives it.',
  },
  {
    id: 'olympus', name: 'Olympus Rally', series: 'ARA', region: 'ARA National / West', town: 'Shelton', state: 'WA', country: 'US', lat: 47.2151, lon: -123.1007,
    start: '2027-04-17', end: '2027-04-18',
    regional: { miles: 195, stages: 16, days: 2, fee: 1100, late: 1300 }, national: { miles: 201, stages: 17, days: 2, fee: 1750, late: 1950 }, transit: 337, services: [40, 30, 30, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 55, weather: { dry: 0.38, wet: 0.6, snow: 0.02, ice: 0 }, temp: [40, 58],
    lateDays: 26, closeDays: 11, refundDays: 9, refundFee: 200, field: 66, est: ['stages', 'field'], source: 'https://www.olympusrally.com/_files/ugd/d3cda5_7478d1fb1d7640fb87c58727a38d639d.pdf',
    blurb: 'The longest rally on the calendar, with stages over 15 miles. Unbeatable cost per mile and a proper test of machinery.',
  },
  {
    id: 'mccreary', name: 'McCreary Gravel Rally', series: 'NRS', region: 'NASA Rally Sport', town: 'Whitley City', state: 'KY', country: 'US', lat: 36.7234, lon: -84.4697,
    start: '2027-04-30', end: '2027-05-01',
    regional: { miles: 55, stages: 8, days: 1, fee: 600, late: 750 }, transit: 90, services: [30, 45],
    surface: { gravel: 0.95, tarmac: 0.05, snow: 0, sand: 0 }, rough: 5, speed: 48, weather: { dry: 0.56, wet: 0.44, snow: 0, ice: 0 }, temp: [48, 72],
    lateDays: 21, closeDays: 5, refundDays: 7, refundFee: 100, field: 26, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: NRS,
    blurb: 'Tight, friendly club rally in the Daniel Boone forest. A sensible place to finish your first one.',
  },
  {
    id: 'otr', name: 'Oregon Trail Rally', series: 'ARA', region: 'ARA National / West', town: 'Goldendale', state: 'WA', country: 'US', lat: 45.8207, lon: -120.8217,
    start: '2027-05-14', end: '2027-05-16',
    regional: { miles: 100, stages: 14, days: 2, fee: 1000, late: 1150 }, national: { miles: 125, stages: 18, days: 3, fee: 1500, late: 1750 }, transit: 240, services: [30, 45, 30],
    surface: { gravel: 0.75, tarmac: 0.25, snow: 0, sand: 0 }, rough: 4, speed: 58, weather: { dry: 0.72, wet: 0.28, snow: 0, ice: 0 }, temp: [44, 72],
    lateDays: 15, closeDays: 4, refundDays: 4, refundFee: 250, field: 70, est: ['stages', 'transit', 'services', 'field', 'national'], source: SP + '23322bc6-2c4e-4a2c-9171-17f6588b699c/ef4ecf30-b867-4fca-8c85-2b6c6a1d5cea_2026_Supps_FINAL_PUBLISHED_v2.pdf',
    blurb: 'Open farmland, blind crests and real tarmac at Maryhill. The surface changes under you mid-loop.',
  },
  {
    id: 'headwaters', name: 'Headwaters Rally', series: 'ARA', region: 'ARA Central', town: 'Walker', state: 'MN', country: 'US', lat: 47.1013, lon: -94.5872,
    start: '2027-05-22', end: '2027-05-22',
    regional: { miles: 62, stages: 6, days: 1, fee: 675, late: 725 }, transit: 85, services: [30, 30],
    surface: { gravel: 0.7, tarmac: 0, snow: 0, sand: 0.3 }, rough: 4, speed: 52, weather: { dry: 0.64, wet: 0.36, snow: 0, ice: 0 }, temp: [42, 66],
    lateDays: 23, closeDays: 9, refundDays: 9, refundFee: 200, field: 36, est: ['miles', 'transit', 'services', 'field'], source: SP + 'ae359d73-81b7-492a-b1dd-c6a01d1afc27/92a07dca-46f3-4ada-8edf-7e9029b2381f_2026%20Headwaters%20Rally%20Supplimental%20Regulations%20FINAL.pdf',
    blurb: 'Compact one-day event on tight, sandy, tree-lined Minnesota forest road.',
  },
  {
    id: 'rmr', name: 'Rocky Mountain Rally', series: 'CRC', region: 'CRC / WCRC', town: 'Cranbrook', state: 'BC', country: 'CA', lat: 49.5097, lon: -115.7688,
    start: '2027-05-29', end: '2027-05-30',
    regional: { miles: 63, stages: 8, days: 1, fee: 975, late: 1300 }, national: { miles: 112, stages: 14, days: 2, fee: 1600, late: 1900 }, transit: 117, services: [45, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 7, speed: 54, weather: { dry: 0.6, wet: 0.38, snow: 0.02, ice: 0 }, temp: [40, 68],
    lateDays: 14, closeDays: 7, refundDays: 8, refundFee: 200, field: 38, est: ['refund', 'deadlines', 'field'], source: SP + '77a94905-29e4-4de0-bc7c-521bd5446400/9964de76-59c9-42b5-b77a-a60f5e22954e_2026_RMR_supp_regs_final.pdf',
    blurb: 'Rocky East Kootenay roads with drops you do not want to look at during recce.',
  },
  {
    id: 'blackriver', name: 'Black River Stages', series: 'NRS', region: 'NASA Rally Sport', town: 'Harrisville', state: 'NY', country: 'US', lat: 44.152, lon: -75.321,
    start: '2027-05-29', end: '2027-05-29',
    regional: { miles: 62, stages: 9, days: 1, fee: 650, late: 800 }, transit: 80, services: [30, 45],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 6, speed: 49, weather: { dry: 0.58, wet: 0.42, snow: 0, ice: 0 }, temp: [46, 70],
    lateDays: 21, closeDays: 5, refundDays: 7, refundFee: 100, field: 34, est: ['date', 'fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: 'https://nasarallysport.com/main/event-schedule/391',
    blurb: 'Rough, narrow Adirondack forest roads. Ran May 30, 2026. The 2027 date is a projection.',
  },
  {
    id: 'sofr', name: 'Southern Ohio Forest Rally', series: 'ARA', region: 'ARA National / East', town: 'Chillicothe', state: 'OH', country: 'US', lat: 39.3331, lon: -82.9824,
    start: '2027-06-10', end: '2027-06-12',
    regional: { miles: 118, stages: 19, days: 3, fee: 1100, late: 1375 }, national: { miles: 123, stages: 20, days: 3, fee: 1700, late: 1975 }, transit: 107, services: [45, 30, 45, 20],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 3, speed: 57, weather: { dry: 0.62, wet: 0.38, snow: 0, ice: 0 }, temp: [62, 84],
    lateDays: 27, closeDays: 7, refundDays: 5, refundFee: 500, field: 74, est: ['field'], source: SP + 'ff29d967-153a-40c1-8ef2-23cddf7ae8e6/d079b7db-668d-4fa4-b0c7-e78932c0f4e0_2026%20SOFR%20Supplemental%20Regulations%20Final.pdf',
    blurb: 'Smooth, technical, partly paved and hot. Three competition days cost more PTO than anything else in the East.',
  },
  {
    id: 'cupr', name: 'Central Upper Peninsula Rally', series: 'NRS', region: 'NASA Rally Sport', town: 'Hardwood', state: 'MI', country: 'US', lat: 45.97, lon: -87.68,
    start: '2027-06-19', end: '2027-06-19',
    regional: { miles: 48, stages: 8, days: 1, fee: 450, late: 550 }, transit: 50, services: [30, 30],
    surface: { gravel: 0.65, tarmac: 0, snow: 0, sand: 0.35 }, rough: 5, speed: 48, weather: { dry: 0.64, wet: 0.36, snow: 0, ice: 0 }, temp: [48, 74],
    lateDays: 14, closeDays: 4, refundDays: 5, refundFee: 75, field: 22, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: NRS,
    blurb: 'About as grassroots as stage rally gets: small field, small fee, everyone eats together after.',
  },
  {
    id: 'bdc', name: 'Rallye Baie-des-Chaleurs', series: 'CRC', region: 'CRC / ECRC', town: 'New Richmond', state: 'QC', country: 'CA', lat: 48.1601, lon: -65.8582,
    start: '2027-07-02', end: '2027-07-04',
    regional: { miles: 72, stages: 9, days: 2, fee: 950, late: 1050 }, national: { miles: 130, stages: 16, days: 3, fee: 1500, late: 1600 }, transit: 160, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 8, speed: 58, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [54, 76],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 200, field: 46, est: ['miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: SP + '787fae12-9c8f-4d84-a201-774fcf87fe66/4278e2af-4c1b-4405-a473-e88f5538de5f_R%C3%A8glement%20particulier-BDC_2026_V6-6-2026.pdf',
    blurb: 'A Gaspé legend. Fast, rocky, a very long way from anywhere, and loved by everyone who makes the tow.',
  },
  {
    id: 'stpr', name: 'Susquehannock Trail Rally', series: 'ARA', region: 'ARA East', town: 'Wellsboro', state: 'PA', country: 'US', lat: 41.7487, lon: -77.3005,
    start: '2027-07-08', end: '2027-07-10',
    regional: { miles: 133, stages: 17, days: 2, fee: 1200, late: 1400 }, transit: 293, services: [60, 40, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 5, speed: 53, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [58, 82],
    lateDays: 13, closeDays: 6, refundDays: 5, refundFee: 300, field: 52, est: ['field', 'deadlines'], source: SP + '5a4221f6-2bd9-40d4-ab78-ce6aa1482369/41afc177-345b-48cc-92ae-4982a536c64c_2025%20WM%20STPR%20Supplementary%20Regulations%20FINAL.pdf',
    blurb: 'Tight, technical Pennsylvania state-forest gravel under a green tunnel. An institution.',
  },
  {
    id: 'mor', name: 'Missouri Ozark Rally', series: 'ARA', region: 'ARA Central', town: 'Steelville', state: 'MO', country: 'US', lat: 37.9681, lon: -91.3549,
    start: '2027-07-10', end: '2027-07-10',
    regional: { miles: 62, stages: 8, days: 1, fee: 450, late: 550 }, transit: 88, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 60, weather: { dry: 0.7, wet: 0.3, snow: 0, ice: 0 }, temp: [68, 92],
    lateDays: 12, closeDays: 5, refundDays: 2, refundFee: 100, field: 34, est: ['late', 'stages', 'services', 'field'], source: SP + '2c861f35-18af-423f-83f4-9c5eb938895a/4fc6e0a9-ab9e-4d82-8994-ae40a9c3a86a_Supps_MOR_26_FINAL.pdf',
    blurb: 'Hundred Acre Wood roads for a third of the money, in July heat that finds every weak radiator.',
  },
  {
    id: 'colorado', name: 'Rally Colorado', series: 'ARA', region: 'ARA National / West', town: 'Rangely', state: 'CO', country: 'US', lat: 40.0875, lon: -108.8048,
    start: '2027-07-24', end: '2027-07-25',
    regional: { miles: 127, stages: 12, days: 2, fee: 1100, late: 1600 }, national: { miles: 137, stages: 13, days: 2, fee: 1500, late: 2000 }, transit: 220, services: [30, 45, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 8, speed: 55, weather: { dry: 0.78, wet: 0.22, snow: 0, ice: 0 }, temp: [58, 94],
    lateDays: 24, closeDays: 9, refundDays: 10, refundFee: 600, field: 44, est: ['services', 'field'], source: SP + '4758c305-0268-47c0-aff4-8a9b425b7d94/b6863256-2dd3-474d-8f09-a005e0294eab_2026_Colorado_Supplemental_Regulations_FINAL.pdf',
    blurb: 'Rocky, high and hot, with a reputation for attrition. Bring spares.',
  },
  {
    id: 'blackbear', name: 'Black Bear Rally', series: 'CRC', region: 'ECRC / Ontario', town: 'Catchacoma', state: 'ON', country: 'CA', lat: 44.74, lon: -78.33,
    start: '2027-08-07', end: '2027-08-07',
    regional: { miles: 48, stages: 8, days: 1, fee: 650, late: 700 }, transit: 14, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 46, weather: { dry: 0.66, wet: 0.34, snow: 0, ice: 0 }, temp: [58, 80],
    lateDays: 18, closeDays: 4, refundDays: 7, refundFee: 100, field: 28, est: ['services', 'refund', 'field'], source: SP + 'fa548bcc-3a28-4770-a96d-9ac5cab38638/7491a721-3683-47e4-9709-47988afe4da6_2026%20BBR%20Supp%20Regs%20v1.1.pdf',
    blurb: 'Eight runs over a handful of tight cottage-country roads with almost no transit. By the last pass it is all ruts.',
  },
  {
    id: 'ojibwe', name: 'Ojibwe Forests Rally', series: 'ARA', region: 'ARA Central', town: 'Bemidji', state: 'MN', country: 'US', lat: 47.4736, lon: -94.8803,
    start: '2027-09-10', end: '2027-09-11',
    regional: { miles: 117, stages: 15, days: 2, fee: 950, late: 1100 }, transit: 260, services: [30, 45, 30],
    surface: { gravel: 0.7, tarmac: 0, snow: 0, sand: 0.3 }, rough: 4, speed: 57, weather: { dry: 0.62, wet: 0.38, snow: 0, ice: 0 }, temp: [44, 68],
    lateDays: 21, closeDays: 8, refundDays: 7, refundFee: 100, field: 50, est: ['fee', 'late', 'transit', 'services', 'deadlines', 'field'], source: 'https://www.americanrallyassociation.org/ojibwe',
    blurb: 'Fast, flowing, sandy north-woods roads. A favourite for finding a rhythm.',
  },
  {
    id: 'beauce', name: 'Rallye Beauce-Appalaches', series: 'CRC', region: 'CRC / ECRC', town: 'Saint-Victor', state: 'QC', country: 'CA', lat: 46.15, lon: -70.9,
    start: '2027-09-10', end: '2027-09-11',
    regional: { miles: 68, stages: 9, days: 1, fee: 975, late: 1100 }, national: { miles: 112, stages: 14, days: 2, fee: 1500, late: 1650 }, transit: 150, services: [30, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 5, speed: 57, weather: { dry: 0.6, wet: 0.4, snow: 0, ice: 0 }, temp: [44, 68],
    lateDays: 18, closeDays: 7, refundDays: 8, refundFee: 200, field: 40, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'], source: CRC,
    blurb: 'Quick farm-and-forest gravel south of Quebec City, with crowds that know what they are watching.',
  },
  {
    id: 'pfr', name: 'Pacific Forest Rally', series: 'CRC', region: 'CRC / WCRC', town: 'Merritt', state: 'BC', country: 'CA', lat: 50.1123, lon: -120.7862,
    start: '2027-10-01', end: '2027-10-02',
    regional: { miles: 66, stages: 7, days: 1, fee: 950, late: 1200 }, national: { miles: 118, stages: 12, days: 2, fee: 1550, late: 1850 }, transit: 160, services: [45, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 58, weather: { dry: 0.52, wet: 0.42, snow: 0.05, ice: 0.01 }, temp: [34, 58],
    lateDays: 14, closeDays: 7, refundDays: 8, refundFee: 200, field: 36, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'], source: CRC,
    blurb: 'Long, high-speed Nicola Valley stages between ranch country and timber.',
  },
  {
    id: 'tourdeforest', name: 'Tour de Forest Rally', series: 'ARA', region: 'ARA West', town: 'Shelton', state: 'WA', country: 'US', lat: 47.2151, lon: -123.1007,
    start: '2027-10-03', end: '2027-10-03',
    regional: { miles: 70, stages: 7, days: 1, fee: 750, late: 900 }, transit: 110, services: [30, 45],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 6, speed: 53, weather: { dry: 0.42, wet: 0.58, snow: 0, ice: 0 }, temp: [44, 60],
    lateDays: 21, closeDays: 7, refundDays: 8, refundFee: 150, field: 42, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: ARA27,
    blurb: 'Olympus roads, one day, regional money. The season closer for half of Washington.',
  },
  {
    id: 'lspr', name: 'Lake Superior Performance Rally', series: 'ARA', region: 'ARA National / Central', town: 'Marquette', state: 'MI', country: 'US', lat: 46.5436, lon: -87.3954,
    start: '2027-10-08', end: '2027-10-09',
    regional: { miles: 129, stages: 13, days: 2, fee: 950, late: 1250 }, national: { miles: 135, stages: 14, days: 2, fee: 1450, late: 1650 }, transit: 296, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0, snow: 0, sand: 0.2 }, rough: 7, speed: 54, weather: { dry: 0.32, wet: 0.55, snow: 0.11, ice: 0.02 }, temp: [32, 52],
    lateDays: 24, closeDays: 7, refundDays: 3, refundFee: 100, field: 64, est: ['stages', 'services', 'deadlines', 'field'], source: 'https://www.americanrallyassociation.org/_files/ugd/247ab7_0158bbcdf08f4f6ba4ae7ccc67155a41.pdf',
    blurb: 'Fall in the U.P.: mud, rocks, standing water and possibly snow, all on the same Saturday.',
  },
  {
    id: 'charlevoix', name: 'Rallye de Charlevoix', series: 'CRC', region: 'CRC / ECRC', town: 'La Malbaie', state: 'QC', country: 'CA', lat: 47.6539, lon: -70.1526,
    start: '2027-10-29', end: '2027-10-31',
    regional: { miles: 70, stages: 9, days: 2, fee: 975, late: 1100 }, national: { miles: 118, stages: 15, days: 3, fee: 1500, late: 1650 }, transit: 170, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 6, speed: 54, weather: { dry: 0.38, wet: 0.42, snow: 0.15, ice: 0.05 }, temp: [28, 46],
    lateDays: 18, closeDays: 7, refundDays: 8, refundFee: 200, field: 38, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'], source: CRC,
    blurb: 'Steep Laurentian hills above the St. Lawrence at the exact time of year when it might snow.',
  },
  {
    id: 'showme', name: 'Show-Me Rally', series: 'ARA', region: 'ARA Central', town: 'Potosi', state: 'MO', country: 'US', lat: 37.9364, lon: -90.7879,
    start: '2027-11-06', end: '2027-11-06',
    regional: { miles: 60, stages: 8, days: 1, fee: 550, late: 675 }, transit: 95, services: [30, 30],
    surface: { gravel: 1, tarmac: 0, snow: 0, sand: 0 }, rough: 3, speed: 60, weather: { dry: 0.6, wet: 0.39, snow: 0.01, ice: 0 }, temp: [36, 60],
    lateDays: 14, closeDays: 5, refundDays: 5, refundFee: 100, field: 34, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field'], source: ARA27,
    blurb: 'One more day of Missouri gravel before winter, with leaves hiding the edge of the road.',
  },
  {
    id: 'boone', name: 'Boone Forest Rally', series: 'ARA', region: 'ARA National / East', town: 'McKee', state: 'KY', country: 'US', lat: 37.4145, lon: -83.962,
    start: '2027-11-11', end: '2027-11-13',
    regional: { miles: 95, stages: 13, days: 2, fee: 950, late: 1200 }, national: { miles: 115, stages: 16, days: 3, fee: 1500, late: 1800 }, transit: 210, services: [30, 45, 30],
    surface: { gravel: 0.8, tarmac: 0.2, snow: 0, sand: 0 }, rough: 4, speed: 52, weather: { dry: 0.55, wet: 0.42, snow: 0.02, ice: 0.01 }, temp: [34, 58],
    lateDays: 16, closeDays: 7, refundDays: 8, refundFee: 150, field: 60, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'], source: ARA27,
    blurb: 'Promoted to the national finale for 2027, so its format is estimated. The 2026 regional ran 56.5 stage miles.',
  },
  {
    id: 'pines', name: 'Rally of the Tall Pines', series: 'CRC', region: 'CRC / ECRC', town: 'Bancroft', state: 'ON', country: 'CA', lat: 45.0575, lon: -77.857,
    start: '2027-11-19', end: '2027-11-20',
    regional: { miles: 70, stages: 8, days: 1, fee: 950, late: 1100 }, national: { miles: 118, stages: 14, days: 1, fee: 1500, late: 1700 }, transit: 190, services: [30, 45],
    surface: { gravel: 0.7, tarmac: 0, snow: 0.3, sand: 0 }, rough: 8, speed: 50, weather: { dry: 0.2, wet: 0.35, snow: 0.3, ice: 0.15 }, temp: [20, 38],
    lateDays: 19, closeDays: 7, refundDays: 8, refundFee: 200, field: 52, est: ['fee', 'late', 'miles', 'stages', 'transit', 'services', 'refund', 'deadlines', 'field', 'national'], source: 'https://tallpinesrally.com/',
    blurb: 'Dark by five, rocks the size of toasters, and a forecast that changes hourly. Carnage is traditional.',
  },
  {
    id: 'bigwhite', name: 'Big White Winter Rally', series: 'CRC', region: 'CRC / WCRC', town: 'Kelowna', state: 'BC', country: 'CA', lat: 49.7214, lon: -118.9266,
    start: '2027-12-03', end: '2027-12-04',
    regional: { miles: 78, stages: 6, days: 1, fee: 850, late: 1150 }, national: { miles: 109, stages: 12, days: 2, fee: 1500, late: 1800 }, transit: 26, services: [45, 45],
    surface: { gravel: 0, tarmac: 0, snow: 1, sand: 0 }, rough: 3, speed: 50, weather: { dry: 0.03, wet: 0.02, snow: 0.65, ice: 0.3 }, temp: [6, 24],
    lateDays: 12, closeDays: 5, refundDays: 8, refundFee: 200, field: 36, est: ['refund', 'field'], source: SP + 'ec12e811-e2a0-4304-a174-ea42b0889bf0/7be0392c-09cf-4981-94ae-2de09cef69fc_2025%20BWWR%20supps%20v2.pdf',
    blurb: 'Ski-resort snow rally on long stages with hardly any transit. Beautiful, slippery and steep.',
  },
  {
    id: 'nemadji', name: 'Nemadji Trail Winter Rally', series: 'ARA', region: 'ARA Central', town: 'Duquette', state: 'MN', country: 'US', lat: 46.37, lon: -92.55,
    start: '2027-12-04', end: '2027-12-04',
    regional: { miles: 33.2, stages: 6, days: 1, fee: 600, late: 750 }, transit: 38, services: [30, 30],
    surface: { gravel: 0.35, tarmac: 0, snow: 0.65, sand: 0 }, rough: 5, speed: 47, weather: { dry: 0.12, wet: 0.08, snow: 0.45, ice: 0.35 }, temp: [8, 28],
    lateDays: 18, closeDays: 5, refundDays: 5, refundFee: 100, field: 30, est: ['date', 'stages', 'services', 'field'], source: SP + '4df31c7e-9918-4cb7-aa81-dec1e3a24157/1838efca-b346-4f8c-bef9-c8c53549c5bf_Nemadji-Supps%20FINAL.pdf',
    blurb: 'Short winter sprint on frozen gravel and ice. ARA lists December 5, 2027. The game runs it that Saturday.',
  },
];

export const EVENT_BY_ID: Record<string, RallyEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export const SERIES_NAME: Record<Series, string> = {
  ARA: 'American Rally Association',
  NRS: 'NASA Rally Sport',
  CRC: 'Canadian Rally Championship',
};

/** Rally schools. Prices were read from the schools' own pages in late 2026, before tax. */
export const SCHOOLS = [
  { id: 'oneil', name: "Team O'Neil Rally School", town: 'Dalton', state: 'NH', country: 'US' as const, lat: 44.4169, lon: -71.688, days: 3, price: 5100, source: 'https://teamoneil.com/rally-school/', est: false },
  { id: 'dirtfish', name: 'DirtFish Rally School', town: 'Snoqualmie', state: 'WA', country: 'US' as const, lat: 47.5287, lon: -121.8254, days: 3, price: 6999, source: 'https://dirtfish.configio.com/pd/8399/three-day-all-wheel-drive-6999-tax', est: false },
  { id: 'rallyready', name: 'Rally Ready Driving School', town: 'Dale', state: 'TX', country: 'US' as const, lat: 29.9261, lon: -97.5653, days: 2, price: 3200, source: 'https://www.rallyready.com/', est: true },
];
