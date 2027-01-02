import { EVENT_BY_ID } from '../../data/events';
import { counts } from '../../sim/seeding';
import { WhaleLine } from '../Whale';
import { weekendClass } from '../../sim/tech';
import { CLASS_NAME, COMP, COMPS } from '../../data/cars';
import { CAT_NAME, CHAMP_BY_ID } from '../../data/championships';
import { fmtDay } from '../../sim/dates';
import { estimate } from '../../sim/plan';
import { SKILL_NAME } from '../../sim/career';
import * as R from '../../sim/rally';
import { goHome } from '../../sim/tick';
import type { EventReport, GameState, Skill } from '../../sim/types';
import { act, go, set } from '../store';
import { Empty, money, num, Panel, Stat, days } from '../bits';
import { realTotal } from '../../sim/reckon';
import { Board } from '../Board';
import { Places, StageTable, Tale } from '../Fight';
import { StageCard } from './Stage';

export function Finish({ g }: { g: GameState }) {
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
    (ev && !counts(ev)) || /rallysprint/i.test(r.name)
      ? 'rallysprints never count'
      : 'nobody there had a speed factor over 50 to measure by'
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
        {r.codriver ? `${r.codriver} read the notes.` : 'You drove alone.'}{' '}
        {r.crew.length ? `${r.crew.join(', ')} ran service.` : 'You serviced the car yourselves.'}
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
      <h3 className="spent">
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
