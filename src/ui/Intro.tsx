import { TERMS, TIPS } from '../data/intro';
import { dismiss, learned, lessons, setTips, teaching } from '../sim/intro';
import { act, go, toast, useGame } from './store';
import { Modal, Panel } from './bits';

/** The first thing a new career shows: what this is, and the next thing to do. */
export function FirstSteps({ onTerms }: { onTerms: () => void }) {
  const g = useGame(); if (!teaching(g) || learned(g) || g.over) return null;
  const ls = lessons(g), now = ls.find((l) => !l.done)!, n = ls.filter((l) => l.done).length;
  return (
    <Panel title={n ? 'Your first rally' : 'New here? Start with this'} className="firsts" side={<small>{n} of {ls.length} done</small>}>
      {!g.intro!.seen.includes('hello') && <p>You drive a car on closed forest roads, one at a time, against the clock. Your job pays for it. A season is a handful of weekends, and most of the game is deciding which ones, getting there with a car that works, and fixing it afterwards. Nobody makes money at this.</p>}
      <ol className="lessons">{ls.map((l) => <li key={l.id} className={l === now ? 'now' : l.done ? 'past' : ''} aria-current={l === now ? 'step' : undefined}>
        <span className={`mark ${l.done ? 'y' : ''}`} aria-hidden="true">{l.done ? '✓' : ''}</span>
        <div><b>{l.title}</b>{l.done && <span className="soft"> Done</span>}{l === now && <><p>{l.text}</p>{l.to && <button type="button" className={l.wait ? '' : 'go'} onClick={() => { act((s) => dismiss(s, 'hello')); go(l.to!, { tab: l.tab ?? null, ...(l.plan ? { plan: l.plan } : {}) }); }}>{l.label}</button>}</>}</div></li>)}</ol>
      <div className="row"><button type="button" className="quiet" onClick={onTerms}>What do these words mean?</button><button type="button" className="quiet" onClick={() => { act((s) => setTips(s, false)); toast('Tips hidden. Turn them back on under Save and menu'); }}>I know how this works, hide the tips</button></div>
    </Panel>
  );
}
/** One note about a screen, until it is dismissed. */
export function Tip({ id }: { id: string }) {
  const g = useGame(), text = TIPS[id]; if (!text || !teaching(g) || g.intro!.seen.includes(id)) return null;
  return <div className="note tip row sb"><p>{text}</p><button type="button" className="small" onClick={() => act((s) => dismiss(s, id))}>Got it</button></div>;
}
export function Terms({ onClose }: { onClose: () => void }) {
  return <Modal wide title="Rally words" onClose={onClose}><dl className="terms">{TERMS.map(([w, d]) => <div key={w}><dt>{w}</dt><dd>{d}</dd></div>)}</dl></Modal>;
}
