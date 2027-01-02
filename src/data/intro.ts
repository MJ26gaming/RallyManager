/** Words for people who have never stood next to a stage road. */
export const TERMS: [string, string][] = [
  [
    'Stage',
    'A closed road you drive as fast as you dare, alone, against the clock. They are numbered SS1, SS2 and so on. The lowest total time wins.',
  ],
  ['Transit', 'The public road between stages. Speed limits apply, and so do red lights. Arriving late costs penalties.'],
  ['Co-driver', 'The person in the other seat, reading the notes and watching the clock. You cannot start without one.'],
  ['Recce', 'Driving the stages slowly the day before, to write down every corner. Short for reconnaissance.'],
  ['Pace notes', 'What you wrote on recce, read aloud at speed: how tight the next corner is, and what is behind the crest.'],
  ['Service', 'A short stop between groups of stages, with a time limit. Repairs, tires, fuel and a sandwich.'],
  ['Overnight service', 'The night between two days of a rally. Long enough for a gearbox, if somebody gives up their sleep.'],
  ['Loop', 'The stages between one service and the next. You choose tires once for the whole loop.'],
  [
    'Scrutineering',
    'The inspection before the rally. They check the cage, harnesses, fire extinguishers and your helmet. Also called tech.',
  ],
  ['Logbook', "The car's passport. It is signed when the cage passes inspection, and taken away after a bad crash."],
  [
    'Class',
    'Cars of a similar kind race each other. Limited classes keep close to stock, and Open classes do not. 2WD and 4WD are kept apart.',
  ],
  ['Regional and national', 'The same rally can offer both. A national entry is longer, costs more and has faster people in it.'],
  [
    'Rallysprint',
    'A small, cheap event on one road or a few short ones, run several times in a day. The ranch ones have loose rules: you can drive alone and practice all you like. The others are small regional rallies that pay no points.',
  ],
  ['Contingency', 'Money or tires from a manufacturer if you finish well on their product, with their sticker on the car.'],
  ['DNF', 'Did not finish. It happens to about one car in four.'],
  ['Speed factor', 'How quick you are against everybody, in any car. 50 is average. It sets the start order.'],
  ['Sweep', 'The last vehicle through a stage. They collect whoever is left.'],
  ['PTO', 'Paid time off. Most rallies start on a Friday, and you have a job.'],
  [
    'USRA, ACR and SPACE',
    'The three series in the game: the U.S. Rally Association, the Association canadienne de rallye in Canada, and the Special Purpose Auto Club - East, a smaller American series with lower fees.',
  ],
];
/** One note for each screen, shown until it is dismissed. */
export const TIPS: Record<string, string> = {
  calendar:
    'Open a trip to choose when you leave, where you sleep and what you tow with. Leaving a day earlier costs time off and saves you from driving all night.',
  map: 'Every price is worked out for you: from your door, with your car and your crew. Adding a rally to your plan is free. You pay when you enter it, and entries open 75 days before the start.',
  garage:
    'Bars show the condition as far as you can tell, and the hatched part is what you are guessing at. An inspection narrows the guess. Repairs take evenings if you do them, and money if you do not.',
  team: 'You need a co-driver at every rally except the ranch ones. Crew are optional, and they do the work at service while you sit down. People remember cheap motels, long nights and being asked too often.',
  finances:
    'Rallies are paid for out of what your job leaves you each month. The forecast already counts every rally in your plan, so look here before you add another.',
  standings: 'Any finish can score points. Nobody has to chase a title, and plenty of people here never do.',
  career:
    'Training is slow, and it is the only thing you cannot crash. Volunteering at a rally costs nearly nothing and shows you how one works.',
  'r-loadout': 'Pack what you might need. Parts you leave at home cannot be fitted at service.',
  'r-tech':
    'An inspector goes over the car before you may start. Most problems can be fixed tonight, for more than they would have cost at home.',
  'r-recce': 'Better notes make you faster and keep you on the road. They also make a long day longer.',
  'r-loop':
    'Four tires go on the car and two can ride along. Then choose how hard to drive. Finishing is a good result, so there is no shame in Conservative.',
  'r-stage': 'You can change how hard you drive before every stage. If the car feels wrong, slow down and get it to service.',
  'r-snag': 'Something broke. Nursing the car loses a little time on every stage, and stopping to fix it loses a lot at once.',
  'r-service':
    'Each person works down their own list at the same time. Do what would stop the car first. Running over costs ten seconds a minute.',
  'r-night':
    'No clock until morning, so gearboxes and bent shells can be done now. Every hour you work is an hour you do not sleep, and tired drivers make mistakes.',
};
