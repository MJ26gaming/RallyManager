/** A prep shop that looks after your own car, at three levels. Prices are estimates, see docs/SOURCES.md. */
export type CareId = 'hands' | 'care' | 'works';
export interface CareLevel {
  id: CareId;
  name: string;
  /** Per day for everybody they send, counting a day either side of the rally. */
  day: number;
  /** Work at their shop before each rally. */
  prep: number;
  /** Held for the season, and returned if you turn up. */
  deposit: number;
  crew: { name: string; skill: number; speed: number }[];
  /** Extra service minutes from a proper setup, and how much better your odds are of finding a part. */
  mins: number;
  parts: number;
  note: string;
}
export const CARE: CareLevel[] = [
  {
    id: 'hands',
    name: 'Two mechanics',
    day: 560,
    prep: 0,
    deposit: 1000,
    mins: 0,
    parts: 0.08,
    note: 'Two people who do this for a living, at every service. They check every bolt the night before the start. Getting the car ready at home is still up to you, and so are the spares.',
    crew: [
      { name: 'Shop mechanic', skill: 68, speed: 1.12 },
      { name: 'Shop helper', skill: 56, speed: 1 },
    ],
  },
  {
    id: 'care',
    name: 'Mechanics and preparation',
    day: 860,
    prep: 480,
    deposit: 2000,
    mins: 0,
    parts: 0.15,
    note: 'Two better mechanics. Before each rally the car goes through their shop for a full check, and you get a list of what they found.',
    crew: [
      { name: 'Senior mechanic', skill: 79, speed: 1.24 },
      { name: 'Shop mechanic', skill: 68, speed: 1.12 },
    ],
  },
  {
    id: 'works',
    name: 'They look after the car',
    day: 1480,
    prep: 950,
    deposit: 4000,
    mins: 3,
    parts: 0.3,
    note: 'A crew chief and two mechanics with an awning, lights and a van full of common parts. Before each rally they replace what is worn and sort out the paperwork. You pay for the parts and drive.',
    crew: [
      { name: 'Crew chief', skill: 88, speed: 1.34 },
      { name: 'Senior mechanic', skill: 80, speed: 1.24 },
      { name: 'Shop mechanic', skill: 68, speed: 1.12 },
    ],
  },
];
export const CARE_BY = Object.fromEntries(CARE.map((c) => [c.id, c])) as Record<CareId, CareLevel>;
export const SHOPS = [
  'Back Forty Rally Prep',
  'Left Six Garage',
  'Long Way Round Motorsport',
  'Second Service Fabrication',
  'Gravel Road Garage',
];
