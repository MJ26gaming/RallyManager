import { PLACES, TOOLS } from '../../data/workshop';
import {
  askHelp,
  buyTool,
  canWeld,
  effort,
  freezing,
  friendWelder,
  hasTool,
  helpOdds,
  PIZZA,
  placeOf,
  rent,
  rentFor,
  sellTool,
  toolResale,
  weldBlock,
  where,
} from '../../sim/workshop';
import { boss, rentNow } from '../../sim/core';
import { fmtShort } from '../../sim/dates';
import { act, toast, useGame } from '../store';
import { count, Empty, money, Panel, Stat } from '../bits';
import { WorkList } from '../WorkList';

export function Workshop() {
  const g = useGame(),
    at = where(g),
    p = placeOf(g),
    own = boss(g),
    friend = friendWelder(g),
    spots = own ? [] : (['shared', 'unit', 'pro'] as const);
  const people = g.people
      .filter((x) => x.rel >= 35)
      .sort((a, b) => b.rel - a.rel)
      .slice(0, 8),
    jobs = g.tasks.some((t) => t.car);
  const pace = Math.round(100 / (effort(g) * 1.0));
  return (
    <div className="cols c32">
      <div className="stack">
        <Panel title={at.name} side={<small>{rentNow(g) ? `${money(rentNow(g))} a month` : 'No rent'}</small>}>
          <p>{at.note}</p>
          <div className="stats">
            <Stat label="Work speed" value={`${pace}%`} note={freezing(g) ? 'Slowed by the cold' : 'Of a plain garage'} bad={pace < 80} />
            <Stat label="Room for" value={`${at.cars} car${at.cars === 1 ? '' : 's'}`} />
            <Stat
              label="Welding"
              value={canWeld(g) ? 'Yes' : 'No'}
              bad={!canWeld(g)}
              note={canWeld(g) && !hasTool(g, 'welder') ? `${friend!.name} will do it` : weldBlock(g)}
            />
          </div>
          {own ? (
            <p>Your shop has everything. Your own car waits behind the paying ones.</p>
          ) : (
            <ul className="list">
              {p.rent && (
                <li className="row sb">
                  <div>
                    <b>{PLACES[p.home].name}</b>
                    <br />
                    <small>{PLACES[p.home].note} No rent.</small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    onClick={() =>
                      act((s) => {
                        rent(s, null);
                        return true;
                      }) && toast('You moved home, and got the deposit back')
                    }
                  >
                    Move home
                  </button>
                </li>
              )}
              {spots
                .filter((x) => x !== p.rent)
                .map((x) => (
                  <li key={x} className="row sb" style={{ flexWrap: 'nowrap' }}>
                    <div>
                      <b>
                        {PLACES[x].name}, {money(rentFor(g, x))} a month
                      </b>
                      <br />
                      <small>
                        {PLACES[x].note} {Math.round(PLACES[x].speed * 100)}% work speed. One month of deposit, which you get back.
                      </small>
                    </div>
                    <button
                      type="button"
                      className="small"
                      onClick={() =>
                        act((s) => {
                          rent(s, x);
                          return true;
                        }) && toast(`Moved into the ${PLACES[x].name.toLowerCase()}`)
                      }
                    >
                      Rent
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
        <Panel title="Tools" fold="g-tools" hint={`${p.tools.length} of ${TOOLS.length} yours`}>
          <table>
            <tbody>
              {TOOLS.map((t) => {
                const mine = p.tools.includes(t.id),
                  here = at.tools.includes(t.id);
                return (
                  <tr key={t.id}>
                    <td>
                      <b>{t.name}</b>
                      <br />
                      <small>{t.note}</small>
                    </td>
                    <td className="r">
                      {mine ? (
                        <button
                          type="button"
                          className="small"
                          aria-label={`Sell ${t.name}`}
                          onClick={() =>
                            act((s) => {
                              sellTool(s, t.id);
                              return true;
                            }) && toast('Sold')
                          }
                        >
                          Sell, {money(toolResale(t.id))}
                        </button>
                      ) : (
                        <>
                          {here && <small>Provided here </small>}
                          <button
                            type="button"
                            className="small"
                            aria-label={`Buy ${t.name}`}
                            onClick={() =>
                              act((s) => {
                                buyTool(s, t.id);
                                return true;
                              }) && toast('Yours')
                            }
                          >
                            {money(t.price)}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </div>
      <div className="stack">
        <WorkList />
        <Panel title="Ask for help on Saturday" fold="g-help" hint={count(people.length, 'person', 'people')}>
          <p>
            An extra pair of hands does most of a day's work, for {money(PIZZA)} of pizza each. Have a car job on the list, and do not ask
            the same person every week.{!jobs && <b className="neg"> There is no car job on your list right now.</b>}
          </p>
          {people.length ? (
            <table>
              <tbody>
                {people.map((x) => {
                  const h = g.helpers?.find((y) => y.id === x.id);
                  return (
                    <tr key={x.id}>
                      <td>
                        <b>{x.name}</b>
                        <br />
                        <small>
                          {x.job}. {x.role === 'crew' ? `Wrenching ${Math.round(x.skill)}` : 'Co-driver, willing hands'}
                        </small>
                      </td>
                      <td className="r">
                        {h ? (
                          <span className={h.yes ? 'pos' : 'soft'}>{h.yes ? `Coming ${fmtShort(h.day)}` : 'Cannot make it'}</span>
                        ) : (
                          <button
                            type="button"
                            className="small"
                            aria-label={`Ask ${x.name}`}
                            onClick={() =>
                              act((s) => {
                                askHelp(s, x.id);
                                return true;
                              })
                            }
                          >
                            Ask, {Math.round(helpOdds(g, x) * 100)}%
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>You do not know anyone well enough yet. Take people to rallies first.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
