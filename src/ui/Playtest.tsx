import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { version } from '../../package.json';
import { fmtDay, yearOf } from '../sim/dates';
import { Modal } from './bits';
import { acted, ASKS, blank, refused, scrub, see, spend, summary, timer, type Ask, type PlayLog } from './playlog';
import { playing, toast, useUi } from './store';

const KEY = 'privateer-playtest',
  BEAT = 5,
  IDLE = 90;
/** The stored notes. `ok` is false when this browser will not store anything, which is not the same as having none. */
function read(): { ok: boolean; log: PlayLog | null } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return { ok: false, log: null };
  }
  try {
    const x = JSON.parse(raw ?? 'null');
    return { ok: true, log: x && typeof x === 'object' && x.marks ? { ...blank(), ...x } : null };
  } catch {
    return { ok: true, log: null };
  }
}
const first = read();
let log = first.log,
  kept = first.ok;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
function put(l: PlayLog | null) {
  log = l;
  try {
    if (l) localStorage.setItem(KEY, JSON.stringify(l));
    else localStorage.removeItem(KEY);
    kept = true;
  } catch {
    kept = false; // A full or locked browser still gets to play. The line at the top says so.
  }
  tell();
}
/** Another tab may have written, or erased, since. The stored copy is the one that counts, if there is a store. */
const change = (f: (l: PlayLog) => PlayLog) => {
  const s = read(),
    l = s.ok && kept ? s.log : log;
  if (l?.on) put(f(l));
  else if (l !== log) {
    log = l;
    tell();
  }
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const useLog = () => useSyncExternalStore(sub, () => log);
export const startLog = () => put({ ...(log ?? blank()), on: true });
export const noteNo = (text: string) => change((l) => refused(l, scrub(text, playing())));
export const noteWords = () => change((l) => ({ ...l, words: l.words + 1 }));
export const noteAct = () => change((l) => acted(l, new Date()));

/* The link for testers ends in ?playtest. It is taken off the address once used, so a reload does not undo a stop.
   Opening the link again picks up where the notes left off. */
if (typeof window !== 'undefined') {
  const url = new URL(location.href);
  if (url.searchParams.has('playtest')) {
    if (!log?.on) startLog();
    if (kept) {
      url.searchParams.delete('playtest');
      history.replaceState(null, '', url);
    }
  }
  addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== KEY) return;
    log = read().log;
    tell();
  });
}

/* ---------- Where they are, and for how long ---------- */
let base = 'title';
const open: string[] = [];
const spot = () => open[open.length - 1] ?? base;
const SUMMARY = 'playtest summary';
const clock = timer(IDLE * 1000, (secs) => {
  const at = spot();
  if (at !== SUMMARY) change((l) => spend(l, secs, at, new Date(), !!playing()));
});
const flush = () => clock.flush(performance.now());
/** Name the window on top while it is open. */
export function useSpot(name: string | null) {
  useEffect(() => {
    if (name === null) return;
    flush();
    open.push(name);
    return () => {
      flush();
      open.splice(open.lastIndexOf(name), 1);
    };
  }, [name]);
}

function Stuck({ at, onClose }: { at: string; onClose: () => void }) {
  const ui = useUi(),
    [ask, setAsk] = useState<Ask>('word'),
    [text, setText] = useState('');
  return (
    <Modal title="Stuck?" spot={null} onClose={onClose}>
      <form
        className="tight"
        onSubmit={(e) => {
          e.preventDefault();
          const g = ui.game,
            day = g ? `${fmtDay(g.day)} ${yearOf(g.day)}` : 'before a career';
          change((l) => ({
            ...l,
            notes: [...l.notes, { at: l.secs, ask, text: text.trim().slice(0, 300), screen: at, day }],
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
    [at, setAt] = useState<string | null>(null);
  if (!l?.on) return null;
  return (
    <>
      <button type="button" className="quiet" data-stuck onClick={() => setAt(spot())}>
        Stuck?
      </button>
      {at !== null && <Stuck at={at} onClose={() => setAt(null)} />}
    </>
  );
}
function Summary({ l, onClose }: { l: PlayLog; onClose: () => void }) {
  // Taken when the window opens, so it does not move while somebody is copying it.
  const [text] = useState(() => summary(l, version)),
    [sure, setSure] = useState(false),
    [said, setSaid] = useState(''),
    box = useRef<HTMLTextAreaElement>(null);
  return (
    <Modal wide title="Playtest summary" spot={SUMMARY} onClose={onClose}>
      <p>This has not been sent to anybody. Copy it and send it to whoever asked you to play.</p>
      <textarea ref={box} className="playlog" readOnly rows={16} aria-label="Playtest summary" value={text} />
      <p role="status" className="said">
        {said}
      </p>
      <div className="row">
        <button
          type="button"
          className="go"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setSaid('Copied.');
            } catch {
              box.current!.focus();
              box.current!.select();
              setSaid('This browser will not copy it for you. The text is selected, so copy it the usual way.');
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
    [sum, setSum] = useState(false),
    on = !!l?.on,
    r = ui.game?.rally,
    where = !ui.game
      ? 'title'
      : ui.screen === 'rally' && r
        ? `rally, ${r.svc?.night ? 'overnight' : r.phase}`
        : `${ui.screen}${ui.tab ? `, ${ui.tab}` : ''}`;
  useEffect(() => {
    if (on && ui.game) change((x) => see(x, ui.game!));
  }, [on, ui.game]);
  useEffect(() => {
    document.body.classList.toggle('testing', on);
  }, [on]);
  useEffect(() => {
    flush();
    base = where;
  }, [where]);
  useEffect(() => {
    if (!on) return;
    clock.flush(performance.now());
    const touch = () => clock.touch(performance.now()),
      look = () => clock.show(document.visibilityState === 'visible', performance.now()),
      evs = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel'] as const;
    evs.forEach((e) => addEventListener(e, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', look);
    addEventListener('pagehide', flush);
    const t = setInterval(flush, BEAT * 1000);
    return () => {
      flush();
      clearInterval(t);
      evs.forEach((e) => removeEventListener(e, touch, { capture: true }));
      document.removeEventListener('visibilitychange', look);
      removeEventListener('pagehide', flush);
    };
  }, [on]);
  if (!on) return null;
  return (
    <div className="playbar">
      <span>
        Playtest
        {kept ? (
          <span className="lg">. Notes stay in this browser</span>
        ) : (
          <>
            . Notes will not be kept
            <span className="lg">, because this browser will not store them. Copy the summary before you leave</span>
          </>
        )}
      </span>
      <StuckButton />
      <button
        type="button"
        className="quiet"
        onClick={() => {
          flush();
          setSum(true);
        }}
      >
        Summary
      </button>
      {sum && <Summary l={log!} onClose={() => setSum(false)} />}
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
