import { isOpen, noticed, partOf, showAll, type Part } from '../sim/unfold';
import { act, go, toast, useGame } from './store';
import { Panel } from './bits';

export function ShowAll() {
  return (
    <button
      type="button"
      className="small"
      onClick={() =>
        act((s) => {
          showAll(s);
          return true;
        }) && toast('Everything is showing')
      }
    >
      Show everything now
    </button>
  );
}
/** What has turned up since last time, and why now. */
export function Fresh() {
  const g = useGame(),
    list = (g.gradual?.fresh ?? []).map((id) => partOf(id as Part));
  if (!list.length || g.over || g.rally) return null;
  return (
    <Panel
      title="New to you"
      className="firsts"
      side={
        <button type="button" className="small" onClick={() => act((s) => noticed(s))}>
          Got it
        </button>
      }
    >
      <ul className="list">
        {list.map((p) => (
          <li key={p.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
            <div>
              <b>{p.title}</b>
              <br />
              <small>{p.why}</small>
            </div>
            <button
              type="button"
              className="small"
              aria-label={`Open ${p.title}`}
              onClick={() => {
                act((s) => noticed(s, p.id));
                go(p.to, { tab: p.tab ?? null });
              }}
            >
              Open
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
/** Says what a screen is not showing yet, so nobody thinks it is missing. */
export function StillToCome({ parts }: { parts: Part[] }) {
  const g = useGame(),
    left = parts.filter((p) => !isOpen(g, p)).map((p) => partOf(p).name);
  if (!left.length) return null;
  return (
    <div className="row sb later">
      <small>Later, when it matters: {left.length > 1 ? `${left.slice(0, -1).join(', ')} and ${left[left.length - 1]}` : left[0]}.</small>
      <ShowAll />
    </div>
  );
}
