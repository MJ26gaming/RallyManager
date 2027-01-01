import { green } from './unfold';
import { linkedNow, runLinked } from './linked';
import { an } from './knack';
import { K } from '../data/constants';
import { CARS, COMP, COMPS, type CompKey } from '../data/cars';
import { bankOf, seller } from './purse';
import { boss, laid, car as getCar, mail, uid } from './core';
import { fmtDay, yearOf } from './dates';
import { signed } from './pact';
import { eventOf, lodgingNight } from './plan';
import { host } from './travel';
import { chance, clamp, int, pick, range } from './rng';
import { firstName } from './people';
import { tow } from './towing';
import { carName, carValue, model, newListing } from './vehicles';
import type { Choice, GameState } from './types';

/** Somebody quicker who wants the person in your right seat. */
function poach(g: GameState) {
  const p = g.people
      .filter((x) => x.role === 'codriver' && x.events >= 3 && x.skill >= 50 && x.blackout <= g.day && !signed(g, x.id, yearOf(g.day)))
      .sort((a, b) => b.events - a.events)[0],
    c = getCar(g);
  if (!p || !c) return null;
  const r = g.rivals.filter((x) => x.met > 0 && !x.away && x.skill > 55 && !x.national).sort((a, b) => b.skill - a.skill)[0];
  return r ? { p, r } : null;
}
const decide = (g: GameState, title: string, body: string, choices: Choice[]) =>
  g.decisions.push({ id: uid(g, 'd'), day: g.day, title, body, choices });

interface LifeEvent {
  w: (g: GameState) => number;
  run: (g: GameState) => void;
}
const wrongPart = (g: GameState) =>
  g.tasks.find(
    (t) =>
      t.kind === 'repair' &&
      t.car &&
      (t.comp === 'steering' || t.comp === 'drivetrain') &&
      (t.method === 'used' || t.method === 'new') &&
      !t.done &&
      t.ready >= g.day,
  );
const upcoming = (g: GameState, within = 60) =>
  g.entries.find((e) => e.status === 'entered' && e.depart > g.day + 3 && e.depart - g.day < within);

/** Context-sensitive interruptions. Weights come from the current state, so most of them have a visible cause. */
const EVENTS: LifeEvent[] = [
  {
    // Your own shop has customers instead of a manager.
    w: (g) => (boss(g) ? (upcoming(g, 30) ? 1.8 : 1) : 0),
    run: (g) => {
      const e = upcoming(g, 30),
        pay = Math.round((g.job.takeHome * range(g, 0.16, 0.34)) / 25) * 25,
        who = pick(g, [
          'A farmer with a broken loader',
          'A vintage racer',
          'The county roads crew',
          'Somebody restoring a boat trailer',
          'Another rally team',
        ]);
      decide(
        g,
        `${who} needs it this week`,
        `It is a rush job worth $${pay}.${e ? ` You leave for ${eventOf(g, e).name} on ${fmtDay(e.depart)} and the rally car is not going to prepare itself.` : ''}`,
        [
          {
            label: `Work late and take it, $${pay}`,
            note: 'Costs energy',
            fx: [
              { t: 'cash', amt: pay, cat: 'Bonus', memo: 'Rush job' },
              { t: 'fatigue', d: 18 },
              { t: 'clients', d: 4 },
            ],
          },
          { label: 'Send them to somebody else', note: 'They may not come back', fx: [{ t: 'clients', d: -4 }] },
        ],
      );
    },
  },
  {
    // Friends who like you find you tires.
    w: (g) => (g.cars.length && g.people.some((p) => p.rel > 50) ? 1.3 : 0),
    run: (g) => {
      const p = pick(
          g,
          g.people.filter((x) => x.rel > 50),
        ),
        n = 4,
        tread = int(g, 45, 75),
        price = Math.round((n * tread * 0.62) / 10) * 10;
      decide(
        g,
        `${p.name} found some tires`,
        `${firstName(p)} knows a team clearing out takeoffs: ${n} gravel tires at about ${tread}% for $${price}. They will be gone by tonight.`,
        [
          {
            label: `Take them, $${price}`,
            fx: [
              { t: 'cash', amt: -price, cat: 'Tires', memo: `${n} takeoff tires via ${p.name}` },
              { t: 'tires', n, tread, kind: 'gravel' },
              { t: 'rel', id: p.id, d: 2 },
            ],
          },
          { label: 'Pass', fx: [] },
        ],
      );
    },
  },
  {
    // Employer pressure lands during busy periods.
    w: (g) => (upcoming(g) && !boss(g) && !laid(g) ? (g.job.flex === 'Low' ? 1.1 : 0.55) : 0),
    run: (g) => {
      const e = upcoming(g)!,
        name = eventOf(g, e).name;
      decide(
        g,
        'Mandatory training that week',
        `Your manager has scheduled a training day for the day you leave for ${name}, ${fmtDay(e.depart)}. Your time off ${e.pto === 'approved' ? 'was already approved' : 'is not approved yet'}.`,
        [
          {
            label: 'Hold firm',
            note: e.pto === 'approved' ? 'Costs some goodwill' : 'Costs a lot of goodwill',
            fx: [{ t: 'standing', d: e.pto === 'approved' ? -6 : -14 }],
          },
          {
            label: 'Offer to cover the next two Saturdays',
            note: 'Costs energy',
            fx: [
              { t: 'fatigue', d: 14 },
              { t: 'standing', d: 3 },
            ],
          },
          {
            label: `Withdraw from ${name}`,
            fx: [
              { t: 'standing', d: 5 },
              { t: 'withdraw', entry: e.id },
            ],
          },
        ],
      );
    },
  },
  {
    // Household costs.
    w: () => 1.5,
    run: (g) => {
      const [what, cost] = pick(g, [
        ['The water heater is leaking onto the spare gearbox', 850],
        ['A dentist has found something', 620],
        ['Your daily driver needs a clutch', 780],
        ['The fridge died overnight', 540],
        ['A wedding, three states away, and you are in it', 690],
      ] as [string, number][]);
      const amt = Math.round((cost * range(g, 0.8, 1.25) * g.settings.cost) / 10) * 10;
      decide(g, what, 'None of this was in the season budget.', [
        { label: `Pay for it, $${amt}`, fx: [{ t: 'cash', amt: -amt, cat: 'Household', memo: what }] },
        {
          label: 'Do it the cheap way',
          note: `$${Math.round(amt * 0.4)} and two exhausting weekends`,
          fx: [
            { t: 'cash', amt: -Math.round(amt * 0.4), cat: 'Household', memo: `${what}, on the cheap` },
            { t: 'fatigue', d: 22 },
          ],
        },
      ]);
    },
  },
  {
    w: (g) => (boss(g) || laid(g) ? 0 : g.standing > 55 ? 0.8 : 0.15),
    run: (g) => {
      const amt = Math.round((g.job.salary * range(g, 0.008, 0.02)) / 50) * 50;
      g.decisions.push({
        id: uid(g, 'd'),
        day: g.day,
        title: 'An unexpected bonus',
        body: `The company had a decent quarter. After tax you get $${amt}.`,
        choices: [
          { label: 'Put it in the rally fund', fx: [{ t: 'cash', amt, cat: 'Bonus', memo: 'Work bonus' }] },
          {
            label: 'Take the household out and buy something sensible',
            note: 'Rest and goodwill instead',
            fx: [
              { t: 'cash', amt: Math.round(amt * 0.25), cat: 'Bonus', memo: 'Work bonus, what was left' },
              { t: 'fatigue', d: -25 },
            ],
          },
        ],
      });
    },
  },
  {
    // Overtime in exchange for energy.
    w: (g) => (boss(g) || laid(g) ? 0 : g.fatigue < 50 ? 0.9 : 0.2),
    run: (g) => {
      const hrs = int(g, 16, 30),
        amt = Math.round((hrs * g.job.overtime * 0.76) / 10) * 10;
      decide(g, 'Overtime is available', `They need ${hrs} extra hours over the next two weeks. That is about $${amt} after tax.`, [
        {
          label: 'Work it',
          fx: [
            { t: 'cash', amt, cat: 'Bonus', memo: `Overtime, ${hrs} hours` },
            { t: 'fatigue', d: 20 },
            { t: 'standing', d: 5 },
          ],
        },
        { label: 'Not this time', fx: [] },
      ]);
    },
  },
  {
    // A confirmed crew member has a life of their own.
    w: (g) => {
      const e = upcoming(g, 45);
      return e && e.crew.length ? 0.6 : 0;
    },
    run: (g) => {
      const e = upcoming(g, 45)!,
        id = pick(g, e.crew),
        p = g.people.find((x) => x.id === id)!,
        baby = chance(g, 0.25);
      e.crew = e.crew.filter((x) => x !== id);
      e.invites[id] = { state: 'no', day: g.day, why: baby ? 'Expecting a child' : 'Time off denied' };
      if (baby) p.blackout = g.day + 240;
      mail(
        g,
        p.name,
        `About ${eventOf(g, e).name}`,
        baby
          ? 'We are having a baby, so I am out for a while. Name the next shell after them.'
          : 'My time off just got denied. I am really sorry. You need to find another pair of hands.',
        'bad',
      );
    },
  },
  {
    // Loose ends on the tow rig.
    w: (g) => (g.rig && g.reports.length ? 1.7 - tow(g)!.cond / 80 : 0),
    run: (g) => {
      const cost = int(g, 380, 1100);
      decide(
        g,
        'The truck is shifting oddly',
        `The transmission flares between second and third. The shop wants $${cost} for a proper fix.`,
        [
          { label: `Fix it, $${cost}`, fx: [{ t: 'cash', amt: -cost, cat: 'Towing', memo: 'Tow truck transmission work' }] },
          {
            label: 'Fluid change and hope, $90',
            note: 'It may come back worse',
            fx: [
              { t: 'cash', amt: -90, cat: 'Towing', memo: 'Transmission fluid and optimism' },
              ...(chance(g, 0.4)
                ? [
                    { t: 'cash' as const, amt: -Math.round(cost * 1.5), cat: 'Towing' as const, memo: 'Transmission failed after all' },
                    {
                      t: 'mail' as const,
                      from: 'Transmission shop',
                      subject: 'Bad news about the truck',
                      body: 'The fluid change did not hold. It needed the full job, and it took a converter with it.',
                      tone: 'bad' as const,
                    },
                  ]
                : []),
            ],
          },
        ],
      );
    },
  },
  {
    // Cheap spares from a friendly competitor.
    w: (g) => (g.cars.length && g.reports.length ? 0.9 : 0),
    run: (g) => {
      const c = getCar(g)!,
        k = pick(
          g,
          COMPS.filter((x) => x !== 'chassis'),
        ) as CompKey,
        price = Math.round((model(c).parts[k] * 0.2) / 10) * 10,
        r = pick(
          g,
          g.rivals.filter((x) => x.cls === model(c).cls && !x.away),
        );
      decide(
        g,
        `${r.name} is clearing out the garage`,
        `A spares kit that fits your ${model(c).short}: ${COMP[k].spare.toLowerCase()}. They want $${price}, about half the usual price.`,
        [
          {
            label: `Buy it, $${price}`,
            fx: [
              { t: 'cash', amt: -price, cat: 'Spares', memo: `Spares from ${r.name}` },
              { t: 'spare', comp: k, n: 1 },
            ],
          },
          { label: 'Pass', fx: [] },
        ],
      );
    },
  },
  {
    // Motels in rally towns overbook.
    w: (g) => {
      const e = upcoming(g, 30);
      return e && (e.lodging === 'motel' || e.lodging === 'hotel') ? 0.55 : 0;
    },
    run: (g) => {
      const e = upcoming(g, 30)!,
        ev = eventOf(g, e),
        more = Math.round((lodgingNight(e.lodging, 2 + e.crew.length) * (e.back - e.depart) * 0.5) / 10) * 10 + 20,
        h = host(g, ev);
      decide(
        g,
        'The motel gave your rooms away',
        `A road crew booked the whole place in ${ev.town} for the month. The next one over has rooms, and knows it.`,
        [
          { label: `Pay the difference, $${more}`, fx: [{ t: 'cash', amt: -more, cat: 'Lodging', memo: `New rooms in ${ev.town}` }] },
          ...(h
            ? [
                {
                  label: `Ask ${h.name} for the spare room`,
                  note: `They live in ${h.home}`,
                  fx: [{ t: 'lodging' as const, entry: e.id, to: 'friends' as const }],
                },
              ]
            : []),
          { label: 'Bring the tent', note: 'Free, and everybody will mention it', fx: [{ t: 'lodging', entry: e.id, to: 'camp' }] },
        ],
      );
    },
  },
  {
    // Parts counters make mistakes.
    w: (g) => (wrongPart(g) ? 1.2 : 0),
    run: (g) => {
      const t = wrongPart(g)!,
        c = getCar(g, t.car!)!,
        what = t.comp === 'steering' ? 'axle' : 'input shaft',
        cost = int(g, 70, 160);
      decide(
        g,
        `The ${what} has the wrong spline count`,
        `The box says ${model(c).short}. The part says otherwise. You counted twice, then counted the old one.`,
        [
          {
            label: `Pay for overnight shipping, $${cost}`,
            fx: [{ t: 'cash', amt: -cost, cat: 'Repairs', memo: `The right ${what}, overnight` }],
          },
          { label: 'Send it back and wait', note: 'Nine more days', fx: [{ t: 'delay', task: t.id, d: 9 }] },
        ],
      );
    },
  },
  {
    // A shop that likes having a rally car on the rack.
    w: (g) => {
      const c = getCar(g);
      return c && !c.totalled && !c.project?.length && c.twist > 6 && g.rep > 6 ? 0.9 : 0;
    },
    run: (g) => {
      const c = getCar(g)!,
        s = pick(g, g.sponsors);
      decide(
        g,
        `${s.name} has a free hour on the rack`,
        `They will align the ${model(c).short} for nothing if their sticker goes somewhere people can see.`,
        [
          {
            label: 'Put the sticker on the door',
            note: 'The car comes back straighter',
            fx: [
              { t: 'twist', car: c.id, d: -int(g, 4, 7) },
              { t: 'rep', d: 0.3 },
            ],
          },
          { label: 'No thanks', fx: [] },
        ],
      );
    },
  },
  {
    // Work sends you somewhere with a lanyard.
    w: (g) => (boss(g) || laid(g) || g.job.id === 'student' ? 0 : g.job.id === 'pro' ? 1.4 : 0.5),
    run: (g) => {
      const e = upcoming(g, 21),
        amt = int(g, 12, 26) * 10;
      decide(
        g,
        'A work trip',
        `Four days at a conference center in ${pick(g, ['Orlando', 'Columbus', 'Phoenix', 'Winnipeg'])}.${e ? ` You get back just before ${eventOf(g, e).name}, with no evenings left to get ready.` : ''}`,
        [
          {
            label: 'Go',
            note: `$${amt} of meal money you will not spend on meals`,
            fx: [
              { t: 'cash', amt, cat: 'Bonus', memo: 'Leftover per diem' },
              { t: 'fatigue', d: 13 },
              { t: 'standing', d: 7 },
            ],
          },
          { label: 'Suggest a colleague', note: 'Your manager notices', fx: [{ t: 'standing', d: -7 }] },
        ],
      );
    },
  },
  {
    // Doing well at work has a price.
    w: (g) =>
      !boss(g) && !laid(g) && g.job.id !== 'student' && g.standing > 74 && g.day - Math.max(g.promoted ?? -999, g.jobSince ?? -250) > 420
        ? 1.2
        : 0,
    run: (g) => {
      const k = range(g, 1.07, 1.12),
        up = Math.round((g.job.takeHome * (k - 1)) / 5) * 5,
        less = g.job.flex === 'High' ? 'Moderate' : 'Low';
      decide(
        g,
        'They want to promote you',
        `About $${up} more a month after tax, before the household hears about it. You would run a team, and people who run teams do not vanish on Thursdays.`,
        [
          {
            label: 'Take it',
            note: g.job.flex === less ? 'More money' : `More money, ${less.toLowerCase()} flexibility`,
            fx: [{ t: 'raise', k, flex: less }],
          },
          {
            label: 'Say you like what you do',
            note: 'You keep your Thursdays',
            fx: [
              { t: 'standing', d: -3 },
              { t: 'raise', k: 1, flex: g.job.flex },
            ],
          },
        ],
      );
    },
  },
  {
    // Word of mouth finds the good ones.
    w: (g) => (g.people.some((p) => p.rel > 45) && g.cash > 7000 ? 0.45 : 0),
    run: (g) => {
      const p = pick(
          g,
          g.people.filter((x) => x.rel > 45),
        ),
        l = newListing(
          g,
          pick(
            g,
            CARS.filter((m) => !m.odd && !m.works && m.price < g.cash * 1.3 + 2000),
          ),
        );
      for (const k of COMPS) {
        const x = l.car.comps[k];
        x.cond = clamp(x.cond + 14, 0, 96);
        x.known = clamp(x.known + 10, 5, 98);
      }
      l.price = Math.round((carValue(l.car) * range(g, 0.72, 0.84)) / 100) * 100;
      l.expires = g.day + 8;
      l.blurb = `${p.name} knows the owner. The parts list is longer than the ad.`;
      g.market.push(l);
      g.market.sort((a, b) => a.price - b.price);
      mail(
        g,
        p.name,
        'You should see this car',
        `A ${carName(l.car)} in ${l.city}, $${l.price.toLocaleString()}. It is not advertised yet. It will be by next weekend.`,
        'good',
      );
    },
  },
  {
    // You neglected an inspection. The car tells you.
    w: (g) => {
      const c = getCar(g);
      return c && !c.totalled && COMPS.some((k) => c.comps[k].cond < 45 && c.comps[k].known - c.comps[k].cond > 8) ? 1.8 : 0;
    },
    run: (g) => {
      const c = getCar(g)!,
        k = COMPS.filter((x) => c.comps[x].cond < 45 && c.comps[x].known - c.comps[x].cond > 8)[0],
        x = c.comps[k];
      x.known = x.cond;
      x.err = 5;
      mail(
        g,
        'Your garage',
        `${COMP[k].name}: that does not look right`,
        `You were moving the car and noticed a problem. ${COMP[k].low}. It is in worse shape than you thought.`,
        'bad',
      );
    },
  },
  {
    // Sponsors are small businesses.
    w: (g) => (g.sponsors.some((s) => s.deal) ? 0.25 : 0),
    run: (g) => {
      const s = pick(
        g,
        g.sponsors.filter((x) => x.deal),
      );
      s.deal = null;
      s.cooldown = g.day + 9999;
      mail(
        g,
        s.name,
        'We are closing',
        'We are shutting the doors at the end of the month. Thank you for carrying our name through the mud.',
        'bad',
      );
    },
  },
  {
    // Somebody you race against is short.
    w: (g) => (seller(g) ? 0.5 : 0),
    run: (g) => {
      const r = seller(g)!,
        n = int(g, 2, 4),
        tread = int(g, 62, 84),
        amt = Math.round((n * tread * 1.05) / 5) * 5;
      r.bank = bankOf(r) + amt;
      decide(
        g,
        `${r.name} is selling tires`,
        `They need the money for a head gasket. ${n} gravel tires, about ${tread}% tread, $${amt} for the lot.`,
        [
          {
            label: `Buy them, $${amt}`,
            fx: [
              { t: 'cash', amt: -amt, cat: 'Tires', memo: `${n} used tires from ${r.name}` },
              { t: 'tires', n, kind: 'gravel', tread },
            ],
          },
          { label: 'Not this time', fx: [] },
        ],
      );
    },
  },
  {
    // Good co-drivers get phone calls.
    w: (g) => (poach(g) ? 0.55 : 0),
    run: (g) => {
      const { p, r } = poach(g)!,
        until = g.day + int(g, 240, 330),
        stays = chance(g, clamp(p.rel / 115, 0.1, 0.85)),
        fee = 180;
      const go = { t: 'away' as const, id: p.id, until };
      decide(
        g,
        `${r.name} called ${p.name}`,
        `They need somebody to read notes for the rest of the season, in ${an(r.car)} that is quicker than yours. ${firstName(p)} told you before answering, which says something.`,
        [
          {
            label: 'Tell them to take it',
            note: 'They will remember that. Gone for most of a year',
            fx: [
              go,
              { t: 'rel', id: p.id, d: 8 },
              {
                t: 'mail',
                from: p.name,
                subject: 'Thank you',
                body: 'I learned to do this in your car. I will be back, and I will be insufferable.',
                tone: 'info',
              },
            ],
          },
          {
            label: 'Ask them to stay',
            note: p.rel >= 70 ? 'They probably will' : p.rel >= 45 ? 'It could go either way' : 'You have not known each other long',
            fx: stays
              ? [
                  { t: 'rel', id: p.id, d: -2 },
                  {
                    t: 'mail',
                    from: p.name,
                    subject: 'I said no to them',
                    body: 'They have a coffee machine in the trailer. I hope you understand what I gave up.',
                    tone: 'good',
                  },
                ]
              : [
                  go,
                  { t: 'rel', id: p.id, d: -6 },
                  {
                    t: 'mail',
                    from: p.name,
                    subject: 'I am going to do it',
                    body: 'It is a proper car and I would always wonder. I am sorry. Find somebody who does not get carsick.',
                    tone: 'bad',
                  },
                ],
          },
          ...(p.share > 0
            ? [
                {
                  label: 'Stop charging them for the seat',
                  note: `They stay, and you pay the ${Math.round(p.share * 100)}% of each entry they used to`,
                  fx: [
                    { t: 'share' as const, id: p.id, to: 0 },
                    { t: 'rel' as const, id: p.id, d: 5 },
                  ],
                },
              ]
            : [
                {
                  label: `Buy them a proper helmet, $${fee}`,
                  note: 'They stay',
                  fx: [
                    { t: 'cash' as const, amt: -fee, cat: 'Crew' as const, memo: `Helmet for ${p.name}` },
                    { t: 'rel' as const, id: p.id, d: 6 },
                  ],
                },
              ]),
        ],
      );
    },
  },
  {
    // Organisers remember volunteers.
    w: (g) => (g.fatigue < 60 ? 0.6 : 0),
    run: (g) =>
      decide(
        g,
        'A nearby club needs volunteers',
        'They are short of stage marshals for a Saturday event. You would stand in the woods with a radio for eleven hours.',
        [
          {
            label: 'Volunteer',
            note: 'Meet people, learn from watching',
            fx: [
              { t: 'rep', d: 2.2 },
              { t: 'fatigue', d: 6 },
              ...g.people
                .filter((p) => p.rel < 60)
                .slice(0, 5)
                .map((p) => ({ t: 'rel' as const, id: p.id, d: 5 })),
            ],
          },
          { label: 'Stay home and work on the car', fx: [] },
        ],
      ),
  },
];

export function maybeLife(g: GameState) {
  if (g.day < g.lifeDay || g.rally) return;
  // Before the first rally there is enough to learn without a story of its own every month.
  const first = green(g),
    links = first ? [] : linkedNow(g),
    ws = [...EVENTS.map((e) => e.w(g)), ...links.map((x) => x.w)],
    sum = ws.reduce((a, b) => a + b, 0);
  let x = range(g, 0, sum);
  for (let i = 0; i < ws.length; i++) {
    x -= ws[i];
    if (x < 0) {
      if (i < EVENTS.length) EVENTS[i].run(g);
      else runLinked(g, links[i - EVENTS.length].x);
      break;
    }
  }
  g.lifeDay = g.day + int(g, 24, 52) * (first ? 2 : 1);
}
export const creditLimit = K.creditLimit;
