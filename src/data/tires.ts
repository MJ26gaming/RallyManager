/** Gravel tire makers. Prices and contingency rules follow real 2026 programs, see docs/SOURCES.md. Pace, wear and puncture figures are estimates. */
export type BrandId = 'corsa' | 'auvergne' | 'lake' | 'wheel' | 'mt' | 'kitano';
/** `pace` is percent off the best tire. `wear` and `punct` multiply tread use and puncture odds. */
export interface Brand {
  id: BrandId;
  name: string;
  price: number;
  pace: number;
  wear: number;
  punct: number;
  note: string;
  deal: string;
}
export const BRANDS: Brand[] = [
  {
    id: 'auvergne',
    name: 'Auvergne',
    price: 515,
    pace: 0.1,
    wear: 0.82,
    punct: 0.8,
    note: 'Quick, and lasts longer than your clutch.',
    deal: 'National entries, five starters in class: 3, 2 or 1 free tires for a class podium.',
  },
  {
    id: 'corsa',
    name: 'Corsaro',
    price: 430,
    pace: 0,
    wear: 1,
    punct: 0.95,
    note: 'The fast one. Official tire of the USRA.',
    deal: 'National entries: 4, 3, 2, 1 and 1 free tires for the first five cars home on Corsaros.',
  },
  {
    id: 'lake',
    name: 'Crossroads Racing',
    price: 300,
    pace: 0.5,
    wear: 1,
    punct: 1,
    note: 'What half the service park runs.',
    deal: 'Any class at a USRA national weekend, five starters: 3, 2 or 1 free tires. Register first. Full-price invoices under 180 days old only.',
  },
  {
    id: 'wheel',
    name: 'Wheel Road',
    price: 99,
    pace: 1.3,
    wear: 1.3,
    punct: 1.5,
    note: 'Suspiciously cheap. Ships from three warehouses at once.',
    deal: 'Any rally, four starters: 4, 3 or 2 free tires, it says here. Needs the driver program.',
  },
  {
    id: 'mt',
    name: 'Generic mud terrain',
    price: 128,
    pace: 2.8,
    wear: 0.72,
    punct: 0.65,
    note: 'A truck tire. Slow, heavy, and nothing kills it.',
    deal: 'None. The store gives you a free rotation.',
  },
];
export const KITANO: Brand = {
  id: 'kitano',
  name: 'Kitano W34',
  price: 200,
  pace: 0,
  wear: 0.9,
  punct: 1,
  note: 'The snow tire everyone still talks about. Discontinued years ago.',
  deal: 'None',
};
export const brand = (id: BrandId): Brand => BRANDS.find((b) => b.id === id) ?? KITANO;
