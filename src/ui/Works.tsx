import { useState } from 'react';
import { CAR_BY_ID, CLASS_NAME } from '../data/cars';
import { fmtShort } from '../sim/dates';
import { askBlock, askIn, askOdds, DOOR, newPrice, open, orderNew, vouchers, WORKS_IDS } from '../sim/works';
import { act, toast, useGame } from './store';
import { money, Panel } from './bits';

/** The cars nobody advertises, and how far you are from being able to buy one. */
export function WorksPanel() {
  const g = useGame(),
    [sure, setSure] = useState('');
  return (
    <Panel title="Not advertised" fold="g-works" hint="Rally3 and Rally2" side={<small>You have to know somebody</small>}>
      <ul className="list">
        {WORKS_IDS.map((id) => {
          const m = CAR_BY_ID[id],
            v = vouchers(g, id),
            known = g.rep >= DOOR[id].rep,
            no = askBlock(g, id),
            yes = open(g, id),
            used = g.market.find((l) => l.car.model === id),
            waiting = g.door?.id === id;
          return (
            <li key={id} className="tight">
              <div className="row sb">
                <b>{m.name.replace(' hatchback', '')}</b>
                <span>{money(newPrice(id))} new</span>
              </div>
              <small>
                {CLASS_NAME[m.cls]}, {m.drive}, {m.engine}. An engine is {money(m.parts.engine)}.
              </small>
              {yes ? (
                <>
                  <p>
                    They know you.{' '}
                    {used ? `A used one is in the listings at ${money(used.price)}.` : 'Used ones come up a few times a year.'}
                  </p>
                  <div className="row">
                    {sure === id ? (
                      <>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => {
                            if (
                              act((s) => {
                                orderNew(s, id);
                                return true;
                              })
                            )
                              toast('Ordered. It will be a while');
                            setSure('');
                          }}
                        >
                          Yes, spend {money(newPrice(id))}
                        </button>
                        <button type="button" className="quiet" onClick={() => setSure('')}>
                          Think about it
                        </button>
                      </>
                    ) : (
                      <button type="button" className="small" onClick={() => setSure(id)}>
                        Order a new one
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <ul className="steps" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    <li>
                      <span className={`mark ${known ? 'y' : ''}`} aria-hidden="true">
                        {known ? '✓' : ''}
                      </span>
                      <span>Reputation of {DOOR[id].rep}</span>
                      <small>You have {Math.round(g.rep)}</small>
                    </li>
                    <li>
                      <span className={`mark ${v.length ? 'y' : ''}`} aria-hidden="true">
                        {v.length ? '✓' : ''}
                      </span>
                      <span>
                        {v.length ? `${v[0].name} would vouch for you` : 'Somebody to vouch for you'}
                        <br />
                        <small>{v.length ? v[0].why : 'Lend a hand at service, or rent one and return it whole'}</small>
                      </span>
                    </li>
                  </ul>
                  <div className="row sb">
                    <small>
                      {waiting
                        ? `${g.door!.by} is asking. You should hear by ${fmtShort(g.door!.day)}.`
                        : no
                          ? `${no}.`
                          : `${Math.round(askOdds(g, id) * 100)}% likely.`}
                    </small>
                    <button
                      type="button"
                      className="small"
                      disabled={!!no}
                      aria-label={`Ask for an introduction, ${m.name}`}
                      onClick={() => {
                        const by = v[0]?.name;
                        if (
                          act((s) => {
                            askIn(s, id);
                            return true;
                          })
                        )
                          toast(`${by} will make a call`);
                      }}
                    >
                      Ask for an introduction
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
