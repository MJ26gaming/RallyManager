import { lapsed, LABELS, onList } from '../../sim/labels';
import { faultsOf } from '../../sim/tech';
import { rims } from '../../sim/wheels';
import { dated, WORN, WORNS } from '../../sim/gear';
import { useMemo } from 'react';
import { CAT_NAME, CHAMP_BY_ID } from '../../data/championships';
import { myTables } from '../../sim/champ';
import { car, disposable } from '../../sim/core';
import { fmtDay, fmtShort, yearOf, dayFrom, MONTHS, ymd } from '../../sim/dates';
import { deadlines, estimate, eventOf, live } from '../../sim/plan';
import { bestTires, carName, readiness } from '../../sim/vehicles';
import { COMP, COMPS } from '../../data/cars';
import { careerStats, forecast } from '../../sim/forecast';
import { leaveDays, personOf } from '../../sim/people';
import type { Entry, GameState } from '../../sim/types';
import { act, go, set, useGame, type Screen } from '../store';
import { Bar, condWord, Empty, money, num, Panel, Stat } from '../bits';
import { ptoWord } from '../Trip';
import { WorkList } from '../WorkList';

interface Todo { text: string; to: Screen; plan?: string; urgent?: boolean }
/** Things the player has left undone. Shared by the dashboard, the top bar and the nav badge. */
export function outstanding(g: GameState): Todo[] {
  const out: Todo[] = [], c = car(g);
  if (!c) out.push({ text: 'Buy a rally car', to: 'garage' });
  else if (c.totalled) out.push({ text: 'The shell is written off. Replace it or sell it', to: 'garage', urgent: true });
  else if (c.project?.length) { if (!g.tasks.some((t) => t.kind === 'build' && t.car === c.id)) out.push({ text: 'Start the next step of your build', to: 'garage' }); }
  else if (c.hold) out.push({ text: 'Repair the chassis so the logbook can be signed', to: 'garage', urgent: true });
  for (const e of g.entries.filter((x) => x.status === 'planned' || x.status === 'entered')) {
    const ev = eventOf(g, e), dl = deadlines(ev, e.start), left = e.depart - g.day;
    if (e.status === 'planned' && g.day >= dl.open) out.push({ text: `Enter ${ev.name} by ${fmtShort(g.day < dl.late ? dl.late - 1 : dl.close)}`, to: 'calendar', plan: e.id, urgent: dl.close - g.day < 7 });
    if (e.status === 'entered' && left < 75) {
      if (leaveDays(g, e) > 0 && (e.pto === 'none' || e.pto === 'denied')) out.push({ text: `${e.pto === 'denied' ? 'Time off was denied' : 'Request time off'} for ${ev.name}`, to: 'calendar', plan: e.id, urgent: left < 21 });
      if (!e.codriver) out.push({ text: `Find a co-driver for ${ev.name}`, to: 'team', plan: e.id, urgent: left < 14 });
    }
  }
  const next = g.entries.find((e) => e.status === 'entered');
  if (next && g.gear) for (const w of WORNS) if (dated(g, w, next.start)) out.push({ text: `Replace your ${WORN[w].name.toLowerCase()} before ${eventOf(g, next).name}`, to: 'garage' });
  if (next && c && !c.totalled && !c.project?.length) {
    for (const l of LABELS) if (!onList(g, c, l) && (lapsed(c, l, next.start) || faultsOf(c).some((f) => f.id === l && f.known))) out.push({ text: l === 'belts' ? `New harnesses before ${eventOf(g, next).name}` : `Service the fire bottles before ${eventOf(g, next).name}`, to: 'garage' });
    const kind = eventOf(g, next).surface.snow > 0.5 ? 'winter' : 'gravel', n = bestTires(g, kind, 8).filter((t) => t.tread > 30).length;
    if (n < 6) out.push({ text: `Only ${n} good ${kind} tires for ${eventOf(g, next).name}`, to: 'garage', urgent: n < 4 });
    if (!next.rental && rims(g).ok < 6) out.push({ text: `Only ${rims(g).ok} straight wheels for ${eventOf(g, next).name}`, to: 'garage', urgent: rims(g).ok < 4 });
    const weak = COMPS.filter((k) => c.comps[k].known < 40);
    if (weak.length) out.push({ text: `Look at the ${weak.map((k) => COMP[k].name.toLowerCase()).join(', ')}`, to: 'garage' });
  }
  return out;
}
function Step({ ok, label, value, onClick }: { ok: boolean | null; label: string; value: string; onClick?: () => void }) {
  return <li><span className={`mark ${ok ? 'y' : ok === false ? 'n' : ''}`} aria-hidden="true">{ok ? '✓' : ok === false ? '!' : ''}</span><span>{label}</span>{onClick ? <button type="button" className="quiet small" onClick={onClick}>{value}</button> : <span className="soft">{value}</span>}</li>;
}
export function SeasonStrip({ g, year }: { g: GameState; year: number }) {
  const a = dayFrom(year, 0, 1), len = dayFrom(year + 1, 0, 1) - a, x = (d: number) => `${((d - a) / len) * 100}%`;
  const es = g.entries.filter((e) => e.season === year && e.status !== 'withdrawn' && e.status !== 'missed');
  return (
    <div className="strip">
      {MONTHS.map((m) => <span key={m}>{m.slice(0, 3)}</span>)}
      {yearOf(g.day) === year && <div className="now" style={{ left: x(g.day) }} />}
      {es.map((e) => { const r = g.reports.find((y) => y.entry === e.id); return (
        <button key={e.id} type="button" className={r ? (r.result === 'finished' ? 'done' : 'out') : e.status === 'entered' ? 'in' : ''} style={{ left: x(e.start) }} title={`${eventOf(g, e).name}, ${fmtDay(e.start)}`} aria-label={`${eventOf(g, e).name}, ${r ? r.result : e.status}`} onClick={() => (r ? set({ report: r.id }) : go('calendar', { plan: e.id }))}>{r ? (r.result === 'finished' ? `P${r.pos}` : 'DNF') : ymd(e.start).d}</button>); })}
    </div>
  );
}
export function Dashboard() {
  const g = useGame(), c = car(g), y = yearOf(g.day), todo = outstanding(g), f = forecast(g), st = careerStats(g);
  const next: Entry | undefined = g.entries.find((e) => live(e) && e.status !== 'planned') ?? g.entries.find(live);
  const ev = next && eventOf(g, next), est = next && estimate(g, next);
  const tables = useMemo(() => myTables(g), [g]);
  return (
    <>
      <div className="head"><div><h1>{g.team}</h1><p>{g.driver}, {g.job.title.toLowerCase()}. {next ? `${ev!.name} is ${next.start - g.day} days out.` : 'Nothing on the schedule yet.'}</p></div></div>
      <Panel title={`${y} season`} side={<button type="button" className="small" onClick={() => go('map')}>Find an event</button>}><SeasonStrip g={g} year={y} /></Panel>
      <div className="cols c21">
        <div className="stack">
          <Panel title={next ? `Next: ${ev!.name}` : 'No event planned'} side={next && <button type="button" className="small" onClick={() => go('calendar', { plan: next.id })}>Open trip</button>}>
            {next && est ? (
              <>
                <p>{ev!.town}, {ev!.state}. Leave {fmtDay(next.depart)}{next.afterWork ? ' after work' : ''}, compete from {fmtDay(next.start)}, home {fmtDay(next.back)}. About {money(est.total)} all in.</p>
                <ul className="list steps">
                  <Step ok={next.status !== 'planned' ? true : g.day >= deadlines(ev!, next.start).open ? false : null} label="Entry" value={next.status === 'planned' ? (g.day < deadlines(ev!, next.start).open ? `Opens ${fmtShort(deadlines(ev!, next.start).open)}` : 'Not entered') : `Paid ${money(next.fee)}`} />
                  <Step ok={est.workdays === 0 || next.pto === 'approved' ? true : next.pto === 'asked' ? null : false} label="Time off" value={est.workdays === 0 ? 'None needed' : ptoWord(next)} onClick={() => go('calendar', { plan: next.id })} />
                  <Step ok={!!next.codriver} label="Co-driver" value={personOf(g, next.codriver)?.name ?? 'Nobody yet'} onClick={() => go('team', { plan: next.id })} />
                  <Step ok={next.crew.length ? true : null} label="Service crew" value={next.crew.length ? `${next.crew.length} coming` : 'Just you two'} onClick={() => go('team', { plan: next.id })} />
                  <Step ok={c ? readiness(c) >= 60 : false} label="Car" value={c ? `${readiness(c)}% ready${c.prep ? ', prepared' : ''}` : 'No car'} onClick={() => go('garage')} />
                  {(() => { const k = ev!.surface.snow > 0.5 ? 'winter' as const : 'gravel' as const, n = bestTires(g, k, 12).filter((t) => t.tread > 30).length; return <Step ok={n >= 6 ? true : n >= 4 ? null : false} label="Tires" value={`${n} good ${k}`} onClick={() => go('garage')} />; })()}
                </ul>
              </>
            ) : <Empty>Open the event map to see what each rally would cost from {g.home.split('|')[0]}.</Empty>}
          </Panel>
          <Panel title="To do" fold={todo.length ? undefined : 'd-todo'} hint="All caught up">
            {todo.length ? <ul className="list">{todo.map((t, i) => <li key={i} className="row sb" style={{ flexWrap: 'nowrap' }}><span className={t.urgent ? 'neg' : ''}>{t.text}</span><button type="button" className="small" onClick={() => go(t.to, t.plan ? { plan: t.plan } : {})}>Go</button></li>)}</ul> : <Empty>All caught up.</Empty>}
          </Panel>
          <Inbox />
        </div>
        <div className="stack">
          <Panel title="Money" fold="d-money" hint={money(g.cash)} side={<button type="button" className="small" onClick={() => go('finances')}>Open</button>}>
            <div className="stats"><Stat label="Savings" value={money(g.cash)} bad={g.cash < 0} /><Stat label={`Dec 31, ${y}`} value={money(f.end)} bad={f.end < 0} note="Projected" /><Stat label="Left each month" value={money(disposable(g))} /><Stat label={`Rally in ${y}`} value={money(st.year)} /></div>
            {f.low.cash < 0 && <p className="note bad">Your plan goes {money(-f.low.cash)} into credit around {fmtShort(f.low.day)}.</p>}
          </Panel>
          {(g.goal || tables.length > 0) && <Panel title="Season so far" fold="d-season" hint={tables[0] ? `P${tables[0].pos} of ${tables[0].of}` : undefined} side={<button type="button" className="small" onClick={() => go('standings')}>Standings</button>}>
            {g.goal && <p><b>{g.goal.done === null ? 'Goal' : 'Goal reached'}:</b> {g.goal.text}</p>}
            {tables.slice(0, 2).map((m) => <p key={m.champ + m.cat}>P{m.pos} of {m.of} in {CHAMP_BY_ID[m.champ].short}, {CAT_NAME[m.cat]}. {m.pts} points{m.behind ? `, ${m.behind} behind` : ', leading'}.</p>)}
          </Panel>}
          <Panel title={c ? carName(c) : 'No car'} fold="d-car" hint={c ? `${readiness(c)}% ready` : undefined} side={<button type="button" className="small" onClick={() => go('garage')}>Garage</button>}>
            {c ? <table><tbody>{COMPS.map((k) => <tr key={k}><td>{COMP[k].name}</td><td style={{ width: '38%' }}><Bar v={c.comps[k].known} err={c.comps[k].err} /></td><td className="r soft">{condWord(c.comps[k].known)}</td></tr>)}</tbody></table> : <Empty>The market has {num(g.market.length)} cars listed.</Empty>}
          </Panel>
          <WorkList fold />
        </div>
      </div>
    </>
  );
}
function Inbox() {
  const g = useGame(), unread = g.mail.filter((m) => !m.read).length;
  return (
    <Panel title="Inbox" fold="d-inbox" hint={unread ? `${unread} new` : 'Nothing new'} side={unread > 0 && <><small>{unread} new</small> <button type="button" className="small" onClick={() => act((s) => { for (const m of s.mail) m.read = true; })}>Mark all read</button></>}>
      <ul className="list" style={{ maxHeight: 420, overflowY: 'auto' }} tabIndex={0} aria-label="Messages">{g.mail.slice(0, 40).map((m) => (
        <li key={m.id}><div className="row sb"><b className={m.tone === 'bad' ? 'neg' : ''} style={{ fontWeight: m.read ? 500 : 600 }}>{!m.read && <span aria-label="New">● </span>}{m.subject}</b><small>{m.from}, {fmtShort(m.day)}</small></div><p>{m.body}</p></li>))}</ul>
    </Panel>
  );
}
