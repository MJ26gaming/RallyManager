import { type ClassKey, COMP, type CompKey, COMPS } from '../../data/cars';
import { crunch, starved } from '../body';
import { gain } from '../career';
import { post } from '../core';
import { splash } from '../look';
import { eventOf } from '../plan';
import { chicane, jumpStart } from '../protest';
import { chance, clamp, int, norm, pick, rand, range } from '../rng';
import { cycles } from '../rubber';
import { faultsOf, weekendClass } from '../tech';
import { brandPunct, brandWear } from '../tires';
import { transitTrouble } from '../transit';
import type { Aggro, Car, GameState, Rally, Stage } from '../types';
import { model, wearRate } from '../vehicles';
import { bend, cornerWear } from '../wheels';
import { AGGRO, clock, entryOf, rcar, say } from './base';
import { startLoop, takenTires } from './fitting';
import { onPaper } from './fight';
import { incidentRisk, mechRisk, paceFactors, ruts, SETTING, setWear, skyOf, strange, surfKey, going, ground } from './pace';
import { stall, turn } from './snag';
import { autoAssign, byNeed, doService, openService } from './service';
import { comeback } from './rejoin';
import { finishOut } from './finish';

/* Running a stage. */

const CANCELLED = [
  'Spectators had parked past the marshal line and would not move in time. The stage was cancelled and you drove it at road speed.',
  'A car ahead blocked the road. Everyone is fine. The stage was cancelled and the field was sent around.',
  'There were not enough radio operators to cover the stage, so it was cancelled.',
  'A logging truck was found on a stage that was meant to be closed. Cancelled, and the right call.',
];
const MECH_TXT: Record<CompKey, string[]> = {
  engine: [
    'The engine dropped a cylinder and picked it up again a mile later.',
    'Misfire above five thousand.',
    'Oil pressure flickers in left-handers.',
  ],
  drivetrain: [
    'Third gear has left the building.',
    'The clutch is slipping out of hairpins.',
    'A new noise from the gearbox, and it is not a shy one.',
  ],
  suspension: [
    'A strut blew. The rear is hopping through the corners.',
    'Something in the front suspension has bent and the wheel sits crooked.',
    'A control arm bushing has torn out.',
  ],
  brakes: [
    'The brake pedal went to the floor once. Once was enough.',
    'A front caliper is dragging and smoking.',
    'Strong vibration under braking.',
  ],
  cooling: [
    'Temperature is into the red. Heater on full, windows down.',
    'Steam from under the hood at the stop control.',
    'The fan has quit and the needle is climbing.',
  ],
  steering: ['An axle is clicking loudly and flinging grease.', 'The steering wheel is no longer centered.', 'A wheel bearing is howling.'],
  chassis: ['Something underneath is dragging.', 'The hood pins let go and the windshield is cracked.', 'A strut tower is visibly moving.'],
};
function damage(c: Car, k: CompKey, amt: number) {
  const x = c.comps[k];
  x.cond = clamp(x.cond - amt, 0, 100);
  x.known = clamp(x.known - amt * 0.6, 5, 100);
  x.err = Math.min(30, x.err + amt * 0.35);
}
export function runStage(g: GameState, aggro: Aggro) {
  const r = g.rally!,
    st = r.stages[r.next],
    c = rcar(g),
    m = model(c),
    ev = eventOf(g, entryOf(g)),
    A = AGGRO[aggro],
    w = skyOf(r, st);
  if (r.phase !== 'stage' || r.snag) return;
  r.aggro = aggro;
  if (!r.results.length) r.paper ??= onPaper(g).pos;
  if (chance(g, 0.02)) {
    if (scratchTime(g, st, aggro)) {
      advance(g);
      return;
    }
    // Nobody got through, so nobody's total moves.
    for (const x of r.field) x.times.push(null);
    r.results.push({ n: st.n, time: null, pos: 0, gap: 0, aggro, note: 'cancelled', lines: [pick(g, CANCELLED)] });
    advance(g);
    return;
  }
  const lines: string[] = [];
  const sk = surfKey(st, w),
    pct = paceFactors(g, st, aggro).reduce((s, f) => s + f.v, 0);
  const wobble = norm(g) * (1.5 - g.skills.consistency / 110);
  let time = st.base * (1 + (pct + wobble) / 100) * ground(g, st);
  const clean = time;
  let crash = 0;
  for (const t of [jumpStart(g, st.n), st.chicane && chicane(g, st.chicane, st.n)]) if (t) lines.push(t);
  // Wear on the car and tires.
  const symp = 1.12 - g.skills.sympathy / 420;
  for (const k of COMPS) {
    const x = c.comps[k],
      d =
        ((wearRate(c, k, { rough: ev.rough, sand: st.surface === 'sand' ? 1 : 0, hot: Math.max(0, r.roadTemp - 75) / 30 }) * st.miles) /
          100) *
        A.wear *
        symp *
        setWear(r, k) *
        (k === 'cooling' ? starved(c) : 1) *
        range(g, 0.7, 1.35);
    x.cond = clamp(x.cond - d);
    x.known = clamp(x.known - d * range(g, 0.7, 1.1), 5, 100);
    x.err = Math.min(22, x.err + d * 0.32);
    x.miles += st.miles;
  }
  c.stageMiles += st.miles;
  splash(c, st.miles, skyOf(r, st) !== 'dry', st.surface === 'tarmac');
  const mounted = r.mounted.map((id) => g.tires.find((t) => t.id === id)!);
  for (const [i, t] of mounted.entries()) {
    t.heat = cycles(t) + 1;
    const mis = t.kind === 'winter' ? (sk === 'snow' ? 1 : 2.4) : 1,
      base = sk === 'snow' ? 34 : sk === 'sand' ? 32 : sk === 'tarmac' ? 74 : 40 + ev.rough * 5;
    t.tread = Math.max(
      0,
      t.tread -
        (st.miles / 100) *
          base *
          cornerWear(c.model, i) *
          m.tireWear *
          mis *
          brandWear(t) *
          A.wear *
          (1 + c.twist * 0.012) *
          (w === 'wet' ? 0.82 : 1) *
          range(g, 0.85, 1.15),
    );
  }
  const sound = COMPS.map((k) => c.comps[k].cond),
    straight = c.twist;
  // Off-road excursions.
  if (chance(g, incidentRisk(g, st, aggro))) {
    const heavy = { preserve: 0.45, conservative: 0.7, normal: 1, push: 1.25, max: 1.6 }[aggro] * (ev.speed / 55);
    const x = (rand(g) / heavy) * (1 + (g.skills.judgment - 40) * 0.004);
    const side = pick(g, ['front left', 'front right', 'left side', 'right rear', 'nose']);
    if (x < 0.03) crash = 5;
    else if (x < 0.13) crash = 4;
    else if (x < 0.27) crash = 3;
    else if (x < 0.5) crash = 2;
    else crash = 1;
    if (sk === 'snow' && crash > 2 && chance(g, 0.45)) crash = 2;
    crunch(g, c, side, crash);
    if (crash === 1) {
      const s = range(g, 7, 38);
      time += s;
      lines.push(
        pick(g, [
          `A half spin at a junction cost about ${s.toFixed(0)} seconds.`,
          `Overshot a tight right and had to find reverse. Around ${s.toFixed(0)} seconds gone.`,
          `Ran wide through the grass and collected a ditch reflector. ${s.toFixed(0)} seconds.`,
        ]),
      );
      if (chance(g, 0.4)) damage(c, 'chassis', range(g, 0.5, 2));
    }
    if (crash === 2) {
      const s = range(g, 45, 330);
      time += s;
      damage(c, 'chassis', range(g, 1, 4));
      damage(c, pick(g, ['steering', 'suspension', 'cooling'] as CompKey[]), range(g, 4, 13));
      lines.push(
        sk === 'snow'
          ? `Buried in a snowbank for ${clock(s)} until spectators pushed you out.`
          : `Off into the ditch on the ${side}. ${clock(s)} lost before spectators had you back on the road. Cosmetic damage, mostly.`,
      );
    }
    if (crash === 3) {
      const s = range(g, 60, 420);
      time += s;
      const hit = pick(g, [
        ['suspension', 'steering'],
        ['cooling', 'suspension'],
        ['steering', 'brakes'],
      ] as CompKey[][]);
      for (const k of hit) damage(c, k, range(g, 16, 40));
      damage(c, 'chassis', range(g, 7, 19));
      c.twist = Math.round(clamp(c.twist + range(g, 3, 12), 0, 60));
      lines.push(
        `You hit a bank hard with the ${side}. ${COMP[hit[0]].name.toLowerCase()} and ${COMP[hit[1]].name.toLowerCase()} took the impact, and the car sits crooked.`,
      );
    }
    if (crash === 4) {
      for (const k of COMPS) if (chance(g, 0.6)) damage(c, k, range(g, 18, 48));
      damage(c, 'chassis', range(g, 26, 46));
      c.twist = Math.round(clamp(c.twist + range(g, 12, 32), 0, 60));
      c.hold = c.hold || c.comps.chassis.cond < 48;
      if (!faultsOf(c).some((f) => f.id === 'belts')) c.faults = [...faultsOf(c), { id: 'belts', known: true }];
      lines.push('The harnesses have to be replaced after a hit like that.');
      if (chance(g, 0.3) && !faultsOf(c).some((f) => f.id === 'seat')) c.faults = [...faultsOf(c), { id: 'seat', known: false }];
    }
    if (crash === 5) {
      for (const k of COMPS) damage(c, k, range(g, 12, 50));
      c.comps.chassis.cond = 3;
      c.comps.chassis.known = 5;
      c.twist = 60;
      c.totalled = true;
      c.hold = true;
    }
    if (crash >= 3) {
      const n = bend(g, r, entryOf(g), crash === 3 ? 2 : 4, 0.6);
      if (n) lines.push(`${n} wheel${n > 1 ? 's' : ''} bent.`);
    }
    if (crash) {
      const m = model(c);
      r.damage =
        (r.damage ?? 0) +
        COMPS.reduce((a, k, i) => a + (Math.max(0, sound[i] - c.comps[k].cond) / 100) * m.parts[k], 0) +
        Math.max(0, c.twist - straight) * 45;
    }
    if (crash >= 4) {
      const txt =
        crash === 5
          ? pick(g, [
              'Flat over a crest, the car hooked a rut and rolled five times into the trees. You both climbed out. The shell is finished.',
              'You were a foot wide in the fastest corner of the day and a tree did not move. You are both fine. The car is not.',
            ])
          : pick(g, [
              `A big one. The ${side} caught a stump and the car went onto its roof. Everyone is OK.`,
              `Off at speed, hard into the trees with the ${side}. The stage was stopped while they got you clear.`,
            ]);
      lines.push(txt);
      c.history.push({ day: g.day, text: crash === 5 ? `Written off on SS${st.n}, ${ev.name}.` : `Major crash on SS${st.n}, ${ev.name}.` });
      if (chance(g, crash === 5 ? 0.4 : 0.18)) {
        post(g, 'Medical', -int(g, 350, 1400), 'Emergency room visit', { entry: r.entry });
        g.fatigue = clamp(g.fatigue + 15);
        lines.push('A precautionary trip to the ER came back clear.');
      }
      settleStage(g, null, lines, aggro);
      g.skills.consistency = clamp(g.skills.consistency - 1.2);
      finishOut(g, 'crashed', crash === 5 ? `Car written off on SS${st.n}` : `Crashed on SS${st.n}`);
      return;
    }
  }
  // Punctures.
  const treadMin = Math.min(...mounted.map((t) => t.tread));
  const pun =
    1 -
    Math.exp(
      -(st.miles / 100) *
        brandPunct(mounted) *
        SETTING[r.setup ?? 'std'].punct *
        (sk === 'snow' ? 0.035 : 0.15) *
        (ev.rough / 5) ** 1.3 *
        (0.92 + 0.16 * ruts(st)) *
        (treadMin < 15 ? 3 : treadMin < 35 ? 1.7 : 1) *
        Math.sqrt(A.risk),
    );
  let snag: Rally['snag'] = null;
  if (chance(g, pun)) {
    const t = [...mounted].sort((a, b) => a.tread - b.tread)[chance(g, 0.6) ? 0 : 1];
    t.status = chance(g, 0.45) ? 'dead' : 'flat';
    const spare = r.carried.map((id) => g.tires.find((x) => x.id === id)!).find((x) => x && x.status === 'ok');
    if (spare) {
      const s = range(g, 125, 230) - g.skills.mechanic * 0.5 + (r.codriver.name ? 0 : 40);
      time += s;
      r.mounted = r.mounted.map((id) => (id === t.id ? spare.id : id));
      r.carried = r.carried.filter((id) => id !== spare.id);
      lines.push(
        `Puncture ${(st.miles * range(g, 0.2, 0.8)).toFixed(1)} miles in. You changed the wheel in ${clock(s)}.${bend(g, r, entryOf(g), 1, 0.3) ? ' The old one is no longer round.' : ''}`,
      );
    } else {
      bend(g, r, entryOf(g), 1, 0.9);
      time += st.miles * 14;
      snag = { kind: 'puncture', stage: st.n, text: 'A flat tire and nothing left to swap it for. You drove out on the rim.' };
      damage(c, 'suspension', range(g, 4, 10));
      lines.push(snag.text);
    }
  }
  // Mechanical trouble. At most one new failure per stage.
  if (!snag) {
    const order = [...COMPS].sort(() => rand(g) - 0.5);
    for (const k of order) {
      if (!chance(g, mechRisk(g, st, aggro, k))) continue;
      const x = rand(g),
        text = pick(g, MECH_TXT[k]),
        limping = r.limp[k];
      damage(c, k, range(g, 10, 26));
      if (x < (limping ? 0.2 : 0.55)) {
        r.limp[k] = (limping ?? 0) + range(g, 1.5, 5);
        time += range(g, 3, 20);
        lines.push(text);
        snag = { kind: 'mech', comp: k, stage: st.n, text };
      } else {
        snag = { kind: 'stuck', comp: k, stage: st.n, text };
        lines.push(`${text} The car stopped at the side of the road.`);
      }
      break;
    }
  }
  if (!lines.length)
    lines.push(
      pick(
        g,
        wobble < -1
          ? ['Everything clicked. The notes and the road agreed for once.', 'Your best rhythm of the weekend.']
          : wobble > 1.2
            ? [
                'Untidy. Two or three moments you will think about on the drive home.',
                'You never found a rhythm and braked early everywhere.',
              ]
            : [
                'Clean run, no drama.',
                'Tidy stage. The car feels the same as it did at the start.',
                r.codriver.name
                  ? 'Solid. Your co-driver said nothing except notes, which is a compliment.'
                  : 'Solid. You talked to yourself the whole way and nobody complained.',
              ],
      ),
    );
  settleStage(g, time, lines, aggro, time - clean);
  gain(g, sk === 'snow' ? 'snow' : sk === 'tarmac' ? 'tarmac' : 'gravel', st.miles * 0.034);
  gain(g, 'control', st.miles * 0.023);
  gain(g, 'notes', st.miles * 0.024);
  gain(g, 'consistency', st.miles * (aggro === 'max' ? 0 : 0.018));
  gain(g, 'sympathy', st.miles * 0.011);
  gain(g, 'stamina', st.miles * 0.014);
  gain(g, 'judgment', st.miles * (aggro === 'max' ? 0.004 : 0.014));
  gain(g, 'adapt', st.miles * (strange(r, st) ? 0.05 : 0.006));
  gain(g, 'setup', st.miles * (r.setup && r.setup !== 'std' ? 0.02 : 0.012));
  if (w === 'wet') gain(g, 'wet', st.miles * 0.045);
  g.fatigue = clamp(g.fatigue + st.miles * 0.055 * (1.25 - g.skills.stamina / 180) * (aggro === 'max' ? 1.5 : 1));
  if (snag) {
    r.snag = snag;
    r.phase = 'snag';
    return;
  }
  advance(g);
}
const STOPPED = [
  'A car on its side blocked the road before you started. Everyone is fine.',
  'The stage was stopped for a medical car. It turned out to be a sprained wrist.',
  'A tree came down across the road after the first cars.',
];
/** Stopped partway: the cars still waiting all get the slowest time set before the stoppage, leaving out a freak one. */
function scratchTime(g: GameState, st: Stage, aggro: Aggro): boolean {
  const r = g.rally!,
    w = skyOf(r, st),
    mult = going(w),
    mine = paceFactors(g, st, 'normal').reduce((s, f) => s + f.v, 0);
  // Cars go in seeded order, so who was waiting depends on who started behind the trouble.
  const at = (id: string) => r.order?.indexOf(id) ?? -1,
    alive = r.field.filter((x) => !x.out).sort((a, b) => (r.order ? at(a.id) - at(b.id) : a.pace - b.pace)),
    ahead = alive.filter((x) => (r.order ? at(x.id) < at('you') : x.pace < mine)).length;
  if (ahead < 2) return false;
  const ran = alive
      .slice(0, int(g, 2, ahead))
      .map((x) => ({ x, t: st.base * mult * (1 + (x.pace + norm(g) * (1.8 - x.skill / 110)) / 100) })),
    by = ran.map((a) => a.t).sort((a, b) => b - a),
    given = by[0] > by[1] * 1.15 ? by[1] : by[0];
  for (const x of r.field) {
    if (x.out) {
      x.times.push(null);
      continue;
    }
    const t = ran.find((a) => a.x === x)?.t ?? given;
    x.times.push(t);
    x.total += t;
  }
  r.total += given;
  const pool = r.field.filter((x) => x.cls === weekendClass(g) && !x.out).map((x) => x.times[x.times.length - 1]!);
  r.results.push({
    n: st.n,
    time: given,
    pos: 1 + pool.filter((t) => t < given).length,
    gap: given - Math.min(given, ...pool),
    aggro,
    place: placeNow(g),
    note: 'given',
    lines: [
      `${pick(g, STOPPED)} You drove through at road speed, and everyone who was waiting got the same time as the slowest car to finish.`,
    ],
  });
  return true;
}
export function settleStage(g: GameState, time: number | null, lines: string[], aggro: Aggro, lost = 0) {
  const r = g.rally!,
    st = r.stages[r.next],
    w = skyOf(r, st),
    cls = weekendClass(g);
  const mult = going(w),
    was = classNow(g);
  for (const x of r.field) {
    if (x.out) {
      x.times.push(null);
      continue;
    }
    if (chance(g, (st.miles / 100) * (0.5 - x.reliab * 0.0036) * (w === 'ice' || w === 'snow' ? 1.15 : 1))) {
      x.out = true;
      x.outAt = r.next;
      x.times.push(null);
      continue;
    }
    let t = st.base * mult * (1 + (x.pace + norm(g) * (1.8 - x.skill / 110)) / 100);
    if (chance(g, st.miles * 0.0042)) t += range(g, 10, 260);
    x.times.push(t);
    x.total += t;
  }
  if (time !== null) r.total += time;
  const pool = r.field.filter((x) => x.cls === cls && x.times[x.times.length - 1] !== null).map((x) => x.times[x.times.length - 1]!);
  const best = Math.min(...pool, time ?? Infinity),
    pos = time === null ? 0 : 1 + pool.filter((t) => t < time).length;
  const fight = time === null ? null : duel(g, was, time);
  if (fight) lines.push(fight);
  r.results.push({
    n: st.n,
    time,
    pos,
    gap: time === null ? 0 : time - best,
    lines,
    aggro,
    ...(lost >= 5 ? { lost } : {}),
    ...(time === null ? {} : { place: placeNow(g) }),
  });
}
/** Time lost after the clock stopped, at the roadside. The stage is not settled until you are moving again. */
export function addTime(g: GameState, lost: number): string {
  const r = g.rally!,
    res = r.results[r.results.length - 1],
    was = res.place;
  r.total += lost;
  if (res.time !== null) {
    res.time += lost;
    res.gap += lost;
    res.lost = (res.lost ?? 0) + lost;
    res.pos = 1 + r.field.filter((x) => x.cls === weekendClass(g) && (x.times[x.times.length - 1] ?? Infinity) < res.time!).length;
    res.place = placeNow(g);
  }
  return was && res.place && res.place > was ? ` That drops you to P${res.place} in class.` : '';
}
/** Your place in class. A tie goes to the other car, here and in the standings. */
const placeNow = (g: GameState) => classNow(g).ahead.length + 1;
/** The class as it stands, without you in it. */
const classNow = (g: GameState) => {
  const r = g.rally!,
    cls = weekendClass(g),
    mine = r.total + r.penalties,
    xs = r.field.filter((x) => x.cls === cls && !x.out).sort((a, b) => a.total - b.total);
  return { xs, ahead: xs.filter((x) => x.total <= mine) };
};
/** Your place now against the last time you stopped, or against the first stage of this run if you have not stopped yet. */
export function moved(r: Pick<NonNullable<GameState['rally']>, 'results' | 'ranFrom'>): { up: number; word: string } {
  const x = r.results[r.results.length - 1],
    from = r.ranFrom ?? r.results.length - 1,
    was =
      r.results
        .slice(0, from)
        .reverse()
        .find((y) => y.place) ?? r.results.slice(from, -1).find((y) => y.place);
  if (!was || !x.place) return { up: 0, word: x.n === 1 ? 'After the first stage' : `After ${x.n} stages` };
  const up = was.place! - x.place;
  return { up, word: up ? `${up > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(up)} since SS${was.n}` : `Same as after SS${was.n}` };
}
/** What the stage did to the fight you are in. Nothing on the first stage, when there is no fight yet. */
function duel(g: GameState, was: ReturnType<typeof classNow>, time: number): string | null {
  const r = g.rally!,
    now = classNow(g);
  if (r.next < 1 || !now.xs.length) return null;
  const p = now.ahead.length + 1,
    before = was.ahead.length + 1,
    passed = was.ahead.find((x) => !x.out && !now.ahead.includes(x)),
    lost = now.ahead.find((x) => !was.ahead.includes(x)),
    gone = was.ahead.find((x) => x.out);
  if (p < before && passed) return `Up to P${p} in class, past ${passed.name}.`;
  if (p < before && gone)
    return [
      `${gone.name} has stopped. P${p} in class.`,
      `You passed ${gone.name}'s ${gone.car}, parked with the triangles out. P${p} in class.`,
      `P${p} in class, because ${gone.name} did not reach the finish.`,
    ][(r.next + gone.name.length) % 3];
  if (p > before && lost) return `${lost.name} is past you. P${p} in class.`;
  const x = now.ahead[now.ahead.length - 1] ?? now.xs[0],
    d = time - x.times[x.times.length - 1]!,
    gap = Math.abs(r.total + r.penalties - x.total);
  if (gap > 180) return null;
  return p === 1
    ? `You lead the class by ${gap.toFixed(1)} seconds from ${x.name}, who ${d < 0 ? `lost ${(-d).toFixed(1)} to you there` : `took ${d.toFixed(1)} back`}.`
    : d < 0
      ? `You took ${(-d).toFixed(1)} seconds out of ${x.name}, ${gap.toFixed(1)} ahead.`
      : `${x.name} pulled ${d.toFixed(1)} seconds on you, and is ${gap.toFixed(1)} ahead.`;
}
export function standings(g: GameState, cls?: ClassKey) {
  const r = g.rally!,
    c = rcar(g),
    mine = model(c);
  const rows = r.field
    .filter((x) => !cls || x.cls === cls)
    .map((x) => ({ name: x.name, car: x.car, cls: x.cls, time: x.out ? null : x.total, you: false, dq: !!x.dq, id: x.id }));
  rows.push({
    name: g.driver,
    car: mine.short,
    cls: weekendClass(g),
    time: r.out ? null : r.total + r.penalties,
    you: true,
    dq: r.out?.result === 'dq',
    id: 'you',
  });
  return rows.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
}
export function advance(g: GameState) {
  const r = g.rally!,
    was = r.stages[r.next].loop;
  r.next++;
  if (r.next >= r.stages.length) {
    finishOut(g, 'finished', '');
    return;
  }
  if (r.stages[r.next].loop !== was && stall(g)) return;
  onward(g);
}
/** Everything between one stage and the next, once the car is moving. */
export function onward(g: GameState) {
  const r = g.rally!,
    was = r.stages[r.next - 1].loop,
    slip = transitTrouble(g);
  if (slip) {
    r.penalties += slip.s;
    say(r, `Transit to SS${r.stages[r.next].n}`, slip.t, 'bad');
  }
  turn(g);
  comeback(g, r.next);
  if (r.stages[r.next].loop !== was) openService(g, was);
  else r.phase = 'stage';
}
/** Runs stages until something needs the player. Uses the same steps as driving them one by one. */
export function drive(g: GameState, far: 'stage' | 'loop' | 'trouble') {
  const r = g.rally!;
  r.ranFrom = r.results.length;
  delete r.why;
  for (let i = 0; i < 99; i++) {
    if (r.phase === 'loop') {
      if (i && far !== 'trouble') return;
      const left = takenTires(g).filter((t) => t.status === 'ok' && t.tread > 15).length;
      if (i && left < 4) {
        r.why = 'You are running out of good tires.';
        return;
      }
      startLoop(g);
    } else if (r.phase === 'stage') {
      const c = rcar(g),
        was = COMPS.map((k) => c.comps[k].known),
        twist = c.twist,
        spares = r.carried.length;
      runStage(g, r.aggro);
      if (far === 'stage') return;
      if (r.phase !== 'stage') continue;
      if (c.twist > twist || COMPS.some((k, n) => was[n] - c.comps[k].known > 9)) {
        r.why = 'The car took a hit. Decide how hard to drive the rest of the loop.';
        return;
      }
      if (r.carried.length < spares && !r.carried.length) {
        r.why = 'That was your last spare. Another puncture will cost you.';
        return;
      }
    } else if (r.phase === 'service') {
      autoAssign(g);
      if (far !== 'trouble') return;
      const bad = byNeed(g, 'must');
      if (bad.length) {
        r.why = 'The car needs a decision from you at this service.';
        return;
      }
      doService(g);
    } else return;
  }
}
