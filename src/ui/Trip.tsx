import { isOpen } from '../sim/unfold';
import { pack, type MediaKind } from '../data/media';
import { PAST } from '../data/past';
import { bookMedia } from '../sim/media';
import { strictness, strictWord } from '../sim/tech';
import { lineFor, waitWord } from '../sim/waitlist';
import { offWhy, settleDay, unsettled } from '../sim/editions';
import { nationalWeekend } from '../sim/tires';
import { carTrip, haulMate, host, lodgingBlock, transportBlock } from '../sim/travel';
import { PassportNote, RentalPanel } from './Rental';
import { hasBunk, lender } from '../sim/towing';
import { LONG, roomBill } from '../sim/road';
import { CARE, type CareId } from '../data/care';
import { careBlock, careFee, careOf, carePrice, hire, shopName } from '../sim/care';
import { boss, dayRate, laid } from '../sim/core';
import { CHAMP_BY_ID, champOf, pointsFor } from '../data/championships';
import { CLASS_NAME } from '../data/cars';
import { EVENTS, type RallyEvent } from '../data/events';
import { K, LODGING, TRANSPORT, type Lodging, type Transport } from '../data/constants';
import { car, country } from '../sim/core';
import { fmtDay, fmtShort, fmtSpan, isWorkday, yearOf } from '../sim/dates';
import {
  askPto,
  borrowsLeft,
  changeTrip,
  counted,
  deadlines,
  entryFee,
  estimate,
  eventOf,
  live,
  type TripPatch,
  whatIf,
  finishes,
  needsRestrictor,
  ptoOdds,
  refundNow,
  register,
  restricted,
  route,
  setLevel,
  setupCost,
  withdraw,
} from '../sim/plan';
import { afterTrip } from '../sim/forecast';
import { personOf } from '../sim/people';
import { committed, leaveFor, tripUses } from '../sim/leave';
import { model } from '../sim/vehicles';
import type { Entry, GameState } from '../sim/types';
import { hasNight } from '../sim/rally';
import { serviceWords } from '../sim/night';
import { useState } from 'react';
import { act, go, toast } from './store';
import { days, money, num, Seg } from './bits';
import { dueNow } from '../sim/opener';
import { usually } from '../sim/outlook';
import { Sky } from './Sky';
import { ranchRules, SERIES_CODE } from '../data/events';

export const surfaceText = (e: RallyEvent) =>
  (Object.entries(e.surface) as [string, number][])
    .filter((x) => x[1] >= 0.05)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => (v > 0.95 ? k : `${Math.round(v * 100)}% ${k}`))
    .join(', ');
export const entryOf = (g: GameState, event: string, season: number) =>
  g.entries.find((e) => e.event === event && e.season === season && ['planned', 'entered', 'active'].includes(e.status));
export const ptoWord = (e: Entry) =>
  ({ none: 'Not requested', asked: 'Waiting for an answer', approved: 'Approved', denied: 'Denied', unpaid: 'Unpaid' })[e.pto];

export function CostTable({ g, e }: { g: GameState; e: Entry }) {
  const x = estimate(g, e);
  return (
    <table className="cost">
      <tbody>
        {x.lines.map((l) => (
          <tr key={l.label}>
            <td>
              {l.label}
              <small>{l.detail}</small>
            </td>
            <td className="r">{money(l.amt)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Expected total</td>
          <td className="r">{money(x.total)}</td>
        </tr>
        {x.cash < x.total && (
          <tr className="left">
            <td>{money(x.total - x.cash)} paid, still to come</td>
            <td className="r">{money(x.cash)}</td>
          </tr>
        )}
      </tfoot>
    </table>
  );
}
/** What the entry button takes, line by line, whenever it is more than the fee. */
function EntryBill({ g, e }: { g: GameState; e: Entry }) {
  const ls = dueNow(g, e),
    once = ls.slice(1).reduce((s, l) => s + l.amt, 0);
  if (!once) return null;
  return (
    <div className="bill">
      <table className="cost">
        <caption>Due when you enter</caption>
        <tbody>
          {ls.map((l) => (
            <tr key={l.key}>
              <td>
                {l.label}
                <small>{l.note}</small>
              </td>
              <td className="r">{money(l.amt)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Due now</td>
            <td className="r">{money(once + ls[0].amt)}</td>
          </tr>
        </tfoot>
      </table>
      <small>
        {money(once)} of this is for your first time. Enter another {SERIES_CODE[eventOf(g, e).series]} rally in {yearOf(e.start)} and you
        pay only the fee.
      </small>
    </div>
  );
}
/** What the entry came to. The fee is the only part that can come back. */
function Paid({ e }: { e: Entry }) {
  const b = e.bill,
    sum = (b ?? []).reduce((s, x) => s + x.amt, 0);
  if (!b || b.length < 2) return <>{money(e.fee)} entry fee paid.</>;
  return (
    <>
      {money(sum)} paid: {b.map((x) => `${money(x.amt)} ${x.what}`).join(', ')}.
      <br />
      <small>
        If you withdraw, only the entry fee can come back. The{' '}
        {b
          .slice(1)
          .map((x) => x.what)
          .join(' and ')}{' '}
        {b.length > 2 ? 'are' : 'is'} yours to keep.
      </small>
    </>
  );
}
/** Everything about one trip: dates, transport, lodging, time off and registration. */
export function TripEditor({ g, e }: { g: GameState; e: Entry }) {
  const ev = eventOf(g, e),
    x = estimate(g, e),
    c = x.check,
    dl = deadlines(ev, e.start),
    home = country(g),
    mine = car(g, e.car) ?? car(g);
  const ch = (p: Parameters<typeof changeTrip>[2]) =>
    act((s) =>
      changeTrip(
        s,
        s.entries.find((y) => y.id === e.id)!,
        p,
      ),
    );
  const on = (f: (s: GameState, y: Entry) => void) =>
    act((s) =>
      f(
        s,
        s.entries.find((y) => y.id === e.id)!,
      ),
    );
  const [promo, setPromo] = useState(false),
    [sure, setSure] = useState(false);
  const mate = haulMate(g, e, ev),
    pal = host(g, ev);
  const canPromo = nationalWeekend(g, e) && g.promoYear !== yearOf(e.start);
  const { have, short } = leaveFor(g, tripUses(g, e), committed(g, e.id));
  const after = afterTrip(g, e),
    diff = (p: TripPatch) => {
      const d = whatIf(g, e, p, x),
        m = Math.round(d.cost);
      return `${Math.abs(m) < 5 ? '' : m < 0 ? `, saves ${money(-m)}` : `, ${money(m)} more`}${d.pto && !laid(g) ? `, ${num(Math.abs(d.pto), d.pto % 1 ? 1 : 0)} ${d.pto > 0 ? 'more' : 'fewer'} off` : ''}`;
    };
  const departs = Array.from({ length: 7 }, (_, i) => e.start - 1 - i)
    .filter((d) => d >= g.day)
    .reverse();
  // Once you have left, this is what you did, not what you might do.
  const away = e.status === 'active';
  if (!departs.includes(e.depart)) departs.unshift(e.depart);
  return (
    <div className="stack">
      <Unsettled g={g} e={e} />
      {ev.national && e.status === 'planned' && (
        <div>
          <small>Entry</small>
          <br />
          <Seg
            label="Entry level"
            value={e.level}
            options={[
              { id: 'regional', label: `Regional, ${ev.regional.miles} mi` },
              { id: 'national', label: `National, ${ev.national.miles} mi` },
            ]}
            onChange={(v) => on((s, y) => setLevel(s, y, v))}
          />
        </div>
      )}
      <fieldset className="fields" disabled={away}>
        <label className="f">
          Leave
          <select
            value={`${e.depart}${e.afterWork ? 'w' : ''}`}
            onChange={(v) => ch({ depart: parseInt(v.target.value), afterWork: v.target.value.endsWith('w') })}
          >
            {departs.flatMap((d) => [
              <option key={d} value={d}>
                {fmtDay(d)}, morning{diff({ depart: d, afterWork: false })}
              </option>,
              ...(isWorkday(d, home)
                ? [
                    <option key={`${d}w`} value={`${d}w`}>
                      {fmtDay(d)}, after work{diff({ depart: d, afterWork: true })}
                    </option>,
                  ]
                : []),
            ])}
          </select>
        </label>
        <label className="f">
          Home by
          <select value={e.back} onChange={(v) => ch({ back: Number(v.target.value) })}>
            {Array.from({ length: 6 }, (_, i) => e.end + i).map((d) => (
              <option key={d} value={d}>
                {fmtDay(d)}
                {d === e.end ? ', drive after the finish' : ''}
                {d === e.back ? '' : diff({ back: d })}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          Transport
          <select value={e.transport} onChange={(v) => ch({ transport: v.target.value as Transport })}>
            {(Object.keys(TRANSPORT) as Transport[]).map((t) => {
              const no =
                t === e.transport
                  ? undefined
                  : (transportBlock(g, e, ev, t) ??
                    (t === 'borrowed' && borrowsLeft(g, e.id) <= 0 ? 'You have asked often enough this year' : undefined));
              return (t === 'car') !== !!e.rental ? null : (
                <option key={t} value={t} disabled={!!no}>
                  {t === 'borrowed'
                    ? `Borrow from your ${lender(g).who}`
                    : t === 'shared' && mate
                      ? `Share a trailer with ${mate.name}`
                      : TRANSPORT[t].name}
                  {no ? `. ${no}` : t === e.transport ? '' : diff({ transport: t })}
                </option>
              );
            })}
          </select>
        </label>
        <label className="f">
          Lodging
          <select value={e.lodging} onChange={(v) => ch({ lodging: v.target.value as Lodging })}>
            {(Object.keys(LODGING) as Lodging[]).map((t) => (
              <option key={t} value={t} disabled={t !== e.lodging && !!lodgingBlock(g, e, ev, t)}>
                {t === 'truck' && hasBunk(g, e) ? 'Bunk in your rig' : t === 'friends' && pal ? `Stay with ${pal.name}` : LODGING[t].name}
                {t === e.lodging ? '' : lodgingBlock(g, e, ev, t) ? `. ${lodgingBlock(g, e, ev, t)}` : diff({ lodging: t })}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {away && <small>You are on this trip now, so these are settled.</small>}
      <p>
        {num(x.roundTrip)} mile round trip, {c.hours.toFixed(0)} hours each way
        {carTrip(g, ev).fly && (e.transport === 'car' || e.transport === 'hauler') ? ' by air' : ''} with{' '}
        {c.hired ? 'a hired driver, and you in the bunk' : c.drivers === 1 ? 'you driving all of it' : `${c.drivers} drivers`}.{' '}
        {c.impossible ? (
          <b className="neg">You cannot get there in time.</b>
        ) : c.late ? (
          <b className="neg">You will miss part of recce.</b>
        ) : c.slack < 2 ? (
          <b className="amb">You arrive just before recce.</b>
        ) : (
          'You arrive rested enough for recce.'
        )}{' '}
        {c.backImpossible ? (
          <b className="neg">You cannot be home by then.</b>
        ) : c.backTight ? (
          <b className="neg">The drive home runs through the night.</b>
        ) : (
          ''
        )}{' '}
        {TRANSPORT[e.transport].note}. {LODGING[e.lodging].note}.
      </p>
      {c.hours >= LONG && (!c.stopNo || c.stopNo.startsWith('Leave')) && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!e.stop && !c.stopNo}
            disabled={away || !!c.stopNo}
            onChange={(v) => ch({ stop: v.target.checked })}
          />
          <span>
            Stop at a motel on the way, {money(roomBill(x.people))} a night.{' '}
            <small>
              {c.stopNo
                ? `${c.stopNo}.`
                : e.stop
                  ? c.nights > 1
                    ? 'Both ways. You arrive rested.'
                    : 'On the way there. Come home a day later to stop on the way back too.'
                  : c.hired
                    ? 'Otherwise the driver keeps going, and you sleep in the bunk.'
                    : 'Otherwise you drive through and nap at truck stops, and arrive tired.'}
            </small>
          </span>
        </label>
      )}
      <PassportNote g={g} e={e} />
      <Sky g={g} e={e} />
      <div className="row sb note">
        {laid(g) ? (
          <div>
            <b>Nobody to ask</b>
            <br />
            <small>You are between jobs, so any day will do.</small>
          </div>
        ) : boss(g) ? (
          <div>
            <b>Nobody to ask</b>
            <br />
            <small>Each workday away costs you about {money(dayRate(g))} in lost work, and customers notice a locked door.</small>
          </div>
        ) : (
          <div>
            <b>{x.ptoDays ? days(x.ptoDays) : 'No'} PTO</b>
            {x.workdays > 0 && (
              <>
                . {ptoWord(e)}
                {e.pto === 'none' || e.pto === 'denied' ? `, ${Math.round(ptoOdds(g, e) * 100)}% likely if you ask today` : ''}
              </>
            )}
            <br />
            <small className={short > 0 ? 'neg' : ''}>
              {short > 0
                ? `About ${days(short)} more than you will have by then. That part would be unpaid.`
                : `You will have about ${days(have)} free by then.`}
            </small>
          </div>
        )}
        {x.workdays > 0 && (e.pto === 'none' || e.pto === 'denied') && (
          <button type="button" onClick={() => on(askPto)}>
            {e.pto === 'denied' ? 'Ask again' : 'Request time off'}
          </button>
        )}
      </div>
      <div className="row sb">
        <span>
          Co-driver: <b>{personOf(g, e.codriver)?.name ?? (ranchRules(ev) ? 'None, and none needed' : 'None yet')}</b>. Crew:{' '}
          <b>{e.crew.length ? e.crew.map((i) => personOf(g, i)!.name).join(', ') : 'None'}</b>
        </span>
        {!away && (
          <button type="button" onClick={() => go('team', { plan: e.id })}>
            Ask people
          </button>
        )}
      </div>
      <fieldset className="stack" disabled={away}>
        {isOpen(g, 'help') && !(e.rental && e.rental.kind && x.lines.every((l) => l.key !== 'rallyfuel')) && (
          <HiredHelp g={g} e={e} on={on} />
        )}
        <RentalPanel g={g} e={e} />
        {!e.rental && g.cars.length > 1 && (
          <label className="f">
            Car
            <select value={e.car ?? ''} onChange={(v) => ch({ car: v.target.value })}>
              {g.cars.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.year} {model(k).name}
                </option>
              ))}
            </select>
          </label>
        )}
      </fieldset>
      {e.status === 'planned' ? (
        <div className="tight">
          <p>
            {g.day < dl.open
              ? `Entries open ${fmtDay(dl.open)}.`
              : g.day < dl.late
                ? `Early entry until ${fmtDay(dl.late - 1)}. Entries close ${fmtDay(dl.close)}.`
                : `Late fees apply. Entries close ${fmtDay(dl.close)}.`}{' '}
            {mine ? `You would run in ${CLASS_NAME[model(mine).cls]}.` : 'You need a car before you can enter. Buy one or rent one.'}
          </p>
          {mine && needsRestrictor(g, mine, ev) && (
            <p className="note">
              You have {counted(g)} of the four finishes that lift your restricted status. Until then the USRA wants a 30 mm restrictor on
              this car, which costs about 2% in pace.
            </p>
          )}
          {mine && model(mine).cls === 'RC2' && e.level === 'regional' && (
            <p className="note">Rally2 cars are rare at regional events. You may be the only one in your class.</p>
          )}
          {e.level === 'national' && finishes(g) === 0 && restricted(g) && (
            <p className="note">The USRA will take a first-timer at a national. It is a long, expensive weekend to learn on.</p>
          )}
          {canPromo && !e.rental && isOpen(g, 'contingency') && (
            <label className="check">
              <input type="checkbox" checked={promo} onChange={(v) => setPromo(v.target.checked)} />
              <span>
                Register for the Crossroads Racing tire contingency this season. Free.{' '}
                <small>Up to three free tires for a class podium on their tires at USRA national weekends.</small>
              </span>
            </label>
          )}
          {lineFor(g, e) && (
            <p className="note board">
              The entry list is full. You would be number {lineFor(g, e)!.place} on the waiting list and hear by{' '}
              {fmtDay(lineFor(g, e)!.day)}. {waitWord(lineFor(g, e)!.place)}. If not, every dollar comes back.
            </p>
          )}
          <EntryBill g={g} e={e} />
          <div className="row">
            <button
              type="button"
              className="go"
              disabled={g.day < dl.open || !mine}
              onClick={() => {
                const paid = act((s) => {
                  const y = s.entries.find((z) => z.id === e.id)!;
                  register(s, y, promo);
                  return y.bill!.reduce((t, b) => t + b.amt, 0);
                });
                if (paid) toast(`Entry sent: ${ev.name}. ${money(paid)} paid`);
              }}
            >
              {lineFor(g, e) ? 'Join the list for' : 'Enter for'} {money(entryFee(g, ev, e.level, e.start) + setupCost(g, ev, e))}
            </button>
            <button type="button" onClick={() => on((s, y) => withdraw(s, y))}>
              Remove from plan
            </button>
          </div>
        </div>
      ) : e.status === 'entered' ? (
        <div className="row sb">
          <span>
            {e.wait ? (
              <b>
                Number {e.wait.place} on the waiting list. You will hear by {fmtDay(e.wait.day)}.
              </b>
            ) : (
              <b className="pos">Entered.</b>
            )}{' '}
            <Paid e={e} />
            {g.promoYear === yearOf(e.start) && nationalWeekend(g, e) ? ' Crossroads contingency registered.' : ''}
          </span>
          {sure ? (
            <span className="row">
              <button
                type="button"
                className="danger"
                onClick={() => {
                  on((s, y) => withdraw(s, y));
                  setSure(false);
                }}
              >
                Withdraw, {money(refundNow(g, e))} back
              </button>
              <button type="button" className="quiet" onClick={() => setSure(false)}>
                Keep entry
              </button>
            </span>
          ) : (
            <button type="button" className="quiet" onClick={() => setSure(true)}>
              Withdraw
            </button>
          )}
        </div>
      ) : null}
      {e.status === 'entered' && e.media && <Media g={g} e={e} book={(k) => on((_, y) => bookMedia(y, k))} />}
      {e.status !== 'active' && (
        <dl className="tripsum">
          <div>
            <dt>Whole trip</dt>
            <dd>{money(x.total)}</dd>
            {x.cash < x.total && <small>{money(x.total - x.cash)} paid</small>}
          </div>
          <div>
            <dt>Savings when home</dt>
            <dd className={after.cash < 0 ? 'neg' : ''}>{money(after.cash)}</dd>
          </div>
          {after.low.cash < after.cash && after.low.cash < 0 && (
            <div>
              <dt>Lowest point, {fmtShort(after.low.day)}</dt>
              <dd className="neg">{money(after.low.cash)}</dd>
            </div>
          )}
          {boss(g) || laid(g) ? null : (
            <div>
              <dt>Days off left</dt>
              <dd className={after.pto < 0 ? 'neg' : ''}>{num(after.pto, 1)}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}
/** Nobody, half a mechanic, or a prep shop at one of three levels. */
function HiredHelp({ g, e, on }: { g: GameState; e: Entry; on: (f: (s: GameState, y: Entry) => void) => void }) {
  const no = careBlock(g, e),
    care = careOf(e),
    fee = careFee(g, e),
    now = care?.id ?? (e.shared ? 'shared' : 'none'),
    season = g.care?.season === e.season;
  return (
    <div className="tight">
      <label className="f">
        Hired help at service
        <select value={now} onChange={(v) => on((s, y) => hire(s, y, v.target.value as 'none' | 'shared' | CareId))}>
          <option value="none">Nobody{fee ? `, ${money(fee)} to cancel this late` : ''}</option>
          <option value="shared">Share a mechanic with another team, {money(K.sharedCrew)}</option>
          {CARE.map((c) => (
            <option key={c.id} value={c.id} disabled={c.id !== now && !!no}>
              {shopName(g)}: {c.name.toLowerCase()}, {money(carePrice(g, e, c.id))}
            </option>
          ))}
        </select>
      </label>
      <small>
        {care
          ? `${care.note}${season ? ' Part of your season deal.' : ''}`
          : e.shared
            ? 'Good hands at most services. At the others, their car comes first.'
            : no
              ? `${shopName(g)}: ${no.charAt(0).toLowerCase()}${no.slice(1)}.`
              : 'People who do this for a living. The more you pay, the more of the car they look after.'}
      </small>
    </div>
  );
}
function Media({ g, e, book }: { g: GameState; e: Entry; book: (k: MediaKind | null) => void }) {
  const m = e.media!,
    deals = g.sponsors.filter((s) => s.deal);
  return (
    <div className="tight">
      <h3>Media offers</h3>
      <small>
        {deals.length
          ? `${deals.map((s) => s.name).join(' and ')} would like to see their name on something.`
          : g.rep < 25
            ? 'Nobody is waiting for photos of you yet. They would mostly be for you.'
            : 'No sponsors to show it to, but people have started to notice you.'}{' '}
        Paid when you leave. Cancel any time before.
      </small>
      <ul className="list">
        {m.offers.map((o) => (
          <li key={o.kind} className="row sb" style={{ flexWrap: 'nowrap' }}>
            <div>
              <b>
                {pack(o.kind).name}, {money(o.price)}
              </b>
              <br />
              <small>
                {pack(o.kind).detail}. {o.who}: “{o.pitch}”
              </small>
            </div>
            <button
              type="button"
              className="small"
              aria-pressed={m.book === o.kind}
              aria-label={`${m.book === o.kind ? 'Cancel' : 'Book'} ${pack(o.kind).name}`}
              onClick={() => book(m.book === o.kind ? null : o.kind)}
            >
              {m.book === o.kind ? 'Booked' : 'Book'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function Unsettled({ g, e }: { g: GameState; e: Entry }) {
  const ev = eventOf(g, e);
  if (!live(e) || !unsettled(g, ev, e.season)) return null;
  return (
    <p className="note board">
      This rally is still waiting on permits. You will know by {fmtDay(settleDay(ev, e.season))}. If it is called off, your entry fee comes
      back in full.
    </p>
  );
}
export function EventFacts({
  g,
  ev,
  level,
  start,
  end,
}: {
  g: GameState;
  ev: RallyEvent;
  level: 'regional' | 'national';
  start: number;
  end: number;
}) {
  const r = route(ev, level),
    est = (k: RallyEvent['est'][number]) => (ev.est.includes(k) ? '*' : ''),
    why = offWhy(g, ev.id, yearOf(start)),
    champ = champOf(ev, level);
  return (
    <div className="tight">
      <p>{ev.blurb}</p>
      {ev.sprint && (
        <p className="soft">
          {ranchRules(ev)
            ? 'Ranch rules: a co-driver is optional, recce is as many passes as you like, and new drivers need no restrictor.'
            : 'Full rally rules: two recce passes, a co-driver, and the same inspection as a regional rally.'}
        </p>
      )}
      {ev.notes?.map((n) => (
        <p key={n} className="note board">
          {n}
        </p>
      ))}
      {PAST[ev.id] && (
        <details>
          <summary>History</summary>
          <p>{PAST[ev.id]}</p>
        </details>
      )}
      <table>
        <tbody>
          <tr>
            <td>Status</td>
            <td className="r">
              {why ??
                (unsettled(g, ev, yearOf(start))
                  ? `Waiting on permits, known by ${fmtDay(settleDay(ev, yearOf(start)))}`
                  : end < g.day
                    ? 'Run'
                    : 'Confirmed')}
            </td>
          </tr>
          <tr>
            <td>Inspectors</td>
            <td className="r">{strictWord(strictness(g, { event: ev.id, level, season: yearOf(start) }))}</td>
          </tr>
          <tr>
            <td>Dates</td>
            <td className="r">
              {fmtSpan(start, end)}, {yearOf(start)}
              {yearOf(start) > 2027 || ev.est.includes('date') ? '*' : ''}
            </td>
          </tr>
          <tr>
            <td>Stages</td>
            <td className="r">
              {r.stages}
              {est('stages')} over {r.days} day{r.days > 1 ? 's' : ''}, {r.miles} mi{est('miles')}
              {level === 'national' ? est('national') : ''}
            </td>
          </tr>
          <tr>
            <td>Transit</td>
            <td className="r">
              {ev.transit} mi{est('transit')}
            </td>
          </tr>
          {hasNight({ event: ev.id }) && (
            <tr>
              <td>After dark</td>
              <td className="r">Last loop*</td>
            </tr>
          )}
          <tr>
            <td>Surface</td>
            <td className="r">{surfaceText(ev)}</td>
          </tr>
          <tr>
            <td>Weather, most years</td>
            <td className="r" style={{ whiteSpace: 'normal' }}>
              {usually(ev)}
            </td>
          </tr>
          <tr>
            <td>Roughness</td>
            <td className="r">{ev.rough <= 3 ? 'Smooth' : ev.rough <= 5 ? 'Average' : ev.rough <= 6 ? 'Rough' : 'Very rough'}*</td>
          </tr>
          <tr>
            <td>Service</td>
            <td className="r">
              {serviceWords(ev, level).join(', ')}
              {est('services')}
            </td>
          </tr>
          <tr>
            <td>Entry fee</td>
            <td className="r">
              {ev.country === 'CA' ? 'C$' : '$'}
              {num(r.fee)}
              {est('fee')}
              {r.late > r.fee && (
                <>
                  , late {ev.country === 'CA' ? 'C$' : '$'}
                  {num(r.late)}
                  {est('late')}
                </>
              )}
            </td>
          </tr>
          <tr>
            <td>Counts toward</td>
            <td className="r">
              {champ
                ? `${CHAMP_BY_ID[champ].short}, ${pointsFor(ev, level, 1)} points for a win${CHAMP_BY_ID[champ].est ? '*' : ''}`
                : 'Nothing. It is for fun'}
            </td>
          </tr>
          <tr>
            <td>Typical field</td>
            <td className="r">
              About {ev.field}
              {est('field')}
            </td>
          </tr>
        </tbody>
      </table>
      <small>
        * Estimated for the game. This rally is fictional, and its other figures are modelled on real regulations.{' '}
        {ev.country === 'CA' ? `Converted at ${K.cadPerUsd} Canadian dollars.` : ''}
      </small>
    </div>
  );
}
export const ALL = EVENTS;
