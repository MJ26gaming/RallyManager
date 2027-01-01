import { useEffect, useState } from 'react';
import { COMP, COMPS } from '../data/cars';
import { nameCar } from '../sim/build';
import { yearOf } from '../sim/dates';
import { lifeOf, routine, spanWord, when } from '../sim/story';
import type { Car } from '../sim/types';
import { carName, carValue } from '../sim/vehicles';
import { act, set, toast, useGame } from './store';
import { count, Empty, money, num, Panel, Seg, signed, Stat } from './bits';

/** What the two of you have been through. */
export function CarStory({ c }: { c: Car }) {
  const g = useGame(),
    l = lifeOf(g, c),
    [all, setAll] = useState<'story' | 'all'>('story'),
    [name, setName] = useState(c.nick);
  useEffect(() => setName(c.nick), [c.id, c.nick]);
  const save = () => {
    if (
      name.trim() !== c.nick &&
      act((s) => {
        nameCar(s, c.id, name);
        return true;
      })
    )
      toast(name.trim() ? `It is called ${name.trim()} now` : 'Name removed');
  };
  const lines = [...c.history].reverse().filter((h) => all === 'all' || !routine(h.text)),
    years = [...new Set(lines.map((h) => yearOf(h.day)))],
    worth = carValue(c),
    [old, setOld] = useState(false),
    shown = old ? years : years.slice(0, 2);
  const report = (day: number, text: string) => l.reports.find((r) => text.includes(r.name) && day >= r.start && day <= r.start + 9);
  return (
    <>
      <Panel title={c.nick || carName(c)} side={<small>{c.nick ? carName(c) : 'No name yet'}</small>}>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="f" style={{ flex: 1 }}>
            Name
            <input value={name} maxLength={24} placeholder="Most of them get one eventually" onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" disabled={name.trim() === c.nick}>
            Save name
          </button>
        </form>
        <div className="stats">
          <Stat label={l.paid > 0 ? 'Yours for' : 'In this career'} value={spanWord(l.days)} />
          <Stat
            label="Rallies"
            value={l.starts}
            note={l.starts ? `${l.fins} finished${l.crashes ? `, ${l.crashes} big crash${l.crashes === 1 ? '' : 'es'}` : ''}` : undefined}
          />
          <Stat label="Stage miles" value={num(l.miles)} />
          <Stat
            label="Your hours"
            value={l.hours === undefined ? 'Not counted' : num(l.hours)}
            note={l.since !== undefined ? `Since ${when(l.since)}` : undefined}
          />
          <Stat
            label={l.paid > 0 ? 'All the money in it' : 'Spent on it since'}
            value={money(l.into)}
            note={l.paid ? `${money(l.paid)} to buy` : undefined}
          />
          <Stat label="Would sell for" value={money(worth)} />
        </div>
        {(l.miles >= 1 || l.best) && (
          <p>
            {l.paid > 0 &&
              (l.into > worth
                ? `You would lose ${money(l.into - worth)} on it today, or ${money((l.into - worth) / Math.max(1, l.miles))} for each stage mile. `
                : `You would come out ${money(worth - l.into)} ahead if you sold it today. `)}
            {l.best && `Its best day was P${l.best.pos} of ${l.best.of} at ${l.best.name}, ${l.best.season}.`}
          </p>
        )}
      </Panel>
      <Panel
        title="History"
        side={
          <Seg
            label="History shown"
            value={all}
            options={[
              { id: 'story', label: 'The story' },
              { id: 'all', label: `Everything, ${c.history.length}` },
            ]}
            onChange={setAll}
          />
        }
      >
        {c.before && (
          <p className="soft">
            {count(c.before.events, 'rally', 'rallies')} and {count(c.before.owners, 'owner')} before you.
          </p>
        )}
        {shown.map((y) => (
          <div key={y} className="life">
            <b>{y}</b>
            <ul className="list">
              {lines
                .filter((h) => yearOf(h.day) === y)
                .map((h, i) => {
                  const r = report(h.day, h.text);
                  return (
                    <li key={i} className={h.day < c.bought ? 'soft' : ''}>
                      <small>{when(h.day).split(',')[0]}</small>
                      {r ? (
                        <button type="button" className="quiet" onClick={() => set({ report: r.id })}>
                          {h.text}
                        </button>
                      ) : (
                        <span>{h.text}</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        {years.length > shown.length && (
          <button type="button" className="quiet" onClick={() => setOld(true)}>
            Back to {years[years.length - 1]}
          </button>
        )}
      </Panel>
    </>
  );
}
/** What the years did to it. */
export function ThenNow({ c }: { c: Car }) {
  return (
    <Panel title="Then and now" fold="g-then" hint={c.fresh ? `Since ${when(c.bought)}` : 'Not recorded'}>
      {c.fresh ? (
        <table>
          <thead>
            <tr>
              <th>Part</th>
              <th className="r">When you got it</th>
              <th className="r">Today</th>
              <th className="r">Change</th>
            </tr>
          </thead>
          <tbody>
            {COMPS.map((k) => {
              const was = c.fresh![k],
                now = Math.round(c.comps[k].known);
              return (
                <tr key={k}>
                  <td>{COMP[k].name}</td>
                  <td className="r">{was}</td>
                  <td className="r">{now}</td>
                  <td className={`r ${now - was < -10 ? 'neg' : now - was > 10 ? 'pos' : 'soft'}`}>
                    {now === was ? 'Same' : signed(now - was)}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td>Out of straight</td>
              <td className="r">{Math.round(c.fresh.twist)}</td>
              <td className="r">{Math.round(c.twist)}</td>
              <td className={`r ${c.twist - c.fresh.twist > 4 ? 'neg' : 'soft'}`}>
                {Math.round(c.twist) === Math.round(c.fresh.twist) ? 'Same' : signed(Math.round(c.twist) - Math.round(c.fresh.twist))}
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <Empty>You got this one before anybody was writing it down.</Empty>
      )}
    </Panel>
  );
}
/** Cars that are somebody else's now. */
export function GoneCars() {
  const g = useGame(),
    xs = [...(g.gone ?? [])].reverse();
  if (!xs.length) return null;
  return (
    <Panel title="Cars you used to own" fold="k-gone" hint={xs.length}>
      <ul className="list">
        {xs.map((x) => (
          <li key={x.id}>
            <b>{x.nick ? `${x.nick}, ${x.name}` : x.name}</b>
            <p>
              {spanWord(x.sold - x.bought)}, {count(x.starts, 'rally', 'rallies')}, {num(x.miles)} stage miles
              {x.hours ? ` and ${num(x.hours)} hours under it` : ''}. {x.best ? `Best: ${x.best}. ` : ''}Sold to {x.to} for {money(x.got)}
              {x.into > 0 ? `, after ${money(x.into)}` : ''}.
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
