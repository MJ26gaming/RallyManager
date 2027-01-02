import { ranchRules } from '../../data/events';
import { useState } from 'react';
import { K } from '../../data/constants';
import { car } from '../../sim/core';
import { fmtDay } from '../../sim/dates';
import { eventOf, estimate, live, withdraw } from '../../sim/plan';
import { leaveDays, personOf } from '../../sim/people';
import * as R from '../../sim/rally';
import { departing, startWeekend } from '../../sim/tick';
import type { GameState } from '../../sim/types';
import { act, go, toast } from '../store';
import { money, num, Panel } from '../bits';
import { ptoWord } from '../Trip';
import { Reports } from './Report';

export function Before({ g }: { g: GameState }) {
  const e = departing(g),
    [sure, setSure] = useState(false);
  if (!e) {
    const next = g.entries.find((x) => x.status === 'entered') ?? g.entries.find(live);
    return (
      <>
        <div className="head">
          <div>
            <h1>Rally weekend</h1>
            <p>
              {next
                ? `${eventOf(g, next).name} starts ${fmtDay(next.start)}. This screen takes over on departure day, ${fmtDay(next.depart)}.`
                : 'Enter a rally and this screen takes over on departure day.'}
            </p>
          </div>
          {!next && (
            <button type="button" className="go" onClick={() => go('map')}>
              Find an event
            </button>
          )}
        </div>
        <Panel title="Past events">
          <Reports g={g} />
        </Panel>
      </>
    );
  }
  const ev = eventOf(g, e),
    bad = R.startProblems(g, e),
    noLeave = leaveDays(g, e) > 0 && e.pto !== 'approved',
    x = estimate(g, e);
  return (
    <>
      <div className="head">
        <div>
          <h1>{ev.name}</h1>
          <p>
            Departure day, {fmtDay(g.day)}
            {e.afterWork ? ', after work' : ''}. {num(x.check.miles)} miles to {ev.town}, {ev.state}.
          </p>
        </div>
      </div>
      <Panel title="Ready to go?">
        {bad.map((b) => (
          <p key={b} className="note bad">
            {b}
          </p>
        ))}
        {noLeave && (
          <p className="note bad">
            Your time off is {ptoWord(e).toLowerCase()}. If you go, the days are unpaid and your manager will remember it.
          </p>
        )}
        {R.hasNight(e) && !car(g, e.car)?.lights && (
          <p className="note board">The last loop runs in the dark and the car has no light pod. You can still fit one from the garage.</p>
        )}
        {!e.codriver && ranchRules(ev) && (
          <p className="note board">
            You have no co-driver. You can drive this one alone, or take a stand-in for {money(K.standInCodriver)}.
          </p>
        )}
        {!e.codriver && !ranchRules(ev) && (
          <p className="note bad">
            You have no co-driver. A stand-in from the organizers costs {money(K.standInCodriver)} and has never sat with you.
          </p>
        )}
        <p>
          Co-driver {personOf(g, e.codriver)?.name ?? (ranchRules(ev) ? 'nobody' : 'missing')}. Crew{' '}
          {e.crew.length ? e.crew.map((i) => personOf(g, i)!.name).join(', ') : 'none'}. You expect to spend {money(x.cash)} more on this
          trip.
        </p>
        <div className="row">
          <button
            type="button"
            className="go"
            disabled={bad.length > 0}
            onClick={() =>
              act((s) =>
                startWeekend(
                  s,
                  s.entries.find((y) => y.id === e.id)!,
                ),
              )
            }
          >
            {noLeave
              ? 'Go anyway'
              : e.rental || e.transport === 'car'
                ? 'Leave for the rally'
                : e.transport === 'plated'
                  ? 'Pack the back seat'
                  : 'Load the trailer'}
          </button>
          {bad.length > 0 && (
            <button type="button" onClick={() => go('garage')}>
              Open garage
            </button>
          )}
          {sure ? (
            <>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  act((s) =>
                    withdraw(
                      s,
                      s.entries.find((y) => y.id === e.id)!,
                    ),
                  );
                  toast('Withdrawn');
                }}
              >
                Stay home and lose the entry fee
              </button>
              <button type="button" className="quiet" onClick={() => setSure(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="quiet" onClick={() => setSure(true)}>
              Withdraw
            </button>
          )}
        </div>
      </Panel>
    </>
  );
}
