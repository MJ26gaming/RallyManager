import { Drinks } from './Drinks';
import { car } from '../sim/core';
import { fmtShort } from '../sim/dates';
import { addTask, model } from '../sim/vehicles';
import { EFFORT, freeHours } from '../sim/tick';
import { COMP } from '../data/cars';
import { jobHours } from '../sim/workshop';
import { act, useGame } from './store';
import { Bar, Empty, num, Panel, Seg } from './bits';

export function WorkList({ fold }: { fold?: boolean }) {
  const g = useGame(),
    c = car(g);
  const week = Array.from({ length: 7 }, (_, i) => freeHours(g, g.day + 1 + i)).reduce((a, b) => a + b, 0);
  const has = (k: string) => g.tasks.some((t) => t.kind === k);
  const move = (i: number, d: number) =>
    act((s) => {
      const [t] = s.tasks.splice(i, 1);
      s.tasks.splice(i + d, 0, t);
    });
  return (
    <Panel
      title="Work list"
      fold={fold ? 'work' : undefined}
      hint={g.tasks.length ? `${g.tasks.length} job${g.tasks.length === 1 ? '' : 's'}` : 'Nothing queued'}
      side={<small>About {num(week)} hours free in the next week</small>}
    >
      <div>
        <small>Evenings and weekends given to rally</small>
        <br />
        <Seg
          label="Weekly effort"
          value={g.effort}
          options={(Object.keys(EFFORT) as (keyof typeof EFFORT)[]).map((id) => ({ id, label: EFFORT[id].name, title: EFFORT[id].note }))}
          onChange={(v) =>
            act((s) => {
              s.effort = v;
            })
          }
        />
        <br />
        <small>{EFFORT[g.effort].note}.</small>
      </div>
      {!g.rally && <Drinks g={g} from={30} />}
      {g.tasks.length + g.shop.length ? (
        <ul className="list">
          {g.tasks.map((t, i) => (
            <li key={t.id} className="tight">
              <div className="row sb">
                <span>{t.title}</span>
                <span className="row">
                  <button type="button" className="small" aria-label={`Move ${t.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button
                    type="button"
                    className="small"
                    aria-label={`Move ${t.title} down`}
                    disabled={i === g.tasks.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </button>
                  {['inspect', 'prep', 'practice', 'side', 'pitch', 'apply', 'favor', 'content'].includes(t.kind) && (
                    <button
                      type="button"
                      className="small"
                      aria-label={`Cancel ${t.title}`}
                      onClick={() =>
                        act((s) => {
                          s.tasks = s.tasks.filter((x) => x.id !== t.id);
                        })
                      }
                    >
                      Cancel
                    </button>
                  )}
                </span>
              </div>
              <Bar plain v={(t.done / t.hours) * 100} label={`${Math.round((t.done / t.hours) * 100)}% done`} />
              <small>
                {t.ready > g.day ? `Waiting until ${fmtShort(t.ready)}` : `${num(t.hours - t.done, 1)} of ${num(t.hours, 1)} hours left`}
              </small>
            </li>
          ))}
          {g.shop.map((s) => (
            <li key={s.id}>
              {COMP[s.comp].name}, {model(g.cars.find((x) => x.id === s.car)!).short}
              <br />
              <small>At the rally shop until {fmtShort(s.done)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nothing queued. Jobs run top to bottom as days pass.</Empty>
      )}
      {g.helpers
        ?.filter((h) => h.yes)
        .map((h) => (
          <small key={h.id}>
            <b>{g.people.find((p) => p.id === h.id)?.name}</b> is coming over on {fmtShort(h.day)}.
          </small>
        ))}
      <div className="row">
        <button type="button" className="small" disabled={!c || has('inspect')} onClick={() => act((s) => addTask(s, 'inspect'))}>
          Inspect car, {num(jobHours(g, 4), 1)} h
        </button>
        <button
          type="button"
          className="small"
          disabled={!c || has('prep') || !!c?.prep}
          onClick={() => act((s) => addTask(s, 'prep'))}
          title="Cuts mechanical trouble at the next event"
        >
          {c?.prep ? 'Car prepared' : `Prepare car, ${num(jobHours(g, 9), 1)} h`}
        </button>
        <button type="button" className="small" disabled={has('practice')} onClick={() => act((s) => addTask(s, 'practice'))}>
          Practice notes, 6 h
        </button>
        <button
          type="button"
          className="small"
          disabled={has('fit')}
          title="Builds stamina, so long stages tire you less"
          onClick={() => act((s) => addTask(s, 'fit'))}
        >
          Get fitter, 6 h
        </button>
        <button type="button" className="small" disabled={has('side')} onClick={() => act((s) => addTask(s, 'side'))}>
          Side work, 8 h
        </button>
      </div>
    </Panel>
  );
}
