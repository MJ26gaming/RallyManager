import { useMemo, useRef, useState } from 'react';
import outline from '../../data/geo/outline.json';
import { EVENTS, SERIES_NAME } from '../../data/events';
import { cityOf } from '../../data/geo';
import { project, MAP_VIEW } from '../../data/projection';
import { fmtDay, fmtSpan, yearOf, ymd } from '../../sim/dates';
import { eventIn, eventsIn, offWhy, unsettled } from '../../sim/editions';
import { calledOff, addPlan, deadlines, draft, estimate, live } from '../../sim/plan';
import { CHAMP_BY_ID, champOf, pointsFor } from '../../data/championships';
import { lineFor } from '../../sim/waitlist';
import { afterTrip, type After, type Reach } from '../../sim/forecast';
import { clashes, dropPlans, GROUP, type GroupId, GROUPS, inGroup, levelFor, openTo, planAll, plansIn, slateCost } from '../../sim/slate';
import { openers } from '../../sim/opener';
import { learned, teaching } from '../../sim/intro';
import { act, go, set, toast, useGame, useUi } from '../store';
import { jump, days, Modal, money, num, Panel, Seg, toggle } from '../bits';
import { CostTable, EventFacts, entryOf, surfaceText, TripEditor } from '../Trip';

type Sort = 'date' | 'miles' | 'total' | 'pto' | 'permile';
type View = { x: number; y: number; w: number };
const ratio = MAP_VIEW.h / MAP_VIEW.w;

export function MapScreen() {
  const g = useGame(),
    ui = useUi(),
    yr = yearOf(g.day);
  const [season, setSeason] = useState(() => ui.season ?? (ymd(g.day).m >= 10 ? yr + 1 : yr)),
    [group, setGroup] = useState<GroupId>('all'),
    [many, setMany] = useState(false),
    [near, setNear] = useState<'any' | Reach>('any'),
    [sort, setSort] = useState<Sort>('date');
  const [level, setLevel] = useState<'regional' | 'national'>('regional'),
    [cmp, setCmp] = useState<string[]>([]),
    [comparing, setComparing] = useState(false);
  const all = useMemo(
      () =>
        eventsIn(g, season)
          .filter((e) => inGroup(e, group))
          .map((ev) => {
            const mine = entryOf(g, ev.id, season),
              e = mine ?? draft(g, ev.id, season, levelFor(group)),
              x = estimate(g, e),
              closed = !mine && (g.day > deadlines(ev, e.start).close || calledOff(g, ev.id, season));
            const rep = g.reports.find((r) => r.event === ev.id && r.season === season);
            return { ev, e, x, mine, closed, rep, permile: x.total / (e.level === 'national' ? ev.national!.miles : ev.regional.miles) };
          })
          .sort((a, b) =>
            sort === 'date'
              ? a.e.start - b.e.start
              : sort === 'miles'
                ? a.x.roundTrip - b.x.roundTrip
                : sort === 'total'
                  ? a.x.total - b.x.total
                  : sort === 'pto'
                    ? a.x.ptoDays - b.x.ptoDays || a.x.total - b.x.total
                    : a.permile - b.permile,
          ),
      [g, season, group, sort],
    ),
    ready = useMemo(() => openTo(g, group, season).length, [g, group, season]),
    planned = plansIn(g, group, season).length;
  // Rallies that have been run stay out of the way until asked for.
  const over = (r: { e: { end: number }; mine?: { status: string } }) => r.e.end < g.day && r.mine?.status !== 'active';
  const open = (r: (typeof all)[number]) =>
    !r.rep && !(r.closed && !r.mine) && r.e.depart >= g.day && !calledOff(g, r.ev.id, season) && r.mine?.status !== 'active';
  const means = useMemo(() => new Map<string, After>(all.filter(open).map((r) => [r.ev.id, afterTrip(g, r.e)])), [all, g]),
    fits = (id: string) => {
      const a = means.get(id);
      return near === 'any' || (!!a && (a.reach === 'ok' || (near === 'credit' && a.reach === 'credit')));
    };
  const gone = all.filter(over).length,
    timely = ui.past ? all : all.filter((r) => !over(r)),
    rows = timely.filter((r) => fits(r.ev.id)),
    // Until they have finished one, say which of these would make a good first.
    starters = useMemo(() => (teaching(g) && !learned(g) ? openers(g) : []), [g]),
    good = (id: string) => starters.findIndex((o) => o.id === id && o.season === season),
    picks = cmp.filter((id) => rows.some((r) => r.ev.id === id)),
    asked = all.find((r) => r.ev.id === ui.event);
  const selId =
    (asked && over(asked) && !ui.past ? null : ui.event) ??
    rows.find((r) => r.mine && live(r.mine))?.ev.id ??
    rows.find((r) => good(r.ev.id) === 0)?.ev.id ??
    rows.filter((r) => !r.closed).sort((a, b) => a.x.roundTrip - b.x.roundTrip)[0]?.ev.id ??
    rows[0]?.ev.id ??
    EVENTS[0].id;
  const ev = eventIn(g, selId, season),
    mine = entryOf(g, selId, season),
    lv = mine ? mine.level : ev.national ? level : 'regional',
    e = mine ?? draft(g, selId, season, lv);
  const closed = !mine && g.day > deadlines(ev, e.start).close,
    rep = g.reports.find((r) => r.event === selId && r.season === season),
    once = estimate(g, e)
      .lines.filter((l) => l.once)
      .reduce((s, l) => s + l.amt, 0);
  const Th = ({ k, children }: { k: Sort; children: string }) => (
    <button type="button" className="quiet" aria-pressed={sort === k} onClick={() => setSort(k)}>
      {children}
    </button>
  );
  return (
    <>
      <div className="head">
        <div>
          <h1>Event map</h1>
          <p>Every estimate starts at your door in {cityOf(g.home).name}, with your car, your rig and your calendar.</p>
        </div>
        <div className="row">
          {gone > 0 && (
            <button type="button" aria-pressed={ui.past} onClick={() => set({ past: !ui.past })}>
              {ui.past ? 'Hide finished' : `Show ${gone} finished`}
            </button>
          )}
          <Seg
            label="Season"
            value={String(season)}
            options={[...new Set([yr, yr + 1, season])].sort().map((v) => ({ id: String(v), label: String(v) }))}
            onChange={(v) => setSeason(Number(v))}
          />
          <label className="f">
            Series or region
            <select
              value={group}
              onChange={(x) => {
                const id = x.target.value as GroupId;
                setGroup(id);
                setLevel(levelFor(id));
              }}
            >
              {GROUPS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            Can you pay for it?
            <select
              value={near}
              title="Counts pay, living costs, days off and everything already in your plan"
              onChange={(x) => setNear(x.target.value as 'any' | Reach)}
            >
              <option value="any">Show all</option>
              <option value="ok">Without borrowing</option>
              <option value="credit">With some credit</option>
            </select>
          </label>
          {group !== 'all' && (
            <button type="button" disabled={!ready && !planned} onClick={() => setMany(true)}>
              {ready ? `Plan all ${ready}` : 'Planned'}
            </button>
          )}
        </div>
      </div>
      <div className="cols c32 mapcols">
        <div className="stack first">
          <MapView rows={rows} sel={selId} onPick={(id) => set({ event: id })} />
          <Panel
            title="Compare events"
            fold="m-list"
            hint={`${rows.length} rallies`}
            side={
              <button type="button" disabled={picks.length < 2} onClick={() => setComparing(true)}>
                {picks.length < 2 ? 'Tick two to compare' : `Compare ${picks.length} side by side`}
              </button>
            }
          >
            {!rows.length &&
              (near !== 'any' && timely.length ? (
                <p className="note">
                  None of these {timely.length} rallies fit your savings and days off{near === 'ok' ? ' without borrowing' : ''}, on top of
                  what you have planned.
                </p>
              ) : (
                <p className="note">
                  Every {season} rally here has been run. Look at {season + 1}, or show the finished ones.
                </p>
              ))}
            <div className="scroll events" hidden={!rows.length} style={{ maxHeight: 900 }} tabIndex={0} aria-label="Event list">
              <table>
                <thead>
                  <tr>
                    <th>
                      <span className="soft">Pick</span>
                    </th>
                    <th>Event</th>
                    <th>
                      <Th k="date">Date</Th>
                    </th>
                    <th className="hm wide">Region</th>
                    <th className="hm wide">Surface</th>
                    <th className="r hm">
                      <Th k="miles">Tow miles</Th>
                    </th>
                    <th className="r hm">
                      <Th k="pto">PTO</Th>
                    </th>
                    <th className="r">
                      <Th k="total">Total</Th>
                    </th>
                    <th className="r hm">
                      <Th k="permile">Per stage mile</Th>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ ev: v, e: d, x, mine: m, closed: cl, rep: rr, permile }) => (
                    <tr key={v.id} className={v.id === selId ? 'you' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Compare ${v.name}`}
                          checked={picks.includes(v.id)}
                          disabled={!picks.includes(v.id) && picks.length >= 4}
                          onChange={() => setCmp(toggle(picks, v.id))}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="quiet"
                          style={{ textAlign: 'left' }}
                          onClick={() => {
                            set({ event: v.id });
                            jump('event');
                          }}
                        >
                          {v.name}
                        </button>
                        {(m || rr || cl || calledOff(g, v.id, season) || unsettled(g, v, season)) && (
                          <small>
                            {' '}
                            {calledOff(g, v.id, season)
                              ? v.dark
                                ? 'Not running'
                                : 'Called off'
                              : rr
                                ? 'Done'
                                : m
                                  ? m.status === 'planned'
                                    ? 'Planned'
                                    : 'Entered'
                                  : cl
                                    ? 'Closed'
                                    : 'Permits pending'}
                          </small>
                        )}
                        {good(v.id) >= 0 && (
                          <small className="pos">
                            {' '}
                            <b>{good(v.id) === 0 ? 'Good first rally' : 'Would do as a first'}</b>
                          </small>
                        )}
                        <small className="thin">
                          <br />
                          {v.region}, {surfaceText(v)}
                        </small>
                        <small className="ph">
                          <br />
                          {v.region}, {surfaceText(v)}
                          <br />
                          {num(x.roundTrip)} mi tow, {num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)} PTO
                        </small>
                      </td>
                      <td className="nowrap">{fmtSpan(d.start, d.end)}</td>
                      <td className="hm wide">{v.region}</td>
                      <td className="hm wide">{surfaceText(v)}</td>
                      <td className="r hm">{num(x.roundTrip)}</td>
                      <td className="r hm">{num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td>
                      <td className="r">
                        {money(x.total)}
                        {means.get(v.id) && means.get(v.id)!.reach !== 'ok' && (
                          <small className={means.get(v.id)!.reach === 'no' ? 'neg' : 'amb'} title={means.get(v.id)!.why}>
                            <br />
                            {means.get(v.id)!.reach === 'no' ? 'Out of reach' : 'Needs credit'}
                          </small>
                        )}
                      </td>
                      <td className="r hm">{money(permile)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        {(rows.length > 0 || group !== 'all') && (
          <div className="stack" id="event">
            <Panel title={ev.name} side={<small>{ev.region}</small>}>
              <p className="soft">
                {ev.town}, {ev.state}. {SERIES_NAME[ev.series]}.
              </p>
              {!mine && ev.national && (
                <Seg
                  label="Entry level"
                  value={lv}
                  options={[
                    { id: 'regional', label: 'Regional' },
                    { id: 'national', label: 'National' },
                  ]}
                  onChange={setLevel}
                />
              )}
              <div className="stats">
                <div className="stat">
                  <span>Expected total</span>
                  <strong>{money(estimate(g, e).total)}</strong>
                </div>
                <div className="stat">
                  <span>PTO</span>
                  <strong>{days(estimate(g, e).ptoDays)}</strong>
                </div>
                <div className="stat">
                  <span>Towing</span>
                  <strong>{num(estimate(g, e).check.hours)} h each way</strong>
                </div>
              </div>
              {!mine && good(selId) >= 0 && (
                <p className="note">
                  <b>{good(selId) === 0 ? 'A good first rally.' : 'This would do as a first rally.'}</b> Close enough, on gravel, and you
                  can pay for it without borrowing.{good(selId) === 0 ? ' Nothing that suits you as well comes sooner.' : ''}
                </p>
              )}
              {once > 0 && !rep && (
                <p className="soft">
                  The total includes {money(once)} you pay {g.gear ? 'once a year for the license' : 'once, for a license and safety gear'}.
                </p>
              )}
              {means.get(selId) && means.get(selId)!.reach !== 'ok' && (
                <p className={`note ${means.get(selId)!.reach === 'no' ? 'bad' : 'board'}`}>
                  <b>{means.get(selId)!.reach === 'no' ? 'Out of reach.' : 'Needs credit.'}</b> {means.get(selId)!.why}, with everything you
                  have planned.
                </p>
              )}
              {rep && !mine ? (
                <div className="row">
                  <button type="button" onClick={() => set({ report: rep.id })}>
                    See your result
                  </button>
                </div>
              ) : mine ? (
                <TripEditor g={g} e={mine} />
              ) : closed || calledOff(g, selId, season) ? (
                <p className="note">
                  {calledOff(g, selId, season)
                    ? offWhy(g, selId, season)
                    : e.start < g.day
                      ? `The ${season} event has been run.`
                      : `Entries for ${season} have closed.`}
                </p>
              ) : (
                <div className="row">
                  <button
                    type="button"
                    className="go"
                    onClick={() => {
                      const n = act((s) => addPlan(s, selId, season, lv).id);
                      if (n) set({ plan: n });
                    }}
                  >
                    Add to plan
                  </button>
                  <small>Free until you enter. You can change dates, lodging and transport next.</small>
                </div>
              )}
            </Panel>
            <Panel title="Cost from your door" fold="m-cost" hint={money(estimate(g, e).total)}>
              <CostTable g={g} e={e} />
            </Panel>
            <Panel title="The event" fold="m-event" hint={surfaceText(ev)}>
              <EventFacts g={g} ev={ev} level={e.level} start={e.start} end={e.end} />
            </Panel>
          </div>
        )}
      </div>
      {many && <PlanMany group={group} season={season} onClose={() => setMany(false)} />}
      {comparing && <Compare ids={picks} season={season} onClose={() => setComparing(false)} />}
    </>
  );
}
function Compare({ ids, season, onClose }: { ids: string[]; season: number; onClose: () => void }) {
  const g = useGame(),
    cols = ids.map((id) => {
      const ev = eventIn(g, id, season),
        e = entryOf(g, id, season) ?? draft(g, id, season);
      const x = estimate(g, e);
      return { ev, e, x, after: afterTrip(g, e), miles: e.level === 'national' ? ev.national!.miles : ev.regional.miles };
    });
  const rows: [string, (c: (typeof cols)[number]) => number, (n: number) => string, boolean][] = [
    ['Stage miles', (c) => c.miles, (n) => num(n), true],
    ['Tow, round trip miles', (c) => c.x.roundTrip, (n) => num(n), false],
    ['Hours each way', (c) => c.x.check.hours, (n) => num(n), false],
    ['PTO days', (c) => c.x.ptoDays, (n) => num(n, n % 1 ? 1 : 0), false],
    ['Nights away', (c) => c.x.nights, (n) => num(n), false],
    ['Fatigue from getting there', (c) => c.x.check.fatigueOut, (n) => num(n), false],
    ['Points for a class win', (c) => pointsFor(c.ev, c.e.level, 1), (n) => num(n), true],
    ...(['entry', 'rental', 'fuel', 'rig', 'lodging', 'food', 'rallyfuel', 'tires', 'maintenance', 'crew', 'other', 'setup'] as const).map(
      (k) =>
        [
          {
            entry: 'Entry',
            rental: 'Car rental',
            fuel: 'Towing fuel',
            rig: 'Tow rig',
            lodging: 'Lodging',
            food: 'Food',
            rallyfuel: 'Rally fuel',
            tires: 'Tires',
            maintenance: 'Maintenance',
            crew: 'Crew',
            other: 'Sundries',
            setup: 'License and gear',
          }[k],
          (c: (typeof cols)[number]) => c.x.lines.filter((l) => l.key === k).reduce((s, l) => s + l.amt, 0),
          money,
          false,
        ] as [string, (c: (typeof cols)[number]) => number, (n: number) => string, boolean],
    ),
    ['Total', (c) => c.x.total, money, false],
    ['Per stage mile', (c) => c.x.total / c.miles, money, false],
    ['Savings when home', (c) => c.after.cash, money, true],
    ['Lowest your savings get', (c) => c.after.low.cash, money, true],
    ['PTO left when home', (c) => c.after.pto, (n) => num(n, 1), true],
  ];
  return (
    <Modal wide title="Compare events" onClose={onClose}>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th />
              {cols.map((c) => (
                <th key={c.ev.id} className="r">
                  {c.ev.name}
                  <br />
                  {fmtSpan(c.e.start, c.e.end)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Region</td>
              {cols.map((c) => (
                <td key={c.ev.id} className="r">
                  {c.ev.region}
                </td>
              ))}
            </tr>
            <tr>
              <td>Counts toward</td>
              {cols.map((c) => {
                const k = champOf(c.ev, c.e.level);
                return (
                  <td key={c.ev.id} className="r">
                    {k ? CHAMP_BY_ID[k].short : 'Nothing'}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td>Entry list</td>
              {cols.map((c) => {
                const l = lineFor(g, c.e),
                  o = deadlines(c.ev, c.e.start);
                return (
                  <td key={c.ev.id} className="r">
                    {c.e.status === 'entered'
                      ? c.e.wait
                        ? `You are number ${c.e.wait.place} in line`
                        : 'You are in'
                      : g.day >= o.close
                        ? 'Closed'
                        : l
                          ? `Full, ${l.place} in line`
                          : g.day < o.open
                            ? `Opens ${fmtDay(o.open)}`
                            : 'Space'}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td>Clashes with</td>
              {cols.map((c) => (
                <td key={c.ev.id} className="r">
                  {[
                    ...new Set(
                      clashes(
                        g,
                        c.e,
                        cols.filter((x) => x !== c).map((x) => x.e),
                      ),
                    ),
                  ]
                    .map((id) => eventIn(g, id, season).name)
                    .join(', ') || 'Nothing'}
                </td>
              ))}
            </tr>
            {rows.map(([label, f, fmt, high]) => {
              const v = cols.map(f),
                best = high ? Math.max(...v) : Math.min(...v),
                same = v.every((n) => n === v[0]);
              return (
                <tr key={label}>
                  <td>{label}</td>
                  {v.map((n, i) => (
                    <td key={i} className="r">
                      {n === best && !same ? <b className="pos">{fmt(n)}</b> : fmt(n)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <small>The best figure in each row is in bold green.</small>
      <div className="row">
        {cols.map((c) => (
          <button
            key={c.ev.id}
            type="button"
            onClick={() => {
              go('map', { event: c.ev.id, season });
              onClose();
            }}
          >
            Open {c.ev.name}
          </button>
        ))}
      </div>
    </Modal>
  );
}
/** Say you mean to run a whole series or region, before any of it costs anything. */
function PlanMany({ group, season, onClose }: { group: GroupId; season: number; onClose: () => void }) {
  const g = useGame(),
    list = openTo(g, group, season),
    [skip, setSkip] = useState<string[]>(() => list.filter((x) => x.ev.sprint && group !== 'ranch').map((x) => x.ev.id));
  const on = list.filter((x) => !skip.includes(x.ev.id)),
    { total, pto } = slateCost(g, on),
    drop = plansIn(g, group, season),
    name = (id: string) => eventIn(g, id, season).name;
  const bad = on
    .map((x) => ({
      x,
      hit: clashes(
        g,
        x.e,
        on.map((y) => y.e),
      ),
    }))
    .filter((x) => x.hit.length);
  return (
    <Modal wide title={`${GROUP[group].name}, ${season}`} onClose={onClose}>
      {list.length > 0 && (
        <>
          <p>A plan is free and commits you to nothing. You still enter each rally, and pay for it, when its entries open.</p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>
                    <span className="soft">Plan</span>
                  </th>
                  <th>Event</th>
                  <th>Date</th>
                  <th className="r hm">PTO</th>
                  <th className="r">Total</th>
                </tr>
              </thead>
              <tbody>
                {list.map(({ ev, e }) => {
                  const x = estimate(g, e),
                    hit = bad.find((b) => b.x.ev === ev)?.hit;
                  return (
                    <tr key={ev.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Plan ${ev.name}`}
                          checked={!skip.includes(ev.id)}
                          onChange={() => setSkip(toggle(skip, ev.id))}
                        />
                      </td>
                      <td>
                        <b>{ev.name}</b>
                        <br />
                        <small>{ev.region}</small>
                        {hit && (
                          <small className="neg">
                            <br />
                            Overlaps {hit.map(name).join(' and ')}
                          </small>
                        )}
                      </td>
                      <td className="nowrap">{fmtSpan(e.start, e.end)}</td>
                      <td className="r hm">{num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td>
                      <td className="r">{money(x.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="stats">
            <div className="stat">
              <span>All {on.length} together</span>
              <strong>{money(total)}</strong>
              <small>You have {money(g.cash)} now</small>
            </div>
            <div className="stat">
              <span>Days off needed</span>
              <strong>{num(pto, pto % 1 ? 1 : 0)}</strong>
              <small>You get {g.job.pto} a year</small>
            </div>
          </div>
          {bad.length > 0 && (
            <p className="note bad">Some of these trips share days. You can plan them all, but only start one of each pair.</p>
          )}
        </>
      )}
      <div className="row">
        {list.length > 0 && (
          <button
            type="button"
            className="go"
            disabled={!on.length}
            onClick={() => {
              const n = act((s) =>
                planAll(
                  s,
                  on.map((x) => x.ev.id),
                  group,
                  season,
                ),
              );
              if (n) {
                toast(
                  `${n} ${n === 1 ? 'rally' : 'rallies'} added to your plan${n > 1 ? '. You can ask people for the whole season on the Team page' : ''}`,
                );
                onClose();
              }
            }}
          >
            Plan {on.length} {on.length === 1 ? 'rally' : 'rallies'}
          </button>
        )}
        {drop.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const n = act((s) => dropPlans(s, group, season));
              if (n) {
                toast(`${n} ${n === 1 ? 'plan' : 'plans'} dropped`);
                onClose();
              }
            }}
          >
            Drop the {drop.length} already planned
          </button>
        )}
      </div>
      {drop.length > 0 && <small>Rallies you have already entered stay as they are.</small>}
    </Modal>
  );
}
interface PinRow {
  ev: (typeof EVENTS)[number];
  mine?: { status: string };
  closed: boolean;
  rep?: unknown;
  e: { start: number; end: number };
  x: { total: number };
}
function MapView({ rows, sel, onPick }: { rows: PinRow[]; sel: string; onPick: (id: string) => void }) {
  const g = useGame(),
    h = cityOf(g.home),
    [hx, hy] = project(h.lat, h.lon);
  const [v, setV] = useState<View>({ x: 0, y: 0, w: MAP_VIEW.w }),
    svg = useRef<SVGSVGElement>(null),
    drag = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(null);
  const k = v.w / MAP_VIEW.w;
  const fit = (n: View): View => {
    const w = Math.min(MAP_VIEW.w, Math.max(140, n.w));
    return { w, x: Math.min(MAP_VIEW.w - w, Math.max(0, n.x)), y: Math.min((MAP_VIEW.w - w) * ratio, Math.max(0, n.y)) };
  };
  const zoom = (f: number, cx = 0.5, cy = 0.5) =>
    setV((o) => {
      const w = Math.min(MAP_VIEW.w, Math.max(140, o.w * f));
      return fit({ w, x: o.x + (o.w - w) * cx, y: o.y + (o.w - w) * ratio * cy });
    });
  const order = [...rows].sort((a, b) => Number(a.ev.id === sel) - Number(b.ev.id === sel));
  const s = rows.find((r) => r.ev.id === sel),
    p = s && project(s.ev.lat, s.ev.lon);
  // Two rallies share a town. Nudge the second so both can be picked.
  const seen = new Map<string, number>();
  const at = new Map(
    EVENTS.map((ev) => {
      const q = project(ev.lat, ev.lon),
        key = `${ev.town}`,
        n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      return [ev.id, [q[0] + (n % 2) * 15 * k, q[1] + (n % 2) * 5 * k - Math.floor(n / 2) * 14 * k] as [number, number]];
    }),
  );
  return (
    <div className="map">
      <svg
        ref={svg}
        viewBox={`${v.x} ${v.y} ${v.w} ${v.w * ratio}`}
        role="group"
        aria-label="Map of rallies in the US and Canada"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, v, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.buttons) return;
          const s2 = v.w / svg.current!.clientWidth,
            dx = (e.clientX - d.x) * s2,
            dy = (e.clientY - d.y) * s2;
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
          if (d.moved) setV(fit({ w: d.v.w, x: d.v.x - dx, y: d.v.y - dy }));
        }}
        onPointerLeave={() => {
          drag.current = null;
        }}
      >
        {outline.map((o) => (
          <path key={`${o.c}${o.code}`} d={o.d} className={`land ${o.c === 'CA' ? 'ca' : ''}`} strokeWidth={0.8 * k} />
        ))}
        {outline
          .filter((o) => !['DE', 'RI', 'CT', 'NJ', 'MD', 'DC', 'PE', 'MA', 'NH', 'VT'].includes(o.code))
          .map((o) => (
            <text key={`t${o.c}${o.code}`} x={o.x} y={o.y} fontSize={10 * k} textAnchor="middle" fill="var(--mapname)">
              {o.code}
            </text>
          ))}
        {p && <line x1={hx} y1={hy} x2={p[0]} y2={p[1]} stroke="var(--ink)" strokeWidth={1.8 * k} strokeDasharray={`${5 * k} ${4 * k}`} />}
        {order.map(({ ev, mine, closed, rep, e, x }) => {
          const [cx, cy] = at.get(ev.id)!,
            on = ev.id === sel,
            r = (on ? 10 : 7.5) * k;
          const fill = rep
            ? '#256b41'
            : mine?.status === 'entered' || mine?.status === 'active'
              ? '#f2c200'
              : closed
                ? 'var(--shut)'
                : '#fff';
          return (
            <g
              key={ev.id}
              className="pin"
              role="button"
              tabIndex={0}
              aria-label={`${ev.name}, ${ev.town} ${ev.state}, ${fmtSpan(e.start, e.end)}, about ${money(x.total)}`}
              aria-pressed={on}
              onClick={() => {
                if (!drag.current?.moved) onPick(ev.id);
              }}
              onKeyDown={(k2) => {
                if (k2.key === 'Enter' || k2.key === ' ') {
                  k2.preventDefault();
                  onPick(ev.id);
                }
              }}
            >
              <title>{`${ev.name}, ${fmtSpan(e.start, e.end)}, about ${money(x.total)}`}</title>
              <circle cx={cx} cy={cy} r={13 * k} fill="transparent" />
              <circle cx={cx} cy={cy} r={r} fill={fill} stroke={on ? '#b02a18' : 'var(--ink)'} strokeWidth={(on ? 3.5 : 2) * k} />
              {mine?.status === 'planned' && <circle cx={cx} cy={cy} r={3.2 * k} fill="#17211c" />}
              {(on || k < 0.55) && (
                <text
                  x={cx}
                  y={cy + (on && cy >= hy ? 26 : -15) * k}
                  fontSize={14 * k}
                  strokeWidth={4 * k}
                  textAnchor={cx > v.x + v.w * 0.85 ? 'end' : cx < v.x + v.w * 0.15 ? 'start' : 'middle'}
                >
                  {ev.name}
                </text>
              )}
            </g>
          );
        })}
        <g pointerEvents="none">
          <rect x={hx - 6 * k} y={hy - 6 * k} width={12 * k} height={12 * k} fill="#b02a18" stroke="#fff" strokeWidth={2 * k} />
          <text
            x={hx}
            y={hy + (p && p[1] >= hy ? -11 : 20) * k}
            fontSize={13 * k}
            textAnchor="middle"
            fontWeight={600}
            fill="var(--ink)"
            style={{ paintOrder: 'stroke', stroke: 'var(--land)', strokeWidth: 4 * k }}
          >
            Home
          </text>
        </g>
      </svg>
      <div className="zoom">
        <button type="button" aria-label="Zoom in" onClick={() => zoom(0.65)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1.5)}>
          −
        </button>
        {v.w < MAP_VIEW.w && (
          <button type="button" aria-label="Show whole map" title="Whole map" onClick={() => setV({ x: 0, y: 0, w: MAP_VIEW.w })}>
            ⤢
          </button>
        )}
      </div>
      <div className="key">
        <span>
          <i style={{ background: '#fff' }} />
          Open
        </span>
        <span>
          <i style={{ background: 'radial-gradient(#17211c 30%, #fff 35%)' }} />
          Planned
        </span>
        <span>
          <i style={{ background: '#f2c200' }} />
          Entered
        </span>
        <span>
          <i style={{ background: '#256b41' }} />
          Done
        </span>
        <span>
          <i style={{ background: 'var(--shut)' }} />
          Closed
        </span>
      </div>
    </div>
  );
}
