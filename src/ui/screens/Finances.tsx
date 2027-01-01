import { isOpen } from '../../sim/unfold';
import { StillToCome } from '../Later';
import { useMemo, useState } from 'react';
import { K } from '../../data/constants';
import { boss, dayRate, disposable } from '../../sim/core';
import { dayFrom, fmtFull, fmtShort, MONTHS, yearOf, ymd } from '../../sim/dates';
import { careerStats, forecast, type Forecast } from '../../sim/forecast';
import { clearLoan, LOAN_MONTHS, loanBlock, loanPayment, loanRate, LOANS, takeLoan } from '../../sim/loan';
import { estimate, eventOf, live } from '../../sim/plan';
import { HOUR, season } from '../../sim/reckon';
import { flow, RALLY_CATS } from '../../sim/tick';
import { SavingsSoFar } from '../Graphs';
import { commit, imagine, openTo } from '../../sim/slate';
import { act, go, toast, useGame } from '../store';
import { count, Empty, money, num, Panel, Seg, signed, Stat, toggle, usePhone } from '../bits';

export function Finances() {
  const g = useGame(),
    y = yearOf(g.day),
    [span, setSpan] = useState<'year' | 'next'>(ymd(g.day).m >= 9 ? 'next' : 'year'),
    [cat, setCat] = useState('all'),
    [page, setPage] = useState(1);
  const until = dayFrom(span === 'year' ? y : y + 1, 11, 31),
    [skip, setSkip] = useState<string[]>([]),
    [extra, setExtra] = useState<{ event: string; season: number }[]>([]),
    trying = skip.some((id) => g.entries.some((e) => e.id === id && live(e))) || extra.length > 0,
    maybe = useMemo(() => (trying ? imagine(g, skip, extra) : g), [g, skip, extra, trying]),
    f = useMemo(() => forecast(maybe, until), [maybe, until]),
    real = useMemo(() => forecast(g, until), [g, until]),
    ye = useMemo(() => forecast(g), [g]),
    st = careerStats(g);
  const plans = [...g.entries, ...maybe.entries.filter((e) => e.id.startsWith('try:'))]
      .filter((e) => live(e) && e.status !== 'active' && e.start <= until)
      .sort((a, b) => a.start - b.start),
    kept = plans.filter((e) => !skip.includes(e.id)),
    cats = [...new Set(g.ledger.map((t) => t.cat))].sort();
  const rows = g.ledger.filter((t) => cat === 'all' || t.cat === cat).reverse(),
    sum = g.ledger.reduce((s, t) => s + t.amt, 0);
  const spend = Object.entries(
      g.ledger
        .filter((t) => yearOf(t.day) === y && RALLY_CATS.includes(t.cat))
        .reduce<Record<string, number>>((a, t) => ({ ...a, [t.cat]: (a[t.cat] ?? 0) - t.amt }), {}),
    )
      .filter((x) => x[1] > 0)
      .sort((a, b) => b[1] - a[1]),
    top = spend[0]?.[1] ?? 1;
  return (
    <>
      <div className="head">
        <div>
          <h1>Finances</h1>
          <p>Every dollar in and out is in the ledger below.</p>
        </div>
      </div>
      <Panel>
        <div className="stats">
          <Stat
            label="Savings"
            value={money(g.cash)}
            bad={g.cash < 0}
            note={g.cash < 0 ? `On credit at ${(K.creditMonthly * 1200).toFixed(0)}% a year` : `Plus ${money(K.creditLimit)} credit line`}
          />
          <Stat
            label="Left each month"
            value={money(disposable(g))}
            note={`${money(g.job.takeHome)} in, ${money(g.job.living)} out${g.loan ? `, ${money(g.loan.monthly)} loan` : ''}${g.lien ? `, ${money(g.lien.monthly)} truck` : ''}${g.cover && g.rig ? `, ${money(K.rigCover)} rig insurance` : ''}`}
          />
          <Stat label={`Savings, Dec 31, ${y}`} value={money(ye.end)} bad={ye.end < 0} note="Projected from your plan" />
          <Stat label="Committed" value={money(ye.committed)} note="Trips you have entered" />
          {boss(g) ? (
            <Stat label="A day off costs" value={money(dayRate(g))} note="You are the boss" />
          ) : (
            <Stat label="PTO available" value={num(g.pto, 1)} note={`${num(ye.ptoEnd, 1)} left at year end`} bad={ye.ptoLow < 0} />
          )}
          {isOpen(g, 'books') && (
            <>
              <Stat label={`Rally spending, ${y}`} value={money(st.year)} note="Net of refunds and sales" />
              <Stat
                label="Cost per stage mile"
                value={st.miles ? money(st.perMile) : 'No miles yet'}
                note={st.miles ? `${money(st.eventPerMile)} counting event costs only` : undefined}
              />
              <Stat label="Repairs and spares" value={money(st.repairs)} note="Career total" />
              <Stat label="Entered, finished" value={`${st.entered}, ${st.finished}`} />
            </>
          )}
        </div>
      </Panel>
      <div className="cols c11">
        {isOpen(g, 'books') && (
          <Panel title="What it all adds up to" fold="f-sums" hint={st.hours ? `${money(st.perHour)} an hour` : undefined}>
            <table className="cost">
              <tbody>
                <tr>
                  <td>Cost per hour on stage</td>
                  <td className="r">{st.hours ? money(st.perHour) : 'No hours yet'}</td>
                </tr>
                <tr>
                  <td>
                    Cost per championship point<small>{num(st.points, 0)} class points so far</small>
                  </td>
                  <td className="r">{st.points ? money(st.perPoint) : 'No points yet'}</td>
                </tr>
                <tr>
                  <td>Days off used for rallies</td>
                  <td className="r">{num(st.pto, 1)}</td>
                </tr>
                <tr>
                  <td>
                    Hours in the garage<small>Nobody pays you for these</small>
                  </td>
                  <td className="r">{num(st.prep, 0)}</td>
                </tr>
                <tr>
                  <td>
                    Tires and spares on the shelf<small>What you could sell them for</small>
                  </td>
                  <td className="r">{money(st.stock)}</td>
                </tr>
                <tr>
                  <td>
                    Repairs you are putting off<small>New parts for anything below 55</small>
                  </td>
                  <td className={`r ${st.due > 1500 ? 'neg' : ''}`}>{money(st.due)}</td>
                </tr>
                {g.cars.length > 0 && (
                  <tr>
                    <td>
                      Put into the cars you own<small>They would sell for {money(st.worth)}</small>
                    </td>
                    <td className="r">{money(st.into)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </Panel>
        )}
        {isOpen(g, 'bank') && <Bank />}
      </div>
      {isOpen(g, 'books') && <Honest />}
      <Panel
        title={trying ? 'Savings forecast, trying things out' : 'Savings forecast'}
        side={
          <Seg
            label="Forecast length"
            value={span}
            options={[
              { id: 'year', label: `To end of ${y}` },
              { id: 'next', label: `To end of ${y + 1}` },
            ]}
            onChange={setSpan}
          />
        }
      >
        <Chart f={f} />
        {f.low.cash < 0 ? (
          <p className="note bad">
            This plan runs {money(-f.low.cash)} into credit around {fmtShort(f.low.day)}. Drop a trip, pick cheaper lodging or wait.
          </p>
        ) : (
          <p>
            Lowest point: {money(f.low.cash)} around {fmtShort(f.low.day)}.{' '}
            {f.ptoLow < 0 && <b className="neg">You run out of PTO. {num(-f.ptoLow, 1)} days would be unpaid.</b>} This leaves out crashes,
            household surprises and anything you have not planned.
          </p>
        )}
      </Panel>
      <div className="cols c11">
        <Panel
          title="Season plan"
          fold="f-plan"
          hint={`${plans.length} trip${plans.length === 1 ? '' : 's'}`}
          side={
            <button type="button" className="small" onClick={() => go('map')}>
              Add a rally
            </button>
          }
        >
          {plans.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <span className="hm">Go</span>
                    </th>
                    <th>Date</th>
                    <th>Trip</th>
                    <th className="r">PTO</th>
                    <th className="r hm">Still to spend</th>
                    <th className="r">Cash after</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((e) => {
                    const off = skip.includes(e.id),
                      test = e.id.startsWith('try:'),
                      x = estimate(g, e),
                      name = eventOf(g, e).name,
                      after = [...f.points].reverse().find((p) => p.day <= Math.min(until, e.back + 10))?.cash ?? g.cash;
                    return (
                      <tr key={e.id} className={test ? 'you' : ''}>
                        <td>
                          <input
                            type="checkbox"
                            checked={!off}
                            aria-label={`Count ${name}`}
                            onChange={() =>
                              test ? setExtra(extra.filter((q) => `try:${q.event}:${q.season}` !== e.id)) : setSkip(toggle(skip, e.id))
                            }
                          />
                        </td>
                        <td className="nowrap">{fmtShort(e.start)}</td>
                        <td>
                          {test ? (
                            name
                          ) : (
                            <button
                              type="button"
                              className="quiet"
                              style={{ textAlign: 'left' }}
                              onClick={() => go('calendar', { plan: e.id })}
                            >
                              {name}
                            </button>
                          )}
                          <small> {test ? 'Trying it out' : e.status === 'entered' ? 'Entered' : 'Planned'}</small>
                        </td>
                        <td className="r">{off ? '' : num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td>
                        <td className="r hm">{off ? '' : money(x.cash)}</td>
                        <td className={`r ${!off && after < 0 ? 'neg' : ''}`}>{off ? 'Skipped' : money(after)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td />
                    <td colSpan={2}>
                      {kept.length} trip{kept.length === 1 ? '' : 's'}
                    </td>
                    <td className="r">
                      {num(
                        kept.reduce((s, e) => s + estimate(g, e).ptoDays, 0),
                        1,
                      )}
                    </td>
                    <td className="r hm">{money(kept.reduce((s, e) => s + estimate(g, e).cash, 0))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <Empty>Add rallies to see whether the season is affordable. Trying them here costs nothing.</Empty>
          )}
          <label className="f">
            Try out a rally
            <select
              value=""
              onChange={(v) => {
                if (!v.target.value) return;
                const [event, yr] = v.target.value.split(':');
                setExtra([...extra, { event, season: Number(yr) }]);
              }}
            >
              <option value="">Choose one to see what it does</option>
              {(span === 'next' ? [y, y + 1] : [y]).flatMap((yr) =>
                openTo(g, 'all', yr)
                  .filter(({ ev }) => !extra.some((q) => q.event === ev.id && q.season === yr))
                  .map(({ ev, e }) => (
                    <option key={`${ev.id}:${yr}`} value={`${ev.id}:${yr}`}>
                      {ev.name}, {fmtShort(e.start)}
                      {yr === y ? '' : `, ${yr}`}
                    </option>
                  )),
              )}
            </select>
          </label>
          {trying && (
            <div className="note board tight">
              <b>
                {f.end === real.end
                  ? 'No change to your savings'
                  : `${money(Math.abs(f.end - real.end))} ${f.end > real.end ? 'more' : 'less'} on ${fmtShort(until)}`}
                {f.ptoEnd !== real.ptoEnd &&
                  `, ${num(Math.abs(f.ptoEnd - real.ptoEnd), 1)} ${f.ptoEnd > real.ptoEnd ? 'more' : 'fewer'} days off`}
              </b>
              <small>
                Compared with your real plan. The graph shows this version.
                {plans.some((e) => skip.includes(e.id) && e.status === 'entered') &&
                  ' Rallies you have entered stay entered. Withdraw from those on the calendar.'}
              </small>
              <div className="row">
                <button
                  type="button"
                  className="go"
                  disabled={!extra.length && !plans.some((e) => skip.includes(e.id) && e.status === 'planned')}
                  onClick={() => {
                    if (
                      act((s) => {
                        commit(s, skip, extra);
                        return true;
                      })
                    ) {
                      setSkip([]);
                      setExtra([]);
                      toast('Plan updated');
                    }
                  }}
                >
                  Make this the plan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSkip([]);
                    setExtra([]);
                  }}
                >
                  Back to the real plan
                </button>
              </div>
            </div>
          )}
        </Panel>
        {isOpen(g, 'books') && (
          <Panel title={`Where rally money went in ${y}`} fold="f-spend">
            {spend.length ? (
              <table>
                <tbody>
                  {spend.map(([k, v]) => (
                    <tr key={k} title={`${k}: ${money(v)}`}>
                      <td className="nowrap">{k}</td>
                      <td style={{ width: '55%' }}>
                        <span
                          style={{
                            display: 'block',
                            height: 12,
                            width: `${Math.max(1, (v / top) * 100)}%`,
                            background: 'var(--plain)',
                            borderRadius: '0 3px 3px 0',
                          }}
                        />
                      </td>
                      <td className="r">{money(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>Nothing spent yet this year.</Empty>
            )}
          </Panel>
        )}
      </div>
      {g.day - g.startDay > 30 && (
        <Panel title="Savings so far" fold="f-past" hint={money(g.cash)}>
          <SavingsSoFar g={g} />
        </Panel>
      )}
      {isOpen(g, 'books') && <ByMonth />}
      <Panel
        title="Ledger"
        fold="f-ledger"
        hint={count(g.ledger.length, 'entry', 'entries')}
        side={
          <select
            aria-label="Category"
            style={{ width: 'auto' }}
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All categories</option>
            {cats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        }
      >
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="hm">Category</th>
                <th>Details</th>
                <th className="r">Amount</th>
                <th className="r hm">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, page * 25).map((t) => (
                <tr key={t.id}>
                  <td className="nowrap">
                    {fmtShort(t.day)}
                    <span className="hm">, {yearOf(t.day)}</span>
                  </td>
                  <td className="hm">{t.cat}</td>
                  <td>{t.memo}</td>
                  <td className={`r ${t.amt > 0 ? 'pos' : ''}`}>{signed(t.amt)}</td>
                  <td className="r hm">{money(t.bal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row sb">
          <small>
            {rows.length} transactions totalling {signed(rows.reduce((s, t) => s + t.amt, 0))}. The full ledger adds up to {money(sum)},{' '}
            {sum === g.cash ? 'matching your savings' : 'which does not match your savings'}.
          </small>
          {rows.length > page * 25 && (
            <button type="button" className="small" onClick={() => setPage(page + 1)}>
              Show more
            </button>
          )}
        </div>
      </Panel>
      <StillToCome parts={['books', 'bank']} />
    </>
  );
}
/** The year with the quiet costs included. */
function Honest() {
  const g = useGame(),
    now = yearOf(g.day),
    y = season(g, now).n ? now : now - 1,
    s = season(g, y);
  if (!s.n) return null;
  const row = (k: string, v: number, note?: string) => (
    <tr>
      <td>
        {k}
        {note && <small>{note}</small>}
      </td>
      <td className="r">{money(v)}</td>
    </tr>
  );
  return (
    <Panel title={`What ${y} really cost`} fold="f-real" hint={money(s.total + s.truck)}>
      <table className="cost">
        <tbody>
          {row('Paid for rallies', s.paid, `${count(s.n, 'rally', 'rallies')}, from the ledger`)}
          {row('Tires used up', s.tires, 'Bought earlier, gone now')}
          {row('Wear on the car', s.wear, 'At new part prices')}
          {s.truck > 0 && row('Value the truck loses in a year', s.truck)}
          {row('Your garage hours', s.mine, `${num(s.hours)} hours at what work pays you`)}
          {row('Friends who worked for food', s.crew, `At $${HOUR} an hour, which they would laugh at`)}
          {row('Paid days off used', s.pto)}
        </tbody>
        <tfoot>
          <tr>
            <td>All in{s.miles > 0 && `, ${money((s.total + s.truck) / s.miles)} per stage mile`}</td>
            <td className="r">{money(s.total + s.truck)}</td>
          </tr>
        </tfoot>
      </table>
      <small>Estimates. None of this leaves your savings by itself, but it all comes due one way or another.</small>
    </Panel>
  );
}
function Bank() {
  const g = useGame(),
    rate = loanRate(g),
    l = g.loan;
  return (
    <Panel title="The bank" fold="f-bank" hint={l ? `${money(l.left)} owed` : 'No loan'}>
      {l ? (
        <>
          <p>
            You owe {money(l.left)} at {(l.rate * 100).toFixed(1)}%, paid off at {money(l.monthly)} a month.
          </p>
          <div className="row">
            <button type="button" disabled={g.cash < l.left} onClick={() => act((s) => clearLoan(s))}>
              Pay it all off, {money(l.left)}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            A personal loan at {(rate * 100).toFixed(1)}% over {LOAN_MONTHS} months. Your credit line costs{' '}
            {(K.creditMonthly * 1200).toFixed(0)}%. Neither of them cares how the rally went.
          </p>
          <table className="cost">
            <tbody>
              {LOANS.map((a) => {
                const no = loanBlock(g, a);
                return (
                  <tr key={a}>
                    <td>
                      {money(a)}
                      <small>
                        {money(loanPayment(a, rate))} a month{no ? `. ${no}` : ''}
                      </small>
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="small"
                        disabled={!!no}
                        onClick={() => act((s) => takeLoan(s, a))}
                        aria-label={`Borrow ${money(a)}`}
                      >
                        Borrow
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}
/** Step line of projected savings. One series, so no legend. */
function Chart({ f }: { f: Forecast }) {
  const phone = usePhone(),
    [hover, setHover] = useState<number | null>(null),
    W = phone ? 400 : 1000,
    H = phone ? 220 : 250,
    L = 62,
    R = phone ? 14 : 70,
    T = 14,
    B = 26;
  const a = f.points[0].day,
    z = Math.max(a + 1, f.points[f.points.length - 1].day),
    vals = f.points.map((p) => p.cash),
    rawMin = Math.min(0, ...vals),
    rawMax = Math.max(1000, ...vals);
  const step = [500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000, 250000].find((s) => (rawMax - rawMin) / s <= 5) ?? 500000,
    min = Math.floor(rawMin / step) * step,
    max = Math.ceil(rawMax / step) * step;
  const x = (d: number) => L + ((d - a) / (z - a)) * (W - L - R),
    y = (v: number) => T + ((max - v) / (max - min)) * (H - T - B);
  let d = `M${x(a)} ${y(vals[0])}`;
  f.points.slice(1).forEach((p) => {
    d += `H${x(p.day)}V${y(p.cash)}`;
  });
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step),
    months: number[] = [];
  for (let q = a + 1; q <= z; q++) if (ymd(q).d === 1) months.push(q);
  const every = Math.max(1, Math.ceil(months.length / (phone ? 6 : 12))),
    at = hover === null ? null : ([...f.points].reverse().find((p) => p.day <= hover) ?? f.points[0]),
    near = hover === null ? [] : f.flows.filter((q) => q.kind !== 'income' && Math.abs(q.day - hover) <= 4),
    end = f.points[f.points.length - 1];
  return (
    <div style={{ position: 'relative' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', display: 'block', touchAction: 'pan-y' }}
        role="img"
        aria-label={`Projected savings from ${money(vals[0])} today to ${money(end.cash)}. The season plan table lists each trip.`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.round(Math.min(z, Math.max(a, a + ((px - L) / (W - L - R)) * (z - a)))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--ink)' : 'var(--grid)'} strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} fontSize="13" textAnchor="end" fill="var(--soft)">
              {money(t)}
            </text>
          </g>
        ))}
        {months
          .filter((_, i) => i % every === 0)
          .map((q) => (
            <text key={q} x={x(q)} y={H - 6} fontSize="13" fill="var(--soft)">
              {MONTHS[ymd(q).m].slice(0, 3)}
            </text>
          ))}
        <path d={d} fill="none" stroke="var(--blue)" strokeWidth="2.5" strokeLinejoin="round" />
        {f.flows
          .filter((q) => q.kind === 'event')
          .map((q, i) => {
            const p = [...f.points].reverse().find((v) => v.day <= q.day)!;
            return <circle key={i} cx={x(q.day)} cy={y(p.cash)} r={4.5} fill="var(--blue)" stroke="var(--sheet)" strokeWidth={2} />;
          })}
        <text
          x={phone ? W - R : W - R + 8}
          y={phone ? y(end.cash) + (y(end.cash) < T + 24 ? 20 : -9) : y(end.cash) + 5}
          textAnchor={phone ? 'end' : 'start'}
          fontSize="15"
          fontWeight="600"
          fill="var(--ink)"
        >
          {money(end.cash)}
        </text>
        {hover !== null && at && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--soft)" />
            <circle cx={x(hover)} cy={y(at.cash)} r={5} fill="var(--blue)" stroke="var(--sheet)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hover !== null && at && (
        <div
          className="note"
          style={{
            position: 'absolute',
            top: 6,
            ...(x(hover) > W / 2 ? { right: `${100 - (x(hover) / W) * 100 + 2}%` } : { left: `${(x(hover) / W) * 100 + 2}%` }),
            pointerEvents: 'none',
            background: 'var(--paper)',
          }}
        >
          <b>{money(at.cash)}</b> <small>{fmtFull(hover)}</small>
          {near.map((q, i) => (
            <div key={i}>
              <small>
                {q.label}, {money(q.amt)}
              </small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
/** Where each month went, in four columns. */
function ByMonth() {
  const g = useGame(),
    rows = flow(g),
    most = Math.max(1, ...rows.map((r) => -r.rally));
  return (
    <Panel title="Month by month" fold="f-months" hint={signed(rows[0]?.net ?? 0)}>
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th className="r hm">Paycheck</th>
            <th className="r hm">Home</th>
            <th className="hm" style={{ width: '24%' }} aria-hidden="true" />
            <th className="r">Rallying</th>
            <th className="r hm">Other</th>
            <th className="r">Left over</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.y}-${r.m}`}>
              <td>
                {MONTHS[r.m]} {r.y}
              </td>
              <td className="r hm">{signed(r.pay)}</td>
              <td className="r hm">{signed(r.home)}</td>
              <td className="hm" aria-hidden="true">
                {r.rally < 0 && (
                  <div
                    style={{ height: 8, width: `${Math.max(1, (-r.rally / most) * 100)}%`, background: 'var(--ink)', marginLeft: 'auto' }}
                  />
                )}
              </td>
              <td className="r">{signed(r.rally)}</td>
              <td className="r hm">{signed(r.other)}</td>
              <td className={`r ${r.net < 0 ? 'neg' : 'pos'}`}>{signed(r.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>Rallying is net of refunds, sales and sponsors. This month is not over yet.</small>
    </Panel>
  );
}
