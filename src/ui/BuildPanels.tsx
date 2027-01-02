import { stick } from '../sim/look';
import { isOpen } from '../sim/unfold';
import { crowned, whaleOf } from '../sim/whale';
import { DECO, DECO_COST, doorNumber, mudWord, peel, setNumber, VINYL, wash, WASH_COST, wrap } from '../sim/look';
import { useEffect, useState } from 'react';
import { STEPS, SWAP_BY_ID, swapFor, UP } from '../data/builds';
import { CAR_BY_ID, CLASS_NAME } from '../data/cars';
import {
  buildTask,
  fitUpgrade,
  PAINT,
  PAINT_COST,
  paintCar,
  orderSwap,
  startStep,
  stepBlock,
  stepCost,
  stepOrder,
  swapClass,
  swapQuote,
  toFinish,
  upCost,
  upsFor,
} from '../sim/build';
import type { Car } from '../sim/types';
import { model, paceGain } from '../sim/vehicles';
import { jobHours, weldBlock } from '../sim/workshop';
import { days, money, num, Panel } from './bits';
import { act, toast, useGame } from './store';

const queued = () => toast('Added to the work list');
/** A street car on its way to being a rally car. */
export function ProjectPanel({ c }: { c: Car }) {
  const g = useGame(),
    left = c.project!,
    t = toFinish(g, c),
    coming = c.readyDay > g.day;
  return (
    <Panel
      title="Build"
      side={
        <small>
          {STEPS.length - left.length} of {STEPS.length} steps done
        </small>
      }
    >
      <p>
        {money(t.low)} to {money(t.high)} and about {t.hours} hours to go, including the first logbook inspection. The worn systems below
        can be fixed along the way.
      </p>
      <ul className="list">
        {STEPS.map((s) => {
          const done = !left.includes(s.id),
            busy = buildTask(g, c, `step:${s.id}`),
            wait = done || busy ? undefined : stepOrder(c, s.id);
          return (
            <li key={s.id}>
              <b>{s.name}</b>{' '}
              {done ? (
                <span className="pos">Done</span>
              ) : busy ? (
                <span className="amb">On the work list</span>
              ) : wait ? (
                <small>{wait}</small>
              ) : null}
              {!done && !busy && !wait && (
                <>
                  <br />
                  <small>{s.detail}</small>
                  {s.ways.map((w) => {
                    const no = stepBlock(g, c, s.id, w);
                    return (
                      <div key={w.id} className="row sb" style={{ flexWrap: 'nowrap', marginTop: 6 }}>
                        <small>
                          {w.label}. {w.note}. {num(jobHours(g, w.hours), 1)} hours{w.wait ? `, ${w.wait} days' wait` : ''}.
                          {no ? ` ${no}.` : ''}
                        </small>
                        <button
                          type="button"
                          aria-label={w.label}
                          disabled={!!no || coming}
                          onClick={() =>
                            act((x) => {
                              startStep(x, c.id, s.id, w.id);
                              return true;
                            }) && queued()
                          }
                        >
                          {money(stepCost(g, c, s.id, w))}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
const SURF = [
  ['gravel', 'gravel'],
  ['tarmac', 'tarmac'],
  ['snow', 'snow'],
] as const;
const words = (p: Partial<Record<string, number>>) =>
  SURF.map(([k, n]) => [p[k] ?? 0, n] as const)
    .filter((x) => x[0])
    .map(([v, n]) => `${Math.abs(v)}% ${v < 0 ? 'quicker' : 'slower'} on ${n}`)
    .join(', ');
/** Legal parts, and the one engine swap people do to this car. */
export function UpgradePanel({ c }: { c: Car }) {
  const g = useGame(),
    base = CAR_BY_ID[c.model],
    ups = upsFor(c),
    fitted = c.kit ?? [],
    s = swapFor(c.model),
    off = c.readyDay > g.day || c.shopUntil > g.day,
    busy = !!buildTask(g, c, 'swap'),
    to = swapClass(c),
    home = s && swapQuote(g, c, false),
    shop = s && swapQuote(g, c, true),
    weld = weldBlock(g);
  return (
    <Panel
      title="Upgrades"
      fold="g-ups"
      hint={`${fitted.length + (c.swap ? 1 : 0)} fitted`}
      side={<small>Legal in {CLASS_NAME[model(c).cls]}</small>}
    >
      {(fitted.length > 0 || c.swap) && (
        <p>
          <b>Fitted.</b> {[...(c.swap ? [SWAP_BY_ID[c.swap].name] : []), ...fitted.map((u) => UP[u].name)].join(', ')}.
        </p>
      )}
      <ul className="list">
        {ups
          .filter((u) => !fitted.includes(u.id))
          .map((u) => {
            const on = !!buildTask(g, c, `up:${u.id}`);
            return (
              <li key={u.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                <div>
                  <b>{u.name}</b>
                  <br />
                  <small>
                    {u.note} {words(paceGain(base, u.pace)) || 'No change in pace'}. {wearWords(u.weak)}
                    {num(jobHours(g, u.hours), 1)} hours, parts in {days(u.wait)}.
                  </small>
                </div>
                <button
                  type="button"
                  aria-label={`Fit ${u.name}`}
                  disabled={off || on}
                  onClick={() =>
                    act((x) => {
                      fitUpgrade(x, c.id, u.id);
                      return true;
                    }) && queued()
                  }
                >
                  {on ? 'Queued' : money(upCost(g, c, u.id))}
                </button>
              </li>
            );
          })}
      </ul>
      {s && !c.swap && home && shop && (
        <div>
          <b>Engine swap: {s.name}</b>
          <br />
          <small>
            {s.note} {words(paceGain(base, s.pace))}. {wearWords(s.weak)}
            {to !== CAR_BY_ID[c.model].cls ? `Moves the car to ${CLASS_NAME[to]} for good.` : 'Stays in the same class.'} It uses more fuel
            and tires.
          </small>
          <div className="row" style={{ marginTop: 6 }}>
            <button
              type="button"
              disabled={off || busy || !!weld}
              onClick={() =>
                act((x) => {
                  orderSwap(x, c.id, false);
                  return true;
                }) && queued()
              }
            >
              {busy ? 'Queued' : `Do it yourself, ${money(home.cost)}`}
            </button>
            <button
              type="button"
              disabled={off || busy}
              onClick={() =>
                act((x) => {
                  orderSwap(x, c.id, true);
                  return true;
                }) && queued()
              }
            >
              {busy ? 'Queued' : `Pay a shop, ${money(shop.cost)}`}
            </button>
          </div>
          <small>
            {num(home.hours)} hours at home{weld ? `. ${weld}` : ''}. The shop takes about {days(shop.wait)}. The car cannot start a rally
            while it is apart.
          </small>
        </div>
      )}
    </Panel>
  );
}
function wearWords(w: Partial<Record<string, number>> = {}) {
  const name: Record<string, string> = {
      engine: 'engine',
      drivetrain: 'transmission',
      suspension: 'suspension',
      brakes: 'brakes',
      cooling: 'cooling',
      steering: 'axles',
      chassis: 'chassis',
    },
    pick = (f: (v: number) => boolean) =>
      Object.entries(w)
        .filter(([, v]) => f(v!))
        .map(([k]) => name[k]);
  const hard = pick((v) => v > 1),
    easy = pick((v) => v < 1);
  return `${hard.length ? `Harder on the ${hard.join(', ')}. ` : ''}${easy.length ? `Easier on the ${easy.join(', ')}. ` : ''}`;
}
/** Everything about the car that does not make it faster. */
export function PaintPanel({ c }: { c: Car }) {
  const [no, setNo] = useState(String(doorNumber(c))),
    [roll, setRoll] = useState(c.deco?.color ?? VINYL[0][0]),
    mud = c.mud ?? 0,
    g = useGame();
  useEffect(() => {
    setNo(String(doorNumber(c)));
    setRoll(c.deco?.color ?? VINYL[0][0]);
  }, [c.id, c.num, c.deco?.color]);
  return (
    <Panel title="Paint and looks" fold="g-paint" side={<small>{mudWord(c)}</small>}>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          act((s) => {
            setNumber(s, c.id, Number(no));
            return true;
          }) && toast(`Number ${Number(no)} it is`);
        }}
      >
        <label className="f">
          Door number
          <input
            inputMode="numeric"
            maxLength={3}
            style={{ width: 90 }}
            value={no}
            onChange={(e) => setNo(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <button type="submit" disabled={!no || Number(no) === doorNumber(c)}>
          Use this number
        </button>
        {mud >= 8 && (
          <button
            type="button"
            onClick={() =>
              act((s) => {
                wash(s, c.id);
                return true;
              }) && toast('Clean again, for now')
            }
          >
            Wash it, {money(WASH_COST)}
          </button>
        )}
      </form>
      <b>Paint</b>
      <div className="row" role="group" aria-label="Paint">
        {PAINT.map(([hex, label]) => (
          <button
            key={hex}
            type="button"
            className="swatch"
            title={label}
            aria-label={`Paint it ${label}`}
            aria-pressed={c.paint === hex}
            disabled={c.paint === hex}
            style={{ background: hex }}
            onClick={() =>
              act((s) => {
                paintCar(s, c.id, hex);
                return true;
              }) && toast(`${label}. Mind the overspray`)
            }
          />
        ))}
      </div>
      <small>Rattle cans and a Saturday, {money(PAINT_COST)} a color. Paint also covers panels that came off another car.</small>
      <b>Vinyl</b>
      <div className="row" role="group" aria-label="Vinyl color">
        {VINYL.map(([hex, label]) => (
          <button
            key={hex}
            type="button"
            className="swatch"
            title={label}
            aria-label={`${label} vinyl`}
            aria-pressed={roll === hex}
            style={{ background: hex }}
            onClick={() => setRoll(hex)}
          />
        ))}
      </div>
      <div className="row" role="group" aria-label="Vinyl design">
        {DECO.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`small ${c.deco?.id === id ? 'on' : ''}`}
            aria-pressed={c.deco?.id === id}
            disabled={c.deco?.id === id && c.deco.color === roll}
            onClick={() =>
              act((s) => {
                wrap(s, c.id, id, roll);
                return true;
              }) && toast('Only three bubbles')
            }
          >
            {label}
          </button>
        ))}
        {c.deco && (
          <button
            type="button"
            className="small quiet"
            onClick={() =>
              act((s) => {
                peel(s, c.id);
                return true;
              })
            }
          >
            Peel it off
          </button>
        )}
      </div>
      {(c.whale || (isOpen(g, 'whale') && g.reports.some((r) => whaleOf(r)))) && (
        <label className="check">
          <input type="checkbox" checked={!!c.whale} onChange={() => act((s) => stick(s, c.id))} />
          <span>
            MudWhale sticker{crowned(g) ? ', with the crown' : ''}. <small>Free. It makes no difference to anything.</small>
          </span>
        </label>
      )}
      <small>
        Vinyl is {money(DECO_COST)} a design. Businesses that want to be seen like a car that looks the part. The ones backing you get their
        name behind the door.
      </small>
    </Panel>
  );
}
