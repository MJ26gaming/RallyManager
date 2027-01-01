/** Estimated prices and rates used across the simulation, in US dollars unless noted. */
export const K = {
  cadPerUsd: 1.38,
  fuel: { US: 3.35, CA: 4.55 },
  rallyFuel: 5.5,
  transitMpg: 23,
  towMpg: { owned: 11.5, borrowed: 10.5, rented: 10 },
  rigUpkeepPerMile: 0.11,
  borrowThanks: 120,
  rentPerDay: 148,
  rentPerMile: 0.16,
  campNight: 28,
  motelRoom: 98,
  hotelRoom: 142,
  houseNight: 245,
  hostGift: 25,
  foodPerDay: 38,
  safetyGear: 1650,
  license: { ARA: 175, NRS: 110, CRC: 150 } as Record<string, number>,
  sundries: 60,
  shopRate: 105,
  tire: { used: 75, winter: 195, takeoffTread: [38, 68] as [number, number] },
  creditLimit: 8000,
  creditMonthly: 0.019,
  proInspection: 340,
  certify: 140,
  roadRoom: 88, sharedCrew: 160, rigCover: 68, semiCover: 340, storage: 55, semiStorage: 160, rigExcess: 500, noviceRestrictor: 165,
  standInCodriver: 400,
};
/** Rough cost-of-living and wage index by state or province. 1.0 is Missouri. */
export const COST_INDEX: Record<string, number> = {
  CA: 1.42, NY: 1.32, MA: 1.38, NJ: 1.3, CT: 1.24, WA: 1.26, OR: 1.18, CO: 1.18, NH: 1.17, VT: 1.15, ME: 1.1, RI: 1.18, MD: 1.22, DC: 1.42, VA: 1.12,
  IL: 1.08, MN: 1.08, FL: 1.1, AZ: 1.09, NV: 1.1, UT: 1.1, TX: 1.04, PA: 1.06, DE: 1.08, NC: 1.02, GA: 1.02, MI: 1.01, WI: 1.02, OH: 1, IN: 0.99, MO: 1,
  KS: 0.98, IA: 0.98, NE: 0.99, SD: 0.98, ND: 0.99, MT: 1.05, ID: 1.05, WY: 1.01, NM: 0.99, OK: 0.95, AR: 0.94, LA: 0.96, MS: 0.92, AL: 0.94, TN: 0.98, KY: 0.96, WV: 0.92, SC: 0.98,
  BC: 1.2, ON: 1.14, AB: 1.05, QC: 0.97, MB: 0.95, SK: 0.96, NS: 0.98, NB: 0.93, PE: 0.95, NL: 0.96,
};
export interface Job {
  id: string; title: string; salary: number; takeHome: number; living: number; pto: number; flex: 'Low' | 'Moderate' | 'High'; mech: number; overtime: number; note: string;
}
export const JOBS: Job[] = [
  { id: 'engineer', title: 'Mechanical engineer', salary: 75000, takeHome: 4700, living: 3500, pto: 15, flex: 'Moderate', mech: 0, overtime: 26, note: 'Regular hours and a manager who thinks rally is a kind of protest.' },
  { id: 'tech', title: 'Automotive technician', salary: 55000, takeHome: 3650, living: 2700, pto: 10, flex: 'Low', mech: 18, overtime: 34, note: 'Real wrenching skill and a lift after hours. Very little time off, and none of it at short notice.' },
  { id: 'dev', title: 'Remote software developer', salary: 115000, takeHome: 6850, living: 5250, pto: 20, flex: 'High', mech: -12, overtime: 45, note: 'Travel days cost half, because you can work from the passenger seat. You own one screwdriver.' },
  { id: 'pro', title: 'Established professional', salary: 150000, takeHome: 8700, living: 6900, pto: 25, flex: 'Moderate', mech: -12, overtime: 0, note: 'Money is not the problem. Your calendar belongs to other people, and your hands have gone soft.' },
  { id: 'shop', title: 'Self-employed fabricator', salary: 58000, takeHome: 3750, living: 2750, pto: 0, flex: 'High', mech: 25, overtime: 0, note: 'Nobody can refuse you a day off and nobody pays for one. Income moves every month.' },
  { id: 'student', title: 'Engineering student, part-time work', salary: 24000, takeHome: 1850, living: 1350, pto: 12, flex: 'High', mech: 10, overtime: 17, note: 'Classes bend more than bosses do. There is a welder, and there is no money.' },
];
export type Lodging = 'camp' | 'truck' | 'friends' | 'motel' | 'house' | 'hotel';
export type Transport = 'owned' | 'borrowed' | 'rented' | 'shared' | 'hauler' | 'plated' | 'car';
export const LODGING: Record<Lodging, { name: string; rest: number; mood: number; note: string }> = {
  camp: { name: 'Camping', rest: 3, mood: -2, note: 'Cheap, fun once, cold in February' },
  truck: { name: 'Sleep in the tow vehicle', rest: 6, mood: -7, note: 'Free, and it feels like it' },
  friends: { name: 'Stay with a competitor', rest: 1, mood: 2, note: 'A spare room, an air mattress, and bench racing until midnight' },
  motel: { name: 'Shared motel', rest: 0.5, mood: 1, note: 'Three to a room' },
  house: { name: 'Rent a house', rest: -1, mood: 4, note: 'One price for everybody, with a kitchen and a driveway. Books out early' },
  hotel: { name: 'Private hotel rooms', rest: -2, mood: 4, note: 'Everyone sleeps, you pay' },
};
export const TRANSPORT: Record<Transport, { name: string; note: string }> = {
  owned: { name: 'Your truck and trailer', note: 'Fuel plus upkeep' },
  borrowed: { name: 'Borrowed truck and trailer', note: 'Depends on how they feel about you' },
  rented: { name: 'Rented truck and trailer', note: 'Daily rate plus mileage' },
  shared: { name: 'Share a trailer with another team', note: 'Half the diesel, all of their music' },
  hauler: { name: 'Pay a transporter', note: 'They take the rally car. You follow in a normal one, rested' },
  plated: { name: 'Drive the rally car there', note: 'No trailer, six tires and a few spares. If it breaks you are walking' },
  car: { name: 'Meet the car there', note: 'The rental team brings it' },
};
