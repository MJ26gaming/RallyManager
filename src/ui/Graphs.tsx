import { useMemo, useState, type ReactNode } from 'react';
import { fmtFull, fmtShort, MONTHS, yearOf, ymd } from '../sim/dates';
import { balances } from '../sim/records';
import type { EventReport, GameState } from '../sim/types';
import { money, usePhone } from './bits';
import { set } from './store';

const BLUE = 'var(--blue)',
  SOFT = 'var(--soft)',
  GRID = 'var(--grid)',
  INK = 'var(--ink)';
/** Round axis steps that cover the range, always including zero. */
function scale(lo: number, hi: number) {
  const a = Math.min(0, lo),
    b = Math.max(1000, hi),
    step = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 250000].find((s) => (b - a) / s <= 4) ?? 500000,
    min = Math.floor(a / step) * step,
    max = Math.ceil(b / step) * step;
  return { min, max, ticks: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step) };
}
function Tip({ at, children }: { at: number; children: ReactNode }) {
  return (
    <div className="note tip" style={at > 0.5 ? { right: `${(1 - at) * 100 + 2}%` } : { left: `${at * 100 + 2}%` }}>
      {children}
    </div>
  );
}

/** What was actually in the account, with a dot for each rally. */
export function SavingsSoFar({ g }: { g: GameState }) {
  const phone = usePhone(),
    [hover, setHover] = useState<number | null>(null),
    pts = useMemo(() => balances(g), [g]);
  const W = phone ? 400 : 1000,
    H = phone ? 210 : 240,
    L = 62,
    R = 14,
    T = 20,
    B = 26,
    a = pts[0].day,
    z = Math.max(a + 1, g.day),
    vals = pts.map((p) => p.cash),
    s = scale(Math.min(...vals), Math.max(...vals));
  const x = (d: number) => L + ((d - a) / (z - a)) * (W - L - R),
    y = (v: number) => T + ((s.max - v) / (s.max - s.min)) * (H - T - B),
    on = (d: number) => [...pts].reverse().find((p) => p.day <= d) ?? pts[0];
  const line = `M${x(a)} ${y(vals[0])}${pts
    .slice(1)
    .map((p) => `H${x(p.day)}V${y(p.cash)}`)
    .join('')}H${x(z)}`;
  const firsts: number[] = [];
  for (let d = a + 1; d <= z; d++) if (ymd(d).d === 1) firsts.push(d);
  const long = firsts.length > 18,
    marks = long ? firsts.filter((d) => ymd(d).m === 0) : firsts.filter((_, i) => i % Math.ceil(firsts.length / (phone ? 5 : 12)) === 0);
  const low = pts.reduce((m, p) => (p.cash < m.cash ? p : m)),
    stops = [...new Set([a, ...firsts, ...g.reports.map((r) => r.start), z])].filter((d) => d >= a && d <= z).sort((p, q) => p - q),
    near = hover === null ? [] : g.reports.filter((r) => Math.abs(r.start - hover) <= Math.max(3, (z - a) / 80));
  return (
    <>
      <div className="graph">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="slider"
          tabIndex={0}
          aria-valuemin={a}
          aria-valuemax={z}
          aria-valuenow={hover ?? z}
          aria-valuetext={`${fmtFull(hover ?? z)}, ${money(on(hover ?? z).cash)}${near.map((r) => `. ${r.name}, ${money(r.total)}`).join('')}`}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover((h) => h ?? z)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            // From one month or rally to the next.
            const now = hover ?? z,
              before = stops.filter((d) => d < now).pop() ?? a,
              to = {
                ArrowRight: stops.find((d) => d > now) ?? z,
                ArrowUp: stops.find((d) => d > now) ?? z,
                ArrowLeft: before,
                ArrowDown: before,
                Home: a,
                End: z,
              }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            setHover(to);
          }}
          aria-label={`Savings from ${money(vals[0])} to ${money(g.cash)}. Lowest ${money(low.cash)} on ${fmtFull(low.day)}. The month by month table has the figures.`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover(Math.round(Math.min(z, Math.max(a, a + ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (z - a)))));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {s.ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? INK : GRID} />
              <text x={L - 8} y={y(t) + 4} fontSize="13" textAnchor="end" fill={SOFT}>
                {money(t)}
              </text>
            </g>
          ))}
          {marks.map((d) => (
            <text key={d} x={Math.min(x(d), W - 30)} y={H - 6} fontSize="13" fill={SOFT}>
              {long ? yearOf(d) : MONTHS[ymd(d).m].slice(0, 3)}
            </text>
          ))}
          <path d={line} fill="none" stroke={BLUE} strokeWidth="2" strokeLinejoin="round" />
          {g.reports.map((r) => (
            <circle key={r.id} cx={x(r.start)} cy={y(on(r.start).cash)} r={4.5} fill={BLUE} stroke="var(--sheet)" strokeWidth={2} />
          ))}
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke={SOFT} />
              <circle cx={x(hover)} cy={y(on(hover).cash)} r={5} fill={BLUE} stroke="var(--sheet)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hover !== null && (
          <Tip at={x(hover) / W}>
            <b>{money(on(hover).cash)}</b> <small>{fmtFull(hover)}</small>
            {near.map((r) => (
              <div key={r.id}>
                <small>
                  {r.name}, {money(r.total)}
                </small>
              </div>
            ))}
          </Tip>
        )}
      </div>
      <p>
        Lowest: {money(low.cash)} on {fmtShort(low.day)}, {yearOf(low.day)}. Each dot is a rally.
      </p>
    </>
  );
}
const ended: Record<EventReport['result'], string> = {
  finished: '',
  retired: 'Retired',
  crashed: 'Crashed',
  broke: 'Broke',
  dns: 'Did not start',
  dq: 'Excluded',
};
/** Two column charts on one row of rallies: how you did, and what it cost. Pressing a rally opens its report. */
export function RallyHistory({ g }: { g: GameState }) {
  const phone = usePhone(),
    most = phone ? 12 : 30,
    rs = g.reports.slice(-most),
    [hover, setHover] = useState<number | null>(null);
  const W = phone ? 400 : 1000,
    L = 62,
    R = 8,
    band = (W - L - R) / Math.max(rs.length, 8),
    w = Math.min(24, band - 2),
    H1 = 150,
    GAP = 44,
    H2 = 110,
    top = 24,
    H = top + H1 + GAP + H2 + 24,
    c = scale(0, Math.max(...rs.map((r) => r.total)));
  const beat = (r: EventReport) => (r.result !== 'finished' ? 0 : r.of < 2 ? 1 : (r.of - r.pos) / (r.of - 1)),
    base1 = top + H1,
    base2 = base1 + GAP + H2,
    x = (i: number) => L + band * (i + 0.5),
    // A whole year does not fit when every season has one rally in it.
    years = rs.flatMap((r, i) => (i === 0 || rs[i - 1].season !== r.season ? [i] : [])),
    brief = years.some((i, k) => k > 0 && (i - years[k - 1]) * band < 38);
  const col = (i: number, h: number, base: number) => {
      const k = Math.min(4, h),
        l = x(i) - w / 2;
      return `M${l} ${base}V${base - h + k}q0 ${-k} ${k} ${-k}H${l + w - k}q${k} 0 ${k} ${k}V${base}Z`;
    },
    r = hover === null ? null : rs[hover];
  return (
    <>
      <div className="graph">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={`Class result and cost of your last ${rs.length} rallies`}
          onPointerLeave={() => setHover(null)}
        >
          <text x={0} y={13} fontSize="14" fontWeight="600" fill={INK}>
            Share of your class you beat
          </text>
          <text x={0} y={base1 + GAP - 14} fontSize="14" fontWeight="600" fill={INK}>
            What the weekend cost
          </text>
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={base1 - t * H1} y2={base1 - t * H1} stroke={t ? GRID : INK} />
              <text x={L - 8} y={base1 - t * H1 + 4} fontSize="13" textAnchor="end" fill={SOFT}>
                {t * 100}%
              </text>
            </g>
          ))}
          {c.ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={base2 - (t / c.max) * H2} y2={base2 - (t / c.max) * H2} stroke={t ? GRID : INK} />
              <text x={L - 8} y={base2 - (t / c.max) * H2 + 4} fontSize="13" textAnchor="end" fill={SOFT}>
                {money(t)}
              </text>
            </g>
          ))}
          {rs.map((q, i) => {
            const h = Math.max(3, beat(q) * (H1 - 16)),
              fin = q.result === 'finished',
              first = i === 0 || rs[i - 1].season !== q.season;
            return (
              <g
                key={q.id}
                role="button"
                tabIndex={0}
                className="hit"
                aria-label={`${q.name} ${q.season}: ${fin ? `P${q.pos} of ${q.of}` : ended[q.result]}, ${money(q.total)}`}
                onPointerEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => set({ report: q.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    set({ report: q.id });
                  }
                }}
              >
                <rect
                  x={x(i) - band / 2}
                  y={top}
                  width={band}
                  height={base2 - top}
                  fill={hover === i ? INK : 'transparent'}
                  fillOpacity={0.06}
                />
                {fin ? (
                  <>
                    <path d={col(i, h, base1)} fill={BLUE} />
                    <text x={x(i)} y={base1 - h - 5} fontSize="13" textAnchor="middle" fill={INK}>
                      P{q.pos}
                    </text>
                  </>
                ) : (
                  <path d={`M${x(i) - 5} ${base1 - 15}l10 10m0 -10l-10 10`} stroke="var(--red)" strokeWidth="2.5" />
                )}
                <path d={col(i, Math.max(2, (q.total / c.max) * H2), base2)} fill={BLUE} />
                {first && (
                  <text x={x(i) - w / 2} y={H - 6} fontSize="13" fill={SOFT}>
                    {brief ? `’${String(q.season).slice(2)}` : q.season}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {r && (
          <Tip at={x(hover!) / W}>
            <b>{r.result === 'finished' ? `P${r.pos} of ${r.of}` : ended[r.result]}</b>, <b>{money(r.total)}</b>
            <br />
            <small>
              {r.name}, {fmtShort(r.start)}, {r.season}
            </small>
          </Tip>
        )}
      </div>
      <small>
        A cross is a rally you did not finish. Press a rally to open its report.
        {g.reports.length > rs.length && ` Showing the last ${rs.length} of ${g.reports.length}.`}
      </small>
    </>
  );
}
