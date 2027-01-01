/** Cars you can drive for a weekend and give back. The team packages follow two American rental outfits' published 2027 prices, see docs/SOURCES.md. */
export type RentalKind = 'spare' | 'team' | 'quick' | 'junior' | 'rally3' | 'rally2';
export interface RentalPlan {
  id: RentalKind; name: string; cars: string[]; regional: number; national: number; deposit: number;
  /** The most you can owe if you wreck it. */
  cap: number;
  /** They bring tires, fuel, spares and mechanics. */
  full: boolean; note: string; needs: string;
}
export const RENTALS: RentalPlan[] = [
  { id: 'spare', name: 'Somebody\'s second car', cars: ['jetta', 'focus', 'civic', 'impreza'], regional: 2100, national: 2900, deposit: 1500, cap: 6000, full: false, note: 'They bring it on their trailer. You bring tires, spares, fuel and your own crew.', needs: 'One finish, a school certificate, or a bit of a name' },
  { id: 'team', name: 'Rental team, small hatchback', cars: ['fiesta'], regional: 9000, national: 12500, deposit: 5000, cap: 15000, full: true, note: 'Car, eight tires, fuel, spares and two mechanics. You bring a helmet and a co-driver.', needs: 'A school certificate or one finish' },
  { id: 'quick', name: 'Rental team, prepared AWD', cars: ['sti'], regional: 15000, national: 19500, deposit: 10000, cap: 35000, full: true, note: 'The fast one. Same service, more zeros.', needs: 'Four finishes and gravel skill of 45' },
  { id: 'junior', name: 'Rental team, Rally4', cars: ['rally4'], regional: 13500, national: 18500, deposit: 7500, cap: 25000, full: true, note: 'A factory-built front-wheel-drive car with a sequential gearbox. They show you how to use it once.', needs: 'A school certificate or one finish' },
  { id: 'rally3', name: 'Rental team, Rally3', cars: ['rally3'], regional: 22000, national: 31000, deposit: 15000, cap: 60000, full: true, note: 'Their car, their engineer, and a laptop that knows what you did. Bring it back in one piece and they remember you.', needs: 'Four finishes and gravel skill of 45' },
  { id: 'rally2', name: 'Rental team, Rally2', cars: ['rally2'], regional: 52000, national: 74000, deposit: 35000, cap: 130000, full: true, note: 'One weekend costs more than most of the service park. Bring it back in one piece and they remember you.', needs: 'Eight finishes and gravel skill of 60' },
];
export const rentalPlan = (id: RentalKind) => RENTALS.find((r) => r.id === id)!;
