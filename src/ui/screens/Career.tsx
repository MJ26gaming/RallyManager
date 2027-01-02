import { YourSpeed } from '../Speed';
import { green, isOpen } from '../../sim/unfold';
import { StillToCome } from '../Later';
import { closed, moveName, placed, podiumPay, type Spot, SPOTS, spotOf, wantsTop } from '../../sim/decals';
import { mood } from '../../sim/layoff';
import {
  bookTraining,
  cancelTraining,
  coursePto,
  dealText,
  pitch,
  pitchOdds,
  SKILL_NAME,
  trainingOptions,
  trainingSlot,
} from '../../sim/career';
import { boss, laid, dayRate } from '../../sim/core';
import { apply, APPLY_HOURS, clientWord, hireOdds, openings, openShop, SHOP, shopBlock, shopPotential } from '../../sim/work';
import { useState } from 'react';
import { fmtDay, fmtShort, yearOf } from '../../sim/dates';
import { careerStats } from '../../sim/forecast';
import type { Skill } from '../../sim/types';
import { attention, fans, POST_HOURS, startPost, TOPIC, type Topic, topicBlock } from '../../sim/posts';
import { records, tally } from '../../sim/records';
import { image } from '../../sim/press';
import { OUTLET, VOICE } from '../../data/press';
import { act, set, toast, useGame, useUi } from '../store';
import { Bar, days, Empty, money, CardTable, num, Panel, Seg, Stat, usePhone } from '../bits';
import { Names } from '../Names';
import { Achievements, NextFeats } from '../Feats';
import { RallyHistory } from '../Graphs';
import { SeasonReview } from '../Review';
import { GoneCars } from '../CarStory';
import { Reports } from '../rally/Report';

function Work() {
  const g = useGame(),
    own = boss(g),
    no = shopBlock(g),
    busy = g.tasks.some((t) => t.kind === 'apply'),
    cool = (g.jobCool ?? 0) > g.day,
    [sure, setSure] = useState(false);
  return (
    <Panel title="Work">
      <div className="cols c11">
        <div>
          <h3>Look for a job</h3>
          {laid(g) && (
            <p className="note board">
              <b>Your last job ended {fmtShort(g.laid!.day)}.</b> Employers in the same trade are easiest. You have your weekdays free, for
              what that is worth.
            </p>
          )}
          <p>
            An application takes {APPLY_HOURS} hours of evenings. A new employer starts you at two days off and has not approved any of your
            trips.
          </p>
          <table>
            <tbody>
              {openings().map((j) => {
                const o = hireOdds(g, j);
                return (
                  <tr key={j.id}>
                    <td>
                      <b>{j.title}</b>
                      {g.job.id === j.id && <small> (same work, elsewhere)</small>}
                      <br />
                      <small>
                        {j.pto} days off, {j.flex.toLowerCase()} flexibility. {o.why}, {Math.round(o.p * 100)}% likely.
                      </small>
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="small"
                        disabled={busy || cool}
                        onClick={() =>
                          act((s) => {
                            apply(s, j.id);
                            return true;
                          }) && toast('Added to your work list')
                        }
                      >
                        Apply
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {busy ? (
            <small>An application is on your work list.</small>
          ) : cool ? (
            <small>You can apply again on {fmtShort(g.jobCool!)}.</small>
          ) : null}
        </div>
        <div>
          <h3>{own ? 'Your shop' : 'Be your own boss'}</h3>
          {own ? (
            <>
              <div className="stats">
                <Stat label="Expected each month" value={money(g.job.takeHome)} note="Real months vary" />
                <Stat label="Customers" value={clientWord(g.clients ?? 0)} />
                <Stat label="A day closed costs" value={money(dayRate(g))} />
              </div>
              <Bar plain v={g.clients ?? 0} />
              <p>
                Customers build up slowly and drift away when the shop is shut. Your lift also takes a third off professional labor on your
                own car.
              </p>
              <p>To close the shop, take a job. You get {money(SHOP.resale)} back for the tools.</p>
            </>
          ) : (
            <>
              <p>
                Open a small fabrication shop. Nobody approves your days off, and nobody pays you for them. The first year is thin. With a
                full book you would clear about {money(Math.round((shopPotential(g) * 1.04) / 50) * 50)} a month.{' '}
                {laid(g) ? 'Benefits pay' : 'You take home'} {money(g.job.takeHome)} now.
              </p>
              <div className="row">
                {sure ? (
                  <>
                    <button
                      type="button"
                      className="go"
                      disabled={!!no}
                      onClick={() => {
                        if (
                          act((s) => {
                            openShop(s);
                            return true;
                          })
                        )
                          toast('You are self-employed');
                        setSure(false);
                      }}
                    >
                      {laid(g) ? 'Spend' : 'Quit and spend'} {money(SHOP.cost)}
                    </button>
                    <button type="button" className="quiet" onClick={() => setSure(false)}>
                      {laid(g) ? 'Not yet' : 'Keep the job'}
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={!!no} onClick={() => setSure(true)}>
                    Open a shop, {money(SHOP.cost)}
                  </button>
                )}
              </div>
              {no && <small>{no}</small>}
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}
/** What has been printed about you, and what people made of it. */
function Known() {
  const g = useGame(),
    i = image(g),
    said = [...(g.press?.said ?? [])].reverse();
  if (!said.length) return null;
  return (
    <Panel
      title="What people say about you"
      fold="k-press"
      hint={i ? VOICE[i.v].known : 'Not much yet'}
      side={<small>From {OUTLET}</small>}
    >
      <p>
        {i ? (
          <>
            <b>{VOICE[i.v].known}.</b> {VOICE[i.v].likes}. {VOICE[i.v].minds}.{' '}
            {i.s < 0.4 ? 'A few people think so.' : i.s < 0.8 ? 'Most of the service park thinks so.' : 'Everybody thinks so.'}
          </>
        ) : (
          'They cannot decide. You have said a bit of everything, or not much lately.'
        )}
      </p>
      <ul className="list">
        {said.slice(0, 4).map((x) => (
          <li key={`${x.day}${x.head}`}>
            <b>{x.head}</b>
            <br />
            <small>
              {x.name}, {fmtShort(x.day)}. {x.wrong ? 'What you said was' : 'You said'}: &ldquo;{x.say}&rdquo;
            </small>
          </li>
        ))}
      </ul>
      <small>Interviews fade after about a year and a half.</small>
    </Panel>
  );
}
/** Posting about it, which some businesses pay for and most people do anyway. */
function Following() {
  const g = useGame(),
    a = attention(g);
  return (
    <Panel title="Your page" fold="k-page" hint={`${num(fans(g))} followers`} side={<small>{num(fans(g))} followers</small>}>
      <p>
        {POST_HOURS} hours of an evening. Businesses that want to be seen look at this.{' '}
        {a < 1 && `You posted ${fmtShort(g.posted!)}, so people will only half notice another one before ${fmtShort(g.posted! + 21)}.`}
      </p>
      <table>
        <tbody>
          {(Object.keys(TOPIC) as Topic[]).map((t) => {
            const no = topicBlock(g, t);
            return (
              <tr key={t}>
                <td>
                  <b>{TOPIC[t].name}</b>
                  <br />
                  <small>{no ?? TOPIC[t].note}.</small>
                </td>
                <td className="r">
                  <button
                    type="button"
                    className="small"
                    disabled={!!no}
                    aria-label={`Write about ${TOPIC[t].name.toLowerCase()}`}
                    onClick={() =>
                      act((s) => {
                        startPost(s, t);
                        return true;
                      }) && toast('Added to your work list')
                    }
                  >
                    Write it
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
function RecordBook() {
  const g = useGame(),
    [by, setBy] = useState<'records' | 'event' | 'car' | 'codriver'>('records');
  if (!g.reports.length) return null;
  const rows = by === 'records' ? [] : tally(g, by);
  return (
    <Panel
      title="Record book"
      side={
        <Seg
          label="Record book"
          value={by}
          options={[
            { id: 'records', label: 'Records' },
            { id: 'event', label: 'Rallies' },
            { id: 'car', label: 'Cars' },
            { id: 'codriver', label: 'Co-drivers' },
          ]}
          onChange={setBy}
        />
      }
    >
      {by === 'records' ? (
        <div className="scroll">
          <table>
            <tbody>
              {records(g).map((r) => (
                <tr key={r.what}>
                  <td>{r.what}</td>
                  <td>
                    <b>{r.value}</b>
                  </td>
                  <td className="r">
                    <button type="button" className="quiet" onClick={() => set({ report: r.report })}>
                      {r.where}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{{ event: 'Rally', car: 'Car', codriver: 'Co-driver' }[by]}</th>
                <th className="r">Starts</th>
                <th className="r">Finishes</th>
                <th className="r hm">Podiums</th>
                <th>Best in class</th>
                <th className="r hm">Stage miles</th>
                <th className="r">{by === 'car' ? 'Spent on the car' : 'Weekend costs'}</th>
                <th className="r hm">Last</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.name}</td>
                  <td className="r">{r.starts}</td>
                  <td className="r">{r.fin}</td>
                  <td className="r hm">{r.podiums}</td>
                  <td>{r.best}</td>
                  <td className="r hm">{num(r.miles)}</td>
                  <td className="r">{money(r.spent)}</td>
                  <td className="r hm">{r.last}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
export function Career() {
  const phone = usePhone(),
    g = useGame(),
    st = careerStats(g),
    skills = Object.keys(SKILL_NAME) as Skill[],
    ops = trainingOptions(g),
    [train, setTrain] = useState<'near' | 'car' | 'school'>('near'),
    [tab, setTab] = useState<'you' | 'work' | 'feats' | 'history'>(useUi().tab === 'work' ? 'work' : 'you'),
    [year, setYear] = useState<number | null>(null);
  return (
    <>
      <div className="head">
        <div>
          <h1>Career</h1>
          <p>
            {g.driver},{' '}
            {laid(g) ? (
              <>between jobs. {g.job.takeHome ? `Benefits end ${fmtShort(g.laid!.until)}.` : 'Benefits have run out.'}</>
            ) : (
              <>
                {g.job.title.toLowerCase()} on {boss(g) ? 'about ' : ''}
                {money(g.job.salary)} a year.{' '}
                {boss(g) ? (
                  <>Customers: {clientWord(g.clients ?? 0).toLowerCase()}.</>
                ) : (
                  <>
                    Your manager's patience:{' '}
                    {g.standing > 75 ? 'plenty' : g.standing > 55 ? 'fine' : g.standing > 35 ? 'wearing thin' : 'nearly gone'}. {mood(g)}
                    {mood(g) && '.'}
                  </>
                )}
              </>
            )}
          </p>
        </div>
        <Seg
          label="Career section"
          value={tab}
          options={[
            { id: 'you', label: 'Driver' },
            ...(isOpen(g, 'jobs') || isOpen(g, 'sponsors')
              ? [
                  {
                    id: 'work' as const,
                    label: !isOpen(g, 'sponsors') ? 'Work' : !isOpen(g, 'jobs') ? 'Sponsors' : phone ? 'Work' : 'Work and sponsors',
                  },
                ]
              : []),
            { id: 'feats', label: 'Achievements' },
            { id: 'history', label: 'History' },
          ]}
          onChange={setTab}
        />
      </div>
      {(tab === 'you' || tab === 'history') && !green(g) && (
        <Panel>
          <div className="stats">
            <Stat label="Starts" value={st.entered} />
            <Stat label="Finishes" value={st.finished} note={st.entered ? `${Math.round((st.finished / st.entered) * 100)}%` : undefined} />
            <Stat label="Class podiums" value={st.podiums} />
            <Stat label="Class wins" value={st.wins} />
            <Stat label="Stage miles" value={num(st.miles)} />
            <Stat
              label="Hours on stage"
              value={num(st.hours, 1)}
              note={st.hours ? `${money(st.lifetime / st.hours)} an hour` : undefined}
            />
            <Stat label="Spent on rally" value={money(st.lifetime)} />
            <Stat label="PTO spent" value={num(st.pto, 1)} />
            <Stat label="Reputation" value={Math.round(g.rep)} />
          </div>
        </Panel>
      )}
      {tab === 'you' && (
        <div className="cols c11">
          <div className="stack">
            <Panel title="Skills">
              <table>
                <tbody>
                  {skills.map((k) => (
                    <tr key={k}>
                      <td>{SKILL_NAME[k]}</td>
                      <td style={{ width: '48%' }}>
                        <Bar plain v={g.skills[k]} />
                      </td>
                      <td className="r">{num(g.skills[k])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>Stage miles build these. Gains shrink as you improve.</small>
            </Panel>
            <Panel title="Goals" fold="k-goals" hint={g.goal && g.goal.done === null ? g.goal.text : undefined}>
              {g.goal && (
                <div className={`note ${g.goal.done === null ? 'board' : ''}`}>
                  <b>{g.goal.text}.</b>{' '}
                  {g.goal.done === null ? 'This is why you started.' : `Done, ${fmtShort(g.goal.done)}, ${yearOf(g.goal.done)}.`}
                </div>
              )}
              <h3>Closest achievements</h3>
              <NextFeats n={5} />
              <div className="row">
                <button type="button" className="small" onClick={() => setTab('feats')}>
                  See all of them
                </button>
              </div>
            </Panel>
            <Panel title="Names" fold="k-names" hint={g.team}>
              <Names />
            </Panel>
          </div>
          <Panel title="Training" fold="k-train" hint={g.training.length ? `${g.training.length} booked` : 'Courses and volunteering'}>
            {g.training.map((t) => (
              <div key={t.id} className="note board row sb">
                <span>
                  {t.kind === 'rallycross'
                    ? 'Rallycross'
                    : t.kind === 'test'
                      ? 'Test day'
                      : t.kind === 'sprint'
                        ? 'Rallysprint'
                        : t.kind === 'volunteer'
                          ? 'Volunteering'
                          : 'Rally school'}{' '}
                  booked for {fmtDay(t.start)}
                </span>
                <button type="button" className="small" onClick={() => act((s) => cancelTraining(s, t.id))}>
                  Cancel, {money(t.start - g.day > 14 ? t.cost * 0.75 : 0)} back
                </button>
              </div>
            ))}
            <Seg
              label="Kind of training"
              value={train}
              options={[
                { id: 'near' as const, label: 'Near home' },
                { id: 'car' as const, label: 'In the rally car' },
                { id: 'school' as const, label: 'Schools' },
              ]}
              onChange={setTrain}
            />
            <ul className="list">
              {ops
                .filter((o) => (o.kind === 'school' ? 'school' : ['test', 'sprint', 'coach'].includes(o.kind) ? 'car' : 'near') === train)
                .map((o) => {
                  const d = o.block ? -1 : trainingSlot(g, o);
                  return (
                    <li key={o.name} className="tight">
                      <div className="row sb">
                        <b>{o.name}</b>
                        <button
                          type="button"
                          disabled={!!o.block || d < 0 || g.training.some((t) => t.kind === o.kind)}
                          onClick={() =>
                            act((s) => {
                              bookTraining(
                                s,
                                trainingOptions(s).find((x) => x.name === o.name)!,
                              );
                              return true;
                            }) && toast(`Booked for ${fmtDay(d)}`)
                          }
                        >
                          Book, {money(o.cost)}
                        </button>
                      </div>
                      <p>
                        {o.where}. {o.detail}
                      </p>
                      <small>
                        {boss(g)
                          ? o.pto
                            ? `Shop closed ${days(o.pto)}. `
                            : ''
                          : coursePto(g, o)
                            ? `${days(coursePto(g, o))} of PTO. `
                            : 'No PTO. '}
                        {o.block ? `${o.block.replace(/\.$/, '')}.` : d >= 0 ? `Next date ${fmtDay(d)}.` : 'No free dates soon.'} Improves{' '}
                        {(Object.entries(o.gains) as [Skill, number][])
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 3)
                          .map(([k]) => SKILL_NAME[k].toLowerCase())
                          .join(', ')}
                        .
                      </small>
                    </li>
                  );
                })}
            </ul>
            {g.trainingLog.length > 0 && (
              <details>
                <summary>Past training</summary>
                <ul className="list">
                  {g.trainingLog.map((t, i) => (
                    <li key={i}>
                      {t.text} <small>{fmtShort(t.day)}</small>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Panel>
        </div>
      )}
      {tab === 'work' && (
        <>
          {isOpen(g, 'jobs') && <Work />}
          {isOpen(g, 'sponsors') && <Following />}
          <Known />
          {isOpen(g, 'sponsors') && (
            <Panel title="Local businesses" fold="k-biz" hint={`${g.sponsors.length} nearby`}>
              <p>
                Most say no. Each proposal takes five hours from your evenings, and every visit makes the next one easier. There is room on
                the car for three names, and two businesses in the same trade will not share a door.
              </p>
              <CardTable>
                <thead>
                  <tr>
                    <th>Business</th>
                    <th>Could offer</th>
                    <th>Cares about</th>
                    <th>Your case</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {g.sponsors.map((s) => {
                    const o = pitchOdds(g, s),
                      working = g.tasks.some((t) => t.kind === 'pitch' && t.ref === s.id),
                      no = s.deal ? undefined : closed(g, s);
                    return (
                      <tr key={s.id} className={s.deal ? 'you' : ''}>
                        <td style={{ minWidth: 220 }}>
                          <b>{s.name}</b>
                          <br />
                          <small>
                            {s.type}. {s.pitch}
                          </small>
                        </td>
                        <td>
                          {{ parts: 'Parts discount', labor: 'Cheaper shop labor', tires: 'Tire discount', cash: 'A little cash' }[s.kind]}
                        </td>
                        <td>{{ community: 'Showing up locally', results: 'Finishing well', exposure: 'Being seen' }[s.wants]}</td>
                        <td>
                          <small>{o.reasons.join('. ')}.</small>
                        </td>
                        <td style={{ minWidth: 200 }}>
                          {s.deal ? (
                            <span>
                              {dealText(s)}
                              <br />
                              <small>
                                {s.deal.events} of {s.deal.needEvents} starts
                                {s.deal.needShows ? `, ${s.deal.shows} of ${s.deal.needShows} appearance` : ''}
                                {s.deal.needPosts ? `, ${s.deal.posts ?? 0} of ${s.deal.needPosts} posts` : ''}. Until{' '}
                                {fmtShort(s.deal.until)}, {yearOf(s.deal.until)}
                                {podiumPay(s) ? `. ${money(podiumPay(s))} for a class podium` : ''}
                              </small>
                              {spotOf(g, s) && (
                                <label className="f">
                                  Name on the car
                                  <select
                                    value={spotOf(g, s)}
                                    onChange={(e) =>
                                      act((x) => {
                                        moveName(x, s.id, e.target.value as Spot);
                                        return true;
                                      }) && toast(`Moved to the ${SPOTS[e.target.value as Spot].toLowerCase()}`)
                                    }
                                  >
                                    {(Object.keys(SPOTS) as Spot[]).map((k) => (
                                      <option key={k} value={k}>
                                        {SPOTS[k]}
                                        {placed(g)[k] && placed(g)[k] !== s ? `, swap with ${placed(g)[k]!.name}` : ''}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              {wantsTop(s) && spotOf(g, s) !== 'high' && (
                                <small className="neg">They asked for the top of the door. They will pay less next year.</small>
                              )}
                            </span>
                          ) : s.cooldown > g.day + 2000 ? (
                            <small>Closed for good</small>
                          ) : no ? (
                            <small>{no}.</small>
                          ) : (
                            <span className="row">
                              <button
                                type="button"
                                className="small"
                                disabled={working || s.cooldown > g.day}
                                onClick={() => act((x) => pitch(x, s.id))}
                              >
                                {working ? 'On the work list' : 'Prepare a proposal'}
                              </button>
                              <small>
                                {s.cooldown > g.day ? `Try again after ${fmtShort(s.cooldown)}` : `${Math.round(o.p * 100)}% chance`}
                              </small>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </CardTable>
            </Panel>
          )}
        </>
      )}
      {(tab === 'you' || tab === 'work') && <StillToCome parts={['sponsors', 'jobs']} />}
      {tab === 'feats' && <Achievements />}
      {tab === 'history' && (
        <>
          {g.reports.length > 1 && (
            <Panel title="Rally by rally">
              <RallyHistory g={g} />
            </Panel>
          )}
          <YourSpeed />
          <RecordBook />
          <Panel title="Every rally" fold="k-all" hint={g.reports.length}>
            <Reports g={g} />
          </Panel>
          <Panel title="Seasons" fold="k-seasons" hint={g.seasons.length}>
            {g.seasons.length ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Year</th>
                      <th className="r">Starts</th>
                      <th className="r">Finishes</th>
                      <th className="r hm">Stage miles</th>
                      <th className="r">Rally spending</th>
                      <th className="r hm">Savings at year end</th>
                      <th>Best result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.seasons.map((s) => (
                      <tr key={s.year}>
                        <td>
                          <button type="button" className="quiet" aria-label={`${s.year} season review`} onClick={() => setYear(s.year)}>
                            {s.year}
                          </button>
                        </td>
                        <td className="r">{s.events}</td>
                        <td className="r">{s.finishes}</td>
                        <td className="r hm">{num(s.miles)}</td>
                        <td className="r">{money(s.spend)}</td>
                        <td className="r hm">{money(s.cash)}</td>
                        <td>{s.best || 'No finishes'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Your first season summary arrives on January 1.</Empty>
            )}
          </Panel>
          <GoneCars />
          {year !== null && <SeasonReview year={year} onClose={() => setYear(null)} />}
        </>
      )}
    </>
  );
}
