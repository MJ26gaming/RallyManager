import { useState } from 'react';
import { country, laid } from '../../sim/core';
import { calledOff, eventsIn } from '../../sim/editions';
import { dayFrom, eventDates, fmtDay, fmtSpan, holidayOn, isWeekend, isWorkday, MONTHS, ymd } from '../../sim/dates';
import { deadlines, estimate, eventOf, live } from '../../sim/plan';
import { go, set, useGame, useUi } from '../store';
import { jump, Empty, money, num, Panel, Seg } from '../bits';
import { CostTable, TripEditor } from '../Trip';
import { WorkList } from '../WorkList';

export function CalendarScreen() {
  const g = useGame(), ui = useUi(), now = ymd(g.day);
  const sel = g.entries.find((e) => e.id === ui.plan && live(e)) ?? g.entries.find(live);
  const [m, setM] = useState(() => { const d = sel ? ymd(sel.start) : now; return ui.plan && sel ? d.y * 12 + d.m : now.y * 12 + now.m; });
  const [show, setShow] = useState<'all' | 'mine'>('mine');
  const y = Math.floor(m / 12), mo = m % 12, first = dayFrom(y, mo, 1), pad = ymd(first).w, count = dayFrom(mo === 11 ? y + 1 : y, (mo + 1) % 12, 1) - first, c = country(g);
  const plans = g.entries.filter(live);
  const cells = Array.from({ length: Math.ceil((pad + count) / 7) * 7 }, (_, i) => first - pad + i);
  return (
    <>
      <div className="head"><div><h1>Calendar</h1><p>Plan trips, time off and deadlines. Select a trip to edit it.</p></div>
        <div className="row"><Seg label="Events shown" value={show} options={[{ id: 'mine', label: 'My plans' }, { id: 'all', label: 'All rallies' }]} onChange={setShow} /></div></div>
      <Panel side={<div className="row"><button type="button" aria-label="Previous month" disabled={m <= 2027 * 12} onClick={() => setM(m - 1)}>←</button><button type="button" onClick={() => setM(now.y * 12 + now.m)}>Today</button><button type="button" aria-label="Next month" onClick={() => setM(m + 1)}>→</button></div>} title={`${MONTHS[mo]} ${y}`}>
        <div className="month">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => <div key={w} className="wd">{w}</div>)}
          {cells.map((d) => {
            const inM = ymd(d).m === mo, hol = holidayOn(d, c);
            return (
              <div key={d} className={`day ${isWeekend(d) ? 'we' : ''} ${inM ? '' : 'off'} ${d < g.day ? 'past' : ''} ${d === g.day ? 'today' : ''}`}>
                <b>{ymd(d).d}{d === g.day && <span className="neg"> Today</span>}</b>
                {hol && <span className="soft">{hol}</span>}
                {g.entries.filter((e) => (live(e) || e.status === 'done') && d >= e.depart && d <= e.back).map((e) => {
                  const comp = d >= e.start && d <= e.end, work = !laid(g) && isWorkday(d, c) && !(d === e.depart && e.afterWork);
                  return <button key={e.id} type="button" className={`tag ${comp ? 'race' : work ? 'pto' : 'trip'}`} title={`${eventOf(g, e).name}${work ? ', needs time off' : ''}`} onClick={() => { const r = g.reports.find((x) => x.entry === e.id); if (r) set({ report: r.id }); else set({ plan: e.id }); }}>{comp ? eventOf(g, e).name : d === e.depart ? (e.afterWork ? 'Leave after work' : 'Leave') : d === e.back ? 'Drive home' : d < e.start ? 'Travel, recce' : 'Travel'}</button>;
                })}
                {plans.filter((e) => e.status === 'planned').flatMap((e) => { const dl = deadlines(eventOf(g, e), e.start); return [[dl.open, 'entries open'], [dl.late, 'late fee starts'], [dl.close, 'entries close']].filter((x) => x[0] === d).map((x) => <button key={`${e.id}${x[1]}`} type="button" className="tag due" onClick={() => set({ plan: e.id })}>{eventOf(g, e).name}: {x[1]}</button>); })}
                {g.training.filter((t) => d >= t.start - t.lead && d <= t.end).map((t) => <span key={t.id} className="tag train">{t.kind === 'rallycross' ? 'Rallycross' : t.kind === 'test' ? 'Test day' : t.kind === 'sprint' ? 'Rallysprint' : t.kind === 'volunteer' ? 'Volunteering' : 'Rally school'}</span>)}
                {g.tasks.filter((t) => t.ready === d && d > g.day).map((t) => <span key={t.id} className="soft">Parts arrive</span>)}
                {g.shop.filter((s) => s.done === d).map((s) => <span key={s.id} className="soft">Car back from shop</span>)}
                {show === 'all' && inM && [y].flatMap((yr) => eventsIn(g, yr).filter((e) => !calledOff(g, e.id, yr)).map((e) => ({ e, w: eventDates(e, yr) }))).filter(({ e, w }) => w.start === d && !g.entries.some((x) => x.event === e.id && x.season === y && (live(x) || x.status === 'done'))).map(({ e, w }) => <button key={e.id} type="button" className="tag avail" title={`${e.name}, ${fmtSpan(w.start, w.end)}`} onClick={() => go('map', { event: e.id })}>{e.name}</button>)}
              </div>);
          })}
        </div>
        <Agenda a={first} b={first + count - 1} />
        <div className="row"><span className="tag race" style={{ width: 'auto' }}>Competition</span><span className="tag pto" style={{ width: 'auto' }}>Workday you need off</span><span className="tag trip" style={{ width: 'auto' }}>Travel on your own time</span><span className="tag train" style={{ width: 'auto' }}>Training</span><small className="neg">● Entry deadline</small></div>
      </Panel>
      <div className="cols c32">
        <div className="stack" id="trip">
          {sel ? <Panel key={sel.id} title={`${eventOf(g, sel).name}, ${fmtSpan(sel.start, sel.end)}`} side={<small>{sel.start - g.day} days away</small>}><TripEditor g={g} e={sel} /></Panel> : <Panel title="No trips planned"><Empty>Pick a rally on the event map and add it to your plan.</Empty><div><button type="button" className="go" onClick={() => go('map')}>Open event map</button></div></Panel>}
          <Panel title="Planned trips" fold="c-trips" hint={plans.length}>
            {plans.length ? <div className="scroll"><table><thead><tr><th>Event</th><th className="hm">Status</th><th>Leave</th><th className="hm">Home</th><th className="r hm">PTO</th><th className="r">Still to spend</th></tr></thead><tbody>{plans.map((e) => { const x = estimate(g, e); return <tr key={e.id} className={e === sel ? 'you' : ''}><td><button type="button" className="quiet" style={{ textAlign: 'left' }} onClick={() => { set({ plan: e.id }); jump('trip'); }}>{eventOf(g, e).name}</button></td><td className="hm">{e.status === 'entered' ? 'Entered' : e.status === 'active' ? 'Under way' : 'Planned'}</td><td className="nowrap">{fmtDay(e.depart)}</td><td className="nowrap hm">{fmtDay(e.back)}</td><td className="r hm">{num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td><td className="r">{money(x.cash)}</td></tr>; })}</tbody></table></div> : <Empty>Nothing planned.</Empty>}
          </Panel>
        </div>
        <div className="stack">{sel && <Panel title="Expected cost" fold="c-cost" hint={money(estimate(g, sel).total)}><CostTable g={g} e={sel} /></Panel>}<WorkList fold /></div>
      </div>
    </>
  );
}
/** On a phone the month is coloured blocks. This says what they are. */
function Agenda({ a, b }: { a: number; b: number }) {
  const g = useGame(), on = (d: number) => d >= a && d <= b, rows: { d: number; when: string; text: string; go: () => void }[] = [];
  for (const e of g.entries) {
    const name = eventOf(g, e).name, r = g.reports.find((x) => x.entry === e.id);
    if ((live(e) || e.status === 'done') && e.start <= b && e.end >= a) rows.push({ d: e.start, when: fmtSpan(e.start, e.end), text: r ? `${name}, done` : e.status === 'planned' ? `${name}, planned` : name, go: () => (r ? set({ report: r.id }) : set({ plan: e.id })) });
    if (e.status === 'planned') { const dl = deadlines(eventOf(g, e), e.start); for (const [d, t] of [[dl.open, 'entries open'], [dl.late, 'late fee starts'], [dl.close, 'entries close']] as const) if (on(d)) rows.push({ d, when: fmtSpan(d, d), text: `${name}: ${t}`, go: () => set({ plan: e.id }) }); }
  }
  rows.sort((x, y) => x.d - y.d);
  return rows.length ? <ul className="list agenda">{rows.map((x) => <li key={x.text}><small>{x.when}</small><button type="button" className="quiet" onClick={x.go}>{x.text}</button></li>)}</ul> : null;
}
