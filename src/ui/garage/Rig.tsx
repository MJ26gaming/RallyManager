import { TRAILERS, TRUCKS } from '../../data/rigs';
import { borrowsLeft } from '../../sim/plan';
import { buyGear, dated, goodUntil, WORN, WORNS } from '../../sim/gear';
import { room } from '../../sim/cargo';
import { brakeRisk, brakesCost, doBrakes, hubsCost, kit, newRubber, packHubs, plateCost, renewPlate, rubberCost } from '../../sim/trailer';
import {
  CDL,
  clearLien,
  DRIVER,
  semi,
  setCover,
  studyCdl,
  TRUCK_MONTHS,
  truckLoanBlock,
  truckRate,
  truckTerms,
  buyTrailer,
  buyTruck,
  lender,
  lenderWord,
  offerFavor,
  rigValue,
  sellRig,
  serviceCost,
  serviceRig,
  tow,
  towMpg,
  towTrouble,
  trailerOf,
  trailerPrice,
  truckOf,
  truckPrice,
} from '../../sim/towing';
import { useState } from 'react';
import { K } from '../../data/constants';
import { COMP, COMPS } from '../../data/cars';
import type { GameState } from '../../sim/types';
import { coverCost, car, storage } from '../../sim/core';
import { yearOf } from '../../sim/dates';
import { buySpare, model, sparePrice } from '../../sim/vehicles';
import { act, toast, useGame } from '../store';
import { Bar, money, num, Panel } from '../bits';

export function RigTab() {
  const g = useGame(),
    c = car(g);
  return (
    <div className="cols c11">
      <Rig />
      <div className="stack">
        <Panel title="Spares for the service van">
          <table>
            <tbody>
              {COMPS.map((k) => (
                <tr key={k}>
                  <td>
                    {COMP[k].spare}
                    <br />
                    <small>For {COMP[k].name.toLowerCase()}</small>
                  </td>
                  <td className="r">
                    <b>{g.spares[k]}</b>
                  </td>
                  <td className="r">
                    <button
                      type="button"
                      className="small"
                      aria-label={`Buy ${COMP[k].spare}`}
                      disabled={!c}
                      onClick={() => act((s) => buySpare(s, k))}
                    >
                      {money(sparePrice(g, c, k))}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>{c ? `Priced for the ${model(c).short}. You choose what to bring when you load up.` : 'Buy a car first.'}</small>
        </Panel>
        {g.gear && (
          <Panel title="What you wear" fold="g-worn" hint={WORNS.some((w) => dated(g, w, g.day)) ? 'Out of date' : 'In date'}>
            <ul className="list">
              {WORNS.map((w) => (
                <li key={w} className="row sb" style={{ flexWrap: 'nowrap' }}>
                  <div>
                    <b>{WORN[w].name}</b>
                    <br />
                    <small>
                      {dated(g, w, g.day) ? <span className="neg">Out of date. An inspector would keep it</span> : goodUntil(g, w)}.{' '}
                      {WORN[w].note}.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    aria-label={`Replace ${WORN[w].name.toLowerCase()}`}
                    onClick={() =>
                      act((s) => {
                        buyGear(s, w);
                        return true;
                      }) && toast('New label, good for years')
                    }
                  >
                    Replace, {money(WORN[w].price)}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
function Rig() {
  const g = useGame(),
    t = tow(g),
    l = lender(g),
    left = borrowsLeft(g),
    [shop, setShop] = useState(false);
  const row = (id: string, name: string, note: string, mine: boolean, price: number, no: boolean, buy: () => void) => (
    <tr key={id} className={mine ? 'you' : ''}>
      <td>
        <b>{name}</b>
        <br />
        <small>{note}</small>
      </td>
      <td className="r">
        {mine ? (
          'Yours'
        ) : (
          <button type="button" className="small" aria-label={`Buy ${name}`} disabled={no} onClick={buy}>
            {price >= 0 ? money(price) : `${money(-price)} back`}
          </button>
        )}
      </td>
    </tr>
  );
  return (
    <Panel
      title="Tow rig"
      side={
        <button type="button" className="small" onClick={() => setShop(!shop)}>
          {shop ? 'Done' : t ? 'Trade in' : 'Shop for one'}
        </button>
      }
    >
      {t ? (
        <>
          <p>
            <b>
              {semi(g) ? 'Highway tractor' : truckOf(t).name}, {trailerOf(t).name.toLowerCase()}.
            </b>{' '}
            About {num(towMpg(g, 'owned'), 1)} mpg towing, {Math.round(towTrouble(g, 'owned') * 100)}% chance of trouble every 1,000 miles.
            Carries {room(g, { transport: 'owned' })} tires' worth of wheels, spares and bags.
          </p>
          <Bar v={t.cond} label={`Truck condition ${Math.round(t.cond)}%`} />
          <div className="row">
            <button type="button" className="small" disabled={t.cond >= 88} onClick={() => act(serviceRig)}>
              {t.cond >= 88 ? 'Serviced' : `Service the truck, ${money(serviceCost(g))}`}
            </button>
            <button type="button" className="small" onClick={() => act(sellRig)}>
              Sell both, {money(rigValue(g))}
            </button>
          </div>
          {semi(g) && (
            <div className="row sb note">
              <span>
                <b>{g.cdl ? 'You have a commercial license' : 'You need a driver'}</b>
                <br />
                <small>
                  {g.cdl
                    ? 'You drive it yourself. Nobody else in the team can take a turn, so long trips are better with a motel.'
                    : `Until you have a commercial license, somebody drives it for about ${money(DRIVER.day)} a day and ${(DRIVER.mile * 100).toFixed(0)} cents a mile. The insurer insists.`}
                </small>
              </span>
              {!g.cdl && (
                <button
                  type="button"
                  className="small"
                  disabled={g.tasks.some((x) => x.kind === 'cdl')}
                  onClick={() =>
                    act((s) => {
                      studyCdl(s);
                      return true;
                    }) && toast('Added to your work list')
                  }
                >
                  {g.tasks.some((x) => x.kind === 'cdl') ? 'On your work list' : `Take the course, ${money(CDL.cost)}, ${CDL.hours} h`}
                </button>
              )}
            </div>
          )}
          <Trailer g={g} />
          {g.lien && (
            <div className="row sb">
              <small>
                {money(g.lien.left)} still owed on the truck, {money(g.lien.monthly)} a month.
              </small>
              <button type="button" className="small" disabled={g.cash < g.lien.left} onClick={() => act(clearLien)}>
                Pay it off
              </button>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={!!g.cover} disabled={!!g.lien} onChange={(x) => act((s) => setCover(s, x.target.checked))} />
            <span>
              Insure the rig and the car on it, {money(coverCost(g))} a month.{' '}
              <small>
                {g.lien
                  ? 'The lender insists.'
                  : `An accident on the highway then costs you ${money(K.rigExcess)}. Ordinary insurance stops at the word “race”.`}
              </small>
            </span>
          </label>
        </>
      ) : (
        <p>Without a rig you rent at about {money(K.rentPerDay)} a day, or borrow.</p>
      )}
      {shop && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{!t ? 'Trucks, with an open trailer' : semi(g) ? 'Trade both for, with an open trailer' : 'Trade your truck for'}</th>
                <th className="r">Price</th>
              </tr>
            </thead>
            <tbody>
              {TRUCKS.map((x) =>
                row(
                  x.id,
                  x.name,
                  `${x.note} ${x.mpg} mpg.`,
                  t?.truck === x.id,
                  truckPrice(g, x.id),
                  t?.trailer === 'enclosed' && !x.heavy,
                  () => act((s) => buyTruck(s, x.id)),
                ),
              )}
              {t &&
                !semi(g) &&
                TRAILERS.filter((x) => x.id !== 'semi').map((x) =>
                  row(x.id, x.name, x.note, t.trailer === x.id, trailerPrice(g, x.id), x.id === 'enclosed' && !truckOf(t).heavy, () =>
                    act((s) => buyTrailer(s, x.id)),
                  ),
                )}
            </tbody>
          </table>
        </div>
      )}
      {shop && TRUCKS.some((x) => x.id !== t?.truck && truckPrice(g, x.id) > 2500 && !(t?.trailer === 'enclosed' && !x.heavy)) && (
        <div className="tight">
          <small>
            Or pay over {TRUCK_MONTHS / 12} years at {(truckRate(g) * 100).toFixed(1)}%, insurance required:
          </small>
          <ul className="list">
            {TRUCKS.filter((x) => x.id !== t?.truck && truckPrice(g, x.id) > 2500 && !(t?.trailer === 'enclosed' && !x.heavy)).map((x) => {
              const k = truckTerms(g, x.id),
                no = truckLoanBlock(g, x.id);
              return (
                <li key={x.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                  <div>
                    <b>{x.name}</b>
                    <br />
                    <small>{no ?? `${money(k.down)} today, then ${money(k.monthly)} a month`}</small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    aria-label={`Finance ${x.name}`}
                    disabled={!!no}
                    onClick={() => act((s) => buyTruck(s, x.id, true))}
                  >
                    Finance
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="row sb">
        <span>
          <b>{l.name}</b>, your {l.who}, has a truck.
          <br />
          <small>
            {lenderWord(l.mood)}. {left > 0 ? `Good for ${left} more loan${left === 1 ? '' : 's'}` : 'No more loans for now'}. Breaking it
            costs extra goodwill.
          </small>
        </span>
        <button
          type="button"
          className="small"
          disabled={g.tasks.some((x) => x.kind === 'favor')}
          onClick={() =>
            act((s) => {
              offerFavor(s);
              return true;
            }) && toast('Added to your work list')
          }
        >
          Help them move, 7 h
        </button>
      </div>
    </Panel>
  );
}
function Trailer({ g }: { g: GameState }) {
  const k = kit(g)!,
    y = yearOf(g.day),
    fee = storage(g);
  const row = (name: string, v: number, note: string, cost: number, f: (s: GameState) => void) => (
    <li className="row sb" style={{ flexWrap: 'nowrap' }}>
      <div style={{ flex: 1 }}>
        <b>{name}</b>
        <br />
        <small>{note}</small>
        <Bar plain v={v} />
      </div>
      <button type="button" className="small" disabled={v > 92} aria-label={`Replace ${name.toLowerCase()}`} onClick={() => act(f)}>
        {v > 92 ? 'Fresh' : `Replace, ${money(cost)}`}
      </button>
    </li>
  );
  return (
    <ul className="list">
      {row(
        'Trailer tires',
        k.rub,
        k.rub < 30 ? 'Cracked, and older than some of your crew' : k.rub < 45 ? 'Getting thin' : 'Good',
        rubberCost(g),
        newRubber,
      )}
      {row(
        'Trailer bearings',
        k.hubs,
        k.hubs < 30 ? 'They hum along with the radio' : k.hubs < 45 ? 'Due for grease' : 'Quiet',
        hubsCost(g),
        packHubs,
      )}
      {row(
        'Trailer brakes',
        k.brk,
        k.brk < 50
          ? `The truck does all the stopping. A highway accident is ${Math.round((brakeRisk(g) - 1) * 100)}% more likely`
          : k.brk < 65
            ? 'They pull to one side'
            : 'They stop straight',
        brakesCost(g),
        doBrakes,
      )}
      <li className="row sb" style={{ flexWrap: 'nowrap' }}>
        <div>
          <b>Registration</b>
          <br />
          <small>
            {k.plate >= y ? `Good through ${k.plate}` : <span className="neg">Ran out at the end of {k.plate}</span>}
            {fee
              ? `. Storage costs ${money(fee)} a month, because ${semi(g) ? 'it is longer than your street allows. A rented unit has room' : 'you park at an apartment'}`
              : ''}
            .
          </small>
        </div>
        {k.plate < y && (
          <button type="button" className="small" onClick={() => act((s) => renewPlate(s, y))}>
            Renew, {money(plateCost(g))}
          </button>
        )}
      </li>
    </ul>
  );
}
