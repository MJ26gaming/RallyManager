import { weekendClass } from '../../sim/tech';
import { useEffect, useState } from 'react';
import { CLASS_NAME, COMP, COMPS } from '../../data/cars';
import { car } from '../../sim/core';
import { fmtSpan } from '../../sim/dates';
import { eventOf } from '../../sim/plan';
import * as R from '../../sim/rally';
import type { GameState } from '../../sim/types';
import { act, useGame } from '../store';
import { count, Bar, Panel, Seg } from '../bits';
import { Wx } from '../Wx';
import { nightAfter } from '../../sim/night';
import { Tip } from '../Intro';
import { Before } from '../rally/Before';
import { Loadout, Recce, Tech } from '../rally/Prepare';
import { Finish } from '../rally/Report';
import { Service } from '../rally/Service';
import { LoopSetup, Snag, StageControl } from '../rally/Stage';
import { Ladder, Standings } from '../rally/Tables';
import { stops } from '../rally/stops';

export function RallyWeekend() {
  const g = useGame();
  return g.rally ? <Live g={g} /> : <Before g={g} />;
}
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
