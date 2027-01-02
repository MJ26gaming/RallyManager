import { Drinks } from '../Drinks';
import { COMP, COMPS, type CompKey } from '../../data/cars';
import { car } from '../../sim/core';
import { bankWord } from '../../sim/purse';
import { callIn, LEND, lendHand, nextDoor, owesYou, theyNeed } from '../../sim/pit';
import { eventOf } from '../../sim/plan';
import * as R from '../../sim/rally';
import type { GameState, SvcTask } from '../../sim/types';
import { act } from '../store';
import { Word } from '../Word';
import { Bar, CardTable, money, num, Panel, Seg, Stat } from '../bits';
import { Who } from '../RivalCard';
import { KNACK } from '../../sim/knack';
import { clockAt, serviceName, spell } from '../../sim/night';
import { StageCard } from './Stage';

function NextDoor({ g }: { g: GameState }) {
  const n = nextDoor(g),
    s = g.rally!.svc!;
  if (!n) return null;
  const job = theyNeed(g),
    owed = owesYou(g);
  return (
    <div className="note board row sb">
      <span>
        <b>
          <Who g={g} id={n.rival.id} name={n.rival.name} />
        </b>{' '}
        is parked next to you with a {n.rival.car}.{' '}
        {n.racer.out
          ? 'They are out, and eating your chips.'
          : s.mate
            ? 'They are under your car.'
            : s.lent
              ? 'They will remember that.'
              : job
                ? `They have ${job}.`
                : owed
                  ? 'They owe you one.'
                  : 'They have it under control.'}
        {n.rival.grudge ? ' They have not forgotten the protest.' : ''} <small>{bankWord(n.rival)}.</small>
      </span>
      <span className="row">
        {job && !s.lent && (
          <button type="button" className="small" disabled={s.minutes <= LEND + 4} onClick={() => act(lendHand)}>
            Help them, {LEND} min
          </button>
        )}
        {owed && !s.mate && (
          <button type="button" className="small" onClick={() => act(callIn)}>
            Call in the favor
          </button>
        )}
      </span>
    </div>
  );
}
export function Service({ g }: { g: GameState }) {
  const r = g.rally!,
    s = r.svc!,
    ws = R.workers(g),
    plan = R.servicePlan(g),
    over = plan.some((p) => p.total > s.minutes),
    c = car(g, R.entryOf(g).car)!,
    nt = s.night,
    scale = Math.max(nt ? s.minutes : s.minutes * 1.15, ...plan.map((p) => p.total)),
    sleep = nt ? R.sleepPlan(g) : null,
    mins = (n: number) => (nt ? spell(n) : `${n} min`),
    ev = eventOf(g, R.entryOf(g)),
    name = serviceName(ev, R.entryOf(g).level, s.idx),
    lift = sleep ? Math.round(R.sleepFatigue(g, sleep.you)) : 0;
  return (
    <>
      <StageCard g={g} />
      <Panel
        title={nt ? 'Overnight service' : name}
        side={
          nt ? (
            <small>
              In at {clockAt(nt.start)}, out at {clockAt(nt.out)}
            </small>
          ) : (
            <span className="clockbox">{s.minutes}:00</span>
          )
        }
      >
        {!nt && <Drinks g={g} />}
        {nt && sleep && (
          <>
            <p>
              Whatever you do not work, you sleep.
              {r.crew.length + (r.hands ?? 0) === 0
                ? ' With no crew, every job here comes out of your night.'
                : ' Hand jobs to the crew and you can go to bed, but a short night costs them too.'}
              {nt.site ? ' You are sleeping next to the car, so there is no drive to a bed.' : ''}
            </p>
            <div className="stats">
              <Stat
                label="You would sleep"
                value={`${num(sleep.you, 1)} h`}
                bad={sleep.you < 4}
                note={sleep.you >= 7 ? 'A full night' : sleep.you >= 5 ? 'Enough' : 'You will feel it on the stages'}
              />
              <Stat
                label="Fatigue tomorrow"
                value={num(Math.max(0, Math.min(100, g.fatigue + lift)))}
                note={`${Math.round(g.fatigue)} now`}
                bad={g.fatigue + lift > 45}
              />
              <Stat
                label="Your co-driver sleeps"
                value={`${num(sleep.co, 1)} h`}
                bad={sleep.co < 5}
                note={sleep.co < 5 ? 'Worse notes tomorrow' : undefined}
              />
            </div>
          </>
        )}
        <p>
          {r.ranFrom !== undefined && 'Your crew has suggested a plan. Change anything you like. '}People work at the same time, each down
          the list in order. Times are estimates and can run a third longer.{' '}
          {!nt && (r.lateMin ?? 0) > 0 && `You are ${r.lateMin} minutes late on this leg. `}
          {s.overrun === 'penalty' && `More than ${R.MAX_LATE} minutes late in a leg and you are out.`}
        </p>
        {s.tasks.some((t) => t.spare && !r.spares[t.comp!]) && (
          <p>
            <b>
              {R.donors(g).length
                ? `${R.donors(g).length} other ${R.donors(g).length === 1 ? 'team runs a car' : 'teams run cars'} that share${R.donors(g).length === 1 ? 's' : ''} parts with yours`
                : 'Nobody else here runs a car like yours'}
            </b>
            {R.donors(g).some((x) => x.out)
              ? `, and ${R.donors(g).filter((x) => x.out).length} of them ${R.donors(g).filter((x) => x.out).length === 1 ? 'is' : 'are'} already out`
              : ''}
            . Asking around for a part works about {Math.round(R.scroungeOdds(g) * 100)}% of the time.
          </p>
        )}
        <NextDoor g={g} />
        <div className="timeline">
          {plan.map(({ w, ts, total }) => (
            <div key={w.id}>
              <span>
                <Word text={w.knack && `${w.name}: ${KNACK[w.knack].name}`}>{w.name}</Word>
              </span>
              <div
                className="tl"
                role="img"
                aria-label={nt ? `${spell(total)} of work, ${sleep![w.id]} hours of sleep` : `${total} of ${s.minutes} minutes`}
              >
                {ts.map((t) => (
                  <i
                    key={t.id}
                    className={total > s.minutes ? 'over' : ''}
                    style={{ width: `${(R.taskMinutes(t, w) / scale) * 100}%` }}
                    title={t.label}
                  >
                    {t.label}
                  </i>
                ))}
                <span
                  style={{
                    position: 'absolute',
                    left: `${(s.minutes / scale) * 100}%`,
                    top: 0,
                    bottom: 0,
                    width: 2,
                    background: 'var(--red-fill)',
                  }}
                />
              </div>
              <span className={`r ${total > s.minutes || (sleep && sleep[w.id] < 4) ? 'neg' : ''}`}>
                {sleep ? (
                  <>
                    {total ? spell(total) : 'In bed'}
                    <br />
                    <small>{num(sleep[w.id], 1)} h sleep</small>
                  </>
                ) : (
                  `${total} min`
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="row">
          <button type="button" onClick={() => act(R.autoAssign)}>
            Suggest a plan
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() =>
              act((x) => {
                for (const t of x.rally!.svc!.tasks) t.who = null;
              })
            }
          >
            Clear
          </button>
        </div>
        {nt && <NightJobs g={g} />}
        {!nt &&
          (['must', 'should', 'fine'] as const).map((lv) => {
            const ts = R.byNeed(g, lv),
              ok = lv === 'fine' ? COMPS.filter((k) => !s.tasks.some((t) => t.comp === k)) : [];
            return (
              <section key={lv} className={`need ${lv}`}>
                <h3>{{ must: 'Needs doing', should: 'Worth doing if there is time', fine: 'Fine as it is' }[lv]}</h3>
                {ok.length > 0 && <p>{ok.map((k) => `${COMP[k].name} ${Math.round(c.comps[k].known)}`).join(', ')}.</p>}
                {ts.length > 0 && (
                  <CardTable>
                    <thead>
                      <tr>
                        <th>Job</th>
                        <th>Condition</th>
                        <th>Spares</th>
                        <th>Who</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ts.map((t) => {
                        const n = t.comp ? (r.spares[t.comp] ?? 0) : 0;
                        return (
                          <tr key={t.id}>
                            <td>
                              <b>{t.label}</b>
                              <br />
                              <small>
                                {R.need(g, t).why}. {mins(t.min)}.
                              </small>
                            </td>
                            <td>{t.comp && <Bar v={c.comps[t.comp].known} err={c.comps[t.comp].err} />}</td>
                            <td>
                              {t.spare ? (
                                n ? (
                                  <>
                                    {n} kit{n > 1 ? 's' : ''}
                                    {R.fromVan(r, t.comp!) && (
                                      <>
                                        <br />
                                        <small>In their van, {money(R.vanPrice(g, t.comp!))}</small>
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="small"
                                    disabled={s.asked.includes(t.comp as CompKey)}
                                    onClick={() => act((x) => R.scrounge(x, t.comp!))}
                                  >
                                    {s.asked.includes(t.comp as CompKey) ? 'None around' : `Ask, ${R.askMinutes(g)} min`}
                                  </button>
                                )
                              ) : t.comp ? (
                                'Not needed'
                              ) : (
                                ''
                              )}
                            </td>
                            <td>
                              <select
                                aria-label={`Who does: ${t.label}`}
                                value={t.who ?? ''}
                                disabled={t.spare && !n}
                                onChange={(x) => act((y) => R.assign(y, t.id, x.target.value || null))}
                              >
                                <option value="">Nobody</option>
                                {(t.kind === 'rest' ? ws.filter((w) => w.id === 'you') : ws).map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name}, {mins(R.taskMinutes(t, w))}
                                    {R.suits(w, t) ? ', their thing' : ''}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </CardTable>
                )}
                {!ts.length && !ok.length && <small>{lv === 'must' ? 'Nothing. The car can leave as it is.' : 'Nothing.'}</small>}
              </section>
            );
          })}
        {!nt && (
          <div className="row">
            <span>If a job runs over:</span>
            <Seg
              label="If a job runs over"
              value={s.overrun}
              options={[
                { id: 'leave', label: 'Leave it unfinished' },
                { id: 'penalty', label: 'Finish it, 10 s a minute' },
              ]}
              onChange={(v) =>
                act((x) => {
                  x.rally!.svc!.overrun = v;
                })
              }
            />
          </div>
        )}
        <div className="dock">
          <button type="button" className="go" onClick={() => act(R.doService)}>
            {nt
              ? plan.some((p) => p.ts.length)
                ? 'Work, then sleep'
                : 'Go to bed'
              : over
                ? 'Start anyway'
                : plan.some((p) => p.ts.length)
                  ? 'Start work'
                  : 'Skip service'}
          </button>
        </div>
      </Panel>
    </>
  );
}
/** One row for each part of the car, with every way of fixing it in the same menu. */
function NightJobs({ g }: { g: GameState }) {
  const r = g.rally!,
    s = r.svc!,
    ws = R.workers(g),
    c = car(g, R.entryOf(g).car)!;
  const row = (key: string, ts: SvcTask[]) => {
    const k = ts[0].comp,
      mine = ts.find((t) => t.who),
      n = k ? (r.spares[k] ?? 0) : 0,
      head = ts.find((t) => t.kind === 'big') ?? ts[0],
      name = k ? COMP[k].name : head.label;
    const pick = (v: string) =>
      act((x) => {
        for (const t of ts) R.assign(x, t.id, null);
        if (v) {
          const [id, who] = v.split('|');
          R.assign(x, id, who);
        }
      });
    return (
      <tr key={key}>
        <td>
          <b>{name}</b>
          <br />
          <small>{R.need(g, head).why}.</small>
        </td>
        <td>{k && <Bar v={c.comps[k].known} err={c.comps[k].err} />}</td>
        <td>
          {k &&
            (n ? (
              <>
                {n} kit{n > 1 ? 's' : ''}
                {R.fromVan(r, k) && (
                  <>
                    <br />
                    <small>In their van, {money(R.vanPrice(g, k))}</small>
                  </>
                )}
              </>
            ) : (
              <button type="button" className="small" disabled={s.asked.includes(k)} onClick={() => act((x) => R.scrounge(x, k))}>
                {s.asked.includes(k) ? 'None around' : `Ask, ${R.askMinutes(g)} min`}
              </button>
            ))}
        </td>
        <td>
          <select aria-label={`Tonight: ${name}`} value={mine ? `${mine.id}|${mine.who}` : ''} onChange={(x) => pick(x.target.value)}>
            <option value="">Leave it</option>
            {ts
              .filter((t) => !t.spare || n)
              .map((t) => (
                <optgroup key={t.id} label={k ? t.label : 'Who'}>
                  {ws.map((w) => (
                    <option key={w.id} value={`${t.id}|${w.id}`}>
                      {w.name}, {spell(R.taskMinutes(t, w))}
                      {R.suits(w, t) ? ', their thing' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
          {mine && (
            <small>
              <br />
              {k ? `${mine.label}, ` : ''}
              {spell(
                R.taskMinutes(
                  mine,
                  ws.find((w) => w.id === mine.who)!,
                ),
              )}
            </small>
          )}
        </td>
      </tr>
    );
  };
  const rows = [
    ...COMPS.map((k) => ({ key: k as string, ts: s.tasks.filter((t) => t.comp === k) })),
    ...s.tasks.filter((t) => !t.comp).map((t) => ({ key: t.id, ts: [t] })),
  ]
    .filter((x) => x.ts.length)
    .map((x) => ({ ...x, lv: R.need(g, x.ts.find((t) => t.kind === 'big') ?? x.ts[0]).level }));
  const list = (lv: R.Need) => (
      <CardTable>
        <thead>
          <tr>
            <th>Part</th>
            <th>Condition</th>
            <th>Spares</th>
            <th>Tonight</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((x) => x.lv === lv)
            .sort((a, b) => (a.ts[0].comp ? c.comps[a.ts[0].comp].known : 101) - (b.ts[0].comp ? c.comps[b.ts[0].comp].known : 101))
            .map((x) => row(x.key, x.ts))}
        </tbody>
      </CardTable>
    ),
    has = (lv: R.Need) => rows.some((x) => x.lv === lv),
    rest = COMPS.filter((k) => !rows.some((x) => x.key === k));
  return (
    <>
      <section className="need must">
        <h3>Needs doing</h3>
        {has('must') ? list('must') : <small>Nothing. You could all just go to bed.</small>}
      </section>
      {has('should') && (
        <section className="need should">
          <h3>Worth doing if somebody is awake</h3>
          {list('should')}
        </section>
      )}
      {(has('fine') || rest.length > 0) && (
        <section className="need fine">
          <details>
            <summary>Fine as it is</summary>
            {rest.length > 0 && <p>{rest.map((k) => `${COMP[k].name} ${Math.round(c.comps[k].known)}`).join(', ')}.</p>}
            {has('fine') && list('fine')}
          </details>
        </section>
      )}
    </>
  );
}
