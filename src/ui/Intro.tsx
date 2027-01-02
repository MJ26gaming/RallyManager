import { showAll } from '../sim/unfold';
import { TERMS, TIPS } from '../data/intro';
import { dismiss, fell, learned, lessons, setTips, teaching } from '../sim/intro';
import { act, go, toast, useGame } from './store';
import { Modal, Panel } from './bits';

/** The first thing a new career shows: what this is, and the next thing to do. */
export function FirstSteps({ onTerms }: { onTerms: () => void }) {
  const g = useGame();
  if (!teaching(g) || learned(g) || g.over) return null;
  const ls = lessons(g),
    at = ls.findIndex((l) => !l.done),
    now = ls[at],
    n = ls.filter((l) => l.done).length,
    next = ls.slice(at + 1).filter((l) => !l.done),
    again = fell(g);
  return (
    <Panel
      title={again ? 'Your second try' : n ? 'Your first rally' : 'New here? Start with this'}
      className="firsts"
      side={
        <small>
          {n} of {ls.length} done
        </small>
      }
    >
      {!n && !again && !g.intro!.seen.includes('hello') && (
        <p>
          You drive a car on closed forest roads, one at a time, against the clock. Your job pays for it. A season is a handful of weekends,
          and most of the game is deciding which ones, getting there with a car that works, and fixing it afterwards. Nobody makes money at
          this.
        </p>
      )}
      <div className="track" role="img" aria-label={`${n} of ${ls.length} steps done`}>
        {ls.map((l) => (
          <i key={l.id} className={l.done ? 'y' : l === now ? 'now' : ''} title={l.title} />
        ))}
      </div>
      <div className="lesson">
        <h3>{now.title}</h3>
        <p>{now.text}</p>
        {now.to && (
          <button
            type="button"
            className={now.wait ? '' : 'go'}
            onClick={() => {
              act((s) => dismiss(s, 'hello'));
              go(now.to!, {
                tab: now.tab ?? null,
                ...(now.plan ? { plan: now.plan } : {}),
                ...(now.event ? { event: now.event.id, season: now.event.season } : {}),
              });
            }}
          >
            {now.label}
          </button>
        )}
      </div>
      {next.length > 0 && <small>After that: {next.map((l) => l.title.charAt(0).toLowerCase() + l.title.slice(1)).join('; ')}.</small>}
      <div className="row">
        <button type="button" className="quiet" onClick={onTerms}>
          What do these words mean?
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            act((s) => {
              setTips(s, false);
              showAll(s);
            });
            toast('Everything is showing. Tips are under Save and menu');
          }}
        >
          I know how this works, show me everything
        </button>
      </div>
    </Panel>
  );
}
/** One note about a screen, until it is dismissed. */
export function Tip({ id }: { id: string }) {
  const g = useGame(),
    text = TIPS[id];
  if (!text || !teaching(g) || g.intro!.seen.includes(id)) return null;
  return (
    <div className="note hintbar row sb">
      <p>{text}</p>
      <button type="button" className="small" onClick={() => act((s) => dismiss(s, id))}>
        Got it
      </button>
    </div>
  );
}
export function Terms({ onClose }: { onClose: () => void }) {
  return (
    <Modal wide title="Rally words" onClose={onClose}>
      <dl className="terms">
        {TERMS.map(([w, d]) => (
          <div key={w}>
            <dt>{w}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
