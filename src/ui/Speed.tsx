import { EVENT_BY_ID } from '../data/events';
import { YOU } from '../sim/champ';
import { sf } from '../sim/rally';
import { speedOf, type SpeedFactor } from '../sim/seeding';
import type { GameState } from '../sim/types';
import { Empty, Panel, Stat } from './bits';
import { useGame } from './store';

/** The number that seeds somebody, and where it came from. */
export const sfText = (s: SpeedFactor) => (s.official ? sf(s.official) : s.alt ? sf(s.alt) : 'None');
const kind = (s: SpeedFactor) => (s.official ? 'Official' : s.alt ? 'Alternative, no national result yet' : 'Nothing that counts yet');
export const SpeedStat = ({ g, id }: { g: GameState; id: string }) => {
  const s = speedOf(g, id);
  return <Stat label="Speed factor" value={sfText(s)} note={kind(s)} />;
};
/** The results behind the number. */
export function SpeedFrom({ g, id }: { g: GameState; id: string }) {
  const s = speedOf(g, id);
  return s.from.length ? (
    <>
      <table>
        <tbody>
          {s.from.map((m, i) => (
            <tr key={i}>
              <td>
                {EVENT_BY_ID[m[1]]?.name ?? 'A rally'} {m[0]}
                <br />
                <small>{m[3] ? 'National event' : 'Regional event, scaled'}</small>
              </td>
              <td className="r">{sf(m[2])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        {s.official
          ? `The average of ${s.from.length === 3 ? 'the best three' : 'every'} national ${s.from.length === 1 ? 'result' : 'results'} from this season and the two before it.`
          : 'No national results, so this is the alternative: the best of everything, with regional rallies scaled.'}
      </small>
    </>
  ) : (
    <Empty>No rally in the last three seasons has given them a number.</Empty>
  );
}
export function YourSpeed() {
  const g = useGame(),
    s = speedOf(g, YOU);
  return (
    <Panel title="Your speed factor" fold="k-speed" hint={sfText(s)}>
      <div className="stats">
        <Stat label="Official" value={s.official ? sf(s.official) : 'None'} note="National events" />
        <Stat label="Alternative" value={s.alt ? sf(s.alt) : 'None'} note="Every rally, scaled" />
      </div>
      {s.from.length ? (
        <SpeedFrom g={g} id={YOU} />
      ) : (
        <Empty>Finish four stages that count at one rally and you will have a number. Until then you start at the back.</Empty>
      )}
      <small>It sets the start order. 50 is an average car at a national event. Rallysprints do not count.</small>
    </Panel>
  );
}
