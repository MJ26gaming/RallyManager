import * as R from '../sim/rally';
import type { Aggro, EventReport, GameState, Stage } from '../sim/types';
import { num, usePhone } from './bits';
import { Who } from './RivalCard';

/** Who is either side of you, and what it would take. */
export function FightCard({ g }: { g: GameState }) {
  const r = g.rally!,
    s = R.stakes(g);
  if (!s) {
    if (r.results.length || r.next) return null;
    const p = R.onPaper(g),
      past = p.near ? R.history(g, p.near.id) : '';
    const start = r.order ? r.order.indexOf('you') + 1 : 0;
    return p.near ? (
      <div className="fight">
        <p>
          {start > 0 && `You start ${start} of ${r.order!.length}. `}
          <b>
            On paper you are P{p.pos} of {p.of}.
          </b>{' '}
          <Who g={g} id={p.near.id} name={p.near.name} /> in the {p.near.car} should be closest to you{past ? `. ${past}` : ''}.
        </p>
      </div>
    ) : null;
  }
  const row = (f: R.Foe | undefined, up: boolean) =>
    f ? (
      <li>
        <span className="r">
          <b>
            {up ? '−' : '+'}
            {R.clock(f.gap)}
          </b>
        </span>
        <span>
          <Who g={g} id={f.id} name={f.name} /> {up ? 'ahead' : 'behind'}. <b>{f.word}.</b>
          <br />
          <small>
            {f.need < 0.05
              ? 'Almost nothing in it.'
              : up
                ? `Catching them takes ${f.need.toFixed(1)} seconds a mile.`
                : `They need ${f.need.toFixed(1)} seconds a mile.`}
            {f.trend !== null &&
              Math.abs(f.trend) >= 0.05 &&
              ` Lately ${f.trend >= 0 ? 'you have been' : 'they have been'} ${Math.abs(f.trend).toFixed(1)} a mile quicker.`}
            {f.past && ` ${f.past}.`}
          </small>
        </span>
      </li>
    ) : null;
  return (
    <div className="fight">
      <p>
        <b>
          P{s.pos} of {s.of}, with {num(s.miles, 1)} miles left.
        </b>
        {!s.up && ' You lead the class.'}
      </p>
      <ul>
        {row(s.up, true)}
        {row(s.down, false)}
      </ul>
    </div>
  );
}
/** What driving like this is worth over these stages. */
export function worth(g: GameState, a: Aggro, left: Stage[]): string {
  const s = Math.round(R.saves(g, a, left));
  return a === 'normal' || !s ? 'No time either way' : `${Math.abs(s)} s ${s > 0 ? 'quicker' : 'slower'}`;
}
/** Place in class after every stage. Higher is better, and the dashes are where you belonged. */
export function Places({ f, of }: { f: NonNullable<EventReport['fight']>; of: number }) {
  const phone = usePhone(),
    pts = f.rows.map((x, i) => ({ n: i + 1, p: x[2] })).filter((x) => x.p > 0);
  if (pts.length < 3) return null;
  const W = phone ? 340 : 640,
    H = phone ? 170 : 150,
    L = 34,
    T = 16,
    B = 24,
    hi = Math.max(of, f.paper, ...pts.map((x) => x.p)),
    N = f.rows.length,
    x = (n: number) => L + ((n - 1) / Math.max(1, N - 1)) * (W - L - 34),
    y = (p: number) => T + ((p - 1) / Math.max(1, hi - 1)) * (H - T - B),
    end = pts[pts.length - 1],
    ticks = [...new Set([1, Math.ceil((1 + hi) / 2), hi])],
    every = Math.ceil(N / (phone ? 5 : 9));
  return (
    <figure className="places">
      <figcaption>
        Place in class after each stage <small>Dashes: P{f.paper}, where you belonged on paper</small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Place in class by stage: ${pts.map((z) => `SS${z.n} P${z.p}`).join(', ')}`}>
        {ticks.map((p) => (
          <g key={p}>
            <line x1={L} x2={W - 34} y1={y(p)} y2={y(p)} className="grid" />
            <text x={L - 8} y={y(p) + 4} textAnchor="end">
              P{p}
            </text>
          </g>
        ))}
        <line x1={L} x2={W - 34} y1={y(f.paper)} y2={y(f.paper)} className="paper" />
        <path d={pts.map((z, i) => `${i ? 'L' : 'M'}${x(z.n).toFixed(1)} ${y(z.p).toFixed(1)}`).join('')} className="mine" />
        {pts.map((z) => (
          <g key={z.n}>
            <circle cx={x(z.n)} cy={y(z.p)} r="4" className="dot" />
            <rect x={x(z.n) - 16} y={0} width="32" height={H} fill="transparent">
              <title>
                SS{z.n}: P{z.p}
                {f.rows[z.n - 1][0] === null ? '' : `, ${R.clock(f.rows[z.n - 1][0]!)}`}
              </title>
            </rect>
          </g>
        ))}
        {f.rows.map((_, i) =>
          i % every === 0 || i === N - 1 ? (
            i !== N - 1 && N - 1 - i < every ? null : (
              <text key={i} x={x(i + 1)} y={H - 6} textAnchor="middle">
                SS{i + 1}
              </text>
            )
          ) : null,
        )}
        <text x={x(end.n) + 9} y={y(end.p) + 4} className="end">
          P{end.p}
        </text>
      </svg>
    </figure>
  );
}
/** The same numbers as the chart, for anybody who would sooner read them or cannot point at it. */
export const StageTable = ({ f, sf }: { f: NonNullable<EventReport['fight']>; sf?: (number | null)[] }) => (
  <table>
    <thead>
      <tr>
        <th>Stage</th>
        <th className="r">Time</th>
        <th className="r">On the stage</th>
        <th className="r">In class after</th>
        {sf && <th className="r">Speed factor</th>}
      </tr>
    </thead>
    <tbody>
      {f.rows.map(([t, pos, place], i) => (
        <tr key={i}>
          <td>SS{i + 1}</td>
          <td className="r">{t === null ? 'None' : R.clock(t)}</td>
          <td className="r">{pos ? `P${pos}` : ''}</td>
          <td className="r">{place ? `P${place}` : ''}</td>
          {sf && <td className="r">{sf[i] === null || sf[i] === undefined ? '' : R.sf(sf[i])}</td>}
        </tr>
      ))}
    </tbody>
  </table>
);
export const Tale = ({ lines }: { lines: string[] }) =>
  lines.length ? (
    <ul className="lines">
      {lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  ) : null;
