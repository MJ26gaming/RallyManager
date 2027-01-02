import { setTheme, useTheme } from './theme';
import { StuckButton, useSpot } from './Playtest';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n);
export const num = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
export { nDays as days } from '../sim/words';

export const tone = (v: number) => (v < 35 ? 'bad' : v < 60 ? 'warn' : 'ok');
export const condWord = (v: number) => (v < 20 ? 'Failing' : v < 35 ? 'Poor' : v < 60 ? 'Worn' : v < 80 ? 'Good' : 'Fresh');

export function Bar({ v, err = 0, label, plain }: { v: number; err?: number; label?: string; plain?: boolean }) {
  const lo = Math.max(0, v - err),
    hi = Math.min(100, v + err);
  return (
    <span
      className={`bar ${plain ? 'plain' : tone(v)}`}
      role="img"
      aria-label={label ?? `${Math.round(v)} of 100${err > 3 ? `, give or take ${Math.round(err)}` : ''}`}
    >
      <i style={{ width: `${v}%` }} />
      {err > 3 && <b style={{ left: `${lo}%`, width: `${hi - lo}%` }} />}
    </span>
  );
}
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const phone = matchMedia('(max-width: 620px)');
export const usePhone = () =>
  useSyncExternalStore(
    (f) => {
      phone.addEventListener('change', f);
      return () => phone.removeEventListener('change', f);
    },
    () => phone.matches,
  );
/** Which folded panels the player has opened, kept while they move between screens. */
const opened = new Set<string>();
/** With `fold`, the panel is one line on a phone until tapped. `hint` is what that line says. */
/** Long lists show their first few rows on phones, and everything on wider screens. */
export function useShort<T>(rows: T[], n: number, keep: (x: T) => boolean = () => false): { rows: T[]; more: ReactNode } {
  const small = usePhone(),
    [all, setAll] = useState(false);
  if (!small || rows.length <= n + 1) return { rows, more: null };
  const short = rows.filter((x, i) => i < n || keep(x));
  return {
    rows: all ? rows : short,
    more: (
      <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Show fewer' : `Show ${rows.length - short.length} more`}
      </button>
    ),
  };
}
export function Panel({
  title,
  side,
  children,
  className = '',
  fold,
  hint,
}: {
  title?: ReactNode;
  side?: ReactNode;
  children: ReactNode;
  className?: string;
  fold?: string;
  hint?: ReactNode;
}) {
  const small = usePhone(),
    [, redraw] = useState(0);
  if (fold && small) {
    const open = opened.has(fold);
    return (
      <section className={`panel folds ${className}`}>
        <h2>
          <button
            type="button"
            className="foldbtn"
            aria-expanded={open}
            onClick={() => {
              if (!opened.delete(fold)) opened.add(fold);
              redraw((n) => n + 1);
            }}
          >
            <span>{title}</span>
            {!open && hint !== undefined && <small>{hint}</small>}
          </button>
        </h2>
        {open && side && <div className="row">{side}</div>}
        {open && children}
      </section>
    );
  }
  return (
    <section className={`panel ${className}`}>
      {(title || side) && (
        <header>
          <h2>{title}</h2>
          {side}
        </header>
      )}
      {children}
    </section>
  );
}
/** A table that turns into cards on a phone, labelling each value with its column heading. */
export function CardTable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const t = ref.current!,
      heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent ?? '');
    for (const r of t.querySelectorAll('tbody tr'))
      [...r.children].forEach((c, i) => {
        // Rows come and go, so look every time, but leave the page alone when nothing has changed.
        if (c.getAttribute('data-l') !== (heads[i] ?? '')) c.setAttribute('data-l', heads[i] ?? '');
      });
  });
  return (
    <div className="scroll">
      <table className="cards" ref={ref}>
        {children}
      </table>
    </div>
  );
}
/** Take the keyboard to what was just opened beside a list, so the next Tab lands inside it and not on the next row. */
export const jump = (id: string) =>
  requestAnimationFrame(() => {
    const box = document.getElementById(id),
      head = box?.querySelector<HTMLElement>('h2');
    if (!box || !head) return;
    box.closest('.beside')?.scrollTo(0, 0);
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  });
/** Back to where it was opened from. */
export const back = (...where: string[]) => {
  for (const w of where) {
    const el = document.querySelector<HTMLElement | SVGElement>(w);
    if (!el) continue;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
    return;
  }
};
export function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string; title?: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
/** Light or dark. It belongs to the browser, not the career. */
export function Look() {
  return (
    <Seg
      label="Colors"
      value={useTheme()}
      options={[
        { id: 'auto', label: 'Match device' },
        { id: 'light', label: 'Light' },
        { id: 'dark', label: 'Dark' },
      ]}
      onChange={setTheme}
    />
  );
}
/* Windows that are open, newest last. Anything drawn outside the top one is behind it. */
let layers: HTMLElement[] = [];
const watching = new Set<() => void>(),
  told = () => watching.forEach((f) => f());
export const useTopLayer = () =>
  useSyncExternalStore(
    (f) => {
      watching.add(f);
      return () => {
        watching.delete(f);
      };
    },
    () => layers[layers.length - 1],
  );
/** `spot` is what a playtest calls this window. Null leaves it out. */
export function Modal({
  title,
  onClose,
  children,
  wide,
  className = '',
  spot = title,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
  spot?: string | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useSpot(spot);
  // Before the page is drawn, and closed before it is taken away, so the keyboard goes back to what opened it.
  useLayoutEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    layers = [...layers, d];
    told();
    // The playtest button is never the thing to press first.
    if (document.activeElement?.hasAttribute('data-stuck'))
      d.querySelector<HTMLElement>('button:not([data-stuck]), input, textarea, select')?.focus();
    return () => {
      d.close();
      layers = layers.filter((x) => x !== d);
      told();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`${wide ? 'wide' : ''} ${className}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose?.();
      }}
    >
      <div className="dialog-in">
        <header>
          <h2>{title}</h2>
          {spot !== null && title !== 'Playtest summary' && <StuckButton />}
          {onClose && (
            <button type="button" className="quiet" onClick={onClose}>
              Close
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}
export const Stat = ({ label, value, note, bad }: { label: string; value: ReactNode; note?: ReactNode; bad?: boolean }) => (
  <div className="stat">
    <span>{label}</span>
    <strong className={bad ? 'neg' : ''}>{value}</strong>
    {note && <small>{note}</small>}
  </div>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
