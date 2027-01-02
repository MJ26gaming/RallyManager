import { PLACES, type HomePlace } from '../../data/workshop';
import { HOMES } from '../../sim/workshop';
import { useEffect, useMemo, useRef, useState } from 'react';
import { JOBS, COST_INDEX } from '../../data/constants';
import { CITIES, cityOf, road } from '../../data/geo';
import { EVENTS } from '../../data/events';
import { DEFAULT_SETUP, DIFFICULTY, newGame, type Level, type Setup } from '../../sim/newgame';
import { fmtFull } from '../../sim/dates';
import { SCENARIOS, SCENARIO_BY_ID } from '../../data/scenarios';
import { Earlier } from '../Keep';
import { deleteGame, importGame, listGames, loadGame, type SaveInfo } from '../db';
import { openGame, toast } from '../store';
import { Brief, useSpot } from '../Playtest';
import { Look, money, Panel, Seg } from '../bits';

export function Title() {
  const [saves, setSaves] = useState<SaveInfo[] | null>(null),
    [making, setMaking] = useState(false),
    [del, setDel] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState<string | null>(null);
  const refresh = () => void listGames().then(setSaves, () => setSaves([]));
  useEffect(refresh, []);
  if (making) return <Create onBack={() => setMaking(false)} />;
  return (
    <div className="title">
      <div className="left">
        <h1>Privateer</h1>
        <p>
          You have a job, a little money, a few days off and a car that was never meant for this. Run an amateur stage rally team across
          North America, and try to be at work on Monday.
        </p>
        <Brief />
      </div>
      <div className="right">
        <button type="button" className="go" onClick={() => setMaking(true)}>
          Start a new career
        </button>
        <button type="button" onClick={() => file.current!.click()}>
          Import a save file
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              openGame(await importGame(f));
            } catch (err) {
              toast((err as Error).message, true);
            }
          }}
        />
        <h2>Saved careers</h2>
        {saves === null ? (
          <p className="soft">Looking for saves</p>
        ) : !saves.length ? (
          <p className="empty">Nothing saved in this browser yet.</p>
        ) : (
          <ul className="list">
            {saves.map((s) => (
              <li key={s.id} className="row sb">
                <div>
                  <b>{s.name}</b>
                  <br />
                  <small>
                    {s.driver}, {cityOf(s.home).name}. {fmtFull(s.day)}. {money(s.cash)}, {s.events} event{s.events === 1 ? '' : 's'}
                  </small>
                </div>
                <div className="row">
                  <button
                    type="button"
                    onClick={async () => {
                      const g = await loadGame(s.id).catch(() => null);
                      if (g) return openGame(g);
                      setBad(s.id);
                      toast('That save could not be read.', true);
                    }}
                  >
                    Continue
                  </button>
                  {bad === s.id && <Earlier id={s.id} />}
                  {del === s.id ? (
                    <button
                      type="button"
                      className="danger"
                      onClick={async () => {
                        await deleteGame(s.id);
                        setDel(null);
                        refresh();
                      }}
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button type="button" className="quiet" onClick={() => setDel(s.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Look />
      </div>
    </div>
  );
}

const LEVELS: { id: Level; label: string }[] = [
  { id: 'novice', label: 'Novice' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'experienced', label: 'Experienced' },
];
/** Pay and living costs for a job in a given city. Kansas City is the reference. */
function localPay(jobId: string, home: string) {
  const j = JOBS.find((x) => x.id === jobId)!,
    ci = COST_INDEX[cityOf(home).state] ?? 1,
    w = 0.5 + 0.5 * ci,
    r = (x: number, n: number) => Math.round(x / n) * n;
  return {
    salary: r(j.salary * w, 500),
    takeHome: r(j.takeHome * w, 25),
    living: r(j.living * (0.25 + 0.75 * ci), 25),
    pto: j.pto,
    flex: j.flex,
  };
}
function Create({ onBack }: { onBack: () => void }) {
  useSpot('career setup');
  const [s, setS] = useState<Setup>({ ...DEFAULT_SETUP, gradual: true }),
    [q, setQ] = useState('Kansas City, MO'),
    [open, setOpen] = useState(false),
    [more, setMore] = useState(false);
  const up = (p: Partial<Setup>) => setS((x) => ({ ...x, ...p }));
  const city = cityOf(s.home);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return CITIES.filter((c) => `${c.name}, ${c.state}`.toLowerCase().includes(t))
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(t)) - Number(a.name.toLowerCase().startsWith(t)) || b.pop - a.pop)
      .slice(0, 8);
  }, [q]);
  const near = useMemo(() => EVENTS.map((e) => ({ e, r: road(s.home, e.id) })).sort((a, b) => a.r.miles - b.r.miles), [s.home]);
  const n = (k: 'salary' | 'takeHome' | 'living' | 'savings' | 'pto', label: string, max: number, note?: string) => (
    <label className="f">
      {label}
      <input
        type="number"
        min={0}
        max={max}
        value={s[k]}
        onChange={(e) => up({ [k]: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) })}
      />
      {note && <small>{note}</small>}
    </label>
  );
  const sc = s.scenario ? SCENARIO_BY_ID[s.scenario] : undefined;
  const left = s.takeHome - s.living;
  return (
    <form
      className="setup"
      onSubmit={(e) => {
        e.preventDefault();
        openGame(newGame(s));
      }}
    >
      <div className="head">
        <div>
          <h1>New career</h1>
          <p>Pick a story and start, or change anything first. All money is in US dollars.</p>
        </div>
        <button type="button" className="quiet" onClick={onBack}>
          Back
        </button>
      </div>
      <Panel title="Where the story starts">
        <div className="pickjob">
          {[null, ...SCENARIOS].map((x) => (
            <button
              key={x?.id ?? 'custom'}
              type="button"
              aria-pressed={(s.scenario ?? 'custom') === (x?.id ?? 'custom')}
              onClick={() => {
                const n: Setup = { ...DEFAULT_SETUP, ...x?.setup, scenario: x?.id, gradual: s.gradual };
                setS(n);
                const h = cityOf(n.home);
                setQ(`${h.name}, ${h.state}`);
              }}
            >
              <h3>{x?.name ?? 'Custom career'}</h3>
              <span>{x?.tag ?? 'Anywhere you like'}</span>
              <small>{x?.story ?? 'Savings, a job and no car. Buy whatever you can talk yourself into.'}</small>
              {x && (
                <small>
                  <b>Goal:</b> {x.goal.text}
                </small>
              )}
            </button>
          ))}
        </div>
        <p className="onlyphone">
          {sc?.story ?? 'Savings, a job and no car. Buy whatever you can talk yourself into.'}
          {sc && (
            <>
              {' '}
              <b>Goal:</b> {sc.goal.text}.
            </>
          )}
        </p>
        {sc && (
          <p>
            <b>You start with:</b> {sc.has.join('. ')}. Everything below can still be changed.
          </p>
        )}
      </Panel>
      <div className="cols c11">
        <Panel title="You">
          <div className="fields">
            <label className="f">
              Driver
              <input required maxLength={28} value={s.driver} onChange={(e) => up({ driver: e.target.value })} />
            </label>
            <label className="f">
              Team name
              <input required maxLength={32} value={s.team} onChange={(e) => up({ team: e.target.value })} />
            </label>
          </div>
          <div>
            <small>Difficulty</small>
            <br />
            <Seg
              label="Difficulty"
              value={s.difficulty}
              options={(['relaxed', 'brutal', 'realistic'] as const).map((id) => ({ id, label: DIFFICULTY[id].label }))}
              onChange={(v) => up({ difficulty: v })}
            />
            <p>{DIFFICULTY[s.difficulty].note}.</p>
          </div>
        </Panel>
        <Panel title="Home">
          <label className="f">
            City in the US or Canada
            <input
              role="combobox"
              aria-expanded={open && hits.length > 0}
              aria-controls="cities"
              value={q}
              onFocus={(e) => {
                setOpen(true);
                e.target.select();
              }}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
              }}
              onBlur={() =>
                setTimeout(() => {
                  setOpen(false);
                }, 150)
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hits[0]) {
                  e.preventDefault();
                  up({ home: hits[0].id, ...localPay(s.job, hits[0].id) });
                  setQ(`${hits[0].name}, ${hits[0].state}`);
                  setOpen(false);
                }
              }}
            />
          </label>
          {open && hits.length > 0 && (
            <ul className="list note" id="cities">
              {hits.map((c) => (
                <li key={c.id} style={{ padding: 0 }}>
                  <button
                    type="button"
                    className="choice"
                    style={{ border: 0, background: 'none', padding: '6px 4px' }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      up({ home: c.id, ...localPay(s.job, c.id) });
                      setQ(`${c.name}, ${c.state}`);
                      setOpen(false);
                    }}
                  >
                    {c.name}, {c.state}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p>
            <b>
              {city.name}, {city.state}.
            </b>{' '}
            {near.filter((x) => x.r.miles < 500).length} rallies within 500 road miles.
          </p>
        </Panel>
      </div>
      <Panel
        title="Job, money and experience"
        side={
          <button type="button" className="small" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? 'Hide' : 'Change these'}
          </button>
        }
      >
        {!more && (
          <p>
            {JOBS.find((j) => j.id === s.job)!.title}, {money(s.takeHome - s.living)} left each month,{' '}
            {s.pto ? `${s.pto} days off a year` : 'days off unpaid'}. {money(s.savings)} saved,{' '}
            {s.rig ? 'with a truck and trailer' : 'no truck'}. {LEVELS.find((l) => l.id === s.driving)!.label} driver,{' '}
            {LEVELS.find((l) => l.id === s.wrench)!.label.toLowerCase()} mechanic.
          </p>
        )}
      </Panel>
      {more && (
        <>
          <Panel title="Work">
            <div className="pickjob">
              {JOBS.map((j) => {
                const p = localPay(j.id, s.home);
                return (
                  <button
                    key={j.id}
                    type="button"
                    aria-pressed={s.job === j.id}
                    onClick={() =>
                      up({
                        job: j.id,
                        ...p,
                        wrench:
                          j.id === 'tech' || j.id === 'shop' ? 'experienced' : j.id === 'dev' || j.id === 'pro' ? 'novice' : 'intermediate',
                      })
                    }
                  >
                    <h3>{j.title}</h3>
                    <span>
                      {money(p.salary)} a year, {j.pto ? `${j.pto} days off` : 'days off unpaid'}
                    </span>
                    <span>{j.flex} flexibility</span>
                    <small>{j.note}</small>
                  </button>
                );
              })}
            </div>
            <div className="fields">
              {n('salary', 'Gross salary', 500000)}
              {n('takeHome', 'Monthly take-home', 40000)}
              {n('living', 'Monthly living expenses', 40000)}
              {n('pto', 'PTO days a year', 60)}
              <label className="f">
                Schedule flexibility
                <select value={s.flex} onChange={(e) => up({ flex: e.target.value as Setup['flex'] })}>
                  <option>Low</option>
                  <option>Moderate</option>
                  <option>High</option>
                </select>
              </label>
            </div>
            <p className={left < 200 ? 'neg' : ''}>
              That leaves <b>{money(left)}</b> a month. {left < 200 ? 'Rally will have to come out of savings.' : ''}
            </p>
          </Panel>
          <div className="cols c11">
            <Panel title="Starting position">
              <div className="fields">
                {n('savings', 'Savings', 500000)}
                <label className="f">
                  Career seed, optional
                  <input value={s.seed} maxLength={24} placeholder="Random" onChange={(e) => up({ seed: e.target.value })} />
                </label>
              </div>
              {!sc && (
                <label className="f">
                  Where you wrench
                  <select value={s.place ?? 'garage'} onChange={(e) => up({ place: e.target.value as HomePlace })}>
                    {HOMES.map((h) => (
                      <option key={h} value={h}>
                        {PLACES[h].name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="check">
                <input type="checkbox" checked={s.rig} onChange={(e) => up({ rig: e.target.checked })} />
                You own a truck and trailer
              </label>
              <label className="check">
                <input type="checkbox" checked={!!s.passport} onChange={(e) => up({ passport: e.target.checked })} />
                You have a passport
              </label>
              <small>Without one you borrow or rent.{sc ? '' : ' You start without a rally car either way.'}</small>
            </Panel>
            <Panel title="Experience">
              <div>
                <small>Driving experience</small>
                <br />
                <Seg label="Driving experience" value={s.driving} options={LEVELS} onChange={(v) => up({ driving: v })} />
              </div>
              <div>
                <small>Mechanical experience</small>
                <br />
                <Seg label="Mechanical experience" value={s.wrench} options={LEVELS} onChange={(v) => up({ wrench: v })} />
              </div>
              <label className="f">
                Rally friends
                <input type="range" min={0} max={80} value={s.friends} onChange={(e) => up({ friends: Number(e.target.value) })} />
                <small>
                  {s.friends < 20
                    ? 'You know two people with tools'
                    : s.friends < 50
                      ? 'A few people who would say yes once'
                      : 'Well connected at the local club'}
                </small>
              </label>
              <label className="check">
                <input type="checkbox" checked={!!s.gradual} onChange={(e) => up({ gradual: e.target.checked })} />
                <span>
                  Bring things in gradually{' '}
                  <small>
                    Sponsors, standings, upgrades and the rest turn up when they start to matter. Untick it if you have played before.
                  </small>
                </span>
              </label>
            </Panel>
          </div>
          <Panel title="Rallies near home">
            <table>
              <thead>
                <tr>
                  <th>Closest rallies</th>
                  <th className="r">Road miles</th>
                  <th className="r">Hours, no trailer</th>
                </tr>
              </thead>
              <tbody>
                {near.slice(0, 5).map(({ e, r }) => (
                  <tr key={e.id}>
                    <td>{e.name}</td>
                    <td className="r">{r.miles}</td>
                    <td className="r">{r.hours.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
      <div className="startbar">
        <button className="go">Start January 1, 2027</button>
        <small>
          {sc?.name ?? 'Custom career'}. {city.name}, {city.state}
        </small>
      </div>
    </form>
  );
}
