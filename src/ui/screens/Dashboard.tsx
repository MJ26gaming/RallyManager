import { green, isOpen } from '../../sim/unfold';
import { learned, teaching } from '../../sim/intro';
import { checklist, outstanding } from '../../sim/todo';
import { freeHours } from '../../sim/tick';
import { useEffect, useMemo, useRef, useState } from 'react';
import { spread } from '../../sim/slate';
import { CAT_NAME, CHAMP_BY_ID } from '../../data/championships';
import { myTables } from '../../sim/champ';
import { boss, car, dayRate, laid } from '../../sim/core';
import { fmtDay, fmtShort, yearOf, dayFrom, MONTHS, ymd } from '../../sim/dates';
import { estimate, eventOf, live, nextEntry } from '../../sim/plan';
import { carName, readiness } from '../../sim/vehicles';
import { COMP, COMPS } from '../../data/cars';
import { afterTrip, careerStats, forecast } from '../../sim/forecast';
import type { GameState } from '../../sim/types';
import { act, go, set, useGame, type Screen } from '../store';
import { Bar, condWord, count, days, Empty, money, num, Panel, Stat } from '../bits';
import { WorkList } from '../WorkList';
import { skyLine } from '../Sky';

const PLACE: Partial<Record<Screen, string>> = { garage: 'Garage', calendar: 'Trip', team: 'Team', map: 'Event map' };
function Row({
  state,
  text,
  action,
  urgent,
  onClick,
}: {
  state: 'todo' | 'wait';
  text: string;
  action: string;
  urgent?: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <span className={`mark ${state === 'todo' ? 'n' : ''}`} aria-hidden="true">
        {state === 'todo' ? '!' : ''}
      </span>
      <span className={urgent ? 'neg' : state === 'wait' ? 'soft' : ''}>{text}</span>
      <button type="button" className="small" aria-label={`${action}: ${text}`} onClick={onClick}>
        {action}
      </button>
    </li>
  );
}
export function SeasonStrip({ g, year }: { g: GameState; year: number }) {
  const a = dayFrom(year, 0, 1),
    len = dayFrom(year + 1, 0, 1) - a,
    x = (d: number) => `${((d - a) / len) * 100}%`;
  const box = useRef<HTMLDivElement>(null),
    [px, setPx] = useState(600);
  useEffect(() => {
    const o = new ResizeObserver(([y]) => y.contentRect.width && setPx(y.contentRect.width));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const es = g.entries
      .filter((e) => e.season === year && e.status !== 'withdrawn' && e.status !== 'missed')
      .sort((p, q) => p.start - q.start),
    size = px < 500 ? 28 : 34,
    real = es.map((e) => ((e.start - a) / len) * px),
    at = spread(real, size + 2, size / 2, px - size / 2);
  return (
    <div className="strip" ref={box}>
      {MONTHS.map((m) => (
        <span key={m}>{m.slice(0, 3)}</span>
      ))}
      {yearOf(g.day) === year && <div className="now" style={{ left: x(g.day) }} />}
      {es.map((e, i) => Math.abs(at[i] - real[i]) > 3 && <i key={`at${e.id}`} className="at" style={{ left: real[i] }} />)}
      {es.map((e, i) => {
        const r = g.reports.find((y) => y.entry === e.id);
        return (
          <button
            key={e.id}
            type="button"
            className={r ? (r.result === 'finished' ? 'done' : 'out') : e.status === 'entered' ? 'in' : ''}
            style={{ left: at[i], width: size, height: size, marginLeft: -size / 2 }}
            title={`${eventOf(g, e).name}, ${fmtDay(e.start)}`}
            aria-label={`${eventOf(g, e).name}, ${fmtDay(e.start)}, ${r ? r.result : e.status}`}
            onClick={() => (r ? set({ report: r.id }) : go('calendar', { plan: e.id }))}
          >
            {r ? (r.result === 'finished' ? `P${r.pos}` : 'DNF') : ymd(e.start).d}
          </button>
        );
      })}
    </div>
  );
}
/** What is next, what is in the way, and whether it can be paid for. Everything else comes after. */
function NextUp() {
  const g = useGame(),
    next = nextEntry(g),
    todo = outstanding(g);
  const list = next ? checklist(g, next) : [],
    listed = new Set([...list.map((x) => `${next!.id}:${x.key}`), ...(next ? ['car', `car:${next.car ?? g.activeCar}`] : [])]);
  const other = todo.filter((t) => !t.about || !listed.has(t.about)),
    rows = (
      <>
        {list
          .filter((x) => x.state === 'todo')
          .map((x) => (
            <Row
              key={x.key}
              state="todo"
              text={x.text}
              action={x.action}
              urgent={todo.some((t) => t.urgent && t.about === `${next!.id}:${x.key}`)}
              onClick={() => go(x.to, { plan: next!.id, tab: x.tab ?? null })}
            />
          ))}
        {other.map((t) => (
          <Row
            key={t.text}
            state="todo"
            text={t.text}
            action={PLACE[t.to] ?? 'Open'}
            urgent={t.urgent}
            onClick={() => go(t.to, { tab: t.tab ?? null, ...(t.plan ? { plan: t.plan } : {}) })}
          />
        ))}
        {list
          .filter((x) => x.state === 'wait')
          .map((x) => (
            <Row key={x.key} state="wait" text={x.text} action={x.action} onClick={() => go(x.to, { plan: next!.id })} />
          ))}
      </>
    );
  const here = g.rally && g.entries.find((e) => e.id === g.rally!.entry);
  if (here)
    return (
      <Panel
        title={`At ${eventOf(g, here).name}`}
        side={
          <button type="button" className="go small" onClick={() => go('rally')}>
            Back to the rally
          </button>
        }
      >
        <p>Everything at home waits until you are back.</p>
      </Panel>
    );
  if (!next) {
    // The steps for a first rally already say this, so do not say it twice.
    if (teaching(g) && !learned(g) && !g.over && !other.some((t) => t.urgent)) return null;
    return (
      <Panel
        title="No event planned"
        side={
          <button type="button" className="go small" onClick={() => go('map')}>
            Find an event
          </button>
        }
      >
        {other.length ? (
          <ul className="list steps">{rows}</ul>
        ) : (
          <Empty>Open the event map to see what each rally would cost from {g.home.split('|')[0]}.</Empty>
        )}
      </Panel>
    );
  }
  const ev = eventOf(g, next),
    est = estimate(g, next),
    after = afterTrip(g, next),
    ok = list.filter((x) => x.state === 'ok'),
    left = next.depart - g.day,
    free = boss(g) || laid(g);
  return (
    <Panel
      title={`Next: ${ev.name}`}
      side={
        <button type="button" className="small" onClick={() => go('calendar', { plan: next.id })}>
          Open trip
        </button>
      }
    >
      <div className="stats four">
        <Stat label={left > 0 ? 'You leave in' : 'You leave'} value={left > 0 ? days(left) : 'Today'} />
        <Stat label="Left to sort out" value={ok.length === list.length ? 'Nothing' : count(list.length - ok.length, 'thing')} />
        <Stat label="Still to spend" value={money(est.cash)} />
        <Stat label="Savings when home" value={money(after.cash)} bad={after.cash < 0} />
      </div>
      <p>
        {ev.town}, {ev.state}. Leave {fmtDay(next.depart)}
        {next.afterWork ? ' after work' : ''}, compete from {fmtDay(next.start)}, home {fmtDay(next.back)}.{skyLine(g, next)}
      </p>
      {after.reach !== 'ok' && (
        <p className={`note ${after.reach === 'no' ? 'bad' : 'board'}`}>
          <b>{after.reach === 'no' ? 'You cannot cover this.' : 'You can cover this on credit.'}</b> {after.why}.
        </p>
      )}
      <ul className="list steps">{rows}</ul>
      {ok.length > 0 && (
        <p className="soft done">
          <span className="mark y" aria-hidden="true">
            ✓
          </span>{' '}
          <span>
            Sorted: {ok.map((x) => x.text).join(', ')}.
            {after.reach === 'ok' ? ` No borrowing needed${free ? '' : `, and ${days(after.pto)} off left when you are home`}.` : ''}
          </span>
        </p>
      )}
    </Panel>
  );
}
export function Dashboard() {
  const g = useGame(),
    c = car(g),
    y = yearOf(g.day),
    f = forecast(g),
    st = careerStats(g),
    next = nextEntry(g),
    // Nothing to put in them yet.
    bare = green(g);
  const tables = useMemo(() => myTables(g), [g]),
    week = Array.from({ length: 7 }, (_, i) => freeHours(g, g.day + 1 + i)).reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="head">
        <div>
          <h1>{g.team}</h1>
          <p>
            {g.driver}, {g.job.title.toLowerCase()}.{' '}
            {g.rally
              ? 'At a rally.'
              : next
                ? `${eventOf(g, next).name} starts in ${days(next.start - g.day)}.`
                : 'Nothing on the schedule yet.'}
          </p>
        </div>
      </div>
      <div className="cols c21">
        <div className="stack">
          <NextUp />
          <Inbox />
        </div>
        <div className="stack">
          <Panel
            title="Money and time"
            side={
              <button type="button" className="small" onClick={() => go('finances')}>
                Finances
              </button>
            }
          >
            <div className="stats four">
              <Stat label="Savings" value={money(g.cash)} bad={g.cash < 0} />
              <Stat label={`Dec 31, ${y}`} value={money(f.end)} bad={f.end < 0} />
              {boss(g) ? (
                <Stat label="A day off costs" value={money(dayRate(g))} />
              ) : laid(g) ? (
                <Stat label="Days off" value="All of them" />
              ) : (
                <Stat label="PTO" value={num(g.pto, 1)} bad={f.ptoLow < 0} />
              )}
              <Stat label="Garage, 7 days" value={`${num(week)} h`} />
            </div>
            {f.low.cash < 0 && (
              <p className="note bad">
                Your plan goes {money(-f.low.cash)} into credit around {fmtShort(f.low.day)}.
              </p>
            )}
          </Panel>
          {(c || !bare) && (
            <>
              <Panel
                title={c ? carName(c) : 'No car'}
                fold="d-car"
                hint={c ? `${readiness(c)}% ready` : undefined}
                side={
                  <button type="button" className="small" onClick={() => go('garage')}>
                    Garage
                  </button>
                }
              >
                {c ? (
                  <table>
                    <tbody>
                      {COMPS.map((k) => (
                        <tr key={k}>
                          <td>{COMP[k].name}</td>
                          <td style={{ width: '38%' }}>
                            <Bar v={c.comps[k].known} err={c.comps[k].err} />
                          </td>
                          <td className="r soft">{condWord(c.comps[k].known)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty>The market has {num(g.market.length)} cars listed.</Empty>
                )}
              </Panel>
              <WorkList fold />
            </>
          )}
        </div>
      </div>
      <div className="cols c21 after">
        {(g.entries.length > 0 || !bare) && (
          <Panel
            title={`${y} season`}
            fold="d-strip"
            hint={`${g.reports.filter((r) => r.season === y).length} run, ${g.entries.filter((e) => e.season === y && live(e)).length} to come`}
            side={
              <button type="button" className="small" onClick={() => go('map')}>
                Event map
              </button>
            }
          >
            <SeasonStrip g={g} year={y} />
          </Panel>
        )}
        {isOpen(g, 'standings') && (
          <Panel
            title="Standings and totals"
            fold="d-season"
            hint={tables[0] ? `P${tables[0].pos} of ${tables[0].of}` : undefined}
            side={
              <button type="button" className="small" onClick={() => go('standings')}>
                Standings
              </button>
            }
          >
            {g.goal && (
              <p>
                <b>{g.goal.done === null ? 'Goal' : 'Goal reached'}:</b> {g.goal.text}
              </p>
            )}
            {tables.slice(0, 2).map((m) => (
              <p key={m.champ + m.cat}>
                P{m.pos} of {m.of} in {CHAMP_BY_ID[m.champ].short}, {CAT_NAME[m.cat]}. {m.pts} points
                {m.behind ? `, ${m.behind} behind` : ', leading'}.
              </p>
            ))}
            <p className="soft">
              {st.entered
                ? `${st.entered} start${st.entered === 1 ? '' : 's'}, ${st.finished} finish${st.finished === 1 ? '' : 'es'}, ${num(st.miles)} stage miles. ${money(st.year)} on rallies in ${y}.`
                : 'No starts yet.'}
            </p>
          </Panel>
        )}
      </div>
    </>
  );
}
function Inbox() {
  const g = useGame(),
    unread = g.mail.filter((m) => !m.read).length;
  return (
    <Panel
      title="Inbox"
      fold="d-inbox"
      hint={unread ? `${unread} new` : 'Nothing new'}
      side={
        unread > 0 && (
          <>
            <small>{unread} new</small>{' '}
            <button
              type="button"
              className="small"
              onClick={() =>
                act((s) => {
                  for (const m of s.mail) m.read = true;
                })
              }
            >
              Mark all read
            </button>
          </>
        )
      }
    >
      <ul className="list" style={{ maxHeight: 420, overflowY: 'auto' }} tabIndex={0} aria-label="Messages">
        {g.mail.slice(0, 40).map((m) => (
          <li key={m.id}>
            <div className="row sb">
              <b className={m.tone === 'bad' ? 'neg' : ''} style={{ fontWeight: m.read ? 500 : 600 }}>
                {!m.read && <span aria-label="New">● </span>}
                {m.subject}
              </b>
              <small>
                {m.from}, {fmtShort(m.day)}
              </small>
            </div>
            <p style={{ whiteSpace: 'pre-line' }}>{m.body}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
