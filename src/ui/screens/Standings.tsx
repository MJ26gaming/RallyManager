import { useMemo, useState } from 'react';
import { CAT_NAME, CHAMP_BY_ID, CHAMPS, type Cat, type ChampId, champOf, pointsFor } from '../../data/championships';
import { EVENTS } from '../../data/events';
import { road } from '../../data/geo';
import { calendar, myTables, placed, table, YOU } from '../../sim/champ';
import { car } from '../../sim/core';
import { fmtSpan, yearOf } from '../../sim/dates';
import { bankWord } from '../../sim/purse';
import { nemeses } from '../../sim/rivals';
import { model } from '../../sim/vehicles';
import { calledOff } from '../../sim/editions';
import { go, useGame, useUi } from '../store';
import { isOpen } from '../../sim/unfold';
import { WhaleTables } from '../Whale';
import { Empty, Panel, Seg } from '../bits';
import { Who } from '../RivalCard';
import { Word } from '../Word';

const SHORT: Record<Cat, string> = {
  overall: 'Overall',
  '2wd': '2WD',
  L2WD: 'Limited 2WD',
  O2WD: 'Open 2WD',
  NA4WD: 'NA 4WD',
  L4WD: 'Limited 4WD',
  O4WD: 'Open 4WD',
  RC2: 'RC2',
};
type Row = ReturnType<typeof table>[number];
/** Where somebody's points came from, and which rounds were dropped. */
function roundsOf(r: Row): string | undefined {
  const say = (xs: Row['scores']) => xs.map((s) => `${EVENTS.find((e) => e.id === s.event)!.name} ${s.pts}`).join(', '),
    got = r.scores.filter((s) => s.pts > 0 && s.counts),
    lost = r.scores.filter((s) => s.pts > 0 && !s.counts && !s.away);
  if (!got.length) return;
  return `${r.name}: ${say(got)}${lost.length ? `. Dropped: ${say(lost)}` : ''}`;
}
export function Standings() {
  const g = useGame(),
    y = yearOf(g.day),
    mine = useMemo(() => myTables(g), [g]),
    c = car(g);
  const near = useMemo(
    () => champOf(EVENTS.filter((e) => !e.sprint).sort((a, b) => road(g.home, a.id).miles - road(g.home, b.id).miles)[0], 'regional')!,
    [g.home],
  );
  const [champ, setChamp] = useState<ChampId>(mine[0]?.champ ?? near),
    C = CHAMP_BY_ID[champ];
  const wish: Cat =
    mine.find((m) => m.champ === champ)?.cat ??
    (c ? (C.cats.find((x) => x === model(c).cls) ?? (C.cats.includes('2wd') && model(c).drive !== 'AWD' ? '2wd' : 'overall')) : 'overall');
  const [pick, setPick] = useState<Cat | null>(null),
    cat = pick && C.cats.includes(pick) ? pick : wish;
  const rows = useMemo(() => table(g, champ, cat), [g, champ, cat]),
    cal = useMemo(() => calendar(g, champ, y), [g, champ, y]),
    me = rows.findIndex((r) => r.you),
    [all, setAll] = useState(false);
  const show = rows.map((r, i) => ({ r, i })).filter(({ i }) => all || i < 12 || (me >= 0 && Math.abs(i - me) < 2)),
    left = cal.filter((r) => r.end >= g.day && !calledOff(g, r.ev.id, y)),
    foes = nemeses(g).slice(0, 8);
  const [whale, setWhale] = useState(useUi().tab === 'whale');
  const won = [...g.titles].reverse().filter((t) => t.champ === champ && t.cat === cat);
  return (
    <>
      <div className="head">
        <div>
          <h1>Standings</h1>
          <p>
            {mine.length
              ? `You are P${mine[0].pos} of ${mine[0].of} in ${CHAMP_BY_ID[mine[0].champ].short}, ${CAT_NAME[mine[0].cat]}${mine[0].behind ? `, ${mine[0].behind} points off the lead` : ', and leading'}.`
              : 'Finish a rally and you score. Nobody has to chase a title, but the table is always there.'}
          </p>
        </div>
        <label className="f">
          Championship
          <select
            value={whale ? 'whale' : champ}
            onChange={(e) => {
              setWhale(e.target.value === 'whale');
              if (e.target.value === 'whale') return;
              setChamp(e.target.value as ChampId);
              setPick(null);
              setAll(false);
            }}
          >
            {CHAMPS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
            {isOpen(g, 'whale') && <option value="whale">MudWhale Super Champio</option>}
          </select>
        </label>
      </div>
      {whale ? (
        <WhaleTables />
      ) : (
        <div className="cols c21">
          <div className="stack">
            <Panel
              title={`${C.short} ${y}${C.est ? '*' : ''}`}
              side={<Seg label="Category" value={cat} options={C.cats.map((id) => ({ id, label: SHORT[id] }))} onChange={setPick} />}
            >
              {rows.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Pos</th>
                        <th>Driver</th>
                        <th className="hm">Car</th>
                        <th className="r hm">Starts</th>
                        <th className="r hm">Wins</th>
                        <th className="hm">Rounds scored</th>
                        <th className="r">Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {show.map(({ r, i }) => (
                        <tr key={r.id} className={r.you ? 'you' : ''}>
                          <td>{i + 1}</td>
                          <td>
                            <b>
                              <Who g={g} id={r.id} name={r.name} />
                            </b>
                            <br />
                            <small>{r.home}</small>
                          </td>
                          <td className="hm">{r.you ? (c ? model(c).short : '') : r.car}</td>
                          <td className="r hm">{r.starts}</td>
                          <td className="r hm">{r.wins || ''}</td>
                          <td className="hm">
                            <small>
                              {r.scores
                                .filter((s) => s.pts > 0 && (!s.away || s.counts))
                                .map((s, k) => (
                                  <span
                                    key={k}
                                    title={`${EVENTS.find((e) => e.id === s.event)!.name}: ${s.pos ? `P${s.pos}` : 'did not finish'}${s.away ? ', out of region' : ''}`}
                                    style={{ textDecoration: s.counts ? undefined : 'line-through' }}
                                  >
                                    {k ? ', ' : ''}
                                    {s.pts}
                                    {s.away ? '†' : ''}
                                  </span>
                                ))}
                            </small>
                          </td>
                          <td className="r">
                            <b>
                              <Word text={roundsOf(r)}>{r.pts}</Word>
                            </b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>No rounds have been run yet this season.</Empty>
              )}
              <div className="row sb">
                <small>
                  {C.rules} {rows.some((r) => r.scores.some((s) => s.away && s.counts)) ? '† Best round from outside the region. ' : ''}
                  {rows.some((r) => r.scores.some((s) => !s.counts && !s.away && s.pts > 0)) ? 'Crossed-out scores are dropped. ' : ''}
                  {C.est ? '* Scoring estimated. ' : ''}
                </small>
                {rows.length > show.length && (
                  <button type="button" className="small" onClick={() => setAll(true)}>
                    Show all {rows.length}
                  </button>
                )}
              </div>
            </Panel>
            <Panel
              title="Rounds"
              fold="s-rounds"
              hint={`${left.length} of ${cal.length} to run`}
              side={
                <small>
                  {left.length} of {cal.length} still to run
                </small>
              }
            >
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Rally</th>
                      <th className="r hm">Win pays</th>
                      <th>Winner</th>
                      <th className="r">You</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cal.map(({ ev, level, start, end }) => {
                      const r = g.rounds.find((x) => x.event === ev.id && x.level === level && x.season === y),
                        first = r?.rows.find((x) => !x[2] && placed(r, x[0], cat) === 1),
                        you = r ? placed(r, YOU, cat) : -1,
                        name = first && (first[0] === YOU ? g.driver : (g.rivals.find((x) => x.id === first[0])?.name ?? 'Retired driver'));
                      const plan = g.entries.find(
                        (e) =>
                          e.event === ev.id && e.season === y && e.level === level && ['planned', 'entered', 'active'].includes(e.status),
                      );
                      return (
                        <tr key={ev.id} className={plan || you >= 0 ? 'you' : ''}>
                          <td className="nowrap">{fmtSpan(start, end)}</td>
                          <td>
                            <button
                              type="button"
                              className="quiet"
                              style={{ textAlign: 'left' }}
                              onClick={() => go('map', { event: ev.id, season: y, past: end < g.day })}
                            >
                              {ev.name}
                            </button>
                          </td>
                          <td className="r hm">{pointsFor(ev, level, 1)}</td>
                          <td>{calledOff(g, ev.id, y) ? <small>Not running</small> : r ? (name ?? 'No finishers') : ''}</td>
                          <td className="r">
                            {you > 0 ? `P${you}` : you === 0 ? 'DNF' : plan ? (plan.status === 'planned' ? 'Planned' : 'Entered') : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
          <div className="stack">
            <Panel title="People you race" fold="s-foes" hint={foes.length}>
              {foes.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Driver</th>
                      <th className="r">Met</th>
                      <th className="r">You, them</th>
                    </tr>
                  </thead>
                  <tbody>
                    {foes.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <b>
                            <Who g={g} id={r.id} name={r.name} />
                          </b>
                          <br />
                          <small>
                            {r.car}, {r.home}. {bankWord(r)}.{r.caught ? ` Excluded in ${r.caught}.` : ''}
                            {r.grudge ? ' Remembers the protest.' : ''}
                            {r.away ? (r.away > 9000 ? ' Retired.' : ` Away until ${r.away}.`) : ''}
                          </small>
                        </td>
                        <td className="r">{r.met}</td>
                        <td className={`r ${r.met - r.beat > r.beat ? 'pos' : r.met - r.beat < r.beat ? 'neg' : ''}`}>
                          {r.met - r.beat}, {r.beat}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>Head-to-head records start with your first rally.</Empty>
              )}
              {foes.length > 0 && <small>Meetings in your class where at least one of you finished.</small>}
            </Panel>
            {mine.length > 0 && (
              <Panel title="Your tables">
                <table>
                  <tbody>
                    {mine.map((m) => (
                      <tr key={m.champ + m.cat}>
                        <td>
                          <button
                            type="button"
                            className="quiet"
                            style={{ textAlign: 'left' }}
                            onClick={() => {
                              setChamp(m.champ);
                              setPick(m.cat);
                            }}
                          >
                            {CHAMP_BY_ID[m.champ].short}
                          </button>
                          <br />
                          <small>{CAT_NAME[m.cat]}</small>
                        </td>
                        <td className="r">
                          P{m.pos} of {m.of}
                        </td>
                        <td className="r">{m.pts} pts</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
            <Panel title="Past champions" fold="s-won" hint={won.length || 'None yet'}>
              {won.length ? (
                <ul className="list">
                  {won.map((t) => (
                    <li key={t.season} className="row sb">
                      <span>
                        <b className={t.top[0].you ? 'pos' : ''}>{t.top[0].name}</b>
                        <br />
                        <small>
                          {t.season}, {t.top[0].pts} points
                        </small>
                      </span>
                      {t.you && (
                        <small>
                          You: P{t.you.pos} of {t.you.of}
                        </small>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Champions are crowned on January 1.</Empty>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
