import { useState } from 'react';
import { CAR_BY_ID, CLASS_NAME } from '../data/cars';
import { bookRental, cancelRental, FREE_CANCEL, rentalBlock, rentalOffers, rentalRefund } from '../sim/rental';
import { applyPassport, canCross, needsPassport, PASSPORT } from '../sim/travel';
import { eventOf } from '../sim/plan';
import { country } from '../sim/core';
import { fmtDay } from '../sim/dates';
import type { Entry, GameState } from '../sim/types';
import { act, toast } from './store';
import { money } from './bits';

export function RentalPanel({ g, e }: { g: GameState; e: Entry }) {
  const r = e.rental,
    [sure, setSure] = useState(false),
    find = (s: GameState) => s.entries.find((x) => x.id === e.id)!;
  if (r && e.status === 'active')
    return (
      <p>
        Renting a {CAR_BY_ID[r.car.model].name} from {r.who}. It goes back after the rally, and crash damage is yours up to {money(r.cap)}.
      </p>
    );
  if (r)
    return (
      <div className="tight">
        <b>
          Renting a {CAR_BY_ID[r.car.model].name} from {r.who}
        </b>
        <p>
          {money(r.paid)} paid. The other {money(r.price - r.paid)} and a {money(r.deposit)} deposit are due when you leave. Wear is theirs.
          Crash damage is yours, up to {money(r.cap)}.
        </p>
        <div className="row">
          {sure ? (
            <>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  act((s) => cancelRental(s, find(s)));
                  setSure(false);
                }}
              >
                Cancel, {money(rentalRefund(g, e))} back
              </button>
              <button type="button" className="quiet" onClick={() => setSure(false)}>
                Keep the rental
              </button>
            </>
          ) : (
            <button type="button" className="quiet" onClick={() => setSure(true)}>
              Cancel the rental
            </button>
          )}
        </div>
      </div>
    );
  if (e.status !== 'planned' && e.status !== 'entered') return null;
  const offers = rentalOffers(g, e);
  return (
    <details>
      <summary>Rent a car for this rally, from {money(Math.min(...offers.map((o) => o.price)))}</summary>
      <ul className="list">
        {offers.map((o) => {
          const no = rentalBlock(g, o.plan),
            m = CAR_BY_ID[o.model];
          return (
            <li key={o.plan.id} className="tight">
              <div className="row sb">
                <b>
                  {m.name}, {CLASS_NAME[m.cls]}
                </b>
                <button
                  type="button"
                  className="small"
                  disabled={!!no}
                  onClick={() => {
                    if (
                      act((s) => {
                        bookRental(s, find(s), o.plan.id);
                        return true;
                      })
                    )
                      toast(`Booked with ${o.who}`);
                  }}
                >
                  Rent for {money(o.price)}
                </button>
              </div>
              <small>
                {o.who}. {o.plan.note} {money(o.plan.deposit)} deposit, and you pay for crash damage up to {money(o.plan.cap)}.
                {no ? (
                  <>
                    {' '}
                    <b className="neg">Not yet. {no}.</b>
                  </>
                ) : (
                  ''
                )}
              </small>
            </li>
          );
        })}
      </ul>
      <small>Half is due now. Cancel more than {FREE_CANCEL} days before you leave and you get it back.</small>
    </details>
  );
}
export function PassportNote({ g, e }: { g: GameState; e: Entry }) {
  if (!needsPassport(g, eventOf(g, e)) || (canCross(g, e.depart) && g.passport! <= g.day)) return null;
  const c = country(g),
    cost = PASSPORT.cost[c];
  if (g.passport != null)
    return (
      <p className={`note ${g.passport <= e.depart ? '' : 'bad'}`}>
        Your passport should arrive around {fmtDay(g.passport)}
        {g.passport <= e.depart ? ', in time for this trip.' : ', after you need to leave.'}
      </p>
    );
  return (
    <div className="note bad">
      <p>This rally is across the border and you have no passport. Six to ten weeks, or about five if you pay for the fast one.</p>
      <div className="row">
        <button type="button" onClick={() => act((s) => applyPassport(s, false))}>
          Apply, {money(cost)}
        </button>
        <button type="button" onClick={() => act((s) => applyPassport(s, true))}>
          Expedited, {money(cost + PASSPORT.rush[c])}
        </button>
      </div>
    </div>
  );
}
