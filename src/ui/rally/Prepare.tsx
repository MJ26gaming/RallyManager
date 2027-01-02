import { ranchRules } from '../../data/events';
import { eventOf } from '../../sim/plan';
import { Sky } from '../Sky';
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
import { K } from '../../data/constants';
import { CLASS_NAME, COMP, COMPS } from '../../data/cars';
import { load, over, room, strain, toggleSpare } from '../../sim/cargo';
import * as R from '../../sim/rally';
import type { GameState, Surf } from '../../sim/types';
import { act } from '../store';
import { money, num, Panel } from '../bits';
import { TireCard } from '../garage/Tires';
import { rims } from '../../sim/wheels';
import { Wx } from '../Wx';

export function Loadout({ g }: { g: GameState }) {
  const r = g.rally!,
    ts = g.tires.filter((t) => t.status === 'ok' && t.tread > 3).sort((a, b) => a.kind.localeCompare(b.kind) || b.tread - a.tread),
    sp = COMPS.filter((k) => g.spares[k] > 0),
    e = R.entryOf(g),
    cap = room(g, e),
    packs = cap !== null && !e.rental,
    too = over(g, e),
    alone = !r.codriver.name && ranchRules(eventOf(g, e));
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
        <div className={`note ${alone ? 'board' : 'bad'} row sb`}>
          <span>{alone ? 'You have no co-driver. The ranch lets you drive alone, from memory.' : 'You need a co-driver to start.'}</span>
          <button type="button" onClick={() => act(R.hireStandIn)}>
            Take the stand-in, {money(K.standInCodriver)}
          </button>
        </div>
      )}
      <div className="dock">
        <button type="button" className="go" disabled={!r.codriver.name && !alone} onClick={() => act(R.driveOut)}>
          {r.codriver.name || !alone ? 'Hit the road' : 'Hit the road alone'}
        </button>
      </div>
    </Panel>
  );
}
export function Tech({ g }: { g: GameState }) {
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
export function Forecast({ g, loops }: { g: GameState; loops: number[] }) {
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
export function Recce({ g }: { g: GameState }) {
  const r = g.rally!,
    ev = eventOf(g, R.entryOf(g)),
    free = ranchRules(ev);
  return (
    <Panel title="Recce">
      <p>
        You drive the stages at road speed and write the notes you will trust at three times that. Better notes mean more pace and fewer
        accidents. {free && 'The ranch does not count passes, and you can use the rally car. '}
        {!r.codriver.name && 'You are on your own, so this is about memory. '}
        {r.late && <b className="neg">You arrived late, so there is time for one pass.</b>}
      </p>
      <div className="tight">
        {R.reccesAt(ev).map((k) => (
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
