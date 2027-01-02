import { FAULT, FAULTS } from '../../data/faults';
import { certFee, certified, certify, faultsOf, orderFix } from '../../sim/tech';
import { choices, LABEL_NAME, labelText, LABELS, lapsed, onList, RENEW, renew } from '../../sim/labels';
import { fmtShort, yearOf } from '../../sim/dates';
import { model } from '../../sim/vehicles';
import type { Car } from '../../sim/types';
import { act, toast, useGame } from '../store';
import { money, Panel } from '../bits';

export function Logbook({ c }: { c: Car }) {
  const g = useGame(),
    y = yearOf(g.day),
    ok = certified(c, y),
    known = faultsOf(c).filter((f) => f.known && f.id !== 'belts' && f.id !== 'ext'),
    fee = certFee(g, c),
    off = c.readyDay > g.day || c.totalled || c.shopUntil > g.day,
    cls = model(c).cls;
  const busy = (id: string) => g.tasks.some((t) => t.car === c.id && t.ref?.endsWith(`:${id}`)),
    mods = FAULTS.filter((f) => f.kind === 'class' && (!f.cls || f.cls.includes(cls)) && !known.some((k) => k.id === f.id));
  return (
    <Panel
      title="Logbook"
      fold={known.length || !ok ? undefined : 'g-log'}
      hint={`Signed for ${y}`}
      side={ok ? <span className="pos">Signed for {y}</span> : <span className="neg">Not signed for {y}</span>}
    >
      {!ok && (
        <div className="row sb">
          <span>Get it signed here, or let the next rally do the full inspection and hope.</span>
          <button
            type="button"
            disabled={off}
            onClick={() =>
              act((s) => {
                certify(s, c.id);
                return true;
              }) && toast('The inspector wrote to you')
            }
          >
            {fee ? `Annual inspection, ${money(fee)}` : 'Bring it back, free'}
          </button>
        </div>
      )}
      <ul className="list">
        {LABELS.map((l) => {
          const bad = lapsed(c, l, g.day) || faultsOf(c).some((f) => f.id === l && f.known),
            on = onList(g, c, l);
          return (
            <li key={l} className="row sb">
              <div>
                <b>{LABEL_NAME[l]}</b>
                <br />
                <small className={bad ? 'neg' : ''}>{labelText(c, l, g.day)}.</small>
              </div>
              <div className="row">
                {on ? (
                  <span>On the work list</span>
                ) : (
                  choices(g, c, l).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className="small"
                      disabled={off}
                      onClick={() =>
                        act((s) => {
                          renew(s, c.id, w);
                          return true;
                        }) && toast('Added to the work list')
                      }
                    >
                      {RENEW[w].name}, {money(RENEW[w].cost)}
                    </button>
                  ))
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {known.length > 0 && (
        <ul className="list">
          {known.map((k) => {
            const f = FAULT[k.id];
            return (
              <li key={k.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                <div>
                  <b>{f.name}</b>
                  {FAULT[k.id].from && FAULT[k.id].from! > g.day && (
                    <span className="amb">
                      {' '}
                      Needed by {fmtShort(FAULT[k.id].from!)}, {yearOf(FAULT[k.id].from!)}
                    </span>
                  )}
                  {k.due && <span className="neg"> Due before your next rally</span>}
                  <br />
                  <small>
                    {f.detail} {f.gain ? `Worth ${f.gain}%. ` : ''}
                    {f.hours} hour{f.hours === 1 ? '' : 's'}.
                  </small>
                </div>
                <button
                  type="button"
                  style={{ whiteSpace: 'nowrap' }}
                  disabled={off || busy(k.id)}
                  onClick={() =>
                    act((s) => {
                      orderFix(s, c.id, k.id);
                      return true;
                    }) && toast('Added to the work list')
                  }
                >
                  {busy(k.id) ? 'Queued' : `${f.gain ? 'Make legal' : 'Fix'}, ${money(f.cost)}`}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <details>
        <summary>Bend the rules</summary>
        <p>
          Small events rarely check a finished car. National events put podium cars on scales and take them apart. Get caught on purpose and
          you lose the result and some reputation. A second time costs your USRA license for the rest of the season, and a third time costs
          the license.
        </p>
        {g.strikes ? (
          <p className="neg">
            Caught {g.strikes} time{g.strikes === 1 ? '' : 's'}.
            {(g.ban ?? 0) > g.day ? ` No national entries until ${fmtShort(g.ban!)}, ${yearOf(g.ban!)}.` : ''}
            {(g.suspended ?? 0) > g.day ? ` USRA license suspended until ${fmtShort(g.suspended!)}, ${yearOf(g.suspended!)}.` : ''}
          </p>
        ) : null}
        <ul className="list">
          {mods.map((f) => (
            <li key={f.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
              <div>
                <b>
                  {
                    {
                      cams: 'Port the cylinder head',
                      diff: 'Longer control arms',
                      restrictor: 'A generous restrictor',
                      ballast: 'Forget the ballast',
                    }[f.id as string]
                  }
                </b>
                <br />
                <small>
                  About {f.gain}% quicker. {f.hours} hour{f.hours === 1 ? '' : 's'}.
                </small>
              </div>
              <button
                type="button"
                disabled={off || busy(f.id)}
                onClick={() =>
                  act((s) => {
                    orderFix(s, c.id, f.id, true);
                    return true;
                  }) && toast('Added to the work list')
                }
              >
                {busy(f.id) ? 'Queued' : f.fit ? money(f.fit) : 'Free'}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}
