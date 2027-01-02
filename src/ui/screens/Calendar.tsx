import { covers } from '../../sim/linked';
import { useState } from 'react';
import { country, laid } from '../../sim/core';
import { calledOff, datesIn } from '../../sim/editions';
import { dayFrom, fmtDay, fmtShort, fmtSpan, holidayOn, isWeekend, isWorkday, MONTHS, ymd } from '../../sim/dates';
import { deadlines, estimate, eventOf, live } from '../../sim/plan';
import { go, set, useGame, useUi } from '../store';
import type { GameState, Training } from '../../sim/types';
import { Pane, usePane } from '../Pane';
import { days, Empty, money, num, Panel, Seg, usePhone } from '../bits';
import { CostTable, TripEditor } from '../Trip';
import { WorkList } from '../WorkList';

export function CalendarScreen() {
  const g = useGame(),
    ui = useUi(),
    now = ymd(g.day);
  const sel = g.entries.find((e) => e.id === ui.plan && live(e)) ?? g.entries.find(live);
  const [m, setM] = useState(() => {
    const d = sel ? ymd(sel.start) : now;
    return ui.plan && sel ? d.y * 12 + d.m : now.y * 12 + now.m;
  });
  const [show, setShow] = useState<'all' | 'mine'>('mine'),
    small = usePhone(),
    pane = usePane('trip', { always: true, start: ui.arrive }),
    press = (x: Item) => {
      x.go!();
      if (x.opens) pane.show();
    },
    [pick, setPick] = useState<number | null>(null),
    move = (n: number) => {
      setM(n);
      setPick(null);
    };
  const y = Math.floor(m / 12),
    mo = m % 12,
    first = dayFrom(y, mo, 1),
    pad = ymd(first).w,
    count = dayFrom(mo === 11 ? y + 1 : y, (mo + 1) % 12, 1) - first,
    c = country(g);
  const plans = g.entries.filter(live);
  const cells = Array.from({ length: Math.ceil((pad + count) / 7) * 7 }, (_, i) => first - pad + i);
  return (
    <>
      <div className="head">
        <div>
          <h1>Calendar</h1>
          <p>Plan trips, time off and deadlines. Select a trip to edit it.</p>
        </div>
        <div className="row">
          <Seg
            label="Events shown"
            value={show}
            options={[
              { id: 'mine', label: 'My plans' },
              { id: 'all', label: 'All rallies' },
            ]}
            onChange={setShow}
          />
        </div>
      </div>
      <Panel
        side={
          <div className="row">
            <button type="button" aria-label="Previous month" disabled={m <= 2027 * 12} onClick={() => move(m - 1)}>
              ←
            </button>
            <button type="button" onClick={() => move(now.y * 12 + now.m)}>
              Today
            </button>
            <button type="button" aria-label="Next month" onClick={() => move(m + 1)}>
              →
            </button>
          </div>
        }
        title={`${MONTHS[mo]} ${y}`}
      >
        <div className="month">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => (
            <div key={w} className="wd">
              {w}
            </div>
          ))}
          {cells.map((d) => {
            const inM = ymd(d).m === mo,
              hol = holidayOn(d, c),
              items = itemsOn(g, d, show === 'all' && inM),
              cls = `day ${isWeekend(d) ? 'we' : ''} ${inM ? '' : 'off'} ${d < g.day ? 'past' : ''} ${d === g.day ? 'today' : ''}`;
            // A phone has no room for words in the squares, so the whole day is one button and the list below says what is on it.
            if (small)
              return (
                <button
                  key={d}
                  type="button"
                  className={`${cls} ${d === pick ? 'sel' : ''}`}
                  aria-pressed={d === pick}
                  aria-label={`${fmtDay(d)}${hol ? `, ${hol}` : ''}, ${items.length ? items.map((x) => x.text).join(', ') : 'nothing on'}`}
                  onClick={() => setPick(d === pick ? null : d)}
                >
                  <b>{ymd(d).d}</b>
                  <span className="marks">
                    {hol && <i className="hol" />}
                    {items.map((x, n) => (
                      <i key={n} className={x.cls} />
                    ))}
                  </span>
                </button>
              );
            return (
              <div key={d} className={cls}>
                <b>
                  {ymd(d).d}
                  {d === g.day && <span className="neg"> Today</span>}
                </b>
                {hol && <span className="soft">{hol}</span>}
                {items.map((x) =>
                  x.go ? (
                    <button key={x.key} type="button" className={`tag ${x.cls}`} title={x.title} onClick={() => press(x)}>
                      {x.short}
                    </button>
                  ) : (
                    <span key={x.key} className={x.cls === 'plain' ? 'soft' : `tag ${x.cls}`}>
                      {x.short}
                    </span>
                  ),
                )}
              </div>
            );
          })}
        </div>
        {small && (
          <Agenda
            a={pick ?? first}
            b={pick ?? first + count - 1}
            all={show === 'all'}
            day={pick}
            onAll={() => setPick(null)}
            onPress={press}
          />
        )}
        <div className="row">
          <span className="tag race" style={{ width: 'auto' }}>
            Competition
          </span>
          <span className="tag pto" style={{ width: 'auto' }}>
            Workday you need off
          </span>
          <span className="tag trip" style={{ width: 'auto' }}>
            Travel on your own time
          </span>
          <span className="tag train" style={{ width: 'auto' }}>
            Training
          </span>
          <small className="neg">● Entry deadline</small>
        </div>
      </Panel>
      <div className="cols c32">
        <div className="stack">
          {!sel && (
            <Panel title="No trips planned">
              <Empty>Pick a rally on the event map and add it to your plan.</Empty>
              <div>
                <button type="button" className="go" onClick={() => go('map')}>
                  Open event map
                </button>
              </div>
            </Panel>
          )}
          {sel && (
            <Panel title="Planned trips">
              {
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th className="hm">Status</th>
                        <th>Leave</th>
                        <th className="hm">Home</th>
                        <th className="r hm">PTO</th>
                        <th className="r">Still to spend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plans.map((e) => {
                        const x = estimate(g, e);
                        return (
                          <tr key={e.id} className={e === sel ? 'you' : ''}>
                            <td>
                              <button
                                type="button"
                                className="quiet"
                                style={{ textAlign: 'left' }}
                                onClick={() => {
                                  set({ plan: e.id });
                                  pane.show();
                                }}
                              >
                                {eventOf(g, e).name}
                              </button>
                            </td>
                            <td className="hm">{e.status === 'entered' ? 'Entered' : e.status === 'active' ? 'Under way' : 'Planned'}</td>
                            <td className="nowrap">{fmtDay(e.depart)}</td>
                            <td className="nowrap hm">{fmtDay(e.back)}</td>
                            <td className="r hm">{num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td>
                            <td className="r">{money(x.cash)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              }
            </Panel>
          )}
        </div>
        <div className="stack">
          <WorkList fold />
        </div>
      </div>
      {sel && (
        <Pane
          key={sel.id}
          pane={pane}
          title={`${eventOf(g, sel).name}, ${fmtSpan(sel.start, sel.end)}`}
          side={<small>{sel.start > g.day ? `Starts in ${days(sel.start - g.day)}` : 'Under way'}</small>}
          more={
            <Panel title="Expected cost" fold="c-cost" hint={money(estimate(g, sel).total)}>
              <CostTable g={g} e={sel} />
            </Panel>
          }
        >
          <TripEditor g={g} e={sel} />
        </Pane>
      )}
    </>
  );
}
const TRAINING: Partial<Record<Training['kind'], string>> = {
  rallycross: 'Rallycross',
  test: 'Test day',
  sprint: 'Rallysprint',
  volunteer: 'Volunteering',
  school: 'Rally school',
  autocross: 'Autocross',
  ice: 'Ice driving',
  coach: 'Coaching',
  recce: 'Recce practice',
};
interface Item {
  key: string;
  cls: string;
  short: string;
  text: string;
  title?: string;
  go?: () => void;
  /** Pressing it opens the trip. */
  opens?: boolean;
  trip?: string;
}
/** Everything on one day. The squares and the list under them both read this, so neither can leave something out. */
function itemsOn(g: GameState, d: number, all: boolean): Item[] {
  const out: Item[] = [],
    c = country(g),
    y = ymd(d).y;
  for (const e of g.entries) {
    if (!(live(e) || e.status === 'done') || d < e.depart || d > e.back) continue;
    const name = eventOf(g, e).name,
      comp = d >= e.start && d <= e.end,
      work = !laid(g) && isWorkday(d, c) && !(d === e.depart && e.afterWork),
      rep = g.reports.find((x) => x.entry === e.id);
    const what = comp
      ? name
      : d === e.depart
        ? e.afterWork
          ? 'Leave after work'
          : 'Leave'
        : d === e.back
          ? 'Drive home'
          : d < e.start
            ? 'Travel, recce'
            : 'Travel';
    out.push({
      key: e.id,
      trip: e.id,
      cls: comp ? 'race' : work ? 'pto' : 'trip',
      short: what,
      text: comp ? name : `${name}: ${what.toLowerCase()}${work ? ', needs time off' : ''}`,
      title: `${name}${work ? ', needs time off' : ''}`,
      opens: !rep,
      go: () => (rep ? set({ report: rep.id }) : set({ plan: e.id })),
    });
  }
  for (const e of g.entries)
    if (e.status === 'planned') {
      const dl = deadlines(eventOf(g, e), e.start),
        name = eventOf(g, e).name;
      for (const [on, t] of [
        [dl.open, 'entries open'],
        [dl.late, 'late fee starts'],
        [dl.close, 'entries close'],
      ] as const)
        if (on === d)
          out.push({
            key: `${e.id}${t}`,
            cls: 'due',
            short: `${name}: ${t}`,
            text: `${name}: ${t}`,
            opens: true,
            go: () => set({ plan: e.id }),
          });
    }
  for (const t of g.training)
    if (d >= t.start - t.lead && d <= t.end)
      out.push({ key: t.id, trip: t.id, cls: 'train', short: TRAINING[t.kind] ?? 'Training', text: TRAINING[t.kind] ?? 'Training' });
  if (covers(g).includes(d) || g.duty === d)
    out.push({ key: `duty${d}`, cls: 'pto', short: 'Covering at work', text: 'You promised to work this Saturday' });
  if (d > g.day)
    for (const t of g.tasks)
      if (t.ready === d) out.push({ key: t.id, cls: 'plain', short: 'Parts arrive', text: `Parts arrive: ${t.title}` });
  for (const x of g.shop)
    if (x.done === d) out.push({ key: x.id, cls: 'plain', short: 'Car back from shop', text: 'Car back from the shop' });
  if (all)
    for (const { ev, start, end } of datesIn(g, y))
      if (
        start === d &&
        !calledOff(g, ev.id, y) &&
        !g.entries.some((x) => x.event === ev.id && x.season === y && (live(x) || x.status === 'done'))
      )
        out.push({
          key: ev.id,
          cls: 'avail',
          short: ev.name,
          text: ev.name,
          title: `${ev.name}, ${fmtSpan(start, end)}`,
          go: () => go('map', { event: ev.id, season: y, past: end < g.day }),
        });
  return out;
}
/** On a phone, what the coloured marks are: one day when one is picked, otherwise the month. */
function Agenda({
  a,
  b,
  all,
  day,
  onAll,
  onPress,
}: {
  a: number;
  b: number;
  all: boolean;
  day: number | null;
  onAll: () => void;
  onPress: (x: Item) => void;
}) {
  const g = useGame(),
    c = country(g),
    rows: { d: number; x: Item }[] = [],
    seen = new Set<string>();
  for (let d = a; d <= b; d++) {
    const hol = holidayOn(d, c);
    if (hol) rows.push({ d, x: { key: `hol${d}`, cls: 'hol', short: hol, text: `${hol}, a day off work` } });
    // Over a month a trip is one line, on the day it is for.
    for (const x of itemsOn(g, d, all)) {
      if (day === null && x.trip) {
        if (
          seen.has(x.trip) ||
          (x.cls !== 'race' && x.cls !== 'train' && g.entries.some((e) => e.id === x.trip && e.start >= d && e.start <= b))
        )
          continue;
        seen.add(x.trip);
      }
      rows.push({ d, x });
    }
  }
  return (
    <div className={`agenda ${day === null ? '' : 'one'}`} id="agenda">
      {day !== null && (
        <div className="row sb">
          <b>
            {fmtDay(day)}
            {day === g.day ? ', today' : ''}
          </b>
          <button type="button" className="small" onClick={onAll}>
            Whole month
          </button>
        </div>
      )}
      {rows.length ? (
        <ul className="list">
          {rows.map(({ d, x }) => (
            <li key={`${d}${x.key}`}>
              <i className={x.cls} aria-hidden="true" />
              {day === null && <small>{fmtShort(d)}</small>}
              {x.go ? (
                <button type="button" className="quiet" onClick={() => onPress(x)}>
                  {x.text}
                </button>
              ) : (
                <span>{x.text}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{day === null ? 'Nothing this month.' : 'Nothing on this day.'}</Empty>
      )}
    </div>
  );
}
