/** The website everybody in the service park pretends not to read. The rally school runs it, and it has the school's name. */
export const OUTLET = 'Wet Gravel';
/** How you come across. Everybody likes a different one. */
export type Voice = 'humble' | 'honest' | 'funny' | 'loud';
export const VOICE: Record<Voice, { known: string; likes: string; minds: string }> = {
  humble: {
    known: 'Good to work with',
    likes: 'Crew, co-drivers and community businesses warm to you',
    minds: 'It wins few followers',
  },
  honest: {
    known: 'Says what it costs',
    likes: 'Community businesses trust you, and crew do too, a little',
    minds: 'Nobody is upset, or excited',
  },
  funny: {
    known: 'Worth watching',
    likes: 'Wins the most followers, and businesses that want to be seen like it',
    minds: 'Businesses that want results do not',
  },
  loud: {
    known: 'Has a mouth',
    likes: 'Businesses that want results or attention like it',
    minds: 'Crew and community businesses do not, and a rival you name will remember',
  },
};
export interface Answer {
  v: Voice;
  say: string;
  /** What it does at work, if they have a job. */
  work?: number;
}
export type Angle = 'win' | 'podium' | 'crash' | 'broke' | 'odd' | 'heart' | 'first' | 'usual' | 'why';
/** {event}, {pos}, {of}, {car}, {who} are filled in. */
export const ASK: Record<Angle, { q: string[]; a: Answer[]; head: Record<Voice, string> }> = {
  win: {
    q: ['You won your class at {event}. Where did that come from?', 'First in class at {event}. Did you expect it?'],
    a: [
      { v: 'humble', say: 'My crew fixed it twice. I only drove it in between.' },
      { v: 'funny', say: 'Everybody faster broke down. We are calling it strategy.' },
      { v: 'loud', say: 'We were quicker than {who} everywhere. They can check.' },
    ],
    head: {
      humble: 'Class winner thanks crew, by name, for four minutes',
      honest: 'Class winner unsure how it happened',
      funny: '"Everybody faster broke down": an interview with a winner',
      loud: 'Class winner to {who}: "They can check"',
    },
  },
  podium: {
    q: ['P{pos} in class at {event}. What changed?'],
    a: [
      { v: 'humble', say: 'The people changed. I still cannot back up a trailer.' },
      { v: 'honest', say: 'I spent more money. I would like to say it was talent.' },
      { v: 'funny', say: 'I stopped looking at the speedometer. It was upsetting me.' },
      { v: 'loud', say: 'P{pos} is not what we came for. Next time, {who} is behind us.' },
    ],
    head: {
      humble: 'Podium finisher still cannot back up a trailer',
      honest: 'What a class podium costs, according to somebody who just bought one',
      funny: 'Podium finisher no longer looks at speedometer',
      loud: '"Next time, {who} is behind us"',
    },
  },
  crash: {
    q: ['We have the video of your crash at {event}. Would you talk us through it?'],
    a: [
      { v: 'honest', say: 'I was going too fast for my notes, and for me.' },
      { v: 'funny', say: 'The tree was not in the notes. I have asked for it to be added.' },
      { v: 'humble', say: 'The people who stopped for us lost their own rally. Talk to them.' },
      { v: 'loud', say: 'That road was not the one we saw on recce. Somebody should explain it.' },
    ],
    head: {
      humble: 'After the crash: "Talk to the people who stopped"',
      honest: '"Too fast for my notes": watch the whole thing',
      funny: 'Driver asks for tree to be added to notes',
      loud: 'Driver blames road',
    },
  },
  broke: {
    q: ['You were out at {event}. What broke?'],
    a: [
      { v: 'honest', say: 'The part I said in March that I would replace.' },
      { v: 'funny', say: 'It would be quicker to list what did not.' },
      { v: 'humble', say: 'Four people I barely know tried to fix it. That is the story.' },
    ],
    head: {
      humble: 'The four strangers who nearly saved a rally',
      honest: 'Out of the rally, with a part everybody had been warned about',
      funny: 'A list of things that did not break',
      loud: 'Driver unhappy with parts',
    },
  },
  odd: {
    q: ['Nobody else here has a {car}. Why do you?'],
    a: [
      { v: 'honest', say: 'It is what I could afford. Now I cannot afford it.' },
      { v: 'funny', say: 'It was for sale, and I was tired.' },
      { v: 'loud', say: 'Everybody else has the same car. I want to beat them in this one.' },
    ],
    head: {
      humble: 'The {car} that should not be here',
      honest: '"Now I cannot afford it": inside the only {car} in the field',
      funny: '"It was for sale, and I was tired": a {car} feature',
      loud: 'One {car} against everybody',
    },
  },
  heart: {
    q: ['People are saying you had a heart attack. Is that right?'],
    a: [
      { v: 'honest', say: 'Yes. It was the energy drinks. Please stop sending me articles.' },
      { v: 'humble', say: 'The medical crew are volunteers. Thank them, and bring doughnuts.' },
      { v: 'funny', say: 'My co-driver called it on the notes. "Caution, driver."' },
    ],
    head: {
      humble: 'Driver who had heart attack would like you to thank a volunteer',
      honest: 'It was the energy drinks',
      funny: '"Caution, driver"',
      loud: 'Driver has heart attack, and opinions',
    },
  },
  first: {
    q: ['That was your first finish. Will you do another one?'],
    a: [
      { v: 'humble', say: 'If the same people will come with me, yes.' },
      { v: 'honest', say: 'I have to look at my bank account, and then not look at it again.' },
      { v: 'funny', say: 'I have been told that it gets cheaper.' },
    ],
    head: {
      humble: 'First finish, same people, same van',
      honest: 'First-time finisher does the sums',
      funny: 'First-time finisher believes it gets cheaper',
      loud: 'First-time finisher is coming for everybody',
    },
  },
  usual: {
    q: ['P{pos} of {of} at {event}. Do they know at work that you do this?'],
    a: [
      { v: 'honest', say: 'My manager thinks I have a lot of dentist appointments.', work: -5 },
      { v: 'humble', say: 'They covered for me on Friday. I bring them gravel.', work: 3 },
      { v: 'funny', say: 'They know I come in on Mondays smelling like a gearbox.' },
    ],
    head: {
      humble: 'The coworkers who make a rally team possible',
      honest: 'P{pos}, and a lot of dentist appointments',
      funny: 'Mondays, and the smell of gearbox',
      loud: 'P{pos}, and not happy about it',
    },
  },
  why: {
    q: ['P{pos} of {of} at {event}. Why do you keep coming back?'],
    a: [
      { v: 'humble', say: 'The people. I have met everybody I like in a field, in the rain.' },
      { v: 'honest', say: 'I have added up what it costs to stop. It is also a lot.' },
      { v: 'funny', say: 'I left a jack at the last one.' },
      { v: 'loud', say: 'Because I am faster than this result. So is the car.' },
    ],
    head: {
      humble: 'P{pos}, and everybody they like, in a field',
      honest: 'What it costs to stop rallying',
      funny: 'Driver returns to look for jack',
      loud: 'P{pos}, and not happy about it',
    },
  },
};
/** What they write when they do not need you for it. */
export const MENTION = [
  'You are in the highlights for four seconds. Your car is louder than the commentary.',
  'They used a photo of you to illustrate an article about somebody else.',
  'They spelled the team name right, which has never happened before.',
  'You are in the gallery, number 61 of 64, behind a tree.',
];
