import { useState } from 'react';
import {
  appeal,
  CALL,
  canAppeal,
  canProtest,
  footage,
  inquire,
  openHood,
  protest,
  protestFee,
  protestTime,
  slipAway,
  word,
} from '../sim/protest';
import { clock, standings } from '../sim/rally';
import { illegal, weekendClass } from '../sim/tech';
import { car } from '../sim/core';
import type { GameState } from '../sim/types';
import { act } from './store';
import { Who } from './RivalCard';
import { money, Panel } from './bits';

/** The provisional results, and what you can still do about them. */
export function Board({ g }: { g: GameState }) {
  const r = g.rally!,
    b = r.board,
    [sure, setSure] = useState<string | null>(null),
    [all, setAll] = useState(false);
  if (!b) return null;
  const rows = standings(g, weekendClass(g)).filter((x) => x.time !== null || x.dq),
    lead = rows[0]?.time ?? 0,
    fee = protestFee(g),
    x = b.error,
    foe = b.against?.state === 'open' ? g.rivals.find((v) => v.id === b.against!.by) : undefined,
    can = canProtest(g) && !foe,
    me = rows.findIndex((y) => y.you);
  const mine = car(g, g.entries.find((e) => e.id === r.entry)!.car),
    known = mine ? illegal(mine, weekendClass(g)).some((f) => f.known) : false,
    talk = (id: string) => {
      const y = r.field.find((f) => f.id === id);
      return y ? word(g, y) : null;
    };
  const notes = r.log.filter((l) => l.h === 'Notice board');
  return (
    <Panel title="Notice board" side={<small>Provisional results</small>}>
      {notes.map((l, i) => (
        <p key={i} className={l.tone === 'bad' ? 'note board' : ''}>
          {l.t}
        </p>
      ))}
      {foe && (
        <div className="note bad tight">
          <b>{foe.name} has protested your car</b>
          <span>
            {foe.grudge ? 'You have history. ' : 'You beat them, and they would like to know how. '}The stewards want the hood open.
            {known ? ' You know what they will find.' : ''} If the car is legal, they lose their {money(fee)} and you lose an evening.
          </span>
          <div className="row">
            <button type="button" className="go" onClick={() => act(openHood)}>
              Open the hood
            </button>
            <button type="button" onClick={() => act(slipAway)}>
              Load up and leave, lose the result
            </button>
          </div>
        </div>
      )}
      {x && (x.state === 'open' || x.state === 'void') && (
        <div className="note board tight">
          <b>{x.secs > 0 ? `SS${x.n} looks wrong` : `SS${x.n} looks wrong, in a good way`}</b>
          <span>
            {x.state === 'void'
              ? 'They marked your inquiry void. You still think they are wrong.'
              : x.secs > 0
                ? `${r.codriver.name || 'You'} wrote down a time ${x.secs} seconds quicker than the one on the board.`
                : `The board has you ${-x.secs} seconds quicker than ${r.codriver.name ? `${r.codriver.name}'s` : 'your own'} watch does. Nobody else has noticed yet.`}
          </span>
          <div className="row">
            {x.state === 'void' ? (
              <button type="button" onClick={() => act(protestTime)}>
                Protest the time, {money(fee)}
              </button>
            ) : (
              <button type="button" onClick={() => act(inquire)}>
                {x.secs > 0 ? 'File an inquiry, free' : 'Tell the scorer'}
              </button>
            )}
          </div>
        </div>
      )}
      {canAppeal(g) && !foe && (
        <div className="note tight">
          <b>Penalties you could appeal</b>
          <ul className="list">
            {r.calls!.map((c, i) => (
              <li key={i} className="row sb" style={{ flexWrap: 'nowrap' }}>
                <span>
                  {CALL[c.kind]}, {c.where}, {c.s} seconds
                  <br />
                  <small>{footage(g, i).text}</small>
                </span>
                <button
                  type="button"
                  className="small"
                  aria-label={`Appeal the ${CALL[c.kind].toLowerCase()} penalty at ${c.where}`}
                  onClick={() =>
                    act((s) => {
                      appeal(s, i);
                    })
                  }
                >
                  Appeal, {money(fee)}
                </button>
              </li>
            ))}
          </ul>
          <small>One appeal a rally. You get the {money(fee)} back if they agree with you.</small>
        </div>
      )}
      <table>
        <tbody>
          {rows.slice(0, all ? undefined : 6).map((y, i) => {
            const w = can && !y.dq && !y.you ? talk(y.id) : null;
            return (
              <tr key={y.id} className={y.you ? 'you' : ''}>
                <td>{y.dq ? '' : i + 1}</td>
                <td>
                  <Who g={g} id={y.id} name={y.name} />
                  <br />
                  <small>
                    {y.car}
                    {w ? `. ${w}` : ''}
                  </small>
                  {sure === y.id && can && (
                    <div className="row">
                      <button
                        type="button"
                        className="small danger"
                        onClick={() => {
                          act((s) => {
                            protest(s, y.id);
                          });
                          setSure(null);
                        }}
                      >
                        Protest the {y.car}, {money(fee)}
                      </button>
                      <button type="button" className="small quiet" onClick={() => setSure(null)}>
                        Never mind
                      </button>
                    </div>
                  )}
                </td>
                <td className="r">{y.dq ? 'Excluded' : i === 0 ? clock(y.time!) : `+${clock(y.time! - lead)}`}</td>
                <td className="r">
                  {can && !y.you && !y.dq && (i < me || w) && sure !== y.id && (
                    <button type="button" className="small" aria-label={`Protest ${y.name}`} onClick={() => setSure(y.id)}>
                      Protest
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > 6 && (
        <div>
          <button type="button" className="small" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${rows.length}`}
          </button>
        </div>
      )}
      {can && (
        <small>
          You may protest one car in your class as illegal. It costs {money(fee)}, which you get back only if the stewards agree. Most cars
          are legal, and people remember who asked.
        </small>
      )}
    </Panel>
  );
}
