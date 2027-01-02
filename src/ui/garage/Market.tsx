import { isOpen } from '../../sim/unfold';
import { WorksPanel } from '../Works';
import { restrictable } from '../../sim/plan';
import { FAULT } from '../../data/faults';
import { certified, faultsOf } from '../../sim/tech';
import { restricted } from '../../sim/plan';
import { LABEL_NAME, labelText, LABELS } from '../../sim/labels';
import { howCommon } from '../../data/entries';
import { useState } from 'react';
import { K } from '../../data/constants';
import { CLASS_NAME, COMPS } from '../../data/cars';
import { disposable } from '../../sim/core';
import { fmtShort, yearOf } from '../../sim/dates';
import { buyCar, carName, inspectListing, model, readiness, wearRate } from '../../sim/vehicles';
import type { Listing } from '../../sim/types';
import { act, toast, useGame } from '../store';
import { count, Bar, Empty, money, num, jump, Panel, useShort } from '../bits';
import { STEPS, swapFor, SWAP_BY_ID, UP } from '../../data/builds';
import { toFinish } from '../../sim/build';
import { CarDiagram } from '../CarDiagram';
import { routine, when } from '../../sim/story';

export function Market({ onBuy }: { onBuy: () => void }) {
  const g = useGame(),
    [id, setId] = useState(g.market[0]?.id),
    finds = isOpen(g, 'build') ? (g.finds ?? []) : [],
    l: Listing | undefined = [...g.market, ...finds].find((x) => x.id === id) ?? g.market[0];
  const short = useShort(g.market, 5, (x) => x.id === l?.id);
  if (!l)
    return (
      <Panel>
        <Empty>No cars listed. Check again in two weeks.</Empty>
      </Panel>
    );
  const m = model(l.car),
    left = g.cash - l.price - l.haul,
    wear = COMPS.reduce((s, k) => s + (wearRate(l.car, k) / 100) * m.parts[k], 0),
    tires = 0.65 * m.tireWear * 4 * 170,
    fuel = (100 / m.stageMpg) * K.rallyFuel,
    todo = toFinish(g, l.car),
    raw = !!l.car.project || l.car.totalled,
    swap = swapFor(l.car.model);
  return (
    <div className="cols c32">
      <div className="stack">
        <Panel title="Cars for sale" side={<small>New listings every two weeks</small>}>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Car</th>
                  <th className="hm">Class</th>
                  <th>Overall look</th>
                  <th className="r hm">Distance</th>
                  <th className="r">Price</th>
                </tr>
              </thead>
              <tbody>
                {short.rows.map((x) => (
                  <tr key={x.id} className={x.id === l.id ? 'you' : ''}>
                    <td>
                      <div className="carcell">
                        <CarDiagram car={x.car} plain />
                        <button
                          type="button"
                          className="quiet"
                          style={{ textAlign: 'left' }}
                          onClick={() => {
                            setId(x.id);
                            jump('listing');
                          }}
                        >
                          {carName(x.car)}
                        </button>
                      </div>
                    </td>
                    <td className="hm">{CLASS_NAME[model(x.car).cls]}</td>
                    <td>
                      <Bar v={readiness(x.car)} err={x.inspected ? 0 : 12} />
                    </td>
                    <td className="r hm">{num(x.miles)} mi</td>
                    <td className="r">{money(x.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {short.more}
        </Panel>
        {isOpen(g, 'works') && <WorksPanel />}
        {finds.length > 0 && (
          <Panel
            title="Cars to build"
            fold="g-finds"
            hint={count(finds.length, 'car')}
            side={<small>Street cars, unfinished projects and wrecks</small>}
          >
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Car</th>
                    <th className="hm">Class when built</th>
                    <th className="r hm">Distance</th>
                    <th className="r">To finish</th>
                    <th className="r">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {finds.map((x) => {
                    const t = toFinish(g, x.car);
                    return (
                      <tr key={x.id} className={x.id === l.id ? 'you' : ''}>
                        <td>
                          <div className="carcell">
                            <CarDiagram car={x.car} plain />
                            <div>
                              <button
                                type="button"
                                className="quiet"
                                style={{ textAlign: 'left' }}
                                onClick={() => {
                                  setId(x.id);
                                  jump('listing');
                                }}
                              >
                                {carName(x.car)}
                              </button>
                              {(x.car.totalled || x.car.project!.length < STEPS.length) && (
                                <>
                                  <br />
                                  <small style={{ paddingLeft: 7 }}>
                                    {x.car.totalled
                                      ? 'Crashed, needs a shell'
                                      : `Unfinished, ${x.car.project!.length} step${x.car.project!.length === 1 ? '' : 's'} left`}
                                  </small>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="hm">{CLASS_NAME[model(x.car).cls]}</td>
                        <td className="r hm">{num(x.miles)} mi</td>
                        <td className="r">{money(t.low)} up</td>
                        <td className="r">{money(x.price)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
      <div className="stack" id="listing">
        <Panel title={carName(l.car)} side={<b>{money(l.price)}</b>}>
          <CarDiagram car={l.car} />
          <p>{m.blurb}</p>
          <p className="soft">
            "{l.blurb}" {l.seller} {l.city}.
          </p>
          <table>
            <tbody>
              <tr>
                <td>Class</td>
                <td className="r">
                  {CLASS_NAME[m.cls]}, {m.drive}
                </td>
              </tr>
              {restricted(g) && restrictable(m) && (
                <tr>
                  <td>Novice restrictor</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    Needed at USRA rallies until you have four finishes
                  </td>
                </tr>
              )}
              <tr>
                <td>Off the pace of a top car</td>
                <td className="r">
                  {m.pace.gravel}% gravel, {m.pace.snow}% snow
                </td>
              </tr>
              <tr>
                <td>
                  Seen on entry lists
                  <br />
                  <small>More of them means more people with parts to lend</small>
                </td>
                <td className="r">{howCommon(m.id)}</td>
              </tr>
              {raw && (
                <>
                  <tr>
                    <td>{l.car.totalled ? 'New shell and logbook' : 'To make it a rally car'}</td>
                    <td className="r">{todo.low === todo.high ? money(todo.low) : `${money(todo.low)} to ${money(todo.high)}`}</td>
                  </tr>
                  <tr>
                    <td>Your hours, doing it at home</td>
                    <td className="r">About {todo.hours}</td>
                  </tr>
                </>
              )}
              {swap && !l.car.swap && (
                <tr>
                  <td>Engine swap people do</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    {swap.name}
                  </td>
                </tr>
              )}
              {(l.car.swap || l.car.kit?.length) && (
                <tr>
                  <td>Already fitted</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    {[...(l.car.swap ? [SWAP_BY_ID[l.car.swap].name] : []), ...(l.car.kit ?? []).map((u) => UP[u].name)].join('; ')}
                  </td>
                </tr>
              )}
              {!raw && (
                <>
                  <tr>
                    <td>Logbook</td>
                    <td className="r">
                      {certified(l.car, yearOf(g.day)) ? (
                        `Signed for ${yearOf(g.day)}`
                      ) : (
                        <span className="neg">Lapsed, needs an inspection</span>
                      )}
                    </td>
                  </tr>
                  {l.inspected && !l.car.project?.length && (
                    <tr>
                      <td>Dates</td>
                      <td className="r" style={{ whiteSpace: 'normal' }}>
                        {LABELS.map((x) => `${LABEL_NAME[x]}: ${labelText(l.car, x, g.day).toLowerCase()}`).join('. ')}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td>Inspection problems</td>
                    <td className="r" style={{ whiteSpace: 'normal' }}>
                      {l.inspected
                        ? faultsOf(l.car)
                            .filter((f) => f.known)
                            .map((f) => FAULT[f.id].name)
                            .join('; ') || 'None found'
                        : 'Unknown until you look'}
                    </td>
                  </tr>
                </>
              )}
              <tr>
                <td>Running cost per 100 stage miles</td>
                <td className="r">{money(wear + tires + fuel)}</td>
              </tr>
              <tr>
                <td>
                  <small>Parts, tires, fuel</small>
                </td>
                <td className="r">
                  <small>
                    {money(wear)}, {money(tires)}, {money(fuel)}
                  </small>
                </td>
              </tr>
              <tr>
                <td>Bring it home</td>
                <td className="r">
                  {money(l.haul)}, {num(l.miles)} mi
                </td>
              </tr>
              <tr>
                <td>Listing ends</td>
                <td className="r">{fmtShort(l.expires)}</td>
              </tr>
              <tr>
                <td>Cash left after buying</td>
                <td className={`r ${left < 3000 ? 'neg' : ''}`}>{money(left)}</td>
              </tr>
            </tbody>
          </table>
          {l.car.before && (
            <details>
              <summary>
                {count(l.car.before.events, 'rally', 'rallies')}, {count(l.car.before.owners, 'owner')} before you
              </summary>
              <ul className="list">
                {l.car.history
                  .filter((h) => !routine(h.text))
                  .map((h, i) => (
                    <li key={i}>
                      {h.text} <small>{when(h.day)}</small>
                    </li>
                  ))}
              </ul>
            </details>
          )}
          {raw && (
            <p className="note">
              {l.car.totalled
                ? 'The shell is scrap. Buy a caged one and move everything across, which takes a couple of months.'
                : l.car.project!.length < STEPS.length
                  ? 'Somebody else started this. An inspection shows more of what they skipped.'
                  : 'This is a street car. Plan on a couple of months of evenings before it can start a rally.'}
            </p>
          )}
          {left < 4000 && (
            <p className="note bad">
              A first event usually needs $4,000 or more, including your helmet and license. At {money(disposable(g))} a month that takes a
              while to save.
            </p>
          )}
          <div className="row">
            <button
              type="button"
              className="go"
              onClick={() => {
                if (
                  act((s) => {
                    buyCar(s, l.id);
                    return true;
                  })
                ) {
                  toast('It is yours');
                  onBuy();
                }
              }}
            >
              Buy for {money(l.price + l.haul)}
            </button>
            <button type="button" disabled={l.inspected} onClick={() => act((s) => inspectListing(s, l.id))}>
              {l.inspected ? 'Inspected' : 'Have it inspected, $220'}
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
