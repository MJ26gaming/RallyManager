import { Drinks } from '../Drinks';
import { brand } from '../../data/tires';
import { atRally, matched } from '../../sim/tires';
import { K } from '../../data/constants';
import { COMP, COMPS } from '../../data/cars';
import { eventOf } from '../../sim/plan';
import * as R from '../../sim/rally';
import { bestTires, tirePrice } from '../../sim/vehicles';
import type { Stage, Aggro, GameState } from '../../sim/types';
import { act } from '../store';
import { money, num, Panel, Seg } from '../bits';
import { TireCard } from '../garage/Tires';
import { swapEnds } from '../../sim/wheels';
import { Wx } from '../Wx';
import { FightCard, worth } from '../Fight';
import { chicaneOdds } from '../../sim/protest';
import { Forecast } from './Prepare';
import { stops } from './stops';

function setWords(g: GameState) {
  const k = g.rally!.setup ?? 'std',
    p = R.settingFor(g, k),
    w = Math.round((R.SETTING[k].wear - 1) * 100);
  if (k === 'std') return 'No gain and no loss.';
  return `${Math.abs(p).toFixed(1)}% ${p < 0 ? 'quicker' : 'slower'} on these stages, if the forecast holds, with ${Math.abs(w)}% ${w < 0 ? 'less' : 'more'} suspension and axle wear and ${w < 0 ? 'fewer' : 'more'} punctures.`;
}
export function LoopSetup({ g }: { g: GameState }) {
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
export function Go({ g, off }: { g: GameState; off?: boolean }) {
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
export function odds(g: GameState, a: Aggro, left: Stage[]) {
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
export function StageCard({ g }: { g: GameState }) {
  const r = g.rally!,
    x = r.results[r.results.length - 1];
  if (!x) return null;
  const quick = R.speedFactors(g),
    s = r.stages[x.n - 1],
    left = R.loopStages(r).filter((y) => y.n > x.n).length;
  const from = r.ranFrom ?? r.results.length - 1,
    run = r.results.slice(from, -1),
    { up, word } = R.moved(r);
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
                <small className={up > 0 ? 'pos' : up < 0 ? 'neg' : ''}>{up ? <b>{word}</b> : word}</small>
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
export function StageControl({ g }: { g: GameState }) {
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
export function Snag({ g }: { g: GameState }) {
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
