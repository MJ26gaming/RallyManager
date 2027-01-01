import { useState } from 'react';
import { fmtShort, yearOf } from '../sim/dates';
import { FEAT_GROUPS, FEATS, featRows, nearest, type FeatRow } from '../sim/feats';
import { useGame } from './store';
import { Bar, Empty, money, num, Panel, Seg } from './bits';

function Row({ r }: { r: FeatRow }) {
  const show = (v: number) => (r.f.cash ? money(v) : num(v)),
    done = r.day !== undefined;
  return (
    <li>
      <span className={`mark ${done ? 'y' : ''}`} aria-hidden="true">
        {done ? '✓' : ''}
      </span>
      <span>
        {r.f.name}
        <br />
        <small>{r.f.how}</small>
      </span>
      {done ? (
        <small>{r.day! < 0 ? 'Earlier' : `${fmtShort(r.day!)}, ${yearOf(r.day!)}`}</small>
      ) : r.f.of > 1 ? (
        <span className="far">
          <Bar plain v={r.share * 100} label={`${show(r.have)} of ${show(r.f.of)}`} />
          <small>
            {show(r.have)} of {show(r.f.of)}
          </small>
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}
/** A short list for the Driver page. */
export function NextFeats({ n }: { n: number }) {
  const g = useGame();
  return (
    <ul className="list steps">
      {nearest(g, n).map((r) => (
        <Row key={r.f.id} r={r} />
      ))}
    </ul>
  );
}
export function Achievements() {
  const g = useGame(),
    rows = featRows(g),
    [show, setShow] = useState<'next' | 'done' | 'all'>('all'),
    done = rows.filter((r) => r.day !== undefined),
    hidden = rows.filter((r) => r.f.secret && r.day === undefined).length;
  const list = show === 'done' ? [...done].sort((a, b) => b.day! - a.day!) : nearest(g, 12);
  return (
    <>
      <Panel>
        <div className="row sb">
          <span>
            <b>
              {done.length} of {FEATS.length}.
            </b>{' '}
            They pay nothing and change nothing.{hidden ? ` ${hidden} are not listed until they happen to you.` : ''}
          </span>
          <Seg
            label="Which achievements"
            value={show}
            options={[
              { id: 'all', label: 'All' },
              { id: 'next', label: 'Closest' },
              { id: 'done', label: 'Done' },
            ]}
            onChange={setShow}
          />
        </div>
      </Panel>
      {show === 'all' ? (
        <div className="feats">
          {FEAT_GROUPS.map((k) => {
            const mine = rows.filter((r) => r.f.group === k && (!r.f.secret || r.day !== undefined)),
              n = mine.filter((r) => r.day !== undefined).length,
              secret = k === 'Bad days';
            return (
              <Panel
                key={k}
                title={k}
                fold={`f-${k}`}
                hint={secret ? `${n} so far` : `${n} of ${mine.length}`}
                side={<small>{secret ? `${n} so far` : `${n} of ${mine.length}`}</small>}
              >
                {mine.length ? (
                  <ul className="list steps">
                    {mine.map((r) => (
                      <Row key={r.f.id} r={r} />
                    ))}
                  </ul>
                ) : (
                  <Empty>Nothing yet. Give it time.</Empty>
                )}
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel title={show === 'done' ? 'Done, newest first' : 'Closest to done'}>
          {list.length ? (
            <ul className="list steps">
              {list.map((r) => (
                <Row key={r.f.id} r={r} />
              ))}
            </ul>
          ) : (
            <Empty>
              {show === 'done' ? 'Nothing yet. Buying a car is a start.' : 'There is nothing left to do here. Go rallying anyway.'}
            </Empty>
          )}
        </Panel>
      )}
    </>
  );
}
