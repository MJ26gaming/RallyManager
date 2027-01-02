import { fmtDay } from '../sim/dates';
import { AHEAD, needsWinter, outlook, winterTires } from '../sim/outlook';
import { eventOf } from '../sim/plan';
import type { Entry, GameState } from '../sim/types';
import { count } from './bits';
import { Wx } from './Wx';

/** The forecast for a trip, from ten days out. Before that there is nothing worth printing. */
export function Sky({ g, e }: { g: GameState; e: Entry }) {
  const o = outlook(g, e),
    ev = eventOf(g, e);
  if (!o)
    return e.start > g.day && e.status === 'entered' ? (
      <small>
        The first forecast for {ev.town} comes out {fmtDay(e.start - AHEAD)}.
      </small>
    ) : null;
  const lead = e.start - g.day;
  return (
    <div className="tight">
      <table className="sky">
        <thead>
          <tr>
            <th>Forecast, {ev.town}</th>
            <th className="r nowrap">
              <Wx s="dry" />
              Dry
            </th>
            <th className="r nowrap">
              <Wx s="wet" />
              Rain
            </th>
            <th className="r nowrap">
              <Wx s="snow" />
              Snow, ice
            </th>
          </tr>
        </thead>
        <tbody>
          {o.map((d) => (
            <tr key={d.day}>
              <td>
                {fmtDay(d.day)}
                <small>
                  {d.word}, {d.temp}°F
                </small>
              </td>
              {[d.dry, d.wet, d.snow].map((v, i) => (
                <td key={i} className="r">
                  {v >= 50 ? <b>{v}%</b> : `${v}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {needsWinter(g, e) ? (
        <p className="note bad">
          You have {winterTires(g) ? count(winterTires(g), 'usable winter tire') : 'no winter tires'}. You need four to drive on snow.
        </p>
      ) : (
        lead > 3 && <small>It is still {lead} days away, so this can change.</small>
      )}
    </div>
  );
}
/** The same thing in one line. */
export function skyLine(g: GameState, e: Entry): string {
  const o = outlook(g, e);
  return o ? ` Forecast: ${o.map((d) => `${fmtDay(d.day).slice(0, 3)} ${d.word.toLowerCase()}, ${d.temp}°F`).join('; ')}.` : '';
}
