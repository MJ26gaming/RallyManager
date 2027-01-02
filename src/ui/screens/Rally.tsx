import { EVENT_BY_ID } from '../../data/events';
import { Sky } from '../Sky';
import { Drinks } from '../Drinks';
import { counts, speedOf } from '../../sim/seeding';
import { sfText } from '../Speed';
import { WhaleLine } from '../Whale';
import { FAULT } from '../../data/faults';
import {
  fixAtRally,
  moveUp,
  nightHours,
  openUp,
  plead,
  pleadable,
  pleadOdds,
  siteCost,
  strictness,
  strictWord,
  weekendClass,
} from '../../sim/tech';
import { brand } from '../../data/tires';
import { atRally, matched } from '../../sim/tires';
import { useEffect, useState } from 'react';
import { K } from '../../data/constants';
import { CLASS_NAME, COMP, COMPS, type CompKey } from '../../data/cars';
import { CAT_NAME, CHAMP_BY_ID } from '../../data/championships';
import { car } from '../../sim/core';
import { fmtDay, fmtSpan } from '../../sim/dates';
import { load, over, room, strain, toggleSpare } from '../../sim/cargo';
import { bankWord } from '../../sim/purse';
import { callIn, LEND, lendHand, nextDoor, owesYou, theyNeed } from '../../sim/pit';
import { eventOf, estimate, live, withdraw } from '../../sim/plan';
import { leaveDays, personOf } from '../../sim/people';
import { SKILL_NAME } from '../../sim/career';
import * as R from '../../sim/rally';
import { departing, goHome, startWeekend } from '../../sim/tick';
import { bestTires, tirePrice } from '../../sim/vehicles';
import type { Stage, Aggro, EventReport, GameState, Skill, Surf, SvcTask } from '../../sim/types';
import { act, go, set, toast, useGame } from '../store';
import { count, Bar, CardTable, Empty, money, num, Panel, Seg, Stat, days } from '../bits';
import { TireCard } from './Garage';
import { ptoWord } from '../Trip';
import { realTotal } from '../../sim/reckon';
import { rims, swapEnds } from '../../sim/wheels';
import { Who } from '../RivalCard';
import { Wx } from '../Wx';
import { KNACK } from '../../sim/knack';
import { clockAt, nightAfter, serviceName, spell } from '../../sim/night';
import { Board } from '../Board';
import { FightCard, Places, StageTable, Tale, worth } from '../Fight';
import { Tip } from '../Intro';
import { chicaneOdds } from '../../sim/protest';

export function RallyWeekend() {
  const g = useGame();
  return g.rally ? <Live g={g} /> : <Before g={g} />;
}
function Before({ g }: { g: GameState }) {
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
        {!e.codriver && (
          <p className="note bad">
            You have no co-driver. A stand-in from the organizers costs {money(K.standInCodriver)} and has never sat with you.
          </p>
        )}
        <p>
          Co-driver {personOf(g, e.codriver)?.name ?? 'missing'}. Crew{' '}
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
const stops = (g: GameState) => g.stops ?? 'loop';
const STEPS = ['loadout', 'tech', 'recce', 'loop'] as const;
function Live({ g }: { g: GameState }) {
  // On a narrow screen the result of a button press is above it, so go back up to read it.
  useEffect(() => {
    if (innerWidth <= 860) scrollTo(0, 0);
  }, [g.rally!.phase, g.rally!.next]);
  const r = g.rally!,
    e = R.entryOf(g),
    ev = eventOf(g, e),
    c = car(g, e.car)!,
    racing = !STEPS.slice(0, 3).includes(r.phase as 'loadout'),
    i = STEPS.indexOf(r.phase as 'loop'),
    myPos = r.results.length && !r.out ? R.standings(g, weekendClass(g)).findIndex((x) => x.you) + 1 : 0;
  return (
    <>
      <div className="head live">
        <div>
          <h1>{ev.name}</h1>
          <p className="keep">
            {fmtSpan(e.start, e.end)}, {ev.town}, {ev.state}. {e.level === 'national' ? 'National' : 'Regional'} entry,{' '}
            {CLASS_NAME[weekendClass(g)]}, with {r.codriver.name || 'nobody in the right seat'}.
          </p>
        </div>
        {racing ? r.phase !== 'finish' && <Retire /> : <small>Step {i + 1} of 3 before the first stage</small>}
      </div>
      {racing && r.phase !== 'finish' && <Timing g={g} />}
      {r.phase !== 'finish' && (
        <div className="row stops">
          <span>Stop for me:</span>
          <Seg
            label="Stop for me"
            value={stops(g)}
            options={[
              { id: 'stage', label: 'Every stage' },
              { id: 'loop', label: 'Every loop' },
              { id: 'trouble', label: 'Only for trouble' },
            ]}
            onChange={(v) =>
              act((x) => {
                x.stops = v;
              })
            }
          />
          <small>
            {
              {
                stage: 'You start each stage yourself.',
                loop: 'Stages run back to back until service, or until something goes wrong.',
                trouble: 'Your crew also runs routine services. You are called for failures, damage and bad tires.',
              }[stops(g)]
            }
          </small>
        </div>
      )}
      <div className="rally">
        <Panel title="Route" fold="r-route" hint={`${r.results.length} of ${r.stages.length} stages`}>
          <Ladder g={g} />
        </Panel>
        <div className="stack">
          <Tip id={r.svc?.night ? 'r-night' : `r-${r.phase}`} />
          {r.phase === 'loadout' && <Loadout g={g} />}
          {r.phase === 'tech' && <Tech g={g} />}
          {r.phase === 'recce' && <Recce g={g} />}
          {r.phase === 'loop' && <LoopSetup g={g} />}
          {r.phase === 'stage' && <StageControl g={g} />}
          {r.phase === 'snag' && <Snag g={g} />}
          {r.phase === 'service' && <Service g={g} />}
          {r.phase === 'finish' && <Finish g={g} />}
          {r.log.length > 0 && (
            <Panel title="Weekend log" fold="r-log" hint={count(r.log.length, 'entry', 'entries')}>
              <ul className="list">
                {[...r.log].reverse().map((l, n) => (
                  <li key={n}>
                    <b className={l.tone === 'bad' ? 'neg' : ''}>{l.h}.</b> {l.t}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="stack">
          {(racing || r.order) && (
            <Panel
              title={r.results.length ? 'Class standings' : 'Start list'}
              fold="r-cls"
              hint={
                myPos
                  ? `P${myPos}`
                  : !r.results.length && r.order
                    ? `You start ${r.order.indexOf('you') + 1} of ${r.order.length}`
                    : undefined
              }
            >
              <Standings g={g} />
            </Panel>
          )}
          <Panel title="Car" fold="r-car" hint={`Fatigue ${Math.round(g.fatigue)}`} side={<small>Fatigue {Math.round(g.fatigue)}</small>}>
            <table>
              <tbody>
                {COMPS.map((k) => (
                  <tr key={k}>
                    <td>
                      {COMP[k].name}
                      {r.limp[k] && <small className="neg"> In trouble</small>}
                    </td>
                    <td style={{ width: '36%' }}>
                      <Bar v={c.comps[k].known} err={c.comps[k].err} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      </div>
    </>
  );
}
/** The board at the top of a rally weekend: where you are, who is either side of you, and what could stop you. */
function Timing({ g }: { g: GameState }) {
  const r = g.rally!,
    st = r.stages[Math.min(r.next, r.stages.length - 1)],
    rows = R.standings(g, weekendClass(g)).filter((x) => x.time !== null),
    me = rows.findIndex((x) => x.you),
    started = r.results.length > 0 && me >= 0;
  const on = r.mounted.map((id) => g.tires.find((t) => t.id === id)).filter((t) => !!t),
    low = on.length ? Math.round(Math.min(...on.map((t) => t.tread))) : null,
    left = r.stages.filter((s) => s.loop === st.loop && s.n > r.next).length;
  const gap = (i: number) => {
      const x = rows[i];
      return x ? (
        <>
          {i < me ? '−' : '+'}
          {R.clock(Math.abs(rows[me].time! - x.time!))}
          <small>{x.name}</small>
        </>
      ) : (
        <>
          None<small>{i < me ? 'You lead' : 'Nobody behind'}</small>
        </>
      );
    },
    sick = COMPS.filter((k) => r.limp[k]),
    last = st.loop === r.stages[r.stages.length - 1].loop,
    e = R.entryOf(g),
    dusk = r.svc ? !!r.svc.night : !last && nightAfter(eventOf(g, e), e.level, st.loop);
  return (
    <dl className="timing" aria-label="Timing board">
      <div>
        <dt>Stage</dt>
        <dd>
          SS{st.n}
          <small>
            of {r.stages.length}, loop {st.loop + 1}
          </small>
        </dd>
      </div>
      <div>
        <dt>Class</dt>
        <dd>
          {started ? `P${me + 1}` : 'Start'}
          <small>of {R.standings(g, weekendClass(g)).length}</small>
        </dd>
      </div>
      <div>
        <dt>Ahead</dt>
        <dd>{started ? gap(me - 1) : '0:00.0'}</dd>
      </div>
      <div>
        <dt>Behind</dt>
        <dd>{started ? gap(me + 1) : '0:00.0'}</dd>
      </div>
      <div>
        <dt>Road</dt>
        <dd>
          <Wx s={R.skyOf(r, st)} />
          {R.SURF_NAME[R.skyOf(r, st)]}
          <small>
            {st.surface}
            {st.night ? ', dark' : ''}
          </small>
        </dd>
      </div>
      <div>
        <dt>Tires</dt>
        <dd className={low !== null && low < 25 ? 'hot' : ''}>
          {low === null ? 'None' : `${low}%`}
          <small>most worn</small>
        </dd>
      </div>
      <div>
        <dt>Car</dt>
        <dd className={sick.length ? 'hot' : ''}>
          {sick.length ? 'Trouble' : 'Fine'}
          <small>{sick.length ? sick.map((k) => COMP[k].name.toLowerCase()).join(', ') : 'as far as you know'}</small>
        </dd>
      </div>
      <div>
        <dt>{dusk ? 'Overnight' : last && !r.svc ? 'Finish' : 'Service'}</dt>
        <dd>
          {r.phase === 'service' ? 'Now' : `${left} stage${left === 1 ? '' : 's'}`}
          <small>{r.phase === 'service' ? (dusk ? 'until morning' : 'the clock is running') : 'away'}</small>
        </dd>
      </div>
    </dl>
  );
}
function Retire() {
  const [s, setS] = useState(false);
  return s ? (
    <div className="row">
      <button type="button" className="danger" onClick={() => act(R.retire)}>
        Yes, retire from the rally
      </button>
      <button type="button" className="quiet" onClick={() => setS(false)}>
        Keep going
      </button>
    </div>
  ) : (
    <button type="button" className="quiet" onClick={() => setS(true)}>
      Retire
    </button>
  );
}
function Ladder({ g }: { g: GameState }) {
  const r = g.rally!,
    e = R.entryOf(g),
    ev = eventOf(g, e),
    quick = R.speedFactors(g),
    out: React.ReactNode[] = [];
  r.stages.forEach((s, i) => {
    if (i && r.stages[i - 1].loop !== s.loop) {
      const n = r.stages[i - 1].loop;
      out.push(
        <li key={`s${n}`} className={`svc ${r.next > i || (r.next === i && r.phase !== 'service') ? 'past' : ''}`}>
          <span>{serviceName(ev, e.level, n)}</span>
          <span>{nightAfter(ev, e.level, n) ? 'until morning' : `${ev.services[n]} min`}</span>
        </li>,
      );
    }
    const x = r.results[i];
    out.push(
      <li key={s.n} className={`${i === r.next && !['service', 'finish'].includes(r.phase) ? 'now' : ''} ${s.night ? 'night' : ''}`}>
        <b>SS{s.n}</b>
        <span>
          {s.name}
          <br />
          <small>
            {s.miles} mi, {s.surface}
            {s.night ? ', dark' : ''}
            {s.chicane ? ', chicane' : ''}
            {R.ruts(s) ? ', rutted' : ''}
          </small>
        </span>
        <span className="r">
          {x ? (
            x.time === null ? (
              x.note === 'missed' ? (
                'Missed'
              ) : x.note === 'cancelled' ? (
                'Cancelled'
              ) : (
                'Out'
              )
            ) : (
              <>
                {R.clock(x.time)}
                <br />
                <small>
                  {x.note === 'given' ? 'Given' : `P${x.pos}`}
                  {x.note === 'given' ? '' : `, SF ${R.sf(quick.stages[i]?.get('you'))}`}
                </small>
              </>
            )
          ) : (
            ''
          )}
        </span>
      </li>,
    );
  });
  return (
    <>
      <ol className="ladder">{out}</ol>
      <small>Stage names and lengths are generated. The total matches the event.</small>
    </>
  );
}
/** Nobody has driven yet, so this is the order they leave in. */
function StartList({ g, ids }: { g: GameState; ids: string[] }) {
  const r = g.rally!,
    order = r.order ?? [];
  if (!order.length) return <Empty>{ids.length} starters.</Empty>;
  const rows = order.map((id, i) => ({ id, i })).filter((x) => ids.includes(x.id)),
    me = rows.findIndex((x) => x.id === 'you');
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Start</th>
            <th>Driver</th>
            <th className="r">
              <abbr title="Speed factor">SF</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((_, k) => k < 5 || Math.abs(k - me) <= 2)
            .map(({ id, i }) => {
              const x = r.field.find((y) => y.id === id),
                s = speedOf(g, id);
              return (
                <tr key={id} className={id === 'you' ? 'you' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    <Who g={g} id={id} name={x?.name ?? g.driver} />
                    {x && (
                      <>
                        <br />
                        <small>{x.car}</small>
                      </>
                    )}
                  </td>
                  <td className="r">{s.seed ? sfText(s) : ''}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <small>Seeded by speed factor, fastest first. Anybody without one starts at the back.</small>
    </>
  );
}
function Standings({ g }: { g: GameState }) {
  const r = g.rally!,
    [view, setView] = useState<'cls' | 'all' | 'stage'>('cls'),
    quick = R.speedFactors(g),
    k = r.results.length - 1,
    stage = view === 'stage' && k >= 0,
    every = R.standings(g, view === 'cls' ? weekendClass(g) : undefined),
    on = new Map<string, number | null>([...r.field.map((x) => [x.id, x.times[k] ?? null] as const), ['you', r.results[k]?.time ?? null]]),
    // The last stage is everybody who got through it, quickest first. The rest of the time it is the rally.
    rows = stage
      ? every
          .map((x) => ({ ...x, time: on.get(x.id) ?? null }))
          .filter((x) => x.time !== null)
          .sort((a, b) => a.time! - b.time!)
      : every,
    me = rows.findIndex((x) => x.you),
    lead = rows[0]?.time ?? 0;
  const show = rows.map((x, i) => ({ x, i })).filter(({ i }) => i < 5 || (me >= 0 && Math.abs(i - me) <= 2)),
    fast = (id: string) => (stage ? quick.stages[k].get(id) : quick.event(id)),
    some = rows.some((x) => fast(x.id));
  return (
    <>
      <Seg
        label="Standings"
        value={view}
        options={[
          { id: 'cls', label: 'Class' },
          { id: 'all', label: 'Overall' },
          ...(k >= 0 ? [{ id: 'stage' as const, label: `SS${r.results[k].n}` }] : []),
        ]}
        onChange={(v) => setView(v as typeof view)}
      />
      {r.results.length ? (
        rows.length ? (
          <table>
            <thead>
              <tr>
                <th></th>
                <th>Driver</th>
                {some && (
                  <th className="r">
                    <abbr title="Speed factor">SF</abbr>
                  </th>
                )}
                <th className="r">Time</th>
              </tr>
            </thead>
            <tbody>
              {show.map(({ x, i }) => (
                <tr key={x.name + i} className={x.you ? 'you' : ''}>
                  <td>{x.time === null ? '' : i + 1}</td>
                  <td>
                    <Who g={g} id={x.id} name={x.name} />
                    <br />
                    <small>{x.car}</small>
                  </td>
                  {some && <td className="r">{fast(x.id) ? R.sf(fast(x.id)) : ''}</td>}
                  <td className="r">
                    {x.time === null ? (x.dq ? 'Excluded' : 'Out') : i === 0 ? R.clock(x.time) : `+${R.clock(x.time - lead)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Nobody got through it.</Empty>
        )
      ) : (
        <StartList g={g} ids={every.map((x) => x.id)} />
      )}
      {k >= 0 && (
        <small>
          {some
            ? 'SF is speed factor: 50 is the average of everybody here, in any class.'
            : stage
              ? 'No speed factors for this stage. It was too short, or everybody was given a time.'
              : 'Speed factors for the rally start after four stages that count.'}
        </small>
      )}
      {r.penalties > 0 && !stage && <small>Includes {r.penalties} seconds of road penalties.</small>}
    </>
  );
}
function Loadout({ g }: { g: GameState }) {
  const r = g.rally!,
    ts = g.tires.filter((t) => t.status === 'ok' && t.tread > 3).sort((a, b) => a.kind.localeCompare(b.kind) || b.tread - a.tread),
    sp = COMPS.filter((k) => g.spares[k] > 0),
    e = R.entryOf(g),
    cap = room(g, e),
    packs = cap !== null && !e.rental,
    too = over(g, e);
  return (
    <Panel title="Load-out">
      <Sky g={g} e={e} />
      <h3>
        Tires to bring, {r.taken.length}
        {!e.rental && ` on ${rims(g).ok} wheels`}
      </h3>
      <div className="tires">
        {ts.map((t) => (
          <TireCard key={t.id} t={t} cls={r.taken.includes(t.id) ? 'on' : ''} onClick={() => act((s) => R.toggleTire(s, t.id))} />
        ))}
      </div>
      {packs && sp.length ? (
        <>
          <h3>Spares to bring</h3>
          <div className="row">
            {sp.map((k) => (
              <button
                key={k}
                type="button"
                className={`small ${r.spares[k] ? 'on' : ''}`}
                aria-pressed={!!r.spares[k]}
                onClick={() => act((s) => toggleSpare(s, k))}
              >
                {r.spares[k] ? '✓ ' : ''}
                {COMP[k].spare}
                {g.spares[k] > 1 ? ` ×${g.spares[k]}` : ''}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          <b>Spares:</b>{' '}
          {sp.length ? sp.map((k) => COMP[k].spare).join('; ') : 'none. Anything that breaks gets patched, or bought from another team.'}
        </p>
      )}
      {packs && (
        <p className={too > 0 ? 'note board' : ''}>
          <b>Loaded to {Math.round((load(g) / cap!) * 100)}%.</b>{' '}
          {too > 0
            ? `That is too much. Trouble on the road is ${Math.round((strain(g, e) - 1) * 100)}% more likely. Leave something at home, or go anyway.`
            : "Tires, tools, spares and everybody's bags fit."}
        </p>
      )}
      {!r.codriver.name && (
        <div className="note bad row sb">
          <span>You need a co-driver to start.</span>
          <button type="button" onClick={() => act(R.hireStandIn)}>
            Take the stand-in, {money(K.standInCodriver)}
          </button>
        </div>
      )}
      <div className="dock">
        <button type="button" className="go" disabled={!r.codriver.name} onClick={() => act(R.driveOut)}>
          Hit the road
        </button>
      </div>
    </Panel>
  );
}
function Tech({ g }: { g: GameState }) {
  const r = g.rally!,
    must = r.mustFix ?? [],
    soft = pleadable(g),
    to = openUp[weekendClass(g)],
    left = nightHours(r),
    e = R.entryOf(g),
    up = to && must.some((id) => FAULT[id].kind === 'class' && FAULT[id].cls && !FAULT[id].cls!.includes(to));
  const home = (
    <button type="button" onClick={() => act((s) => R.retire(s))}>
      Go home
    </button>
  );
  return (
    <Panel title="Scrutineering" side={<small>{strictWord(strictness(g, e))}</small>}>
      {r.log
        .filter((l) => l.h === 'Scrutineering')
        .map((l, i) => (
          <p key={i} className={l.tone === 'bad' ? 'note board' : ''}>
            {l.t}
          </p>
        ))}
      {must.length > 0 && (
        <>
          <p>
            No sticker until these are right. You have about {num(left, 1)} hours of work left tonight
            {r.crew.length || r.hands ? ', counting your crew' : ''}.
          </p>
          <ul className="list">
            {must.map((id) => {
              const f = FAULT[id];
              return (
                <li key={id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                  <div>
                    <b>{f.name}</b>
                    <br />
                    <small>
                      {f.detail} {f.site ? `${f.hours} hour${f.hours === 1 ? '' : 's'}.` : 'Cannot be done here.'}
                    </small>
                  </div>
                  {f.site && (
                    <button type="button" disabled={f.hours > left} onClick={() => act((s) => fixAtRally(s, id))}>
                      Fix it, {money(siteCost(id))}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="row">
            {soft.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  act((s) => {
                    plead(s);
                  })
                }
              >
                Promise to fix it by the next one, {Math.round(pleadOdds(g) * 100)}%
              </button>
            )}
            {up && (
              <button type="button" onClick={() => act(moveUp)}>
                Run in {CLASS_NAME[to!]} instead
              </button>
            )}
            {home}
          </div>
        </>
      )}
      {r.techIssues.length > 0 && (
        <>
          <p>The scrutineer will not pass the car:</p>
          <ul>
            {r.techIssues.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p>You have one evening to sort it out. If the repair fails, the weekend is over.</p>
          <div className="row">
            <button type="button" className="go" onClick={() => act(R.fixTech)}>
              Work through the night, about $180
            </button>
            {!must.length && home}
          </div>
        </>
      )}
      {!must.length && !r.techIssues.length && (
        <>
          <p>Harness dates, helmet tags, lights, cage. The inspector shines a flashlight into the strut towers and nods.</p>
          <div>
            <button type="button" className="go" onClick={() => act(R.passTech)}>
              Get the sticker
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
const SKY: Surf[] = ['dry', 'wet', 'snow', 'ice'];
function Forecast({ g, loops }: { g: GameState; loops: number[] }) {
  const r = g.rally!;
  return (
    <table>
      <thead>
        <tr>
          <th>Forecast</th>
          {SKY.map((s) => (
            <th key={s} className="r nowrap">
              <Wx s={s} />
              {R.SURF_NAME[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {loops.map((l) => (
          <tr key={l}>
            <td>Loop {l + 1}</td>
            {SKY.map((s) => (
              <td key={s} className="r">
                {r.forecast[l][s] >= 50 ? <b>{r.forecast[l][s]}%</b> : `${r.forecast[l][s]}%`}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Recce({ g }: { g: GameState }) {
  const r = g.rally!;
  return (
    <Panel title="Recce">
      <p>
        You drive the stages at road speed and write the notes you will trust at three times that. Better notes mean more pace and fewer
        accidents. {r.late && <b className="neg">You arrived late, so there is time for one pass.</b>}
      </p>
      <div className="tight">
        {(Object.keys(R.RECCE) as R.Recce[]).map((k) => (
          <button key={k} type="button" className="choice" disabled={r.late && k !== 'once'} onClick={() => act((s) => R.doRecce(s, k))}>
            {R.RECCE[k].name}
            <small>
              {R.RECCE[k].note}. Fatigue +{R.RECCE[k].tired}
            </small>
          </button>
        ))}
      </div>
      <Forecast g={g} loops={[...new Set(r.stages.map((s) => s.loop))]} />
    </Panel>
  );
}
function setWords(g: GameState) {
  const k = g.rally!.setup ?? 'std',
    p = R.settingFor(g, k),
    w = Math.round((R.SETTING[k].wear - 1) * 100);
  if (k === 'std') return 'No gain and no loss.';
  return `${Math.abs(p).toFixed(1)}% ${p < 0 ? 'quicker' : 'slower'} on these stages, if the forecast holds, with ${Math.abs(w)}% ${w < 0 ? 'less' : 'more'} suspension and axle wear and ${w < 0 ? 'fewer' : 'more'} punctures.`;
}
function LoopSetup({ g }: { g: GameState }) {
  const r = g.rally!,
    loop = R.loopOf(r),
    st = R.loopStages(r),
    pool = R.takenTires(g)
      .filter((t) => t.status === 'ok')
      .sort((a, b) => a.kind.localeCompare(b.kind) || b.tread - a.tread),
    miles = st.reduce((s, x) => s + x.miles, 0),
    winter = eventOf(g, R.entryOf(g)).surface.snow > 0.5;
  return (
    <>
      {r.why && <StageCard g={g} />}
      <Panel title={`Loop ${loop + 1}: SS${st[0].n} to SS${st[st.length - 1].n}, ${num(miles, 1)} miles`}>
        <Forecast g={g} loops={[loop]} />
        <div className="row sb">
          <h3>Tires on the car</h3>
          <div className="row">
            <button type="button" className="small" onClick={() => act((s) => R.presetTires(s, 'best'))}>
              Best gravel
            </button>
            <button type="button" className="small" onClick={() => act((s) => R.presetTires(s, 'worn'))}>
              Save the good ones
            </button>
            <button
              type="button"
              className="small"
              disabled={bestTires(g, 'winter', 4, pool).length < 4}
              onClick={() => act((s) => R.presetTires(s, 'winter'))}
            >
              Winter
            </button>
            <button type="button" className="small" disabled={r.mounted.length !== 4} onClick={() => act((s) => swapEnds(s.rally!))}>
              Swap front and rear
            </button>
          </div>
        </div>
        <div className="tires">
          {pool.map((t) => {
            const on = r.mounted.includes(t.id),
              sp = r.carried.includes(t.id);
            return (
              <div key={t.id} className="tight">
                <TireCard t={t} cls={on ? 'on' : sp ? 'spare' : ''} onClick={() => act((s) => R.mountTire(s, t.id))}>
                  <span>{on ? (r.mounted.indexOf(t.id) < 2 ? 'Front' : 'Rear') : sp ? 'Spare' : 'In the van'}</span>
                </TireCard>
                {!on && (
                  <button type="button" className="small" onClick={() => act((s) => R.carryTire(s, t.id))}>
                    {sp ? 'Leave behind' : 'Carry as spare'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="row sb">
          <span>
            {r.mounted.length} fitted, {r.carried.length} of 2 spares.{' '}
            {winter && r.mounted.some((id) => g.tires.find((t) => t.id === id)?.kind !== 'winter') && (
              <b className="neg">Gravel tires on snow are dangerous.</b>
            )}
          </span>
          <span className="row">
            <button type="button" className="small" onClick={() => act((s) => R.buyAtEvent(s, 'used'))}>
              Buy used, {money(K.tire.used * 1.12)}
            </button>
            <button type="button" className="small" onClick={() => act((s) => R.buyAtEvent(s, winter ? 'winter' : 'new'))}>
              Buy {winter ? 'winter' : `new ${brand(atRally(g)).name}`}, {money(tirePrice(g, winter ? 'winter' : 'new', atRally(g)) * 1.12)}
            </button>
          </span>
        </div>
        {!winter && (
          <small>
            {matched(g, r.mounted)
              ? `Four matching ${brand(matched(g, r.mounted)!.id).name} tires${matched(g, r.mounted)!.ok ? ', all with invoices' : ', but not all with a usable invoice'}.`
              : 'Mixed tires. No maker pays contingency on those.'}
          </small>
        )}
        <div className="row sb">
          <h3>Springs and dampers</h3>
          <Seg
            label="Setup"
            value={r.setup ?? 'std'}
            options={(Object.keys(R.SETTING) as R.Setting[]).map((id) => ({ id, label: R.SETTING[id].name }))}
            onChange={(v) =>
              act((s) => {
                s.rally!.setup = v;
              })
            }
          />
        </div>
        <small>
          {R.SETTING[r.setup ?? 'std'].note}. {setWords(g)}
        </small>
        <h3>Plan for this loop</h3>
        <FightCard g={g} />
        <AggroPick g={g} />
        <Drinks g={g} />
        <Go g={g} off={r.mounted.length !== 4} />
      </Panel>
    </>
  );
}
/** The start button, with a way to take just one stage whatever the setting. */
function Go({ g, off }: { g: GameState; off?: boolean }) {
  const r = g.rally!,
    how = stops(g),
    left = R.loopStages(r).filter((s) => s.n > r.next),
    a = r.next + 1,
    z = left[left.length - 1].n;
  return (
    <div className="row dock">
      <div className="ph pacenow">
        <span>
          <b>{R.AGGRO[r.aggro].name}</b>
          <small>
            {' '}
            {odds(g, r.aggro, left).off}% off the road, {odds(g, r.aggro, left).mech}% breaks
          </small>
        </span>
        <button type="button" className="small quiet" onClick={() => document.getElementById('pace')?.scrollIntoView({ block: 'center' })}>
          Change pace
        </button>
      </div>
      <button type="button" className="go" disabled={off} onClick={() => act((s) => R.drive(s, how))}>
        {how === 'stage' || (how === 'loop' && a === z)
          ? `Start SS${a}`
          : how === 'loop'
            ? `Drive SS${a} to SS${z}`
            : 'Drive until something needs you'}
      </button>
      {how !== 'stage' && !(how === 'loop' && a === z) && (
        <button type="button" disabled={off} onClick={() => act((s) => R.drive(s, 'stage'))}>
          Just SS{a}
        </button>
      )}
    </div>
  );
}
/** Chances over the rest of the loop, in percent. */
function odds(g: GameState, a: Aggro, left: Stage[]) {
  const st = g.rally!.stages[g.rally!.next],
    miles = left.reduce((s, x) => s + x.miles, 0);
  return {
    off: Math.round(100 * (1 - left.reduce((p, s) => p * (1 - R.incidentRisk(g, s, a)), 1))),
    mech: Math.round(100 * (1 - COMPS.reduce((p, k) => p * (1 - R.mechRisk(g, { ...st, miles }, a, k)), 1))),
  };
}
function AggroPick({ g }: { g: GameState }) {
  const r = g.rally!,
    left = R.loopStages(r).filter((s) => s.n > r.next);
  const pct = (a: Aggro) => odds(g, a, left).off,
    mech = (a: Aggro) => odds(g, a, left).mech;
  return (
    <>
      <div className="aggro" id="pace">
        {(Object.keys(R.AGGRO) as Aggro[]).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={r.aggro === a}
            onClick={() =>
              act((s) => {
                s.rally!.aggro = a;
              })
            }
          >
            <b>{R.AGGRO[a].name}</b>
            <small>{R.AGGRO[a].note}</small>
            <small>
              <b>{worth(g, a, left)}</b>, {pct(a)}% off<span className="hm"> road</span>, {mech(a)}% <span className="hm">mechanical</span>
              <span className="ph">breaks</span>
            </small>
          </button>
        ))}
      </div>
      <small>
        Times and chances cover the rest of this loop, against driving normally. Most trips off the road cost seconds. Roughly one in eight
        ends the rally, and more when you attack.
      </small>
    </>
  );
}
function StageCard({ g }: { g: GameState }) {
  const r = g.rally!,
    x = r.results[r.results.length - 1];
  if (!x) return null;
  const quick = R.speedFactors(g),
    s = r.stages[x.n - 1],
    left = R.loopStages(r).filter((y) => y.n > x.n).length;
  const from = r.ranFrom ?? r.results.length - 1,
    run = r.results.slice(from, -1),
    was = r.results
      .slice(0, from)
      .reverse()
      .find((y) => y.place),
    up = was && x.place ? was.place! - x.place : 0;
  return (
    <div className="report" aria-live="polite">
      {run.length > 0 && (
        <ul className="list">
          {run.map((y) => (
            <li key={y.n}>
              <div className="row sb">
                <b>
                  SS{y.n}, {r.stages[y.n - 1].name}
                </b>
                {y.time !== null && (
                  <span>
                    {R.clock(y.time)}, P{y.pos}, SF {R.sf(quick.stages[y.n - 1]?.get('you'))}
                  </span>
                )}
              </div>
              <small>{y.lines.join(' ')}</small>
            </li>
          ))}
        </ul>
      )}
      <div className="row sb">
        <h3>
          SS{x.n}, {s.name}, {s.miles} miles
        </h3>
        <small>
          <Wx s={R.skyOf(r, s)} />
          {R.SURF_NAME[R.skyOf(r, s)]}, {R.AGGRO[x.aggro].name.toLowerCase()}
        </small>
      </div>
      {x.time !== null && (
        <div className="tally">
          {x.place && (
            <div>
              <span className="big">P{x.place}</span>
              <span>
                in class
                <br />
                <small className={up > 0 ? 'pos' : up < 0 ? 'neg' : ''}>
                  {!was ? (
                    'After the first stage'
                  ) : up ? (
                    <b>{`${up > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(up)} since SS${was.n}`}</b>
                  ) : (
                    `Same as after SS${was.n}`
                  )}
                </small>
              </span>
            </div>
          )}
          <div>
            <span className="big">{R.clock(x.time)}</span>
            <span>
              {x.gap > 0.05 ? `P${x.pos} on this stage, ${R.clock(x.gap)} off the best` : 'Fastest in class on this stage'}
              <br />
              <small>
                Speed factor {R.sf(quick.stages[x.n - 1]?.get('you'))}
                {quick.stages[x.n - 1]?.get('you')
                  ? ''
                  : [...quick.stages[x.n - 1].values()].some((v) => v)
                    ? ', too far off the average to count'
                    : ', because this stage counts for nobody'}
              </small>
            </span>
          </div>
        </div>
      )}
      {x.lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
      {r.why && <p className="note board">{r.why}</p>}
      {r.phase === 'stage' && left > 0 && r.stages[r.next].loop === s.loop && (
        <small>
          {left} stage{left > 1 ? 's' : ''} before {s.loop === r.stages[r.stages.length - 1].loop ? 'the finish' : 'service'}.
        </small>
      )}
    </div>
  );
}
function StageControl({ g }: { g: GameState }) {
  const r = g.rally!,
    st = r.stages[r.next],
    fs = R.paceFactors(g, st, r.aggro),
    w = R.skyOf(r, st);
  return (
    <>
      <StageCard g={g} />
      <Panel
        title={`SS${st.n}, ${st.name}`}
        side={
          <span>
            <Wx s={w} />
            {st.miles} miles, {st.surface}, {R.SURF_NAME[w].toLowerCase()}
            {st.night ? ', dark' : ''}
          </span>
        }
      >
        <FightCard g={g} />
        <AggroPick g={g} />
        <Drinks g={g} />
        {R.ruts(st) > 0 && (
          <small>
            {R.ruts(st) > 1 ? 'Third time over this road. It is mostly holes now.' : 'Second time over this road, and the ruts are deeper.'}{' '}
            Harder on suspension, steering and tires.
          </small>
        )}
        {st.chicane && (
          <small>
            {st.chicane === 'virtual'
              ? 'Virtual chicane: slow to 25 mph until the box on the dash is happy, or take 10 seconds to a minute.'
              : 'Hay bale chicane, 15 seconds for each one you move.'}{' '}
            About {Math.round(chicaneOdds(g) * 100)}% likely to cost you at this pace.
          </small>
        )}
        <Go g={g} />
        <details>
          <summary>What is costing you time</summary>
          <table>
            <tbody>
              {fs
                .filter((f) => Math.abs(f.v) > 0.05)
                .map((f) => (
                  <tr key={f.label}>
                    <td>{f.label}</td>
                    <td className="r">
                      {f.v > 0 ? '+' : ''}
                      {f.v.toFixed(1)}%
                    </td>
                  </tr>
                ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Behind a perfect run in the fastest car</td>
                <td className="r">{fs.reduce((s, f) => s + f.v, 0).toFixed(1)}%</td>
              </tr>
            </tfoot>
          </table>
        </details>
      </Panel>
    </>
  );
}
function Snag({ g }: { g: GameState }) {
  const s = g.rally!.snag!;
  return (
    <>
      <StageCard g={g} />
      <Panel
        title={
          s.kind === 'puncture'
            ? 'No tires left'
            : s.kind === 'stuck'
              ? 'Stopped on stage'
              : s.kind === 'transit'
                ? 'Stopped on the way to service'
                : `${COMP[s.comp!].name} trouble`
        }
      >
        {s.kind === 'transit' && (
          <p>
            {s.text} The {COMP[s.comp!].name.toLowerCase()} gave up.
          </p>
        )}
        <p>What do you want to do?</p>
        <div className="tight">
          {R.snagChoices(g).map((c) => (
            <button key={c.id} type="button" className="choice" onClick={() => act((x) => R.resolveSnag(x, c.id))}>
              {c.label}
              <small>{c.note}</small>
            </button>
          ))}
        </div>
      </Panel>
    </>
  );
}
function NextDoor({ g }: { g: GameState }) {
  const n = nextDoor(g),
    s = g.rally!.svc!;
  if (!n) return null;
  const job = theyNeed(g),
    owed = owesYou(g);
  return (
    <div className="note board row sb">
      <span>
        <b>
          <Who g={g} id={n.rival.id} name={n.rival.name} />
        </b>{' '}
        is parked next to you with a {n.rival.car}.{' '}
        {n.racer.out
          ? 'They are out, and eating your chips.'
          : s.mate
            ? 'They are under your car.'
            : s.lent
              ? 'They will remember that.'
              : job
                ? `They have ${job}.`
                : owed
                  ? 'They owe you one.'
                  : 'They have it under control.'}
        {n.rival.grudge ? ' They have not forgotten the protest.' : ''} <small>{bankWord(n.rival)}.</small>
      </span>
      <span className="row">
        {job && !s.lent && (
          <button type="button" className="small" disabled={s.minutes <= LEND + 4} onClick={() => act(lendHand)}>
            Help them, {LEND} min
          </button>
        )}
        {owed && !s.mate && (
          <button type="button" className="small" onClick={() => act(callIn)}>
            Call in the favor
          </button>
        )}
      </span>
    </div>
  );
}
function Service({ g }: { g: GameState }) {
  const r = g.rally!,
    s = r.svc!,
    ws = R.workers(g),
    plan = R.servicePlan(g),
    over = plan.some((p) => p.total > s.minutes),
    c = car(g, R.entryOf(g).car)!,
    nt = s.night,
    scale = Math.max(nt ? s.minutes : s.minutes * 1.15, ...plan.map((p) => p.total)),
    sleep = nt ? R.sleepPlan(g) : null,
    mins = (n: number) => (nt ? spell(n) : `${n} min`),
    ev = eventOf(g, R.entryOf(g)),
    name = serviceName(ev, R.entryOf(g).level, s.idx),
    lift = sleep ? Math.round(R.sleepFatigue(g, sleep.you)) : 0;
  return (
    <>
      <StageCard g={g} />
      <Panel
        title={nt ? 'Overnight service' : name}
        side={
          nt ? (
            <small>
              In at {clockAt(nt.start)}, out at {clockAt(nt.out)}
            </small>
          ) : (
            <span className="clockbox">{s.minutes}:00</span>
          )
        }
      >
        {!nt && <Drinks g={g} />}
        {nt && sleep && (
          <>
            <p>
              Whatever you do not work, you sleep.
              {r.crew.length + (r.hands ?? 0) === 0
                ? ' With no crew, every job here comes out of your night.'
                : ' Hand jobs to the crew and you can go to bed, but a short night costs them too.'}
              {nt.site ? ' You are sleeping next to the car, so there is no drive to a bed.' : ''}
            </p>
            <div className="stats">
              <Stat
                label="You would sleep"
                value={`${num(sleep.you, 1)} h`}
                bad={sleep.you < 4}
                note={sleep.you >= 7 ? 'A full night' : sleep.you >= 5 ? 'Enough' : 'You will feel it on the stages'}
              />
              <Stat
                label="Fatigue tomorrow"
                value={num(Math.max(0, Math.min(100, g.fatigue + lift)))}
                note={`${Math.round(g.fatigue)} now`}
                bad={g.fatigue + lift > 45}
              />
              <Stat
                label="Your co-driver sleeps"
                value={`${num(sleep.co, 1)} h`}
                bad={sleep.co < 5}
                note={sleep.co < 5 ? 'Worse notes tomorrow' : undefined}
              />
            </div>
          </>
        )}
        <p>
          {r.ranFrom !== undefined && 'Your crew has suggested a plan. Change anything you like. '}People work at the same time, each down
          the list in order. Times are estimates and can run a third longer.{' '}
          {!nt && (r.lateMin ?? 0) > 0 && `You are ${r.lateMin} minutes late on this leg. `}
          {s.overrun === 'penalty' && `More than ${R.MAX_LATE} minutes late in a leg and you are out.`}
        </p>
        {s.tasks.some((t) => t.spare && !r.spares[t.comp!]) && (
          <p>
            <b>
              {R.donors(g).length
                ? `${R.donors(g).length} other ${R.donors(g).length === 1 ? 'team runs a car' : 'teams run cars'} that share${R.donors(g).length === 1 ? 's' : ''} parts with yours`
                : 'Nobody else here runs a car like yours'}
            </b>
            {R.donors(g).some((x) => x.out)
              ? `, and ${R.donors(g).filter((x) => x.out).length} of them ${R.donors(g).filter((x) => x.out).length === 1 ? 'is' : 'are'} already out`
              : ''}
            . Asking around for a part works about {Math.round(R.scroungeOdds(g) * 100)}% of the time.
          </p>
        )}
        <NextDoor g={g} />
        <div className="timeline">
          {plan.map(({ w, ts, total }) => (
            <div key={w.id}>
              <span title={w.knack && KNACK[w.knack].name}>{w.name}</span>
              <div
                className="tl"
                role="img"
                aria-label={nt ? `${spell(total)} of work, ${sleep![w.id]} hours of sleep` : `${total} of ${s.minutes} minutes`}
              >
                {ts.map((t) => (
                  <i
                    key={t.id}
                    className={total > s.minutes ? 'over' : ''}
                    style={{ width: `${(R.taskMinutes(t, w) / scale) * 100}%` }}
                    title={t.label}
                  >
                    {t.label}
                  </i>
                ))}
                <span
                  style={{
                    position: 'absolute',
                    left: `${(s.minutes / scale) * 100}%`,
                    top: 0,
                    bottom: 0,
                    width: 2,
                    background: 'var(--red-fill)',
                  }}
                />
              </div>
              <span className={`r ${total > s.minutes || (sleep && sleep[w.id] < 4) ? 'neg' : ''}`}>
                {sleep ? (
                  <>
                    {total ? spell(total) : 'In bed'}
                    <br />
                    <small>{num(sleep[w.id], 1)} h sleep</small>
                  </>
                ) : (
                  `${total} min`
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="row">
          <button type="button" onClick={() => act(R.autoAssign)}>
            Suggest a plan
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() =>
              act((x) => {
                for (const t of x.rally!.svc!.tasks) t.who = null;
              })
            }
          >
            Clear
          </button>
        </div>
        {nt && <NightJobs g={g} />}
        {!nt &&
          (['must', 'should', 'fine'] as const).map((lv) => {
            const ts = R.byNeed(g, lv),
              ok = lv === 'fine' ? COMPS.filter((k) => !s.tasks.some((t) => t.comp === k)) : [];
            return (
              <section key={lv} className={`need ${lv}`}>
                <h3>{{ must: 'Needs doing', should: 'Worth doing if there is time', fine: 'Fine as it is' }[lv]}</h3>
                {ok.length > 0 && <p>{ok.map((k) => `${COMP[k].name} ${Math.round(c.comps[k].known)}`).join(', ')}.</p>}
                {ts.length > 0 && (
                  <CardTable>
                    <thead>
                      <tr>
                        <th>Job</th>
                        <th>Condition</th>
                        <th>Spares</th>
                        <th>Who</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ts.map((t) => {
                        const n = t.comp ? (r.spares[t.comp] ?? 0) : 0;
                        return (
                          <tr key={t.id}>
                            <td>
                              <b>{t.label}</b>
                              <br />
                              <small>
                                {R.need(g, t).why}. {mins(t.min)}.
                              </small>
                            </td>
                            <td>{t.comp && <Bar v={c.comps[t.comp].known} err={c.comps[t.comp].err} />}</td>
                            <td>
                              {t.spare ? (
                                n ? (
                                  <>
                                    {n} kit{n > 1 ? 's' : ''}
                                    {R.fromVan(r, t.comp!) && (
                                      <>
                                        <br />
                                        <small>In their van, {money(R.vanPrice(g, t.comp!))}</small>
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="small"
                                    disabled={s.asked.includes(t.comp as CompKey)}
                                    onClick={() => act((x) => R.scrounge(x, t.comp!))}
                                  >
                                    {s.asked.includes(t.comp as CompKey) ? 'None around' : `Ask, ${R.askMinutes(g)} min`}
                                  </button>
                                )
                              ) : t.comp ? (
                                'Not needed'
                              ) : (
                                ''
                              )}
                            </td>
                            <td>
                              <select
                                aria-label={`Who does: ${t.label}`}
                                value={t.who ?? ''}
                                disabled={t.spare && !n}
                                onChange={(x) => act((y) => R.assign(y, t.id, x.target.value || null))}
                              >
                                <option value="">Nobody</option>
                                {(t.kind === 'rest' ? ws.filter((w) => w.id === 'you') : ws).map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name}, {mins(R.taskMinutes(t, w))}
                                    {R.suits(w, t) ? ', their thing' : ''}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </CardTable>
                )}
                {!ts.length && !ok.length && <small>{lv === 'must' ? 'Nothing. The car can leave as it is.' : 'Nothing.'}</small>}
              </section>
            );
          })}
        {!nt && (
          <div className="row">
            <span>If a job runs over:</span>
            <Seg
              label="If a job runs over"
              value={s.overrun}
              options={[
                { id: 'leave', label: 'Leave it unfinished' },
                { id: 'penalty', label: 'Finish it, 10 s a minute' },
              ]}
              onChange={(v) =>
                act((x) => {
                  x.rally!.svc!.overrun = v;
                })
              }
            />
          </div>
        )}
        <div className="dock">
          <button type="button" className="go" onClick={() => act(R.doService)}>
            {nt
              ? plan.some((p) => p.ts.length)
                ? 'Work, then sleep'
                : 'Go to bed'
              : over
                ? 'Start anyway'
                : plan.some((p) => p.ts.length)
                  ? 'Start work'
                  : 'Skip service'}
          </button>
        </div>
      </Panel>
    </>
  );
}
/** One row for each part of the car, with every way of fixing it in the same menu. */
function NightJobs({ g }: { g: GameState }) {
  const r = g.rally!,
    s = r.svc!,
    ws = R.workers(g),
    c = car(g, R.entryOf(g).car)!;
  const row = (key: string, ts: SvcTask[]) => {
    const k = ts[0].comp,
      mine = ts.find((t) => t.who),
      n = k ? (r.spares[k] ?? 0) : 0,
      head = ts.find((t) => t.kind === 'big') ?? ts[0],
      name = k ? COMP[k].name : head.label;
    const pick = (v: string) =>
      act((x) => {
        for (const t of ts) R.assign(x, t.id, null);
        if (v) {
          const [id, who] = v.split('|');
          R.assign(x, id, who);
        }
      });
    return (
      <tr key={key}>
        <td>
          <b>{name}</b>
          <br />
          <small>{R.need(g, head).why}.</small>
        </td>
        <td>{k && <Bar v={c.comps[k].known} err={c.comps[k].err} />}</td>
        <td>
          {k &&
            (n ? (
              <>
                {n} kit{n > 1 ? 's' : ''}
                {R.fromVan(r, k) && (
                  <>
                    <br />
                    <small>In their van, {money(R.vanPrice(g, k))}</small>
                  </>
                )}
              </>
            ) : (
              <button type="button" className="small" disabled={s.asked.includes(k)} onClick={() => act((x) => R.scrounge(x, k))}>
                {s.asked.includes(k) ? 'None around' : `Ask, ${R.askMinutes(g)} min`}
              </button>
            ))}
        </td>
        <td>
          <select aria-label={`Tonight: ${name}`} value={mine ? `${mine.id}|${mine.who}` : ''} onChange={(x) => pick(x.target.value)}>
            <option value="">Leave it</option>
            {ts
              .filter((t) => !t.spare || n)
              .map((t) => (
                <optgroup key={t.id} label={k ? t.label : 'Who'}>
                  {ws.map((w) => (
                    <option key={w.id} value={`${t.id}|${w.id}`}>
                      {w.name}, {spell(R.taskMinutes(t, w))}
                      {R.suits(w, t) ? ', their thing' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
          {mine && (
            <small>
              <br />
              {k ? `${mine.label}, ` : ''}
              {spell(
                R.taskMinutes(
                  mine,
                  ws.find((w) => w.id === mine.who)!,
                ),
              )}
            </small>
          )}
        </td>
      </tr>
    );
  };
  const rows = [
    ...COMPS.map((k) => ({ key: k as string, ts: s.tasks.filter((t) => t.comp === k) })),
    ...s.tasks.filter((t) => !t.comp).map((t) => ({ key: t.id, ts: [t] })),
  ]
    .filter((x) => x.ts.length)
    .map((x) => ({ ...x, lv: R.need(g, x.ts.find((t) => t.kind === 'big') ?? x.ts[0]).level }));
  const list = (lv: R.Need) => (
      <CardTable>
        <thead>
          <tr>
            <th>Part</th>
            <th>Condition</th>
            <th>Spares</th>
            <th>Tonight</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((x) => x.lv === lv)
            .sort((a, b) => (a.ts[0].comp ? c.comps[a.ts[0].comp].known : 101) - (b.ts[0].comp ? c.comps[b.ts[0].comp].known : 101))
            .map((x) => row(x.key, x.ts))}
        </tbody>
      </CardTable>
    ),
    has = (lv: R.Need) => rows.some((x) => x.lv === lv),
    rest = COMPS.filter((k) => !rows.some((x) => x.key === k));
  return (
    <>
      <section className="need must">
        <h3>Needs doing</h3>
        {has('must') ? list('must') : <small>Nothing. You could all just go to bed.</small>}
      </section>
      {has('should') && (
        <section className="need should">
          <h3>Worth doing if somebody is awake</h3>
          {list('should')}
        </section>
      )}
      {(has('fine') || rest.length > 0) && (
        <section className="need fine">
          <details>
            <summary>Fine as it is</summary>
            {rest.length > 0 && <p>{rest.map((k) => `${COMP[k].name} ${Math.round(c.comps[k].known)}`).join(', ')}.</p>}
            {has('fine') && list('fine')}
          </details>
        </section>
      )}
    </>
  );
}
function Finish({ g }: { g: GameState }) {
  const r = g.rally!,
    rows = R.standings(g, weekendClass(g)),
    pos = rows.findIndex((x) => x.you) + 1,
    e = R.entryOf(g),
    chk = estimate(g, e).check,
    back = R.rejoinOffer(g),
    done = R.fightOf(g);
  return (
    <>
      <StageCard g={g} />
      <Panel
        title={
          r.out
            ? {
                crashed: 'The rally ends here',
                broke: 'Out with a mechanical',
                retired: 'Retired',
                dns: 'You do not start',
                dq: 'Excluded',
                finished: '',
              }[r.out.result]
            : `You finished. P${pos} of ${rows.length} in class`
        }
      >
        <p>
          {r.out
            ? `${r.out.why}. ${r.out.result === 'crashed' ? 'You are both all right. Winch the car onto the trailer and think about it on the drive.' : 'Strap it down. There will be others.'}`
            : `${R.clock(r.total + r.penalties)} on stage. The car rolls onto the trailer under its own power, which is the whole point.`}
        </p>
        {done && <Tale lines={done.tale} />}
        {done && <Places f={done} of={rows.length} />}
      </Panel>
      <Board g={g} />
      <Panel title="The way home">
        <p>
          {num(chk.miles)} miles home, {chk.hours.toFixed(0)} hours{chk.backTight ? <b className="neg">, through the night</b> : ''}. Back{' '}
          {fmtDay(e.back)}.
        </p>
        {back && (
          <div className="note board tight">
            <b>You could be back tomorrow</b>
            <span>
              {back.broken.length
                ? `The ${back.broken.map((k) => COMP[k].name.toLowerCase()).join(', ')} would need fixing overnight.`
                : 'The car needs a check and a wash.'}
              {back.belts ? ' New harnesses are included.' : ''} About {Math.round(back.odds * 100)}% likely to work. {back.missed} missed
              stage{back.missed > 1 ? 's' : ''}, each scored as the class best, plus {back.minutes} minutes. A good result is gone, but you
              would still drive the rest.{' '}
              {back.helpers ? `Your crew would do most of it, so you would get some sleep.` : 'With no crew, you would not sleep.'}
            </span>
            <div>
              <button
                type="button"
                onClick={() =>
                  act((s) => {
                    R.rejoin(s);
                  })
                }
              >
                Work through the night, {money(back.cost)}
              </button>
            </div>
          </div>
        )}
        <div>
          <button
            type="button"
            className="go"
            disabled={r.board?.against?.state === 'open'}
            onClick={() => {
              const rep = act(goHome);
              if (rep) go('dashboard', { report: rep.id });
            }}
          >
            Drive home
          </button>
          {r.board?.against?.state === 'open' && <small> The stewards are waiting for an answer first.</small>}
        </div>
      </Panel>
    </>
  );
}
export function resultText(r: EventReport) {
  return r.result === 'finished'
    ? `P${r.pos} of ${r.of}`
    : { crashed: 'Crashed', broke: 'Mechanical', retired: 'Retired', dns: 'Did not start', dq: 'Excluded', finished: '' }[r.result];
}
export function Reports({ g }: { g: GameState }) {
  return g.reports.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th className="hm">Car</th>
            <th>Class result</th>
            <th className="r hm">Speed factor</th>
            <th className="r hm">Stage miles</th>
            <th className="r">Cost</th>
            <th className="r hm">PTO</th>
          </tr>
        </thead>
        <tbody>
          {[...g.reports].reverse().map((r) => (
            <tr key={r.id}>
              <td>
                <button type="button" className="quiet" style={{ textAlign: 'left' }} onClick={() => set({ report: r.id })}>
                  {r.name} {r.season}
                </button>
              </td>
              <td className="hm">{r.carName}</td>
              <td className={r.result === 'finished' ? '' : 'neg'}>{resultText(r)}</td>
              <td className="r hm">{r.speed?.event ? R.sf(r.speed.event) : ''}</td>
              <td className="r hm">{num(r.miles)}</td>
              <td className="r">{money(r.total)}</td>
              <td className="r hm">{num(r.pto, r.pto % 1 ? 1 : 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty>No rallies yet.</Empty>
  );
}
function speedWords(r: EventReport): string {
  const { event: v, scaled: s } = r.speed!;
  if (!v) return 'None for the rally.';
  if (s === undefined || Math.abs(s - v) < 0.05) return `${R.sf(v)} for the rally.`;
  if (s) return `${R.sf(v)} against the people there, ${R.sf(s)} once it is scaled to a national event.`;
  const ev = EVENT_BY_ID[r.event];
  return `${R.sf(v)} against the people there. It does not go toward your own, because ${
    ev && !counts(ev) ? 'rallysprints never count' : 'nobody there had a speed factor over 50 to measure by'
  }.`;
}
/** Under any speed factor. */
const SF_WHAT =
  '50 is the average of everybody there, in any class. It is the best three quarters of the stages that counted for you, and it takes four. A very slow stage scores 0, and so does one under two minutes.';
export function ReportView({ r }: { r: EventReport }) {
  return (
    <div className="stack">
      <p>
        {r.result === 'finished'
          ? `You brought the ${r.carName} home ${resultText(r)} in ${CLASS_NAME[r.cls]}.`
          : `${resultText(r)}. ${r.why}.`}{' '}
        {r.codriver} read the notes. {r.crew.length ? `${r.crew.join(', ')} ran service.` : 'You serviced the car yourselves.'}
      </p>
      {r.fight && <Tale lines={r.fight.tale} />}
      {r.fight && <Places f={r.fight} of={r.of} />}
      <div className="stats four">
        <Stat label="Class" value={r.pos ? `P${r.pos}` : 'DNF'} note={`${r.of} starters`} />
        <Stat label="Overall" value={r.overall ? `P${r.overall}` : 'DNF'} note={`${r.overallOf} starters`} />
        <Stat label="Stage miles" value={num(r.miles, 1)} note={`of ${num(r.milesTotal, 1)}`} />
        <Stat label="Stage time" value={R.clock(r.time)} note={r.penalties ? `${r.penalties} s penalties` : 'No penalties'} />
      </div>
      {r.points && r.points.some((p) => p.pts > 0) && (
        <p>
          <b>Championship points.</b> {CHAMP_BY_ID[r.points[0].champ].name}:{' '}
          {r.points.map((p) => `${p.pts} ${p.cat === 'overall' ? 'overall' : `in ${CAT_NAME[p.cat]}`}`).join(', ')}.
        </p>
      )}
      {r.speed && r.result !== 'dns' && (
        <p>
          <b>Speed factor.</b> {speedWords(r)}
          <small>{SF_WHAT}</small>
        </p>
      )}
      <WhaleLine r={r} />
      {r.award && <p className="note board">{r.award}</p>}
      <details>
        <summary>Stage by stage</summary>
        {r.fight && <StageTable f={r.fight} sf={r.speed?.stages} />}
        <ul className="list">
          {r.log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </details>
      <details>
        <summary>Class results</summary>
        <table>
          {r.speed && (
            <thead>
              <tr>
                <th></th>
                <th>Driver</th>
                <th>Car</th>
                <th className="r">Speed factor</th>
                <th className="r">Time</th>
              </tr>
            </thead>
          )}
          <tbody>
            {r.standings.map((x, i) => (
              <tr key={i} className={x.you ? 'you' : ''}>
                <td>{x.time === null ? '' : i + 1}</td>
                <td>{x.name}</td>
                <td>{x.car}</td>
                {r.speed && <td className="r">{x.sf ? R.sf(x.sf) : ''}</td>}
                <td className="r">{x.time === null ? 'DNF' : R.clock(x.time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <h3 className="bill">
        What it cost: {money(r.total)}
        <small>
          {' '}
          and {days(r.pto)} of PTO{r.miles ? `. ${money(r.total / r.miles)} a stage mile` : ''}
        </small>
      </h3>
      <div className="cols c111">
        <div>
          <h3>Spending</h3>
          <table>
            <tbody>
              {r.costs.map((c) => (
                <tr key={c.cat}>
                  <td>{c.cat}</td>
                  <td className="r">{money(c.amt)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="r">{money(r.total)}</td>
              </tr>
            </tfoot>
          </table>
          <small>Tires and wear you already owned are not included.</small>
        </div>
        <div>
          <h3>The car, before and after</h3>
          <table>
            <tbody>
              {COMPS.map((k) => (
                <tr key={k}>
                  <td>{COMP[k].name}</td>
                  <td className="r">{r.before[k]}</td>
                  <td className={`r ${r.before[k] - r.after[k] > 20 ? 'neg' : ''}`}>{r.after[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3>What you learned</h3>
          <table>
            <tbody>
              {(Object.entries(r.skills) as [Skill, number][]).map(([k, v]) => (
                <tr key={k}>
                  <td>{SKILL_NAME[k]}</td>
                  <td className="r">
                    {v > 0 ? '+' : ''}
                    {v.toFixed(1)}
                  </td>
                </tr>
              ))}
              <tr>
                <td>Reputation</td>
                <td className="r">
                  {r.rep > 0 ? '+' : ''}
                  {r.rep.toFixed(1)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      {r.real && (
        <details>
          <summary>What the ledger leaves out: about {money(realTotal(r) - r.total)}</summary>
          <table>
            <tbody>
              <tr>
                <td>Tires used up</td>
                <td className="r">{money(r.real.tires)}</td>
              </tr>
              <tr>
                <td>Wear on the car</td>
                <td className="r">{money(r.real.wear)}</td>
              </tr>
              <tr>
                <td>
                  Your garage hours
                  <br />
                  <small>{r.real.hours} since the last rally</small>
                </td>
                <td className="r">{money(r.real.mine)}</td>
              </tr>
              <tr>
                <td>Friends who worked for food</td>
                <td className="r">{money(r.real.crew)}</td>
              </tr>
              <tr>
                <td>Paid days off used</td>
                <td className="r">{money(r.real.pto)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td>All in</td>
                <td className="r">{money(realTotal(r))}</td>
              </tr>
            </tfoot>
          </table>
        </details>
      )}
    </div>
  );
}
