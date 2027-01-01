import { useEffect, useRef, type ReactNode } from 'react';

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n);
export const num = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
export const days = (n: number) => `${num(n, n % 1 ? 1 : 0)} day${n === 1 ? '' : 's'}`;

export const tone = (v: number) => (v < 35 ? 'bad' : v < 60 ? 'warn' : 'ok');
export const condWord = (v: number) => (v < 20 ? 'Failing' : v < 35 ? 'Poor' : v < 60 ? 'Worn' : v < 80 ? 'Good' : 'Fresh');

export function Bar({ v, err = 0, label, plain }: { v: number; err?: number; label?: string; plain?: boolean }) {
  const lo = Math.max(0, v - err), hi = Math.min(100, v + err);
  return (
    <span className={`bar ${plain ? 'plain' : tone(v)}`} role="img" aria-label={label ?? `${Math.round(v)} of 100${err > 3 ? `, give or take ${Math.round(err)}` : ''}`}>
      <i style={{ width: `${v}%` }} />
      {err > 3 && <b style={{ left: `${lo}%`, width: `${hi - lo}%` }} />}
    </span>
  );
}
export function Panel({ title, side, children, className = '' }: { title?: ReactNode; side?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || side) && <header><h2>{title}</h2>{side}</header>}
      {children}
    </section>
  );
}
/** A table that turns into cards on a phone, labelling each value with its column heading. */
export function CardTable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const t = ref.current!, heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent ?? '');
    for (const r of t.querySelectorAll('tbody tr')) [...r.children].forEach((c, i) => c.setAttribute('data-l', heads[i] ?? ''));
  });
  return <div className="scroll"><table className="cards" ref={ref}>{children}</table></div>;
}
/** On narrow screens details sit below the list, so bring them into view after a pick. */
export const jump = (id: string) => { if (innerWidth <= 1180) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' })); };
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; title?: string; disabled?: boolean }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose?.(); }} onClick={(e) => { if (e.target === ref.current) onClose?.(); }}>
      <div className="dialog-in">
        <header><h2>{title}</h2>{onClose && <button type="button" className="quiet" onClick={onClose}>Close</button>}</header>
        {children}
      </div>
    </dialog>
  );
}
export const Stat = ({ label, value, note, bad }: { label: string; value: ReactNode; note?: ReactNode; bad?: boolean }) => (
  <div className="stat"><span>{label}</span><strong className={bad ? 'neg' : ''}>{value}</strong>{note && <small>{note}</small>}</div>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
