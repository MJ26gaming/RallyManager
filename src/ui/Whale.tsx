import { useMemo, useState } from 'react';
import banner from '../assets/mudwhale.webp';
import helpers from '../assets/mudwhale-crew.webp';
import { yearOf } from '../sim/dates';
import { isOpen } from '../sim/unfold';
import type { EventReport } from '../sim/types';
import { crewTable, LEAST, SAFETY, volunteerTable, whaleOf, whaleTable, type Helper } from '../sim/whale';
import { Empty, money, num, Panel, usePhone } from './bits';
import { Who } from './RivalCard';
import { go, set, useGame } from './store';

/** What one rally did for your number. */
export function WhaleLine({ r }: { r: EventReport }) {
  const g = useGame(),
    w = r.worth === undefined ? null : whaleOf(r);
  if (!w || !isOpen(g, 'whale')) return null;
  return (
    <p>
      <b>WhaleFactor.</b> {w.factor.toFixed(2)} from this one.{' '}
      <button
        type="button"
        className="quiet"
        onClick={() => {
          set({ report: null });
          go('standings', { tab: 'whale' });
        }}
      >
        See the Super Champio
      </button>
    </p>
  );
}
const List = ({ rows, unit }: { rows: Helper[]; unit: (n: number) => string }) => {
  const me = rows.findIndex((r) => r.yours),
    show = rows.map((r, i) => ({ r, i })).filter(({ i }) => i < 5 || i === me);
  return (
    <table>
      <tbody>
        {show.map(({ r, i }) => (
          <tr key={`${r.name}${r.of}`} className={r.yours ? 'you' : ''}>
            <td>{i + 1}</td>
            <td>
              <b>{r.name}</b>
              {r.of && (
                <>
                  <br />
                  <small>for {r.of}</small>
                </>
              )}
            </td>
            <td className="r">{unit(r.n)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
export function WhaleTables() {
  const g = useGame(),
    y = yearOf(g.day),
    rows = useMemo(() => whaleTable(g), [g]),
    crew = useMemo(() => crewTable(g), [g]),
    vols = useMemo(() => volunteerTable(g), [g]),
    [all, setAll] = useState(false),
    top = usePhone() ? 5 : 12,
    at = rows.findIndex((r) => r.you),
    me = rows[at],
    show = rows.map((r, i) => ({ r, i })).filter(({ i }) => all || i < top || (at >= 0 && Math.abs(i - at) < 2));
  return (
    <div className="cols c21">
      <div className="stack">
        <section className="panel whale">
          <img
            src={banner}
            width={993}
            height={567}
            alt="MudWhale Super Champio. No classes, no sanctioning body, no rules, one formula: stage miles completed times average speed, divided by the value of your car minus safety equipment. Highest WhaleFactor at the end of the year wins, good luck!"
          />
        </section>
        <Panel title={`WhaleFactor, ${y}`} side={<small>Everybody who starts is in it</small>}>
          {rows.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Driver</th>
                    <th className="r hm">Stage miles</th>
                    <th className="r hm">Average speed</th>
                    <th className="r hm">Car, less safety</th>
                    <th className="r">WhaleFactor</th>
                  </tr>
                </thead>
                <tbody>
                  {show.map(({ r, i }) => (
                    <tr key={r.id} className={r.you ? 'you' : ''}>
                      <td>{i + 1}</td>
                      <td>
                        <b>
                          <Who g={g} id={r.id} name={r.name} />
                        </b>
                        <br />
                        <small>{r.car}</small>
                      </td>
                      <td className="r hm">{num(r.miles)}</td>
                      <td className="r hm">{num(r.mph, 1)} mph</td>
                      <td className="r hm">{money(r.value)}</td>
                      <td className="r">
                        <b>{r.factor.toFixed(2)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nobody has started a rally yet this year, so everybody has a WhaleFactor of nothing.</Empty>
          )}
          <div className="row sb">
            <small>
              The car counts at what it was worth on the way there. Safety equipment comes off at {money(SAFETY)}, and nobody's car is worth
              less than {money(LEAST)}. Protests can be addressed to the whale.
            </small>
            {rows.length > show.length && (
              <button type="button" className="small" onClick={() => setAll(true)}>
                Show all {rows.length}
              </button>
            )}
          </div>
        </Panel>
      </div>
      <div className="stack">
        {me && (
          <Panel
            title="Your sum"
            side={
              <small>
                P{at + 1} of {rows.length}
              </small>
            }
          >
            <p>
              {num(me.miles)} stage miles × {num(me.mph, 1)} mph ÷ {money(me.value)} = <b>{me.factor.toFixed(2)}</b>
            </p>
            <small>Drive further, drive faster, or own a worse car.</small>
          </Panel>
        )}
        <section className="panel whale">
          <img
            src={helpers}
            width={1100}
            height={268}
            alt="Super Champio, Crew 4 Champio and Volunteerer Champio, with two crowned whales"
          />
        </section>
        <Panel title="Crew 4 Champio" fold="w-crew" hint={crew[0]?.name}>
          {crew.length ? <List rows={crew} unit={(n) => `${num(n)} mi`} /> : <Empty>No cars have needed looking after yet.</Empty>}
          <small>Stage miles done by the car they looked after. Anybody on a factory payroll is left out.</small>
        </Panel>
        <Panel title="Volunteerer Champio" fold="w-vol" hint={vols[0]?.name}>
          {vols.length ? (
            <List rows={vols} unit={(n) => `${n} weekend${n === 1 ? '' : 's'}`} />
          ) : (
            <Empty>Nobody has sat in a folding chair yet this year.</Empty>
          )}
          <small>Weekends given to somebody else's rally. Volunteering is under Training on the Career page.</small>
        </Panel>
        <Panel title="Past Champios" fold="w-won" hint={g.whales?.length || 'None yet'}>
          {g.whales?.length ? (
            <ul className="list">
              {[...g.whales].reverse().map((w) => (
                <li key={w.season}>
                  <b className={w.you?.pos === 1 ? 'pos' : ''}>{w.name}</b>, {w.factor.toFixed(2)}
                  <br />
                  <small>
                    {w.season}, {w.car}.{w.you && w.you.pos > 1 ? ` You: P${w.you.pos} of ${w.of}, ${w.you.factor.toFixed(2)}.` : ''}
                    {w.crew ? ` Crew: ${w.crew.name}.` : ''}
                    {w.vol ? ` Volunteerer: ${w.vol.name}.` : ''}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>The first one is decided on January 1.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
