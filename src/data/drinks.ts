/** All made up. They do exactly the same thing, and everybody has a favorite anyway. */
export const DRINKS = [
  { id: 'goose', name: 'Goose Problem', flavor: 'Original Goose', say: 'It is not clear which part of the goose.' },
  { id: 'engine', name: 'Check Engine', flavor: 'Burnt Orange', say: 'It tastes like a warm wiring harness.' },
  { id: 'toad', name: 'Swamp Toad', flavor: 'Pond Lime', say: 'It is thicker than you expected.' },
  { id: 'hornet', name: 'Hornet Milk', flavor: 'Vanilla Sting', say: 'You did not know they could be milked.' },
  { id: 'uncle', name: 'Uncle Voltage', flavor: 'Mystery Blue', say: 'Your teeth are blue now.' },
  { id: 'gravel', name: 'Washboard', flavor: 'Crunchy Grape', say: 'There should not be bits in it.' },
  { id: 'shift', name: 'Third Shift', flavor: 'Parking Lot Peach', say: 'It tastes like 4 a.m. at a truck stop.' },
  { id: 'possum', name: 'Possum Fuel', flavor: 'Whatever Was Left', say: 'It is every flavor, a little.' },
] as const;
export type DrinkId = (typeof DRINKS)[number]['id'];
export const drinkOf = (id: string) => DRINKS.find((d) => d.id === id) ?? DRINKS[0];
