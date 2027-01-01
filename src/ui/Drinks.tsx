import { CAN, cansToday, crash, drink, drinkBlock, nextLift } from '../sim/drinks';
import type { GameState } from '../sim/types';
import { count } from './bits';
import { act, toast } from './store';

/** One line: how tired you are, and the can that puts it off until tonight. */
export function Drinks({ g, from = 0 }: { g: GameState; from?: number }) {
  const cans = cansToday(g),
    no = drinkBlock(g);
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
        </small>
      </span>
      <button
        type="button"
        className="small"
        disabled={!!no}
        onClick={() => {
          let line = '';
          if (
            act((s) => {
              line = drink(s);
              return true;
            })
          )
            toast(line);
        }}
      >
        Energy drink, ${CAN}
      </button>
    </div>
  );
}
