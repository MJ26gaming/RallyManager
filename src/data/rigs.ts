/** Tow vehicles and trailers. Prices, economy and breakdown rates are estimates. */
export type TruckId = 'suv' | 'gas' | 'van' | 'diesel' | 'tractor';
export type TrailerId = 'open' | 'alum' | 'enclosed' | 'semi';
export interface Truck {
  id: TruckId;
  name: string;
  price: number;
  mpg: number;
  upkeep: number;
  trouble: number;
  heavy: boolean;
  bunk: boolean;
  note: string;
}
export interface Trailer {
  id: TrailerId;
  name: string;
  price: number;
  mpg: number;
  trouble: number;
  note: string;
}
/** `mpg` is towing an open trailer. `trouble` is breakdowns per 1,000 miles in decent condition. */
export const TRUCKS: Truck[] = [
  {
    id: 'suv',
    name: 'Tired SUV',
    price: 4200,
    mpg: 10,
    upkeep: 0.1,
    trouble: 0.21,
    heavy: false,
    bunk: false,
    note: 'Within its tow rating if nobody brings luggage.',
  },
  {
    id: 'gas',
    name: 'Older gas pickup',
    price: 8600,
    mpg: 11.5,
    upkeep: 0.11,
    trouble: 0.13,
    heavy: true,
    bunk: false,
    note: 'Every part is in stock at every store in the country.',
  },
  {
    id: 'van',
    name: 'Cargo van',
    price: 9400,
    mpg: 11,
    upkeep: 0.11,
    trouble: 0.15,
    heavy: false,
    bunk: true,
    note: 'Has a bunk, so sleeping in it is almost restful.',
  },
  {
    id: 'diesel',
    name: 'Diesel pickup',
    price: 21000,
    mpg: 13.5,
    upkeep: 0.15,
    trouble: 0.07,
    heavy: true,
    bunk: false,
    note: 'Forgets the trailer is there. Costs double when it remembers.',
  },
  {
    id: 'tractor',
    name: 'Tractor trailer',
    price: 46000,
    mpg: 6.6,
    upkeep: 0.34,
    trouble: 0.07,
    heavy: true,
    bunk: true,
    note: 'An old highway tractor and a 53-foot race trailer. Carries about four times what a pickup does, sleeps everyone, and has a real workshop worth six minutes at every service. Needs a commercial license or a hired driver, and somewhere to park.',
  },
];
export const TRAILERS: Trailer[] = [
  { id: 'open', name: 'Steel open trailer', price: 2900, mpg: 1, trouble: 1, note: 'Heavy, rusty, and it works.' },
  { id: 'alum', name: 'Aluminum open trailer', price: 5600, mpg: 1.06, trouble: 0.8, note: 'Lighter, with better bearings.' },
  {
    id: 'enclosed',
    name: 'Enclosed trailer',
    price: 10500,
    mpg: 0.84,
    trouble: 1,
    note: 'Bunks, and a workbench worth four minutes at every service. Needs a pickup.',
  },
  {
    id: 'semi',
    name: '53-foot race trailer',
    price: 72000,
    mpg: 1,
    trouble: 1,
    note: 'Cabinets, a lounge, a lift gate, and room for everything you own.',
  },
];
