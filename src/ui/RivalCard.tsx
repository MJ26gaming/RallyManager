import { sf } from '../sim/rally';
import { marksOf } from '../sim/seeding';
import { SpeedFrom, SpeedStat } from './Speed';
import { CHAMP_BY_ID, CAT_NAME } from '../data/championships';
import { CLASS_NAME } from '../data/cars';
import { yearOf } from '../sim/dates';
import { eventIn } from '../sim/editions';
import { an } from '../sim/knack';
import { placed } from '../sim/champ';
import { bankWord } from '../sim/purse';
import { favorite, taste } from '../sim/rivals';
import type { GameState, Rival } from '../sim/types';
import { Bar, Empty, Stat } from './bits';
import { set } from './store';

/** A name you can press, when you know who it belongs to. */
export function Who({ g, id, name }: { g: GameState; id?: string; name: string }) {
  return id && g.rivals.some((r) => r.id === id) ? (
    <button type="button" className="quiet" style={{ textAlign: 'left', marginLeft: -7 }} onClick={() => set({ rival: id })}>
      {name}
    </button>
  ) : (
    <>{name}</>
  );
}
const skillWord = (v: number) => (v < 35 ? 'Learning' : v < 52 ? 'Steady' : v < 68 ? 'Quick' : v < 82 ? 'Very quick' : 'Among the best');
export function RivalView({ g, r }: { g: GameState; r: Rival }) {
  const y = yearOf(g.day),
    rounds = g.rounds.filter((x) => x.rows.some((w) => w[0] === r.id)),
    like = taste(r),
    fav = favorite(g, r, y),
    won = g.titles.filter((t) => t.top[0].name === r.name),
    pal = r.pal ?? 0,
    quick = new Map(marksOf(g, r.id).flatMap((m) => (m[0] === y ? [[m[1], m[2]] as const] : [])));
  const terms = r.grudge
    ? 'Has not forgotten the protest'
    : pal > 40
      ? 'A friend'
      : pal >= 12
        ? 'Owes you a favor'
        : r.met > 4
          ? 'You nod to each other'
          : r.met
            ? 'You have met'
            : 'You have not met';
  return (
    <div className="stack">
      <p>
        {r.away > 9000 ? `Retired. Used to run ${an(r.car)}` : r.away > y ? `Away until ${r.away}. Has ${an(r.car)}` : `Runs ${an(r.car)}`}{' '}
        in {CLASS_NAME[r.cls]}, from {r.home}. Racing since {r.since}. {bankWord(r)}.
        {r.caught ? ` Excluded in ${r.caught} for an illegal car.` : ''}
      </p>
      <div className="stats">
        <SpeedStat g={g} id={r.id} />
        <Stat label="Starts" value={String(r.events)} note="Since your career began" />
        <Stat label="Class wins" value={String(r.wins)} />
        <Stat
          label="You against them"
          value={`${r.met - r.beat}, ${r.beat}`}
          note={r.met ? `${r.met} meeting${r.met === 1 ? '' : 's'} in class` : 'Never in the same class'}
        />
        <Stat label="Starts planned" value={String(r.plan)} note="A normal year for them" />
      </div>
      <div className="cols c11">
        <div className="tight">
          <h3>Form</h3>
          <table>
            <tbody>
              <tr>
                <td>
                  Speed
                  <br />
                  <small>{skillWord(r.skill)}</small>
                </td>
                <td style={{ width: '45%' }}>
                  <Bar plain v={r.skill} />
                </td>
              </tr>
              <tr>
                <td>
                  Gets to the finish
                  <br />
                  <small>{r.reliab < 58 ? 'Not often enough' : r.reliab < 74 ? 'Usually' : 'Nearly always'}</small>
                </td>
                <td>
                  <Bar plain v={r.reliab} />
                </td>
              </tr>
              <tr>
                <td>You and them</td>
                <td>{terms}</td>
              </tr>
              {(like || fav) && (
                <tr>
                  <td>Likes</td>
                  <td>
                    {[
                      like && { gravel: 'Gravel', snow: 'Snow', tarmac: 'Tarmac', sand: 'Sand' }[like],
                      fav && `never misses ${eventIn(g, fav, y).name}`,
                    ]
                      .filter(Boolean)
                      .join(', ')
                      .replace(/^n/, 'N')}
                  </td>
                </tr>
              )}
              {r.backer && r.backer.until >= y && (
                <tr>
                  <td>Backed by</td>
                  <td>{r.backer.name}</td>
                </tr>
              )}
            </tbody>
          </table>
          <h3>Where the speed factor comes from</h3>
          <SpeedFrom g={g} id={r.id} />
        </div>
        <div className="tight">
          <h3>{y} so far</h3>
          {rounds.length ? (
            <table>
              <thead>
                <tr>
                  <th>Rally</th>
                  <th className="r">Speed factor</th>
                  <th className="r">Class</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((x) => {
                  const row = x.rows.find((w) => w[0] === r.id)!,
                    p = placed(x, r.id, row[1]);
                  return (
                    <tr key={x.event + x.level}>
                      <td>
                        {eventIn(g, x.event, x.season).name}
                        <br />
                        <small>{x.level === 'national' ? 'National' : 'Regional'}</small>
                      </td>
                      <td className="r">{quick.get(x.event) ? sf(quick.get(x.event)) : ''}</td>
                      <td className="r">{p ? `P${p}` : 'DNF'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>No starts yet this year.</Empty>
          )}
        </div>
      </div>
      <div className="tight">
        <h3>Story</h3>
        {won.length || r.tale?.length ? (
          <ul className="list">
            {won.map((t) => (
              <li key={`${t.season}${t.champ}${t.cat}`}>
                <b>{t.season}.</b> Won {CHAMP_BY_ID[t.champ].short}, {CAT_NAME[t.cat].toLowerCase()}.
              </li>
            ))}
            {[...(r.tale ?? [])].reverse().map((t, i) => (
              <li key={i}>
                <b>{t.y}.</b> {t.t}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing anyone has told you.</Empty>
        )}
      </div>
    </div>
  );
}
