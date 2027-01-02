import { Component, useEffect, useState, type ReactNode } from 'react';
import { fmtFull } from '../sim/dates';
import type { GameState } from '../sim/types';
import { count, Modal } from './bits';
import { bringBack, earlier, exportGame, type SaveInfo } from './db';
import { askPromise, copyDue, copyOf, noteCopy, promised } from './copies';
import { installed, useStored } from './offline';
import { closeGame, openGame, playHere, playing, toast } from './store';

/** On the dashboard, every few rallies. */
export function CopyReminder({ g }: { g: GameState }) {
  const [, again] = useState(0);
  if (!copyDue(g)) return null;
  const c = copyOf(g),
    since = g.reports.length - (c?.day === undefined ? 0 : c.n);
  return (
    <div className="note row sb">
      <span>
        This career is only in this browser.{' '}
        {c?.day === undefined
          ? `That is ${count(since, 'rally', 'rallies')} with no copy anywhere else.`
          : `You have done ${count(since, 'rally', 'rallies')} since you last saved a copy.`}
      </span>
      <span className="row">
        <button
          type="button"
          onClick={() => {
            exportGame(g);
            again((n) => n + 1);
            toast('Saved a copy to your downloads');
          }}
        >
          Save a copy
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            noteCopy(g, false);
            again((n) => n + 1);
          }}
        >
          Not now
        </button>
      </span>
    </div>
  );
}
/** Under Save and menu: how safe the save is. */
export function HowSafe({ g }: { g: GameState }) {
  const [safe, setSafe] = useState<boolean | null>(null),
    day = copyOf(g)?.day;
  useEffect(() => {
    void promised().then(setSafe);
  }, []);
  return (
    <p>
      The game saves itself in this browser after every action.{' '}
      {safe
        ? 'The browser has agreed not to clear it, but deleting your browsing data still will.'
        : 'The browser can clear it if it runs short of space or you stay away a long time.'}{' '}
      {day === undefined ? 'You have not exported a copy of this career.' : `Your last exported copy is from ${fmtFull(day)}.`}
      {safe === false && (
        <>
          {' '}
          <button
            type="button"
            className="quiet"
            onClick={async () => {
              const ok = await askPromise();
              setSafe(ok);
              toast(ok ? 'The browser will keep it' : 'The browser said no. Export a copy now and then');
            }}
          >
            Ask it to keep this
          </button>
        </>
      )}
    </p>
  );
}
/** Under Save and menu. Somebody at a service park with no signal wants to know this before they leave home. */
export function Offline() {
  const ok = useStored();
  return (
    <details>
      <summary>Playing without a connection</summary>
      <div className="tight">
        <p>
          {ok
            ? 'The game is stored on this device, so it opens with no signal. When there is a connection you get the newest version.'
            : 'The game is not stored on this device yet. Leave it open for a moment with a connection. Some private windows do not allow it.'}
        </p>
        {!installed() && (
          <p>
            You can also install it from your browser's menu, as an app or on the home screen. On an iPhone or iPad the installed one can
            start out with no saves, so export your career first and import it there.
          </p>
        )}
      </div>
    </details>
  );
}
export function Counted() {
  return (
    <details>
      <summary>What gets counted</summary>
      <div className="tight">
        <p>
          The site counts visits with Cloudflare Web Analytics: roughly where from, which browser, and how fast it loaded. It uses no
          cookies. Your career, your names and what you do in the game stay in this browser. An ad blocker that stops it does no harm.
        </p>
      </div>
    </details>
  );
}
/** The same career in two tabs. Only the newer one saves. */
export function Taken() {
  return (
    <Modal title="Open in another tab">
      <p>This career was opened in another tab. This one has stopped saving, so it cannot undo what you do over there.</p>
      <div className="row">
        <button type="button" className="go" onClick={() => void playHere()}>
          Play here instead
        </button>
        <button type="button" onClick={() => void closeGame()}>
          Back to the title screen
        </button>
      </div>
    </Modal>
  );
}
/** Offers the copy from before things went wrong, if there is one. */
export function Earlier({ id, onDone }: { id: string; onDone?: () => void }) {
  const [e, setE] = useState<SaveInfo>();
  useEffect(() => {
    void earlier(id).then(setE, () => {});
  }, [id]);
  if (!e) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        const g = await bringBack(id).catch(() => null);
        if (!g) return toast('That copy could not be read either.', true);
        openGame(g);
        onDone?.();
      }}
    >
      Open the earlier copy, {fmtFull(e.day)}
    </button>
  );
}
/** If a screen breaks, the player can still get at the save. */
export class Catch extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    const g = playing(),
      on = () => this.setState({ broken: false });
    if (!this.state.broken || !g) return this.props.children;
    return (
      <main className="broken">
        <h1>Something broke</h1>
        <p>That is the game's fault, not yours. {g.name} is still saved in this browser. Export a copy before you try anything else.</p>
        <div className="row">
          <button type="button" className="go" onClick={() => exportGame(g)}>
            Export save file
          </button>
          <button
            type="button"
            onClick={() => {
              openGame(g);
              on();
            }}
          >
            Go to the dashboard
          </button>
          <Earlier id={g.id} onDone={on} />
          <button type="button" className="quiet" onClick={() => void closeGame().then(on)}>
            Back to the title screen
          </button>
        </div>
      </main>
    );
  }
}
