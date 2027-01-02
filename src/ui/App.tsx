import { createPortal } from 'react-dom';
import { Lab } from './Lab';
import { scrub } from './playlog';
import { noteWords, PlaytestStrip, startLog } from './Playtest';
import { useEffect, useState } from 'react';
import { boss, dayRate, disposable } from '../sim/core';
import { fmtFull, fmtDay, fmtSpan, yearOf } from '../sim/dates';
import { eventOf, nextEntry } from '../sim/plan';
import { afterBooked } from '../sim/leave';
import { advanceTime, departing, resolveDecision } from '../sim/tick';
import { readiness } from '../sim/vehicles';
import { car } from '../sim/core';
import { Names } from './Names';
import { act, closeGame, flush, go, set, toast, useGame, useUi, type Screen } from './store';
import { exportGame } from './db';
import { Catch, CopyReminder, Counted, HowSafe, Offline, Taken } from './Keep';
import { FirstSteps, Terms, Tip } from './Intro';
import { Fresh, ShowAll } from './Later';
import { isOpen } from '../sim/unfold';
import type { GameState } from '../sim/types';
import { setTips, teaching } from '../sim/intro';
import { difficultyOf } from '../sim/newgame';
import { RivalView } from './RivalCard';
import { Word } from './Word';
import { useTopLayer, Look, Modal, money, num, tone, days } from './bits';
import { Title } from './screens/Title';
import { outstanding } from '../sim/todo';
import { Dashboard } from './screens/Dashboard';
import { CalendarScreen } from './screens/Calendar';
import { MapScreen } from './screens/Map';
import { Garage } from './screens/Garage';
import { Team } from './screens/Team';
import { Finances } from './screens/Finances';
import { RallyWeekend } from './screens/Rally';
import { ReportView } from './rally/Report';
import { Career } from './screens/Career';
import { SeasonReview } from './Review';
import { Standings } from './screens/Standings';

const GROUPED: [string, [Screen, string][]][] = [
  [
    'Overview',
    [
      ['dashboard', 'Dashboard'],
      ['calendar', 'Calendar'],
    ],
  ],
  [
    'Competition',
    [
      ['map', 'Event map'],
      ['rally', 'Rally weekend'],
      ['standings', 'Standings'],
    ],
  ],
  [
    'Team',
    [
      ['garage', 'Garage'],
      ['team', 'Team'],
    ],
  ],
  [
    'Office',
    [
      ['finances', 'Finances'],
      ['career', 'Career'],
    ],
  ],
];
const NAV = GROUPED.flatMap((x) => x[1]);
const shown = (g: GameState, id: Screen) => id !== 'standings' || isOpen(g, 'standings');

/** What fits in the bar at the bottom of a phone. These never move. The rest is under More, and a running rally has a strip of its own. */
const MAIN: Screen[] = ['dashboard', 'calendar', 'map', 'garage'];

export function App() {
  const ui = useUi(),
    top = useTopLayer(),
    said = ui.toast && (
      <div key={ui.toast.n} className={`toast ${ui.toast.bad ? 'bad' : ''}`} role="status">
        {ui.toast.text}
      </div>
    );
  return (
    <>
      <PlaytestStrip />
      <Catch>{ui.game ? <Play /> : <Title />}</Catch>
      {/* Over an open window, not behind it. */}
      {said && top ? createPortal(said, top) : said}
    </>
  );
}
function Play() {
  const ui = useUi(),
    g = useGame(),
    [menu, setMenu] = useState(false),
    [lab, setLab] = useState(false),
    [more, setMore] = useState(false),
    [terms, setTerms] = useState(false);
  useEffect(() => {
    scrollTo(0, 0);
  }, [ui.screen]);
  useEffect(() => {
    if (terms) noteWords();
  }, [terms]);
  const todo = outstanding(g).length,
    racing = !!g.rally || !!departing(g);
  const who = ui.rival ? g.rivals.find((r) => r.id === ui.rival) : null;
  const rep = ui.report ? g.reports.find((r) => r.id === ui.report) : null;
  const d = g.decisions[0];
  return (
    <div className="app">
      <div className="rail">
        <div className="brand">Privateer</div>
        <div className="team">{g.team}</div>
        <nav aria-label="Main">
          {GROUPED.map(([head, items]) => [head, items.filter(([id]) => shown(g, id))] as const).flatMap(([head, items]) => [
            <span key={head} className="grp">
              {head}
            </span>,
            ...items.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`${MAIN.includes(id) ? '' : 'extra'} ${id === 'rally' && racing ? 'live' : ''}`}
                aria-current={ui.screen === id ? 'page' : undefined}
                onClick={() => go(id)}
              >
                {id === 'rally' ? (
                  <span>
                    Rally<span className="lg"> weekend</span>
                  </span>
                ) : id === 'map' ? (
                  <span>
                    <span className="lg">Event map</span>
                    <span className="sm">Events</span>
                  </span>
                ) : id === 'dashboard' ? (
                  <span>
                    <span className="lg">Dashboard</span>
                    <span className="sm">Home</span>
                  </span>
                ) : (
                  label
                )}
                {id === 'dashboard' && todo > 0 && (
                  <span className="count" aria-label={`${todo} outstanding`}>
                    {todo}
                  </span>
                )}
                {id === 'rally' && racing && <span className="count">Live</span>}
              </button>
            )),
          ])}
          <button
            type="button"
            className="more"
            aria-current={MAIN.includes(ui.screen) ? undefined : 'page'}
            aria-haspopup="dialog"
            onClick={() => setMore(true)}
          >
            More
          </button>
        </nav>
        <button type="button" className="menu" onClick={() => setMenu(true)}>
          Save and menu
        </button>
      </div>
      <div>
        <TopBar />
        <main>
          {ui.saveError && (
            <div className="note bad row sb">
              <span>{ui.saveError}</span>
              <button type="button" onClick={() => exportGame(g)}>
                Export save file
              </button>
            </div>
          )}
          {g.over && (
            <p className="note board">
              <b>This career is over.</b> {g.over} You can still look through your records.
            </p>
          )}
          {ui.screen === 'dashboard' && <FirstSteps onTerms={() => setTerms(true)} />}
          {ui.screen === 'dashboard' && <Fresh />}
          {ui.screen === 'dashboard' && <CopyReminder g={g} />}
          <Tip id={ui.screen} />
          {ui.screen === 'dashboard' && <Dashboard />}
          {ui.screen === 'calendar' && <CalendarScreen />}
          {ui.screen === 'map' && <MapScreen />}
          {ui.screen === 'garage' && <Garage />}
          {ui.screen === 'team' && <Team />}
          {ui.screen === 'finances' && <Finances />}
          {ui.screen === 'rally' && <RallyWeekend />}
          {ui.screen === 'standings' && <Standings />}
          {ui.screen === 'career' && <Career />}
        </main>
      </div>
      {ui.taken && <Taken />}
      {more && (
        <Modal title="Go to" onClose={() => setMore(false)}>
          <div className="goto">
            {NAV.filter(([id]) => !MAIN.includes(id) && shown(g, id)).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-current={ui.screen === id ? 'page' : undefined}
                onClick={() => {
                  setMore(false);
                  go(id);
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMore(false);
                setMenu(true);
              }}
            >
              Save and menu
            </button>
          </div>
        </Modal>
      )}
      {terms && <Terms onClose={() => setTerms(false)} />}
      {lab && <Lab onClose={() => setLab(false)} />}
      {menu && (
        <Modal title="Save and menu" onClose={() => setMenu(false)}>
          <HowSafe g={g} />
          <div className="row">
            <button type="button" onClick={() => exportGame(g)}>
              Export save file
            </button>
            <button
              type="button"
              onClick={async () => {
                await flush();
                toast('Saved');
              }}
            >
              Save now
            </button>
            <button type="button" onClick={() => void closeGame()}>
              Save and quit to title
            </button>
          </div>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setTerms(true);
              }}
            >
              Rally words
            </button>
            <button
              type="button"
              onClick={() => {
                const on = !teaching(g);
                act((s) => setTips(s, on));
                setMenu(false);
                toast(on ? 'Tips are on' : 'Tips are off');
              }}
            >
              {teaching(g) ? 'Hide tips' : 'Show tips'}
            </button>
          </div>
          {g.gradual && (
            <div className="row sb note">
              <span>Some of the game turns up later, when it starts to matter.</span>
              <ShowAll />
            </div>
          )}
          <div className="row sb">
            <span>Colors</span>
            <Look />
          </div>
          <Offline />
          <Counted />
          <details>
            <summary>Change your name or the team's</summary>
            <Names />
          </details>
          <details>
            <summary>For testing</summary>
            <div className="tight">
              <small>Shows hidden numbers and runs rallies many times over. It spoils the surprise.</small>
              <div className="row">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    setLab(true);
                  }}
                >
                  Developer view
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    startLog();
                  }}
                >
                  Record a playtest
                </button>
              </div>
            </div>
          </details>
          <small>
            Difficulty: {difficultyOf(g)}. Career seed {g.seed >>> 0}. All money is in US dollars.
          </small>
        </Modal>
      )}
      {who && (
        <Modal wide title={who.name} spot="rival card" onClose={() => set({ rival: null })}>
          <RivalView g={g} r={who} />
        </Modal>
      )}
      {rep && (
        <Modal wide title={`${rep.name} ${rep.season}`} spot="rally report" onClose={() => set({ report: null })}>
          <ReportView r={rep} />
        </Modal>
      )}
      {g.review !== undefined && !d && !rep && !who && !g.rally && (
        <SeasonReview
          year={g.review}
          onClose={() =>
            act((s) => {
              delete s.review;
            })
          }
        />
      )}
      {d && !rep && !g.rally && (
        <Modal key={d.id} title={d.title} spot={`decision, ${scrub(d.title, g)}`}>
          <p>{d.body}</p>
          <div className="tight">
            {d.choices.map((c, i) => (
              <button key={i} type="button" className="choice" onClick={() => act((x) => resolveDecision(x, d.id, i))}>
                {c.label}
                {c.note && <small>{c.note}</small>}
              </button>
            ))}
          </div>
          <small>
            You have {money(g.cash)}
            {boss(g) ? '' : ` and ${days(g.pto)} of PTO`}.
          </small>
        </Modal>
      )}
    </div>
  );
}
function TopBar() {
  const g = useGame(),
    ui = useUi(),
    c = car(g),
    next = nextEntry(g),
    dep = departing(g),
    ready = c ? readiness(c) : null;
  const atRally = g.rally && g.entries.find((e) => e.id === g.rally!.entry);
  const booked = afterBooked(g),
    todo = outstanding(g).length,
    blocked = !!g.rally || !!g.over;
  const adv = (n: number, news: boolean) => {
    if (dep) {
      go('rally');
      return;
    }
    const r = act((x) => advanceTime(x, n, news));
    if (r)
      toast(
        r.why
          ? `${r.days ? `${r.days} day${r.days > 1 ? 's' : ''} later. ` : ''}${r.why}.`
          : `${r.days} day${r.days > 1 ? 's' : ''} later. Nothing needs you.`,
      );
  };
  useEffect(() => {
    document.title = `${g.team}, ${fmtDay(g.day)} ${yearOf(g.day)}`;
  }, [g.day, g.team]);
  return (
    <div className="top">
      <div className="date">
        {atRally ? fmtSpan(atRally.start, atRally.end) : fmtFull(g.day)}
        <small>{g.rally ? 'At the rally' : dep ? 'Departure day' : `Fatigue ${Math.round(g.fatigue)}`}</small>
      </div>
      <dl>
        <div>
          <dt>Cash</dt>
          <dd className={g.cash < 0 ? 'neg' : ''}>{money(g.cash)}</dd>
        </div>
        <div className="lo spare">
          <dt>Left each month</dt>
          <dd className={disposable(g) < 0 ? 'neg' : ''}>{money(disposable(g))}</dd>
        </div>
        {boss(g) ? (
          <div>
            <dt>A day off costs</dt>
            <dd>{money(dayRate(g))}</dd>
          </div>
        ) : (
          <div>
            <dt>PTO</dt>
            <dd className={booked && booked.short > 0 ? 'neg' : ''}>
              <Word
                text={
                  !!booked &&
                  `${num(g.pto, 1)} days off now, ${num(booked.left, 1)} left after the trips and courses already booked, counting what you earn on the way`
                }
              >
                {num(g.pto, 1)}
                {booked ? ` → ${num(booked.left, 1)}` : ''}
              </Word>
            </dd>
          </div>
        )}
        <div className="lo next">
          <dt>Next event</dt>
          <dd title={next && !g.rally ? `You leave for ${eventOf(g, next).name} on ${fmtDay(next.depart)}` : undefined}>
            {g.rally
              ? eventOf(
                  g,
                  g.entries.find((e) => e.id === g.rally!.entry)!,
                ).name
              : next
                ? `${eventOf(g, next).name}, ${next.depart > g.day ? `${next.depart - g.day}d` : 'now'}`
                : 'None planned'}
          </dd>
        </div>
        <div>
          <dt>Car</dt>
          <dd className={ready === null ? '' : { ok: 'pos', warn: 'amb', bad: 'neg' }[tone(ready)]}>
            {ready === null ? 'None' : ready === 0 ? (car(g)?.project?.length ? 'In build' : 'Not fit') : `${ready}% ready`}
          </dd>
        </div>
        <div className="lo left">
          <dt>To do</dt>
          <dd>{todo || 'Clear'}</dd>
        </div>
      </dl>
      <div className="adv">
        {dep && !g.rally ? (
          <button type="button" className="go" onClick={() => go('rally')}>
            Go to rally<span className="lg"> weekend</span>
          </button>
        ) : (
          <>
            <button type="button" disabled={blocked} onClick={() => adv(1, false)}>
              1 day
            </button>
            <button type="button" disabled={blocked} onClick={() => adv(7, false)}>
              1 week
            </button>
            <button
              type="button"
              className="go"
              disabled={blocked}
              onClick={() => adv(60, true)}
              title="Advance until something needs your attention"
            >
              <span className="lg">Next decision</span>
              <span className="sm">Advance</span>
            </button>
          </>
        )}
      </div>
      {atRally && ui.screen !== 'rally' && (
        <button type="button" className="under" onClick={() => go('rally')}>
          <span>{eventOf(g, atRally).name} is under way</span>
          <b>Back to the rally</b>
        </button>
      )}
    </div>
  );
}
