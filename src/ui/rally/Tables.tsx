import { speedOf } from '../../sim/seeding';
import { sfText } from '../Speed';
import { weekendClass } from '../../sim/tech';
import { useState } from 'react';
import { eventOf } from '../../sim/plan';
import * as R from '../../sim/rally';
import type { GameState } from '../../sim/types';
import { Empty, Seg } from '../bits';
import { Who } from '../RivalCard';
import { nightAfter, serviceName } from '../../sim/night';

export function Ladder({ g }: { g: GameState }) {
  const r = g.rally!,
    e = R.entryOf(g),
    ev = eventOf(g, e),
    quick = R.speedFactors(g),
    out: React.ReactNode[] = [];
  r.stages.forEach((s, i) => {
    if (i && r.stages[i - 1].loop !== s.loop) {
      const n = r.stages[i - 1].loop;
      out.push(
        <li key={`s${n}`} className={`svc ${r.next > i || (r.next === i && r.phase !== 'service') ? 'past' : ''}`}>
          <span>{serviceName(ev, e.level, n)}</span>
          <span>{nightAfter(ev, e.level, n) ? 'until morning' : `${ev.services[n]} min`}</span>
        </li>,
      );
    }
    const x = r.results[i];
    out.push(
      <li key={s.n} className={`${i === r.next && !['service', 'finish'].includes(r.phase) ? 'now' : ''} ${s.night ? 'night' : ''}`}>
        <b>SS{s.n}</b>
        <span>
          {s.name}
          <br />
          <small>
            {s.miles} mi, {s.surface}
            {s.night ? ', dark' : ''}
            {s.chicane ? ', chicane' : ''}
            {R.ruts(s) ? ', rutted' : ''}
          </small>
        </span>
        <span className="r">
          {x ? (
            x.time === null ? (
              x.note === 'missed' ? (
                'Missed'
              ) : x.note === 'cancelled' ? (
                'Cancelled'
              ) : (
                'Out'
              )
            ) : (
              <>
                {R.clock(x.time)}
                <br />
                <small>
                  {x.note === 'given' ? 'Given' : `P${x.pos}`}
                  {x.note === 'given' ? '' : `, SF ${R.sf(quick.stages[i]?.get('you'))}`}
                </small>
              </>
            )
          ) : (
            ''
          )}
        </span>
      </li>,
    );
  });
  return (
    <>
      <ol className="ladder">{out}</ol>
      <small>Stage names and lengths are generated. The total matches the event.</small>
    </>
  );
}
/** Nobody has driven yet, so this is the order they leave in. */
function StartList({ g, ids }: { g: GameState; ids: string[] }) {
  const r = g.rally!,
    order = r.order ?? [];
  if (!order.length) return <Empty>{ids.length} starters.</Empty>;
  const rows = order.map((id, i) => ({ id, i })).filter((x) => ids.includes(x.id)),
    me = rows.findIndex((x) => x.id === 'you');
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Start</th>
            <th>Driver</th>
            <th className="r">
              <abbr title="Speed factor">SF</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((_, k) => k < 5 || Math.abs(k - me) <= 2)
            .map(({ id, i }) => {
              const x = r.field.find((y) => y.id === id),
                s = speedOf(g, id);
              return (
                <tr key={id} className={id === 'you' ? 'you' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    <Who g={g} id={id} name={x?.name ?? g.driver} />
                    {x && (
                      <>
                        <br />
                        <small>{x.car}</small>
                      </>
                    )}
                  </td>
                  <td className="r">{s.seed ? sfText(s) : ''}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <small>Seeded by speed factor, fastest first. Anybody without one starts at the back.</small>
    </>
  );
}
export function Standings({ g }: { g: GameState }) {
  const r = g.rally!,
    [view, setView] = useState<'cls' | 'all' | 'stage'>('cls'),
    quick = R.speedFactors(g),
    k = r.results.length - 1,
    stage = view === 'stage' && k >= 0,
    every = R.standings(g, view === 'cls' ? weekendClass(g) : undefined),
    on = new Map<string, number | null>([...r.field.map((x) => [x.id, x.times[k] ?? null] as const), ['you', r.results[k]?.time ?? null]]),
    // The last stage is everybody who got through it, quickest first. The rest of the time it is the rally.
    rows = stage
      ? every
          .map((x) => ({ ...x, time: on.get(x.id) ?? null }))
          .filter((x) => x.time !== null)
          .sort((a, b) => a.time! - b.time!)
      : every,
    me = rows.findIndex((x) => x.you),
    lead = rows[0]?.time ?? 0;
  const show = rows.map((x, i) => ({ x, i })).filter(({ i }) => i < 5 || (me >= 0 && Math.abs(i - me) <= 2)),
    fast = (id: string) => (stage ? quick.stages[k].get(id) : quick.event(id)),
    some = rows.some((x) => fast(x.id));
  return (
    <>
      <Seg
        label="Standings"
        value={view}
        options={[
          { id: 'cls', label: 'Class' },
          { id: 'all', label: 'Overall' },
          ...(k >= 0 ? [{ id: 'stage' as const, label: `SS${r.results[k].n}` }] : []),
        ]}
        onChange={(v) => setView(v as typeof view)}
      />
      {r.results.length ? (
        rows.length ? (
          <table>
            <thead>
              <tr>
                <th></th>
                <th>Driver</th>
                {some && (
                  <th className="r">
                    <abbr title="Speed factor">SF</abbr>
                  </th>
                )}
                <th className="r">Time</th>
              </tr>
            </thead>
            <tbody>
              {show.map(({ x, i }) => (
                <tr key={x.name + i} className={x.you ? 'you' : ''}>
                  <td>{x.time === null ? '' : i + 1}</td>
                  <td>
                    <Who g={g} id={x.id} name={x.name} />
                    <br />
                    <small>{x.car}</small>
                  </td>
                  {some && <td className="r">{fast(x.id) ? R.sf(fast(x.id)) : ''}</td>}
                  <td className="r">
                    {x.time === null ? (x.dq ? 'Excluded' : 'Out') : i === 0 ? R.clock(x.time) : `+${R.clock(x.time - lead)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Nobody got through it.</Empty>
        )
      ) : (
        <StartList g={g} ids={every.map((x) => x.id)} />
      )}
      {k >= 0 && (
        <small>
          {some
            ? 'SF is speed factor: 50 is the average of everybody here, in any class.'
            : stage
              ? 'No speed factors for this stage. It was too short, or everybody was given a time.'
              : 'Speed factors for the rally start after four stages that count.'}
        </small>
      )}
      {r.penalties > 0 && !stage && <small>Includes {r.penalties} seconds of road penalties.</small>}
    </>
  );
}
