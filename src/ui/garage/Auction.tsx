import { useState } from 'react';
import { KITANO } from '../../data/tires';
import { askingNow, bidOn } from '../../sim/tires';
import { tirePrice } from '../../sim/vehicles';
import { act, toast, useGame } from '../store';
import { money, Panel } from '../bits';

export function Auction() {
  const g = useGame(),
    a = g.auction,
    [v, setV] = useState('');
  if (!a) return null;
  const now = askingNow(g),
    lead = a.max > now,
    left = a.end - g.day;
  return (
    <Panel
      title="Auction: four Kitano W34"
      side={
        <small>
          Ends in {left} day{left === 1 ? '' : 's'}
        </small>
      }
    >
      <p>
        {KITANO.note} About {a.tread}% tread. “{a.text}”
      </p>
      <p>
        <b>{money(now)}</b> right now.{' '}
        {a.max ? (
          lead ? (
            <span className="pos">You are winning. Your limit is {money(a.max)}.</span>
          ) : (
            <span className="neg">You are behind. Your limit was {money(a.max)}.</span>
          )
        ) : (
          'You have not bid.'
        )}
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            act((s) => {
              bidOn(s, Number(v));
              return true;
            })
          ) {
            toast('Bid placed');
            setV('');
          }
        }}
      >
        <label className="f">
          Your limit for the set
          <input type="number" min={now + 5} step="5" required value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <button type="submit">{a.max ? 'Raise bid' : 'Bid'}</button>
      </form>
      <small>A new set of ordinary winter tires is {money(tirePrice(g, 'winter') * 4)}. These are worth about 1% on snow.</small>
    </Panel>
  );
}
