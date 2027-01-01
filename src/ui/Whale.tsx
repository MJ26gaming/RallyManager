import { useMemo, useState } from 'react';
import banner from '../assets/mudwhale.webp';
import helpers from '../assets/mudwhale-crew.webp';
import { yearOf } from '../sim/dates';
import { isOpen } from '../sim/unfold';
import type { EventReport } from '../sim/types';
import { SAFETY, sendValue, whaleOf, whaleSeason, type Helper } from '../sim/whale';
import { eventIn } from '../sim/editions';
import { Empty, money, num, Panel, usePhone } from './bits';
import { Who } from './RivalCard';
import { act, go, set, toast, useGame } from './store';

/** What one rally did for your number. */
export function WhaleLine({ r }: { r: EventReport }) {
  const g = useGame(),
    w = r.worth === undefined ? null : whaleOf(r);
  if (!w || !isOpen(g, 'whale')) return null;
  return (
    <p>
      <b>WhaleFactor.</b> {w.factor.toFixed(3)} from this one{g.whaleIn ? '' : ', if you tell them what the car is worth'}.{' '}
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
const List = ({ rows }: { rows: Helper[] }) => {
  // The top five, and your best two wherever they are.
  const mine = rows.filter((r) => r.yours).slice(0, 2),
    show = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => i < 5 || mine.includes(r));
  return (
    <table>
      <tbody>
        {show.map(({ r, i }) => (
          <tr key={`${r.name}${r.of}`} className={r.yours ? 'you' : ''}>
            <td>{i + 1}</td>
            <td>
              <b>{r.name}</b>
              <br />
              <small>
                {r.of ? `with ${r.of}, ` : ''}
                {r.n} {r.n === 1 ? 'rally' : 'rallies'}
              </small>
            </td>
            <td className="r">{r.factor.toFixed(3)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
export function WhaleTables() {
  const g = useGame(),
    y = yearOf(g.day),
    { drivers: rows, codrivers, crew, volunteers: vols } = useMemo(() => whaleSeason(g), [g]),
    [all, setAll] = useState(false),
    top = usePhone() ? 5 : 12,
    at = rows.findIndex((r) => r.you),
    me = rows[at],
    show = rows.map((r, i) => ({ r, i })).filter(({ i }) => all || i < top || (at >= 0 && Math.abs(i - at) < 2)),
    ran = g.reports.some((r) => r.season === y && whaleOf(r));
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
        {!g.whaleIn && (
          <Panel title="You are not in it yet">
            <div className="row sb">
              <span>
                Tell them what your car is worth, and every rally you start counts
                {ran ? ', including the ones you have already done this year' : ''}. It is free, and nobody checks.
              </span>
              <button
                type="button"
                className="primary"
                onClick={() =>
                  act((s) => {
                    sendValue(s);
                    return true;
                  }) && toast('You are in it. Good luck!')
                }
              >
                Send in my car's value
              </button>
            </div>
          </Panel>
        )}
        <Panel title={`WhaleFactor, ${y}`} side={<small>Everybody who sent in a value</small>}>
          {rows.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Driver</th>
                    <th className="r hm">Rallies</th>
                    <th className="r hm">Stage miles</th>
                    <th className="r hm">Car value</th>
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
                      <td className="r hm">{r.each.length}</td>
                      <td className="r hm">{num(r.miles)}</td>
                      <td className="r hm">{money(r.value)}</td>
                      <td className="r">
                        <b>{r.factor.toFixed(3)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No results yet this season.</Empty>
          )}
          <div className="row sb">
            <small>
              Every rally gives you a WhaleFactor, and the season is all of them added up. The miles count even if you did not get home. The
              car counts at what it was worth on the way there, less {money(SAFETY)} of safety equipment, or half of it if it is under{' '}
              {money(SAFETY * 2)}.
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
            title="Your sums"
            side={
              <small>
                P{at + 1} of {rows.length}
              </small>
            }
          >
            <table>
              <tbody>
                {me.each.map((x, i) => (
                  <tr key={i}>
                    <td>
                      <b>{eventIn(g, x.event, y).name}</b>
                      <br />
                      <small>
                        {num(x.miles)} mi × {num(x.mph, 1)} mph ÷ {money(x.value)}
                      </small>
                    </td>
                    <td className="r">{x.factor.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
        <Panel title="Codriver Champio" fold="w-co" hint={codrivers[0]?.name}>
          {codrivers.length ? <List rows={codrivers} /> : <Empty>Nobody has read anything to anybody yet.</Empty>}
          <small>Co-drivers get whatever their car got.</small>
        </Panel>
        <Panel title="Crew 4 Champio" fold="w-crew" hint={crew[0]?.name}>
          {crew.length ? <List rows={crew} /> : <Empty>No cars have needed looking after yet.</Empty>}
          <small>
            Crew get whatever their car got.{g.whaleIn ? '' : ' Yours get nothing until you send in a value. They may bring it up.'}
          </small>
        </Panel>
        <Panel title="Volunteerer Champio" fold="w-vol" hint={vols[0]?.name}>
          {vols.length ? <List rows={vols} /> : <Empty>Nobody has sat in a folding chair yet this year.</Empty>}
          <small>
            Volunteers get the best WhaleFactor of any car at each rally they work. Volunteering is under Training on the Career page.
          </small>
        </Panel>
        <Panel title="Past Champios" fold="w-won" hint={g.whales?.length || 'None yet'}>
          {g.whales?.length ? (
            <ul className="list">
              {[...g.whales].reverse().map((w) => (
                <li key={w.season}>
                  <b className={w.you?.pos === 1 ? 'pos' : ''}>{w.name}</b>, {w.factor.toFixed(3)}
                  <br />
                  <small>
                    {w.season}, {w.car}.{w.you && w.you.pos > 1 ? ` You: P${w.you.pos} of ${w.of}, ${w.you.factor.toFixed(3)}.` : ''}
                    {w.co ? ` Codriver: ${w.co.name}.` : ''}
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
