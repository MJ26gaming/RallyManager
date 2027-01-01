import { useState } from 'react';
import { COMP, COMPS } from '../data/cars';
import { K } from '../data/constants';
import { car } from '../sim/core';
import { faultsOf } from '../sim/tech';
import { FAULT } from '../data/faults';
import { AGGROS, median, nextTrial, spread, stageOdds, trialName, trials, type Trials } from '../sim/lab';
import { AGGRO, SURF_NAME } from '../sim/rally';
import { ptoOdds } from '../sim/plan';
import { willing } from '../sim/people';
import { hireOdds, openings } from '../sim/work';
import { pitchOdds } from '../sim/career';
import { carValue, model } from '../sim/vehicles';
import type { Aggro } from '../sim/types';
import { useGame } from './store';
import { Modal, money, num, Seg } from './bits';

const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
type Tab = 'rally' | 'car' | 'people' | 'rates';
/** Everything the game normally keeps to itself. Nothing here can change the career. */
export function Lab({ onClose }: { onClose: () => void }) {
  const g = useGame(),
    [tab, setTab] = useState<Tab>('rally');
  return (
    <Modal wide title="Developer view" onClose={onClose}>
      <p className="note board">True numbers and real odds. Looking will spoil surprises, but it cannot change your career.</p>
      <Seg
        label="Developer section"
        value={tab}
        options={[
          { id: 'rally', label: 'Rally' },
          { id: 'car', label: 'Cars' },
          { id: 'people', label: 'Odds' },
          { id: 'rates', label: 'Rates' },
        ]}
        onChange={setTab}
      />
      {tab === 'rally' ? <RallyTab /> : tab === 'car' ? <Cars /> : tab === 'people' ? <Odds /> : <Rates />}
      <small>
        Seed {g.seed >>> 0}, generator {g.rng >>> 0}, day {g.day}, save version {g.version}. Ledger{' '}
        {g.ledger.reduce((s, t) => s + t.amt, 0) === g.cash ? 'adds up to' : 'does not match'} your savings.
      </small>
    </Modal>
  );
}
function RallyTab() {
  const g = useGame(),
    e = nextTrial(g),
    [aggro, setAggro] = useState<Aggro>(g.rally?.aggro ?? 'normal'),
    [out, setOut] = useState<Trials | string | null>(null);
  const pick = (
    <label className="f">
      How you drive
      <select
        value={aggro}
        onChange={(x) => {
          setAggro(x.target.value as Aggro);
          setOut(null);
        }}
      >
        {AGGROS.map((a) => (
          <option key={a} value={a}>
            {AGGRO[a].name}
          </option>
        ))}
      </select>
    </label>
  );
  if (g.rally) {
    const rows = stageOdds(g, aggro);
    return (
      <div className="tight">
        {pick}
        {rows.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Real weather</th>
                  <th className="r">Going off</th>
                  <th className="r">Breaking</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ st, off, mech, weather }) => (
                  <tr key={st.n}>
                    <td>
                      SS{st.n} {st.name}, {num(st.miles, 1)} mi
                    </td>
                    <td>{SURF_NAME[weather]}</td>
                    <td className="r">{pct(off)}</td>
                    <td className="r">{pct(mech)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No stages left.</p>
        )}
      </div>
    );
  }
  if (!e) return <p>Plan a rally first. Then you can run it here a hundred times to see how it usually goes.</p>;
  return (
    <div className="tight">
      {pick}
      <div className="row">
        <button type="button" className="go" onClick={() => setOut(trials(g, e, aggro, 100))}>
          Run {trialName(g, e)} 100 times
        </button>
      </div>
      {typeof out === 'string' ? (
        <p className="note bad">{out}</p>
      ) : (
        out && (
          <>
            <table>
              <tbody>
                {Object.entries(out.results)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, n]) => (
                    <tr key={k}>
                      <td>
                        {
                          {
                            finished: 'Finished',
                            crashed: 'Crashed out',
                            broke: 'Broke down',
                            retired: 'Retired',
                            dns: 'Did not start',
                            dq: 'Disqualified',
                          }[k]
                        }
                      </td>
                      <td className="r">{pct(n / out.n)}</td>
                    </tr>
                  ))}
                {out.positions.length > 0 && (
                  <tr>
                    <td>Class position when finishing</td>
                    <td className="r">
                      P{median(out.positions)}, usually P{spread(out.positions, 0.1)} to P{spread(out.positions, 0.9)}
                    </td>
                  </tr>
                )}
                <tr>
                  <td>Money spent from leaving home to getting back</td>
                  <td className="r">
                    {money(median(out.bill))}, up to {money(Math.max(...out.bill))}
                  </td>
                </tr>
                <tr>
                  <td>Stage miles driven, average</td>
                  <td className="r">{num(out.miles / out.n, 0)}</td>
                </tr>
              </tbody>
            </table>
            <small>Uses today's car, tires and crew on departure day. People who have not answered yet stay home.</small>
          </>
        )
      )}
    </div>
  );
}
function Cars() {
  const g = useGame();
  if (!g.cars.length) return <p>No cars yet.</p>;
  return (
    <>
      {g.cars.map((c) => (
        <div key={c.id} className="tight">
          <h3>
            {c.year} {model(c).name}, worth {money(carValue(c))}
          </h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Part</th>
                  <th className="r">You think</th>
                  <th className="r">Really</th>
                  <th className="r">Repair quality</th>
                </tr>
              </thead>
              <tbody>
                {COMPS.map((k) => (
                  <tr key={k}>
                    <td>{COMP[k].name}</td>
                    <td className="r">{Math.round(c.comps[k].known)}</td>
                    <td className={`r ${c.comps[k].cond < 45 ? 'neg' : ''}`}>{Math.round(c.comps[k].cond)}</td>
                    <td className="r">{pct(c.comps[k].quality)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            Twist {c.twist} of 60.{' '}
            {faultsOf(c).length
              ? `Inspector problems: ${faultsOf(c)
                  .map((f) => `${FAULT[f.id].name.toLowerCase()}${f.known ? '' : ' (hidden)'}`)
                  .join(', ')}.`
              : 'Nothing for an inspector to find.'}
          </small>
        </div>
      ))}
    </>
  );
}
function Odds() {
  const g = useGame(),
    e = nextTrial(g),
    car1 = car(g);
  return (
    <>
      {e && (
        <div className="tight">
          <h3>{trialName(g, e)}</h3>
          <div className="scroll">
            <table>
              <tbody>
                <tr>
                  <td>Time off approved if you ask today</td>
                  <td className="r">{pct(ptoOdds(g, e))}</td>
                </tr>
                {[...g.people]
                  .sort((a, b) => b.rel - a.rel)
                  .slice(0, 12)
                  .map((p) => {
                    const w = willing(g, p, e);
                    return (
                      <tr key={p.id}>
                        <td>
                          {p.name}, {p.role === 'crew' ? 'crew' : 'co-driver'}
                          <small>
                            {' '}
                            skill {Math.round(p.skill)}, reliable {Math.round(p.reliable)}, likes you {Math.round(p.rel)}
                          </small>
                        </td>
                        <td className="r">{pct(w.p)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="tight">
        <h3>Jobs and sponsors</h3>
        <table>
          <tbody>
            {openings().map((j) => (
              <tr key={j.id}>
                <td>{j.title}</td>
                <td className="r">{pct(hireOdds(g, j).p)}</td>
              </tr>
            ))}
            {g.sponsors
              .filter((s) => !s.deal)
              .map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td className="r">{pct(pitchOdds(g, s).p)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <small>
        Reputation {num(g.rep, 1)}, standing at work {num(g.standing, 1)}, fatigue {num(g.fatigue, 1)}
        {car1 ? '' : ', no car'}.
      </small>
    </>
  );
}
const flat = (o: object, at = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? flat(v, `${at}${k} `)
      : [[`${at}${k}`, Array.isArray(v) ? v.join(' to ') : String(v)] as [string, string]],
  );
function Rates() {
  const g = useGame();
  return (
    <div className="scroll">
      <table>
        <tbody>
          <tr>
            <td>difficulty, risk</td>
            <td className="r">{g.settings.risk}</td>
          </tr>
          <tr>
            <td>difficulty, cost</td>
            <td className="r">{g.settings.cost}</td>
          </tr>
          {flat(K).map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td className="r">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
