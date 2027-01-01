import { useEffect, useState, useSyncExternalStore } from 'react';
import { version } from '../../package.json';
import { fmtDay, yearOf } from '../sim/dates';
import { Modal } from './bits';
import { ASKS, blank, dateKey, refused, see, spend, summary, type Ask, type PlayLog } from './playlog';
import { toast, useUi } from './store';

const KEY = 'privateer-playtest',
  BEAT = 5,
  IDLE = 90;
function read(): PlayLog | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return x && typeof x === 'object' && x.marks && x.days ? { ...blank(), ...x } : null;
  } catch {
    return null;
  }
}
let log: PlayLog | null = typeof localStorage === 'undefined' ? null : read();
const subs = new Set<() => void>();
function put(l: PlayLog | null) {
  log = l;
  try {
    if (l) localStorage.setItem(KEY, JSON.stringify(l));
    else localStorage.removeItem(KEY);
  } catch {
    /* A full or private browser still gets to play. */
  }
  subs.forEach((f) => f());
}
/** Another tab may have written since. The stored copy is the one that counts. */
const change = (f: (l: PlayLog) => PlayLog) => {
  const l = read() ?? log;
  if (l?.on) put(f(l));
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const useLog = () => useSyncExternalStore(sub, () => log);
export const startLog = () => put({ ...(read() ?? blank()), on: true });
export const noteNo = (text: string) => change((l) => refused(l, text));
export const noteWords = () => change((l) => ({ ...l, words: l.words + 1 }));

/** The link for testers ends in ?playtest. */
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('playtest') && !log?.on) startLog();

function Stuck({ onClose }: { onClose: () => void }) {
  const ui = useUi(),
    [ask, setAsk] = useState<Ask>('word'),
    [text, setText] = useState('');
  return (
    <Modal title="Stuck?" onClose={onClose}>
      <form
        className="tight"
        onSubmit={(e) => {
          e.preventDefault();
          const g = ui.game,
            day = g ? `${fmtDay(g.day)} ${yearOf(g.day)}` : 'before a career';
          change((l) => ({
            ...l,
            notes: [...l.notes, { at: l.secs, ask, text: text.trim().slice(0, 300), screen: g ? ui.screen : 'title', day }],
          }));
          onClose();
          toast('Noted. Carry on');
        }}
      >
        <p>This does not get you an answer. It tells whoever made the game where it let you down.</p>
        {(Object.keys(ASKS) as Ask[]).map((k) => (
          <label key={k} className="row">
            <input type="radio" name="ask" checked={ask === k} onChange={() => setAsk(k)} />
            {ASKS[k]}
          </label>
        ))}
        <label className="f">
          What was it? You can leave this empty
          <input maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="submit" className="go">
          Write it down
        </button>
      </form>
    </Modal>
  );
}
/** Also in the corner of every window, because the page behind one cannot be clicked. */
export function StuckButton() {
  const l = useLog(),
    [open, setOpen] = useState(false);
  if (!l?.on) return null;
  return (
    <>
      <button type="button" className="quiet" onClick={() => setOpen(true)}>
        Stuck?
      </button>
      {open && <Stuck onClose={() => setOpen(false)} />}
    </>
  );
}
function Summary({ l, onClose }: { l: PlayLog; onClose: () => void }) {
  const text = summary(l, version),
    [sure, setSure] = useState(false);
  return (
    <Modal wide title="Playtest summary" onClose={onClose}>
      <p>This has not been sent to anybody. Copy it and send it to whoever asked you to play.</p>
      <pre className="playlog">{text}</pre>
      <div className="row">
        <button
          type="button"
          className="go"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast('Copied');
            } catch {
              toast('This browser will not copy. Select the text instead', true);
            }
          }}
        >
          Copy
        </button>
        <button
          type="button"
          onClick={() => {
            put({ ...l, on: false });
            onClose();
          }}
        >
          Stop recording
        </button>
        <button
          type="button"
          className={sure ? 'danger' : 'quiet'}
          onClick={() => {
            if (!sure) return setSure(true);
            put(null);
            onClose();
          }}
        >
          {sure ? 'Yes, erase the notes' : 'Erase the notes'}
        </button>
      </div>
    </Modal>
  );
}
/** One thin line above everything while a test is on. */
export function PlaytestStrip() {
  const l = useLog(),
    ui = useUi(),
    [open, setOpen] = useState(false),
    on = !!l?.on,
    where = ui.game ? ui.screen : 'title';
  useEffect(() => {
    if (on && ui.game) change((x) => see(x, ui.game!));
  }, [on, ui.game]);
  useEffect(() => {
    document.body.classList.toggle('testing', on);
  }, [on]);
  useEffect(() => {
    if (!on) return;
    let last = Date.now();
    const here = () => {
      last = Date.now();
    };
    const evs = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel'] as const;
    evs.forEach((e) => addEventListener(e, here, { passive: true, capture: true }));
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - last < IDLE * 1000)
        change((x) => spend(x, BEAT, where, dateKey(new Date())));
    }, BEAT * 1000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => removeEventListener(e, here, { capture: true }));
    };
  }, [on, where]);
  if (!on) return null;
  return (
    <div className="playbar">
      <span>
        Playtest<span className="lg">. Notes stay in this browser</span>
      </span>
      <StuckButton />
      <button type="button" className="quiet" onClick={() => setOpen(true)}>
        Summary
      </button>
      {open && <Summary l={l!} onClose={() => setOpen(false)} />}
    </div>
  );
}
/** What a tester is asked to do. Nothing else is explained, on purpose. */
export function Brief() {
  const l = useLog();
  if (!l?.on) return null;
  return (
    <p className="note board">
      <b>Thank you for testing.</b> Start a career near where you live and try to finish your first rally. After that, play however you
      want. If something makes no sense, press Stuck at the top.
    </p>
  );
}
