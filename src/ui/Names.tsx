import { useEffect, useState } from 'react';
import { NAME_MAX, rename } from '../sim/names';
import { act, toast, useGame } from './store';

/** Driver and team name, in Career and in the menu. */
export function Names() {
  const g = useGame(),
    [d, setD] = useState(g.driver),
    [t, setT] = useState(g.team);
  useEffect(() => {
    setD(g.driver);
    setT(g.team);
  }, [g.driver, g.team]);
  const same = d.trim() === g.driver && t.trim() === g.team;
  return (
    <form
      className="tight"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          act((s) => {
            rename(s, d, t);
            return true;
          })
        )
          toast('Names changed');
      }}
    >
      <div className="fields">
        <label className="f">
          Driver
          <input maxLength={NAME_MAX} value={d} onChange={(e) => setD(e.target.value)} />
        </label>
        <label className="f">
          Team name
          <input maxLength={NAME_MAX} value={t} onChange={(e) => setT(e.target.value)} />
        </label>
      </div>
      <div className="row sb">
        <small>Past results change with you.</small>
        <button type="submit" disabled={same || !d.trim() || !t.trim()}>
          Save names
        </button>
      </div>
    </form>
  );
}
