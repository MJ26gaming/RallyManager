/** Places to work and tools to own. Rents and prices are estimates, scaled by the local cost index. */
export type HomePlace = 'apartment' | 'driveway' | 'garage';
export type PlaceId = HomePlace | 'shared' | 'unit' | 'pro' | 'campus' | 'shop';
export type ToolId = 'impact' | 'welder' | 'hoist' | 'align' | 'scan';
export interface Place {
  id: PlaceId;
  name: string;
  rent: number;
  speed: number;
  outdoors: boolean;
  weld: boolean;
  cars: number;
  tools: ToolId[];
  note: string;
}
export const PLACES: Record<PlaceId, Place> = {
  apartment: {
    id: 'apartment',
    name: 'Apartment parking space',
    rent: 0,
    speed: 0.72,
    outdoors: true,
    weld: false,
    cars: 1,
    tools: [],
    note: 'Space 14. The building manager knows your name.',
  },
  driveway: {
    id: 'driveway',
    name: 'Your driveway',
    rent: 0,
    speed: 0.86,
    outdoors: true,
    weld: true,
    cars: 2,
    tools: [],
    note: 'Level, mostly. Winter is not ideal.',
  },
  garage: {
    id: 'garage',
    name: 'Your garage',
    rent: 0,
    speed: 1,
    outdoors: false,
    weld: true,
    cars: 3,
    tools: [],
    note: 'One bay, good light, and the washing machine.',
  },
  shared: {
    id: 'shared',
    name: 'Shared workshop',
    rent: 170,
    speed: 1.1,
    outdoors: false,
    weld: true,
    cars: 3,
    tools: ['welder', 'hoist'],
    note: "Everybody's tools, in nobody's place. Comes with a welder and a hoist.",
  },
  unit: {
    id: 'unit',
    name: 'Rented industrial unit',
    rent: 520,
    speed: 1.25,
    outdoors: false,
    weld: true,
    cars: 3,
    tools: [],
    note: 'A roll-up door, a concrete floor, and room to walk around the car.',
  },
  pro: {
    id: 'pro',
    name: 'A bay at a rally shop',
    rent: 890,
    speed: 1.4,
    outdoors: false,
    weld: true,
    cars: 2,
    tools: ['impact', 'welder', 'hoist', 'align', 'scan'],
    note: 'A lift, every tool there is, and professionals who watch you work without saying anything.',
  },
  campus: {
    id: 'campus',
    name: 'Campus fabrication shop',
    rent: 0,
    speed: 1.1,
    outdoors: false,
    weld: true,
    cars: 2,
    tools: ['welder', 'hoist', 'scan'],
    note: 'Yours until you graduate. It closes at ten.',
  },
  shop: {
    id: 'shop',
    name: 'Your own shop',
    rent: 0,
    speed: 1.3,
    outdoors: false,
    weld: true,
    cars: 3,
    tools: ['impact', 'welder', 'hoist', 'align', 'scan'],
    note: 'The lift is free after six.',
  },
};
export interface Tool {
  id: ToolId;
  name: string;
  price: number;
  note: string;
}
export const TOOLS: Tool[] = [
  { id: 'impact', name: 'Impact guns and a real jack', price: 420, note: 'Every job goes about an eighth faster.' },
  { id: 'welder', name: 'MIG welder', price: 850, note: 'Needed for any chassis work at home, and for cage repairs.' },
  { id: 'hoist', name: 'Engine hoist and stand', price: 480, note: 'Engine and transmission jobs take a quarter less time.' },
  {
    id: 'align',
    name: 'String alignment kit and scales',
    price: 360,
    note: 'Suspension and steering work comes out better, and welding cannot pull the shell further out.',
  },
  { id: 'scan', name: 'Scan tool and a good multimeter', price: 290, note: 'Your own inspections see more, and you make fewer mistakes.' },
];
