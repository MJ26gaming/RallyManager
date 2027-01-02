import type { Weather } from './events';

/**
 * Other places and months a rally might settle in, for good or until the next move. All but a few are somewhere the real
 * event has been. The towns need road distances, which are in geo/cities.json under `road`.
 */
export interface Home {
  town?: string;
  state?: string;
  lat?: number;
  lon?: number;
  road?: string;
  /** Weeks later in the year than in 2027. Negative is earlier. */
  weeks?: number;
  weather?: Weather;
  temp?: [number, number];
  why: string;
}
const W = (dry: number, wet: number, snow = 0, ice = 0): Weather => ({ dry, wet, snow, ice });
const POMEROY = { town: 'Pomeroy', state: 'WA', lat: 46.4749, lon: -117.6027, road: 'pomeroy' };
export const HOMES: Record<string, Home[]> = {
  olympus: [
    { ...POMEROY, weather: W(0.72, 0.28), temp: [38, 62], why: 'The timber company has closed its roads to everybody, rallies included.' },
    { weeks: 22, weather: W(0.68, 0.32), temp: [48, 70], why: 'The organizers are tired of hail in April.' },
  ],
  otr: [
    { weeks: 25, weather: W(0.42, 0.52, 0.03, 0.03), temp: [36, 52], why: 'The farmers want their roads back in spring.' },
    {
      town: 'Hood River',
      state: 'OR',
      lat: 45.7085,
      lon: -121.5218,
      road: 'hoodriver',
      why: 'A bigger town offered a parking lot and a budget.',
    },
  ],
  stpr: [
    { weeks: 10, weather: W(0.6, 0.4), temp: [48, 70], why: 'July was too hot, too dusty and too close to four other rallies.' },
    { weeks: -4, weather: W(0.58, 0.42), temp: [52, 74], why: 'The older members wanted it back where it was in June.' },
  ],
  ojibwe: [
    {
      town: 'Detroit Lakes',
      state: 'MN',
      lat: 46.8172,
      lon: -95.8453,
      road: 'detroitlakes',
      weeks: -2,
      temp: [56, 78],
      why: 'The town down the road asked nicely, and paid for the portable toilets.',
    },
  ],
  lspr: [
    {
      town: 'Houghton',
      state: 'MI',
      lat: 47.1217,
      lon: -88.569,
      road: 'houghton',
      temp: [34, 50],
      why: 'The old roads are open again, and so is the old bar.',
    },
  ],
  colorado: [
    {
      town: 'Steamboat Springs',
      state: 'CO',
      lat: 40.485,
      lon: -106.8317,
      road: 'steamboat',
      weeks: 8,
      weather: W(0.7, 0.26, 0.04),
      temp: [38, 68],
      why: 'The organizers wanted trees.',
    },
  ],
  boone: [{ weeks: -16, weather: W(0.6, 0.4), temp: [66, 88], why: 'Nobody could get time off in deer season.' }],
  prescott: [{ weeks: 29, weather: W(0.84, 0.16), temp: [46, 76], why: 'Snow in Arizona was funny the first time.' }],
  rmr: [
    {
      town: 'Invermere',
      state: 'BC',
      lat: 50.5083,
      lon: -116.03,
      road: 'invermere',
      weeks: 23,
      weather: W(0.34, 0.2, 0.32, 0.14),
      temp: [24, 42],
      why: 'The forest is full of campers in May and empty in November.',
    },
  ],
  pfr: [{ weeks: -16, weather: W(0.66, 0.34), temp: [46, 72], why: 'The logging company needs the roads every fall from now on.' }],
  showme: [
    { weeks: -4, weather: W(0.7, 0.3), temp: [44, 68], why: 'It was clashing with deer season, and the deer hunters were winning.' },
  ],
  headwaters: [
    { town: 'Park Rapids', state: 'MN', lat: 46.9222, lon: -95.0586, road: 'parkrapids', why: 'The motel changed hands.' },
    {
      town: 'LaPorte',
      state: 'MN',
      lat: 47.2136,
      lon: -94.7553,
      road: 'laporte',
      why: 'A township board vote went the wrong way, three to two.',
    },
  ],
  mor: [
    {
      town: 'Eminence',
      state: 'MO',
      lat: 37.1506,
      lon: -91.3576,
      road: 'eminence',
      why: 'The county ran out of patience and the next county had some.',
    },
  ],
  tourdeforest: [{ weeks: -15, weather: W(0.66, 0.34), temp: [50, 72], why: 'The forest wanted it done before fire season.' }],
  wildwest: [{ ...POMEROY, weeks: 29, weather: W(0.8, 0.2), temp: [48, 76], why: 'The winter roads finally gave up.' }],
  acre: [{ weeks: -2, weather: W(0.44, 0.36, 0.12, 0.08), temp: [28, 50], why: 'Turkey season moved, so the rally moved.' }],
  blackbear: [
    {
      town: 'Dorset',
      state: 'ON',
      lat: 45.2453,
      lon: -78.8936,
      road: 'dorset',
      weeks: -8,
      weather: W(0.58, 0.42),
      temp: [52, 74],
      why: 'August is cottage traffic from end to end.',
    },
  ],
  blackriver: [{ weeks: 16, weather: W(0.56, 0.44), temp: [44, 66], why: 'Blackflies. Nobody who was there needs it explained.' }],
  cupr: [{ town: 'Powers', state: 'MI', lat: 45.6905, lon: -87.5259, road: 'powers', why: 'The fairground in the next town has a roof.' }],
  sandblast: [
    {
      weeks: -5,
      weather: W(0.66, 0.32, 0.01, 0.01),
      temp: [32, 56],
      why: 'The forest service is burning in March from now on. On purpose, it says.',
    },
  ],
};
export const BACK = [
  'The old permits came good.',
  'The other arrangement lasted as long as the person who arranged it.',
  'Enough people complained.',
];
