import { useState } from 'react';
import { DRINKS, drinkOf } from '../data/drinks';
import { CAN, cansToday, crash, drink, drinkBlock, ENOUGH, nextLift } from '../sim/drinks';
import { chestWord } from '../sim/heart';
import type { GameState } from '../sim/types';
import { count, Modal } from './bits';
import { Can } from './Can';
import { act, toast } from './store';

/** One line: how tired you are, and the cooler that puts it off until tonight. */
export function Drinks({ g, from = 0 }: { g: GameState; from?: number }) {
  const cans = cansToday(g),
    no = drinkBlock(g),
    [open, setOpen] = useState(false),
    had = g.buzz?.had ?? [],
    tried = new Set(g.flavors),
    chest = no ? null : chestWord(g);
  if (g.fatigue < from && !cans) return null;
  return (
    <div className="row sb drinks">
      <span>
        Fatigue {Math.round(g.fatigue)}
        {cans > 0 && `, after ${count(cans, 'energy drink')}`}
        <br />
        <small>
          {no ?? `The next one takes ${Math.round(nextLift(g))} off`}.{' '}
          {cans > 0 ? `${crash(g)} comes back tonight.` : no ? '' : 'It all comes back tonight, with a little extra.'}
          {cans === 2 && !no && ' Any more and your hands shake.'}
          {cans > 2 && ' Your hands are shaking, and you are more likely to go off.'}
          {cans >= ENOUGH && !no && ' Nobody will hand you another one, but there is a machine by the restrooms.'}
          {chest && <b className="neg"> {chest.how}</b>}
        </small>
      </span>
      <span className="row">
        {had.length > 0 && (
          <span className="empties" role="img" aria-label={`Empty: ${had.map((id) => drinkOf(id).name).join(', ')}`}>
            {had.map((id, i) => (
              <Can key={i} id={drinkOf(id).id} empty size={38} />
            ))}
          </span>
        )}
        <button type="button" className="small" disabled={!!no} onClick={() => setOpen(true)}>
          Energy drink, ${CAN}
        </button>
      </span>
      {open && (
        <Modal title={cans >= ENOUGH ? 'The machine by the restrooms' : 'The cooler by the register'} onClose={() => setOpen(false)}>
          <p>They are all ${CAN}, and they all do the same thing. Pick the one you would defend in an argument.</p>
          {chest && (
            <p className="note bad">
              <b>{chest.how}</b> {chest.then}
            </p>
          )}
          <div className="cooler">
            {DRINKS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  let line = '';
                  const ok = act((s) => {
                    line = drink(s, d.id);
                    return true;
                  });
                  setOpen(false);
                  if (ok) toast(line);
                }}
              >
                <Can id={d.id} size={104} />
                <b>{d.name}</b>
                <small>{d.flavor}</small>
                {tried.has(d.id) && <small>Had it</small>}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
