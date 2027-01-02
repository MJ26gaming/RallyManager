import { isOpen } from './unfold';
import type { ClassKey } from '../data/cars';
import { car as getCar, canPay, post, refuse } from './core';
import { chance, clamp, hash, int, pick, range } from './rng';
import { eventOf } from './plan';
import { note } from './rivals';
import { expel, illegal, strictness, weekendClass } from './tech';
import type { GameState, Racer, Rival } from './types';

/* After the finish the provisional results go up, and for half an hour anybody may object to them. */
export const FEE = { regional: 100, national: 250 };
const entry = (g: GameState) => g.entries.find((e) => e.id === g.rally!.entry)!;
export const protestFee = (g: GameState) => FEE[entry(g).level];
const roll = (g: GameState, what: string) => ({ rng: hash(`${g.seed}|${what}|${g.rally!.entry}`) });
const rival = (g: GameState, id: string) => g.rivals.find((r) => r.id === id);
const log = (g: GameState, t: string, tone?: 'good' | 'bad') => {
  g.rally!.log.push({ h: 'Notice board', t, tone });
};

/* ---------- Other people's cars ---------- */
const DIRTY: Record<ClassKey, number> = { L2WD: 0.06, O2WD: 0.03, NA4WD: 0.03, L4WD: 0.07, O4WD: 0.03, RC2: 0.01 };
/** Percent quicker, for a rival with something to hide. */
export const EDGE = 1.1;
/** Whether a rival's car breaks a rule this season. The player never sees this directly. */
export function dirty(g: GameState, r: Pick<Rival, 'id' | 'cls' | 'national' | 'caught'>, season: number) {
  if (r.caught !== undefined && season <= r.caught + 1) return false;
  return chance({ rng: hash(`${g.seed}|legal|${r.id}|${season}`) }, DIRTY[r.cls] * (r.national ? 0.5 : 1));
}
const WORD = [
  'Their crew closed the trailer door when you walked up.',
  'Two people have asked you, separately, how that car pulls so hard out of hairpins.',
  'They asked to have the car weighed last, and then asked again.',
  'Somebody heard them say the word “ported” and then stop talking.',
  'The hood has been shut all weekend, and they drove through two services like that.',
];
/** What people say about a car. Usually right to wonder, often wrong. */
export function word(g: GameState, x: Racer): string | null {
  const r = rival(g, x.id);
  if (!r) return null;
  const h = { rng: hash(`${g.seed}|word|${g.rally!.entry}|${x.id}`) };
  return chance(h, dirty(g, r, entry(g).season) ? 0.62 : 0.05) ? pick(h, WORD) : null;
}
const exclude = (g: GameState, x: Racer) => {
  x.out = true;
  x.dq = true;
  const r = rival(g, x.id),
    e = entry(g);
  if (r) {
    r.caught = e.season;
    note(r, e.season, `Excluded from ${eventOf(g, e).name}. The ${x.car} was not legal.`);
  }
};

/* ---------- The provisional results ---------- */
/** Called once, when the player reaches the finish. */
export function openBoard(g: GameState) {
  const r = g.rally!,
    e = entry(g),
    h = roll(g, 'board'),
    cls = weekendClass(g);
  if (r.board) return;
  r.board = {};
  const order = () => r.field.filter((x) => x.cls === cls && !x.out).sort((a, b) => a.total - b.total);
  // The inspectors pick cars of their own.
  const s = strictness(g, e),
    odds = s > 0.9 ? 0.45 : s > 0.65 ? 0.2 : 0.06;
  for (const x of order().slice(0, 3)) {
    const v = rival(g, x.id);
    if (v && dirty(g, v, e.season) && chance(h, odds)) {
      exclude(g, x);
      log(g, `${x.name} is excluded. The inspectors took the ${x.car} apart and did not like what was in it.`);
    }
  }
  // Somebody types the times in by hand.
  const timed = r.results.filter((x) => x.time !== null && !x.note);
  if (timed.length && chance(h, 0.06) && isOpen(g, 'protest')) {
    const x = pick(h, timed),
      secs = chance(h, 0.6) ? pick(h, [10, 20, 30, 60]) : -pick(h, [10, 20, 30]);
    if (x.time! + secs > 0) {
      x.time! += secs;
      r.total += secs;
      r.board.error = { n: x.n, secs, state: 'open' };
    }
  }
  // Somebody you beat may want a look at your car.
  const c = getCar(g, e.car)!,
    mine = r.total + r.penalties,
    behind = order().filter((x) => x.total > mine),
    ahead = order().length - behind.length,
    big = ahead < 3 && order().length >= 3,
    bad = illegal(c, cls).length;
  const who = behind.find((x) => (rival(g, x.id)?.grudge ?? 0) > 0) ?? (big ? behind[0] : undefined),
    v = who && rival(g, who.id);
  if (
    v &&
    isOpen(g, 'protest') &&
    chance(h, (0.012 + Math.min(3, bad) * 0.09 + ((v.grudge ?? 0) > 0 ? 0.16 : 0)) * ((v.pal ?? 0) > 20 ? 0.2 : 1))
  )
    r.board.against = { by: v.id, state: 'open' };
}

/* ---------- Your protest ---------- */
export const canProtest = (g: GameState) => {
  const r = g.rally!;
  return r.phase === 'finish' && !r.out && !!r.board && !r.board.filed && isOpen(g, 'protest');
};
export function protest(g: GameState, id: string): boolean {
  const r = g.rally!,
    x = r.field.find((y) => y.id === id),
    v = rival(g, id),
    e = entry(g),
    fee = protestFee(g),
    h = roll(g, `protest|${id}`);
  if (!canProtest(g)) refuse('The time for protests has passed.');
  if (!x || !v || x.out || x.cls !== weekendClass(g)) return refuse('You can only protest a classified car in your own class.');
  if (!canPay(g, fee)) refuse('You cannot cover the protest fee.');
  post(g, 'Event sundries', -fee, `Protest fee, against ${x.name}`, { entry: e.id });
  const ok = dirty(g, v, e.season) && chance(h, 0.88);
  r.board!.filed = { who: id, ok };
  v.grudge = (v.grudge ?? 0) + 1;
  if (ok) {
    exclude(g, x);
    v.pal = 0;
    post(g, 'Refund', fee, 'Protest upheld, fee returned', { entry: e.id });
    g.rep = clamp(g.rep + 0.5);
    log(
      g,
      `Protest upheld. ${x.name}'s ${x.car} was not legal, and they are out of the results. You have your fee back. Half the service park thanked you, and the other half got quieter.`,
      'good',
    );
    return true;
  }
  g.vexed = (g.vexed ?? 0) + 1;
  v.pal = clamp((v.pal ?? 0) - 25);
  g.rep = clamp(g.rep - (g.vexed > 1 ? 5 : 2.5));
  log(
    g,
    `Protest rejected. The ${x.car} is legal as far as anyone can measure, and the stewards keep your $${fee}. ${x.name} put the engine back together while looking at you.${g.vexed > 1 ? ' This is not your first. The stewards used the phrase “bad faith” in writing.' : ''}`,
    'bad',
  );
  return false;
}

/* ---------- Mistakes in the times ---------- */
const settle = (g: GameState) => {
  const r = g.rally!,
    x = r.board!.error!,
    s = r.results.find((y) => y.n === x.n)!;
  s.time! -= x.secs;
  r.total -= x.secs;
  x.state = 'fixed';
};
const open = (g: GameState) => {
  const x = g.rally?.board?.error;
  return x && (x.state === 'open' || x.state === 'void') ? x : refuse('There is nothing to query.');
};
/** An inquiry is free. Owning up to a mistake in your favor goes the same way. */
export function inquire(g: GameState) {
  const x = open(g);
  if (x.state !== 'open') refuse('They have already answered that one.');
  if (x.secs < 0) {
    settle(g);
    g.rep = clamp(g.rep + 1.5);
    log(
      g,
      `You told them SS${x.n} was wrong in your favor. The scorer looked at you for a while, then fixed it, then told everybody.`,
      'good',
    );
    return;
  }
  if (chance(roll(g, 'inquiry'), 0.8)) {
    settle(g);
    log(g, `The time card says what you said it did. SS${x.n} is corrected, and you have your ${x.secs} seconds back.`, 'good');
  } else {
    x.state = 'void';
    log(g, `Your inquiry about SS${x.n} came back marked void. You could still protest it.`, 'bad');
  }
}
export function protestTime(g: GameState) {
  const x = open(g),
    fee = protestFee(g);
  if (x.state !== 'void') refuse('Ask first. That part is free.');
  if (!canPay(g, fee)) refuse('You cannot cover the protest fee.');
  post(g, 'Event sundries', -fee, `Protest fee, SS${x.n} time`, { entry: g.rally!.entry });
  if (chance(roll(g, 'times'), 0.65)) {
    settle(g);
    post(g, 'Refund', fee, 'Protest upheld, fee returned', { entry: g.rally!.entry });
    log(g, `The stewards pulled the start and finish logs for SS${x.n}. You were right. ${x.secs} seconds back, and the fee.`, 'good');
  } else {
    x.state = 'lost';
    log(
      g,
      `The stewards prefer the finish crew's handwriting to ${g.rally?.codriver.name ? "your co-driver's" : 'yours'}. The time for SS${x.n} stands.`,
      'bad',
    );
  }
}

/* ---------- A protest against you ---------- */
const accuser = (g: GameState) => {
  const a = g.rally?.board?.against;
  if (!a || a.state !== 'open') return refuse('Nobody has protested you.');
  return { a, v: rival(g, a.by)! };
};
export function openHood(g: GameState) {
  const { a, v } = accuser(g),
    r = g.rally!,
    e = entry(g),
    c = getCar(g, e.car)!,
    bad = illegal(c, weekendClass(g));
  g.fatigue = clamp(g.fatigue + 4);
  if (bad.length && chance(roll(g, 'hood'), 0.88)) {
    a.state = 'guilty';
    r.out = { result: 'dq', why: expel(g, e, c, bad, `${v.name} protested your car, and the stewards agreed`) };
    log(g, `They found it in eleven minutes. ${v.name} did not stay to watch.`, 'bad');
    return;
  }
  a.state = 'clean';
  g.rep = clamp(g.rep + 1);
  if (v.grudge) v.grudge--;
  log(
    g,
    bad.length
      ? `Two hours with the hood up, and they found nothing. You do not know how. ${v.name} paid $${protestFee(g)} for that.`
      : `Two hours with the hood up, and everything is legal. ${v.name} paid $${protestFee(g)} to help you find a missing 10 mm socket.`,
    'good',
  );
}
/** Load up before anybody looks. The result goes, and the questions mostly go with it. */
export function slipAway(g: GameState) {
  const { a, v } = accuser(g);
  a.state = 'left';
  g.rep = clamp(g.rep - 4);
  g.rally!.out = { result: 'dq', why: 'Left before the protest was heard' };
  log(g, `You were on the highway before the meeting. Judgement went to ${v.name} by default.`, 'bad');
}
/** Anything still on the board when you drive home. */
export function closeBoard(g: GameState): string[] {
  const r = g.rally!,
    b = r.board;
  if (!b) return [];
  if (b.against?.state === 'open') openHood(g);
  const x = b.error,
    h = roll(g, 'late');
  if (x?.state === 'open' && x.secs < 0 && chance(h, 0.35)) {
    settle(g);
    g.rep = clamp(g.rep - 2.5);
    log(
      g,
      `Somebody noticed the mistake on SS${x.n}, and that you had said nothing. It was corrected by email, with everyone copied in.`,
      'bad',
    );
  } else if (x?.state === 'open' && x.secs > 0)
    log(
      g,
      `On the way home ${g.rally?.codriver.name ? 'your co-driver' : 'you'} added it up. SS${x.n} was scored ${x.secs} seconds too slow, and the time to say so is over.`,
      'bad',
    );
  return r.log.filter((l) => l.h === 'Notice board').map((l) => l.t);
}
/** Whether the inspectors have already been through the car. */
export const lookedAt = (g: GameState) => g.rally?.board?.against?.state === 'clean';

/* ---------- Appeals against a penalty ---------- */
export type Call = NonNullable<NonNullable<GameState['rally']>['calls']>[number];
export const CALL: Record<Call['kind'], string> = {
  start: 'False start',
  bales: 'Chicane',
  box: 'Virtual chicane',
  speed: 'Service park speeding',
};
/** How often the marshal got it wrong. A light beam is hard to argue with. A person with a clipboard is not. */
const WRONG: Record<Call['kind'], number> = { start: 0.1, bales: 0.34, box: 0.16, speed: 0.3 };
export function called(g: GameState, kind: Call['kind'], where: string, s: number) {
  const r = g.rally!;
  r.calls = [...(r.calls ?? []), { kind, where, s }];
}
const wrong = (g: GameState, i: number) => {
  const c = g.rally!.calls![i];
  return chance(roll(g, `wrong${i}`), WRONG[c.kind]);
};
/** What your own camera seems to show. Helpful, and not always right. */
export function footage(g: GameState, i: number): { good: boolean; text: string } {
  const c = g.rally!.calls![i],
    good = chance(roll(g, `camera${i}`), wrong(g, i) ? 0.85 : 0.12);
  const say: Record<Call['kind'], [string, string]> = {
    start: ['On your camera the light goes out first, just.', 'On your camera the car is moving and the light is not out.'],
    bales: ['On your camera the bale is still standing as it leaves the frame.', 'On your camera there is straw on the hood.'],
    box: ['Your own log has you at 24 mph through the zone.', 'Your own log agrees with theirs, to the decimal.'],
    speed: [
      'The car in front was going faster, and it is the same color.',
      g.rally!.codriver.name ? 'Your co-driver remembers saying “slow down” at the time.' : 'You remember thinking it felt quick.',
    ],
  };
  return { good, text: say[c.kind][good ? 0 : 1] };
}
export const canAppeal = (g: GameState) => {
  const r = g.rally!;
  return r.phase === 'finish' && !r.out && !!r.calls?.length && !r.appeal;
};
export function appeal(g: GameState, i: number): boolean {
  const r = g.rally!,
    c = r.calls?.[i],
    fee = protestFee(g);
  if (!canAppeal(g) || !c) return refuse('The stewards have gone home.');
  if (!canPay(g, fee)) refuse('You cannot cover the appeal fee.');
  post(g, 'Event sundries', -fee, `Appeal fee, ${CALL[c.kind].toLowerCase()}`, { entry: r.entry });
  const ok = wrong(g, i) && chance(roll(g, `appeal${i}`), 0.9);
  r.appeal = { i, ok };
  if (ok) {
    r.penalties -= c.s;
    post(g, 'Refund', fee, 'Appeal upheld, fee returned', { entry: r.entry });
    log(
      g,
      `Appeal upheld. The ${CALL[c.kind].toLowerCase()} penalty at ${c.where} is gone, and you have ${c.s} seconds and your fee back.`,
      'good',
    );
    return true;
  }
  g.fatigue = clamp(g.fatigue + 2);
  if (!footage(g, i).good) g.rep = clamp(g.rep - 1);
  log(
    g,
    `Appeal refused. The ${CALL[c.kind].toLowerCase()} penalty at ${c.where} stands, and so does the $${fee}.${footage(g, i).good ? ' One of the stewards said off the record that they saw what you saw.' : ' They had the video too.'}`,
    'bad',
  );
  return false;
}

/* ---------- On the stage ---------- */
/** False starts get more expensive each time. */
export const JUMP = [10, 60, 180];
const TWITCH = { preserve: 0.001, conservative: 0.002, normal: 0.004, push: 0.009, max: 0.018 };
export function jumpStart(g: GameState, n: number): string | null {
  const r = g.rally!,
    h = roll(g, `start${n}`);
  if (!chance(h, TWITCH[r.aggro] * (1.4 - g.skills.consistency / 125))) return null;
  const s = JUMP[Math.min(r.jumps ?? 0, 2)];
  r.jumps = (r.jumps ?? 0) + 1;
  r.penalties += s;
  called(g, 'start', `SS${n}`, s);
  return `The wheels moved before the light did. False start, ${s >= 60 ? `${s / 60} minute${s > 60 ? 's' : ''}` : `${s} seconds`}${r.jumps > 1 ? ', because it is not your first' : ''}.`;
}
const BRUSH = { preserve: 0.01, conservative: 0.022, normal: 0.045, push: 0.1, max: 0.19 };
/** Chance of a penalty at a chicane. */
export const chicaneOdds = (g: GameState) =>
  clamp(BRUSH[g.rally!.aggro] * (1.45 - g.skills.control / 110) * (1.3 - 0.6 * g.rally!.notesQ), 0, 0.5);
export function chicane(g: GameState, kind: 'blocks' | 'virtual', n: number): string | null {
  const r = g.rally!,
    h = roll(g, `chicane${n}`);
  if (!chance(h, chicaneOdds(g))) return null;
  if (kind === 'virtual') {
    const mph = Math.round(chance(h, 0.8) ? range(h, 1, 9) : range(h, 10, 16)),
      s = mph > 9 ? 60 : 10;
    r.penalties += s;
    called(g, 'box', `SS${n}`, s);
    return `The box on the dash wanted 25 mph in the virtual chicane and got ${25 + mph}. ${s === 60 ? 'One minute' : '10 seconds'}.`;
  }
  const k = chance(h, 0.78) ? 1 : int(h, 2, 3);
  r.penalties += k * 15;
  called(g, 'bales', `SS${n}`, k * 15);
  return `You moved ${k === 1 ? 'a hay bale' : `${k} hay bales`} at the chicane, ${k * 15} seconds. The marshal put ${k === 1 ? 'it' : 'them'} back without making eye contact.`;
}
/** Leaving service in a hurry, past a marshal with a radar gun. */
export function parkSpeeding(g: GameState, idx: number, late: boolean): boolean {
  return chance(roll(g, `park${idx}`), late ? 0.05 : 0.004);
}
