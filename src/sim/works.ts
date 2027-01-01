import { remember } from './story';
import { CAR_BY_ID } from '../data/cars';
import { atHome, mail, pay, refuse } from './core';
import { fmtDay, yearOf } from './dates';
import { chance, clamp, hash, int } from './rng';
import type { GameState } from './types';
import { carValue, makeCar, newListing } from './vehicles';
import { where } from './workshop';

/* Rally3 and Rally2 cars. They are not in the classifieds. You have to know somebody, and they have to have heard of you. */
export type WorksId = 'rally3' | 'rally2';
export const WORKS_IDS: WorksId[] = ['rally3', 'rally2'];
export const DOOR: Record<WorksId, { rep: number; pal: number; wait: [number, number] }> = {
  rally3: { rep: 30, pal: 25, wait: [70, 110] },
  rally2: { rep: 55, pal: 45, wait: [110, 170] },
};
/** A new one, delivered, with the import paperwork done. */
export const newPrice = (id: WorksId) => Math.round((CAR_BY_ID[id].price * 1.28) / 1000) * 1000;
export const open = (g: GameState, id: WorksId) => !!g.doors?.includes(id);
/** People who would put their name next to yours, and why. */
export function vouchers(g: GameState, id: WorksId): { name: string; why: string }[] {
  const team = g.hired?.[id] ?? (id === 'rally3' ? g.hired?.rally2 : undefined);
  return [
    ...(team ? [{ name: team, why: 'You gave their car back in one piece' }] : []),
    ...g.rivals
      .filter((r) => r.away < 9000 && (r.pal ?? 0) >= DOOR[id].pal)
      .sort((a, b) => b.pal! - a.pal!)
      .map((r) => ({ name: r.name, why: 'You have helped each other at service' })),
  ];
}
export function askBlock(g: GameState, id: WorksId): string | undefined {
  if (open(g, id)) return 'They already know you';
  if (g.door) return 'You are waiting to hear back';
  if ((g.doorWait ?? 0) > g.day) return `Give it until ${fmtDay(g.doorWait!)}`;
  if (g.rep < DOOR[id].rep) return 'They have not heard of you';
  return vouchers(g, id).length ? undefined : 'Nobody you know can introduce you';
}
export const askOdds = (g: GameState, id: WorksId) =>
  clamp(0.4 + (g.rep - DOOR[id].rep) / 90 + (vouchers(g, id).length - 1) * 0.1, 0.25, 0.9);
export function askIn(g: GameState, id: WorksId) {
  atHome(g);
  const no = askBlock(g, id);
  if (no) refuse(`${no}.`);
  const h = { rng: hash(`${g.seed}|door|${id}|${g.day}`) };
  g.door = { id, by: vouchers(g, id)[0].name, day: g.day + int(h, 5, 14) };
}
/** A used one, mentioned to you and nobody else. */
function whisper(g: GameState, id: WorksId, by: string) {
  const l = newListing(g, CAR_BY_ID[id]),
    c = l.car;
  c.twist = Math.min(c.twist, 6);
  c.faults = [];
  c.cert = yearOf(g.day);
  c.lights = true;
  c.novice = true;
  delete c.kit;
  delete c.swap;
  l.price = Math.round((carValue(c) * 1.08) / 500) * 500;
  l.expires = g.day + 45;
  l.seller = 'Seller asked that you not post about it.';
  l.blurb = `${by} passed your number on. The invoices come with it, in their own crate.`;
  g.market.push(l);
  g.market.sort((a, b) => a.price - b.price);
  return l;
}
export function doorDay(g: GameState) {
  const d = g.door;
  if (!d || g.day < d.day) return;
  delete g.door;
  const id = d.id as WorksId,
    m = CAR_BY_ID[id],
    h = { rng: hash(`${g.seed}|answer|${id}|${d.day}`) };
  if (!chance(h, askOdds(g, id))) {
    g.doorWait = g.day + 90;
    const r = g.rivals.find((x) => x.name === d.by);
    if (r?.pal) r.pal = clamp(r.pal - 8);
    mail(
      g,
      d.by,
      'I tried',
      `They were polite. They have a list, and you are not on it yet. Finish a few more, and I will ask again in the ${['winter', 'spring', 'summer', 'fall'][Math.floor((((g.day + 90) % 365) / 365) * 4)]}.`,
      'info',
    );
    return;
  }
  (g.doors ??= []).push(id);
  const l = whisper(g, id, d.by);
  mail(
    g,
    d.by,
    'I made a call',
    `They will sell you a ${m.name.replace(' hatchback', '')}. There is a used one at $${l.price.toLocaleString('en-US')}, or you can order a new one for $${newPrice(id).toLocaleString('en-US')}. Do not ask what the engine costs. Ask how often.`,
    'good',
  );
}
/** Once they know you, another used one comes up now and then. */
export function quietListing(g: GameState) {
  for (const id of WORKS_IDS)
    if (open(g, id) && !g.market.some((l) => l.car.model === id) && chance({ rng: hash(`${g.seed}|quiet|${id}|${g.day}`) }, 0.15))
      whisper(g, id, 'Somebody at the shop');
}
export function orderNew(g: GameState, id: WorksId) {
  atHome(g);
  if (!open(g, id)) refuse('They do not know you.');
  const room = where(g).cars;
  if (g.cars.length >= room) refuse(`There is only room for ${room === 1 ? 'one car' : `${room} cars`} where you work.`);
  const m = CAR_BY_ID[id],
    h = { rng: hash(`${g.seed}|order|${id}|${g.day}`) },
    ready = g.day + int(h, ...DOOR[id].wait),
    c = makeCar(g, m, 99, 0, 1);
  pay(g, 'Car purchase', newPrice(id), `New ${m.name}`, { car: c.id });
  Object.assign(c, {
    year: yearOf(ready),
    twist: 0,
    paid: newPrice(id),
    readyDay: ready,
    cert: yearOf(ready),
    faults: [],
    lights: true,
    novice: true,
    labels: { belts: yearOf(ready) + 5, ext: ready + 730 },
  });
  for (const x of Object.values(c.comps)) {
    x.cond = 99;
    x.known = 99;
  }
  c.history.push({ day: g.day, text: `Ordered new for $${newPrice(id).toLocaleString('en-US')}.` });
  remember(c);
  g.cars.push(c);
  if (g.cars.length === 1) g.activeCar = c.id;
  mail(
    g,
    'The factory',
    'Your order',
    `It is in the build queue. Expect it around ${fmtDay(ready)}. The manual is four hundred pages, and the first one is about payment.`,
    'good',
  );
}
