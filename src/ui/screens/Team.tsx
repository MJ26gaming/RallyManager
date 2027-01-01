import { isOpen } from '../../sim/unfold';
import { StillToCome } from '../Later';
import { useState } from 'react';
import { LODGING } from '../../data/constants';
import { fmtShort, yearOf } from '../../sim/dates';
import { ask, eventOf } from '../../sim/plan';
import { personOf, uninvite, willing } from '../../sim/people';
import { CARE } from '../../data/care';
import { careOf, carePrice, careTrips, endCare, SEASON_OFF, shopName, signCare, TURN_UP } from '../../sim/care';
import { askSeason, endPact, pactBlock, pactOf, PACT_MIN, seasonOdds, seasonTrips } from '../../sim/pact';
import { calm, calmWord, KNACK, knack } from '../../sim/knack';
import type { Person } from '../../sim/types';
import { act, go, set, toast, useGame, useUi } from '../store';
import { Bar, CardTable, count, Empty, money, Panel, Seg, useShort } from '../bits';

const word = (v: number, w: [string, string, string, string]) => w[v < 35 ? 0 : v < 55 ? 1 : v < 72 ? 2 : 3];
const payText = (p: Person) =>
  p.pay === 'dayrate' ? `${money(p.rate)} a day` : p.pay === 'expenses' ? `${money(p.rate)} travel money` : 'Food and a bed';

export function Team() {
  const g = useGame(),
    ui = useUi(),
    trips = g.entries.filter((e) => e.status === 'planned' || e.status === 'entered'),
    e = trips.find((x) => x.id === ui.plan) ?? trips[0];
  const [role, setRole] = useState<'crew' | 'codriver' | 'shop'>(e && e.codriver ? 'crew' : 'codriver');
  const people = g.people
    .filter((p) => p.role === role)
    .map((p) => ({ p, w: e ? willing(g, p, e) : null }))
    .sort((a, b) => b.p.rel - a.p.rel);
  const short = useShort(people, 4, ({ p }) => !!e && (e.codriver === p.id || e.crew.includes(p.id) || e.invites[p.id]?.state === 'asked'));
  const year = e?.season ?? yearOf(g.day),
    many = seasonTrips(g, year).length,
    mine = (g.pacts ?? [])
      .filter((x) => x.state === 'yes')
      .map((x) => ({ x, p: personOf(g, x.id)! }))
      .filter((x) => x.p),
    care = e && careOf(e),
    word4 = (p: number) => (p > 0.72 ? 'Very likely' : p > 0.48 ? 'Probably' : p > 0.25 ? 'Maybe' : 'Unlikely');
  return (
    <>
      <div className="head">
        <div>
          <h1>Team</h1>
          <p>People have jobs and limits. Good lodging, finishing, and not asking every month keeps them around.</p>
        </div>
        <Seg
          label="Role"
          value={role}
          options={[
            { id: 'codriver', label: 'Co-drivers' },
            { id: 'crew', label: 'Crew' },
            ...(isOpen(g, 'season') ? [{ id: 'shop' as const, label: 'Prep shop' }] : []),
          ]}
          onChange={setRole}
        />
      </div>
      <Panel
        title={e ? `Who is coming to ${eventOf(g, e).name}` : 'No trip to staff'}
        side={
          trips.length > 1 &&
          e && (
            <select aria-label="Trip" style={{ width: 'auto' }} value={e.id} onChange={(x) => set({ plan: x.target.value })}>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {eventOf(g, t).name}, {fmtShort(t.start)}
                </option>
              ))}
            </select>
          )
        }
      >
        {e ? (
          <>
            <p>
              Leaving {fmtShort(e.depart)}, back {fmtShort(e.back)}. {LODGING[e.lodging].name}.{' '}
              {e.status === 'planned' ? 'You can ask before you have entered.' : ''}
            </p>
            <div className="row">
              <span className={`tag ${e.codriver ? 'train' : 'due'}`} style={{ width: 'auto', padding: '4px 10px' }}>
                Co-driver: {personOf(g, e.codriver)?.name ?? 'nobody yet'}
              </span>
              {e.crew.map((id) => (
                <span key={id} className="tag train" style={{ width: 'auto', padding: '4px 10px' }}>
                  {personOf(g, id)!.name}
                </span>
              ))}
              {care && (
                <span className="tag train" style={{ width: 'auto', padding: '4px 10px' }}>
                  {shopName(g)}, {care.name.toLowerCase()}
                </span>
              )}
              {!e.crew.length && !care && <span className="soft">No service crew. You and your co-driver would do all the work.</span>}
              <button type="button" className="quiet" onClick={() => go('calendar', { plan: e.id })}>
                Change lodging or dates
              </button>
            </div>
          </>
        ) : (
          <Empty>
            Plan a rally first, then ask people to come.{' '}
            <button type="button" className="quiet" onClick={() => go('map')}>
              Open event map
            </button>
          </Empty>
        )}
      </Panel>
      {mine.length > 0 && role !== 'shop' && (
        <Panel title="Signed up for the season">
          <ul className="list">
            {mine.map(({ x, p }) => {
              const all = seasonTrips(g, x.season),
                on = all.filter((t) => t.codriver === p.id || t.crew.includes(p.id)).length;
              return (
                <li key={`${x.id}${x.season}`} className="row sb">
                  <div>
                    <b>{p.name}</b>, {p.role === 'crew' ? 'crew' : 'co-driver'}, {x.season}
                    <br />
                    <small>
                      {all.length
                        ? `Coming to ${on} of the ${count(all.length, 'rally', 'rallies')} still to run.`
                        : 'Nothing left in the plan.'}{' '}
                      They expect about {x.n}, and come along to any you add, when they can.
                    </small>
                  </div>
                  <EndPact id={p.id} year={x.season} />
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      {role === 'shop' ? (
        <Shop year={year} />
      ) : (
        <Panel title={role === 'crew' ? 'People with tools' : 'People who can read in a moving car'}>
          <CardTable>
            <thead>
              <tr>
                <th>Name</th>
                <th>{role === 'crew' ? 'Mechanical skill' : 'Pace notes'}</th>
                <th className="hm">Organized</th>
                <th className="hm">Reliable</th>
                <th className="hm">Schedule</th>
                <th>Wants</th>
                <th style={{ minWidth: 110 }}>Relationship</th>
                <th>{e ? 'This trip' : ''}</th>
              </tr>
            </thead>
            <tbody>
              {short.rows.map(({ p, w }) => {
                const inv = e?.invites[p.id],
                  booked = e && (e.codriver === p.id || e.crew.includes(p.id));
                return (
                  <tr key={p.id} className={booked ? 'you' : ''}>
                    <td style={{ minWidth: 210 }}>
                      <b>{p.name}</b>
                      <br />
                      <small>
                        {p.job}, {p.town}. {p.role === 'crew' && `Good with ${KNACK[knack(p)].name.toLowerCase()}. ${calmWord(calm(p))}. `}
                        {p.note}
                        <span className="ph">
                          {' '}
                          Organization: {word(p.org, ['chaotic', 'fair', 'tidy', 'meticulous'])}. Turns up:{' '}
                          {word(p.reliable - 12, ['not always', 'usually', 'almost always', 'always'])}. Schedule:{' '}
                          {word(p.flex, ['very tight', 'limited', 'flexible', 'wide open'])}.
                        </span>
                      </small>
                    </td>
                    <td>
                      <Bar plain v={p.skill} />
                      <br />
                      <small>{word(p.skill, ['Learning', 'Capable', 'Strong', 'Expert'])}</small>
                    </td>
                    <td className="hm">{word(p.org, ['Chaotic', 'Fair', 'Tidy', 'Meticulous'])}</td>
                    <td className="hm">{word(p.reliable - 12, ['Flaky', 'Usually', 'Solid', 'Always'])}</td>
                    <td className="hm">{word(p.flex, ['Very tight', 'Limited', 'Flexible', 'Wide open'])}</td>
                    <td>
                      {payText(p)}
                      {p.share > 0 && (
                        <>
                          <br />
                          <small>Pays {Math.round(p.share * 100)}% of entry</small>
                        </>
                      )}
                    </td>
                    <td>
                      <Bar plain v={p.rel} />
                      <br />
                      <small>
                        {word(p.rel, ['Knows your name', 'Friendly', 'Good friend', 'Would do anything'])}
                        {p.events ? `, ${p.events} event${p.events > 1 ? 's' : ''}` : ''}
                      </small>
                    </td>
                    <td style={{ minWidth: 170 }}>
                      {e &&
                        w &&
                        (booked ? (
                          <span className="row">
                            <b className="pos">Coming</b>
                            <button
                              type="button"
                              className="small"
                              onClick={() =>
                                act((s) =>
                                  uninvite(
                                    s,
                                    s.entries.find((x) => x.id === e.id)!,
                                    p.id,
                                  ),
                                )
                              }
                            >
                              Uninvite
                            </button>
                          </span>
                        ) : inv?.state === 'asked' ? (
                          <span className="soft">Waiting for an answer</span>
                        ) : inv?.state === 'no' ? (
                          <span className="soft">Said no. {inv.why}</span>
                        ) : (
                          <span className="row">
                            <button
                              type="button"
                              className="small"
                              disabled={w.p === 0 || (role === 'codriver' && !!e.codriver) || (role === 'crew' && e.crew.length >= 5)}
                              aria-label={`Ask ${p.name}`}
                              onClick={() =>
                                act((s) =>
                                  ask(
                                    s,
                                    s.entries.find((x) => x.id === e.id)!,
                                    p.id,
                                  ),
                                )
                              }
                            >
                              Ask
                            </button>
                            <small>
                              {w.p === 0 ? '' : `${word4(w.p)}. `}
                              {w.why}
                            </small>
                          </span>
                        ))}
                      {many >= PACT_MIN && isOpen(g, 'season') && <Season p={p} year={year} n={many} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </CardTable>
          {short.more}
        </Panel>
      )}
      <StillToCome parts={['help', 'season']} />
    </>
  );
}
function Season({ p, year, n }: { p: Person; year: number; n: number }) {
  const g = useGame(),
    was = pactOf(g, p.id, year),
    no = pactBlock(g, p, year),
    o = seasonOdds(g, p, year);
  if (was?.state === 'yes')
    return (
      <small className="pos">
        <br />
        Signed up for {year}
      </small>
    );
  // Somebody else has the seat, or is deciding. Saying so beside every name is noise.
  if (!was && no) return null;
  return (
    <div className="row" style={{ marginTop: 6 }}>
      <button
        type="button"
        className="small"
        disabled={!!no || o.p === 0}
        aria-label={`Ask ${p.name} for all of ${year}`}
        onClick={() =>
          act((s) => {
            askSeason(s, p.id, year);
            return true;
          }) && toast(`${p.name.split(' ')[0]} will think about it`)
        }
      >
        Ask for all {n}
      </button>
      <small>
        {no
          ? `${no}.`
          : o.p === 0
            ? o.why
            : `${o.p > 0.72 ? 'Very likely' : o.p > 0.48 ? 'Probably' : o.p > 0.25 ? 'Maybe' : 'Unlikely'}. ${o.why}`}
      </small>
    </div>
  );
}
function EndPact({ id, year }: { id: string; year: number }) {
  const [sure, setSure] = useState(false);
  return sure ? (
    <span className="row">
      <button
        type="button"
        className="small danger"
        onClick={() => {
          act((s) => endPact(s, id, year));
          setSure(false);
        }}
      >
        Yes, let them go
      </button>
      <button type="button" className="quiet" onClick={() => setSure(false)}>
        Keep them
      </button>
    </span>
  ) : (
    <button type="button" className="quiet" onClick={() => setSure(true)}>
      Let them go
    </button>
  );
}
/** Professionals for the season. One weekend at a time is booked from the trip itself. */
function Shop({ year }: { year: number }) {
  const g = useGame(),
    deal = g.care,
    trips = careTrips(g, year),
    [sure, setSure] = useState(false);
  const total = (id: (typeof CARE)[number]['id']) =>
    trips.reduce((s, e) => s + carePrice({ ...g, care: { level: id, season: year, deposit: 0 } }, e, id), 0);
  return (
    <Panel title={shopName(g)} side={deal && <small>Season deal for {deal.season}</small>}>
      <p>
        They look after your own car at rallies. Book one weekend from its page on the calendar, or sign up for the season:{' '}
        {SEASON_OFF * 100}% off, never turned away, and every rally you enter in {year} is covered. They hold a deposit, and return it in
        January if you bring the car to at least {TURN_UP}.
      </p>
      <CardTable>
        <thead>
          <tr>
            <th>Level</th>
            <th>At service</th>
            <th className="r">{trips.length ? (trips.length === 1 ? 'Your next rally' : `Your ${trips.length} rallies`) : 'Per day'}</th>
            <th className="r">Deposit</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {CARE.map((c) => {
            const on = deal?.level === c.id && deal.season === year;
            return (
              <tr key={c.id} className={on ? 'you' : ''}>
                <td style={{ minWidth: 220 }}>
                  <b>{c.name}</b>
                  <br />
                  <small>{c.note}</small>
                </td>
                <td>
                  <small>{c.crew.map((x) => `${x.name}, skill ${x.skill}`).join('. ')}.</small>
                </td>
                <td className="r">{trips.length ? money(total(c.id)) : money(c.day)}</td>
                <td className="r">{money(c.deposit)}</td>
                <td className="r">
                  {on ? (
                    <b className="pos">Signed</b>
                  ) : (
                    <button
                      type="button"
                      className="small"
                      disabled={!!deal && deal.season !== year}
                      aria-label={`${deal ? 'Change to' : 'Sign for'} ${c.name}`}
                      onClick={() =>
                        act((s) => {
                          signCare(s, c.id, year);
                          return true;
                        }) && toast(`${shopName(g)} is with you for ${year}`)
                      }
                    >
                      {deal ? 'Change' : `Sign for ${year}`}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </CardTable>
      {deal && (
        <div className="row">
          {sure ? (
            <>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  act(endCare);
                  setSure(false);
                }}
              >
                End it and lose {money(deal.deposit)}
              </button>
              <button type="button" className="quiet" onClick={() => setSure(false)}>
                Keep the deal
              </button>
            </>
          ) : (
            <button type="button" className="quiet" onClick={() => setSure(true)}>
              End the deal
            </button>
          )}
        </div>
      )}
      <small>
        Prices cover their pay, rooms and driving. They need a week of notice. Cancelling a weekend inside two weeks costs half.
      </small>
    </Panel>
  );
}
