import { crowned } from '../../sim/whale';
import { isOpen } from '../../sim/unfold';
import { placed } from '../../sim/decals';
import { weldBlock } from '../../sim/workshop';
import { eventOf, nextEntry, route } from '../../sim/plan';
import { need, type Need, type Road, triage, USUAL } from '../../sim/triage';
import { learned, teaching } from '../../sim/intro';
import { bent, bodyCost, bodyHours, dent, dentWord, hanging, orderBody, SIDE, SIDES, starved } from '../../sim/body';
import { orderRust, rot, rustCost, rustHours, rustOf, rustWord, seized, symptomOf, verdict, WELD_AT } from '../../sim/parts';
import { useState } from 'react';
import { K } from '../../data/constants';
import { CLASS_NAME, COMP, COMPS, type CompKey } from '../../data/cars';
import type { GameState } from '../../sim/types';
import { atHome, car } from '../../sim/core';
import { fmtShort } from '../../sim/dates';
import {
  buyOut,
  buyoutPrice,
  offerShare,
  partners,
  carName,
  carValue,
  failChance,
  listForSale,
  model,
  orderRepair,
  proInspect,
  quickOffer,
  quotes,
  readiness,
  reshell,
  sellNow,
  wearRate,
  ownerName,
} from '../../sim/vehicles';
import type { Car } from '../../sim/types';
import { act, toast, useGame } from '../store';
import { Pane, usePane } from '../Pane';
import { Bar, condWord, days, Empty, money, num, Panel, Seg, Stat } from '../bits';
import { buyLights, LIGHTS } from '../../sim/rally';
import { PaintPanel, ProjectPanel, UpgradePanel } from '../BuildPanels';
import { CarDiagram } from '../CarDiagram';
import { WorkList } from '../WorkList';
import { CarStory, GoneCars, ThenNow } from '../CarStory';
import { farewell } from '../../sim/story';
import { Logbook } from './Logbook';

const NEED: Record<Need, string> = { now: 'Fix this first', watch: 'Keep an eye on it', fine: 'Will do' };
/** The next rally this car is going to, or an ordinary one if there is none. */
function ahead(g: GameState, c: Car): { name?: string; road: Road } {
  const e = nextEntry(g);
  if (!e || e.rental || (e.car ?? g.activeCar) !== c.id) return { road: USUAL };
  const ev = eventOf(g, e);
  return { name: ev.name, road: { miles: route(ev, e.level).miles, rough: ev.rough } };
}
/** Three short lists, so nobody has to fix eight bars to find out that two of them mattered. */
function Triage({ c, onPick }: { c: Car; onPick: (k: CompKey) => void }) {
  const g = useGame(),
    { name, road } = ahead(g, c),
    t = triage(c, road),
    list = (ks: CompKey[]) =>
      ks.map((k, i) => (
        <span key={k}>
          {i ? ', ' : ''}
          <button
            type="button"
            className="link"
            onClick={() => {
              onPick(k);
            }}
          >
            {COMP[k].name.toLowerCase()}
          </button>
        </span>
      ));
  return (
    <div className={`note ${t.now.length ? 'bad' : ''}`}>
      <p>
        <b>{name ? `Before ${name}` : 'Before an ordinary rally'}:</b>{' '}
        {t.now.length ? (
          <>
            fix the {list(t.now)}. {t.now.length > 1 ? 'Any of those' : 'That'} could end it.
          </>
        ) : (
          'nothing here is likely to stop you.'
        )}
        {t.watch.length > 0 && <> Worn, but can wait: {list(t.watch)}.</>}
        {t.fine.length > 0 && t.now.length + t.watch.length > 0 && ' The rest will do.'}
      </p>
      {!learned(g) && teaching(g) && t.now.length + t.watch.length > 0 && (
        <small>A used rally car is never finished. Do the first list, pack a spare for the second, and go.</small>
      )}
    </div>
  );
}
export function CarTab({ toMarket, start }: { toMarket: () => void; start?: 'own' }) {
  const g = useGame(),
    c = car(g),
    [k, setK] = useState<CompKey>('suspension'),
    [sell, setSell] = useState(false),
    [view, setView] = useState<'cond' | 'own' | 'story'>(start === 'own' ? 'own' : 'cond'),
    own = view === 'own',
    cond = view === 'cond',
    story = view === 'story',
    pane = usePane('system'),
    look = (y: CompKey) => {
      setK(y);
      pane.show();
    };
  if (!c)
    return (
      <Panel title="The garage is empty">
        <Empty>There are cars for sale at every budget. Keep money back for a helmet, tires and the first repair.</Empty>
        <div>
          <button type="button" className="go" onClick={toMarket}>
            See cars for sale
          </button>
        </div>
      </Panel>
    );
  const m = model(c),
    x = c.comps[k],
    shop = c.shopUntil > g.day,
    coming = c.readyDay > g.day,
    queued = g.tasks.find((t) => t.car === c.id && t.comp === k),
    atShop = g.shop.some((s) => s.car === c.id && s.comp === k),
    road = ahead(g, c).road;
  return (
    <>
      {g.cars.length > 1 && (
        <Seg
          label="Car"
          value={c.id}
          options={g.cars.map((y) => ({ id: y.id, label: `${y.year} ${model(y).short}` }))}
          onChange={(id) =>
            act((s) => {
              atHome(s);
              s.activeCar = id;
            })
          }
        />
      )}
      <Seg
        label="What to look at"
        value={view}
        options={[
          { id: 'cond', label: 'Condition and repairs' },
          { id: 'own', label: isOpen(g, 'upgrades') ? 'Upgrades and looks' : 'Lights and looks' },
          { id: 'story', label: 'Its story' },
        ]}
        onChange={setView}
      />
      <div className="cols c32">
        <div className="stack">
          {story ? (
            <CarStory c={c} />
          ) : (
            <Panel
              title={c.nick ? `${c.nick}, ${c.year} ${model(c).short}` : carName(c)}
              side={
                <small>
                  {CLASS_NAME[m.cls]}, {m.drive}, {m.engine}
                </small>
              }
            >
              {coming && <p className="note board">On its way. It arrives {fmtShort(c.readyDay)}.</p>}
              {shop && (
                <p className="note board">
                  {c.shown && c.shown.until >= c.shopUntil ? `On display outside ${c.shown.at}` : 'At the rally shop'} until{' '}
                  {fmtShort(c.shopUntil)}.
                </p>
              )}
              {c.totalled ? (
                <div className="note bad row sb">
                  <span>The shell is written off. The running gear can move into a new one.</span>
                  <button type="button" disabled={g.tasks.some((t) => t.kind === 'reshell')} onClick={() => act((s) => reshell(s, c.id))}>
                    Buy a caged shell, {money(m.shell)}
                  </button>
                </div>
              ) : (
                c.hold && <p className="note bad">The logbook is on hold. Bring the chassis to 60 and it will be reinspected.</p>
              )}
              <CarDiagram
                car={c}
                sel={k}
                onPick={look}
                crown={crowned(g)}
                decals={Object.fromEntries(Object.entries(placed(g)).map(([k, s]) => [k, s.name]))}
              />
              <div className="stats">
                {c.project?.length ? (
                  <Stat label="Steps left" value={c.project.length} />
                ) : (
                  <Stat label="Readiness" value={`${readiness(c)}%`} />
                )}
                <Stat
                  label="Straightness"
                  value={c.twist < 5 ? 'Straight' : c.twist < 15 ? 'Slightly off' : c.twist < 30 ? 'Bent' : 'Badly bent'}
                  bad={c.twist >= 15}
                  note={
                    c.twist >= 5 ? `Costs ${(c.twist * 0.06).toFixed(1)}% pace, ${Math.round(c.twist * 1.2)}% more tire wear` : undefined
                  }
                />
                <Stat label="Stage miles with you" value={num(c.stageMiles)} />
                <Stat label="Worth about" value={money(carValue(c))} />
              </div>
            </Panel>
          )}
          {cond && (
            <>
              {bent(c) >= 8 && !c.totalled && (
                <Panel title="Bodywork" side={<small>{hanging(c).length ? 'An inspector will stop you' : 'Mostly looks'}</small>}>
                  <div className="stats">
                    {SIDES.map((s) => (
                      <Stat key={s} label={SIDE[s]} value={dentWord(dent(c, s))} bad={dent(c, s) >= 50} />
                    ))}
                  </div>
                  {dent(c, 'nose') >= 25 && (
                    <small>With the nose pushed in, cooling wears {Math.round((starved(c) - 1) * 100)}% faster.</small>
                  )}
                  <div className="row sb">
                    <small>{bodyHours(g, c)} hours with a hammer, and panels from a junkyard.</small>
                    <button
                      type="button"
                      disabled={coming || g.tasks.some((t) => t.car === c.id && t.ref === 'body:all')}
                      onClick={() =>
                        act((s) => {
                          orderBody(s, c.id);
                          return true;
                        }) && toast('Added to the work list')
                      }
                    >
                      Straighten it, {money(bodyCost(c))}
                    </button>
                  </div>
                </Panel>
              )}
              {rustOf(c) >= 10 && !c.totalled && (
                <Panel title="Rust" fold="g-rust" hint={rustWord(rustOf(c))}>
                  <p>
                    <b>{rustWord(rustOf(c))}.</b> The shell wears {Math.round((rot(c) - 1) * 100)}% faster, and every bolt underneath takes{' '}
                    {Math.round((seized(c, 'brakes') - 1) * 100)}% longer. Salt and winter rallies add more.
                  </p>
                  <div className="row sb">
                    <small>
                      {rustHours(g, c)} hours{rustOf(c) >= WELD_AT ? ', and it needs welding' : ' with a grinder'}.
                      {rustOf(c) >= WELD_AT && weldBlock(g) ? ` ${weldBlock(g)}.` : ''}
                    </small>
                    <button
                      type="button"
                      disabled={
                        coming || (rustOf(c) >= WELD_AT && !!weldBlock(g)) || g.tasks.some((t) => t.car === c.id && t.ref === 'rust:all')
                      }
                      onClick={() =>
                        act((s) => {
                          orderRust(s, c.id);
                          return true;
                        }) && toast('Added to the work list')
                      }
                    >
                      Cut it out, {money(rustCost(c))}
                    </button>
                  </div>
                </Panel>
              )}
              {c.project?.length ? <ProjectPanel c={c} /> : null}
            </>
          )}
          {own && !c.lights && !c.totalled && !c.project?.length && (
            <Panel title="Light pod" fold="g-lights" hint="Not fitted">
              <div className="row sb" style={{ flexWrap: 'nowrap' }}>
                <small>
                  A few winter and late season rallies finish in the dark. Without one you are slower there and go off more. The event page
                  says which.
                </small>
                <button type="button" disabled={coming} onClick={() => act((s) => buyLights(s, c.id))}>
                  Fit one, {money(LIGHTS)}
                </button>
              </div>
            </Panel>
          )}
          {cond && (
            <Panel
              title="Systems"
              side={
                <div className="row">
                  <button type="button" className="small" disabled={coming} onClick={() => act((s) => proInspect(s))}>
                    Shop inspection, {money(K.proInspection)}
                  </button>
                </div>
              }
            >
              {!c.totalled && !c.project?.length && <Triage c={c} onPick={look} />}
              <div>
                {COMPS.map((y) => {
                  const z = c.comps[y],
                    n = need(c, y, road);
                  return (
                    <button
                      key={y}
                      type="button"
                      className="comp"
                      aria-pressed={y === k}
                      onClick={() => {
                        look(y);
                      }}
                    >
                      <span>{COMP[y].name}</span>
                      <Bar v={z.known} err={z.err} />
                      <span className="r">{condWord(z.known)}</span>
                      <small>
                        {n !== 'fine' && !c.totalled && !c.project?.length && <b className={n === 'now' ? 'neg' : 'amb'}>{NEED[n]}. </b>}
                        {symptomOf(c, y)}. {Math.round(failChance(c, y) * 100)}% chance of trouble per 100 stage miles.
                      </small>
                    </button>
                  );
                })}
              </div>
            </Panel>
          )}
          {own && !c.project?.length && !c.totalled && isOpen(g, 'upgrades') && <UpgradePanel c={c} />}
        </div>
        <div className={`stack ${cond ? 'beside' : ''}`}>
          {cond && (
            <>
              <Pane
                pane={pane}
                title={COMP[k].name}
                side={
                  <span className="soft">
                    About {Math.round(x.known)}
                    {x.err > 3 && `, ± ${Math.round(x.err)}`}
                  </span>
                }
              >
                <p>
                  {symptomOf(c, k)}. {verdict(c, k) && <b>{verdict(c, k)}. </b>}Loses about {num(wearRate(c, k), 0)} points per 100 stage
                  miles{x.quality < 0.9 ? ', more than it should because of earlier repairs' : ''}.
                </p>
                {queued ? (
                  <p className="note">{queued.title} is on the work list.</p>
                ) : atShop ? (
                  <p className="note">The rally shop is working on it.</p>
                ) : (
                  <ul className="list">
                    {quotes(g, c, k).map((q) => (
                      <li key={q.method} className="row sb" style={{ flexWrap: 'nowrap' }}>
                        <div>
                          <b>{q.label}</b>
                          <br />
                          <small>
                            {q.result}. {q.hours ? `${q.hours} hours of your time` : 'No work for you'}
                            {q.days ? `, ${q.hours ? 'parts in' : 'back in'} about ${days(q.days)}` : ''}
                            {q.disabled && !c.totalled ? `. ${q.disabled}` : ''}
                          </small>
                        </div>
                        <button
                          type="button"
                          disabled={!!q.disabled || coming}
                          onClick={() =>
                            act((s) => {
                              orderRepair(s, c.id, k, q.method);
                              return true;
                            }) && toast(q.method === 'pro' ? 'Booked in at the rally shop' : 'Added to the work list')
                          }
                        >
                          {money(q.cost)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Pane>
              {!c.project?.length && <Logbook c={c} />}
              <WorkList fold />
            </>
          )}
          {own && (
            <>
              <PaintPanel c={c} />
              {isOpen(g, 'bank') && <Shared c={c} />}
            </>
          )}
          {story && (
            <>
              <ThenNow c={c} />
              <Panel title="Sell this car" fold="g-sell" hint={`${money(quickOffer(c))} today`}>
                {c.coOwner && (
                  <p>
                    <b>
                      {ownerName(g, c)} owns {Math.round(c.coOwner.share * 100)}% of this car
                    </b>
                    , pays that share of repairs, and gets it back when you sell.
                  </p>
                )}
                <p>A dealer would give you {money(quickOffer(c))} today. Advertising it takes two to six weeks and usually brings more.</p>
                <div className="row">
                  <button type="button" onClick={() => act((s) => listForSale(s, c.id))}>
                    {c.saleListed ? `Listed at ${money(c.saleListed.ask)}. Take it down` : 'Advertise it'}
                  </button>
                  {sell ? (
                    <>
                      <p className="note board" style={{ flexBasis: '100%' }}>
                        {farewell(g, c)}
                      </p>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          act((s) => sellNow(s, c.id));
                          setSell(false);
                        }}
                      >
                        Yes, sell for {money(quickOffer(c))}
                      </button>
                      <button type="button" className="quiet" onClick={() => setSell(false)}>
                        Keep it
                      </button>
                    </>
                  ) : (
                    <button type="button" className="quiet" onClick={() => setSell(true)}>
                      Sell today
                    </button>
                  )}
                </div>
              </Panel>
              <GoneCars />
            </>
          )}
        </div>
      </div>
    </>
  );
}
/** Half a car costs half as much to fix. */
function Shared({ c }: { c: Car }) {
  const g = useGame(),
    list = partners(g, c),
    o = c.coOwner,
    who = o && ownerName(g, c),
    wait = (g.asked ?? 0) > g.day;
  if (c.totalled || (!o && !list.length)) return null;
  return (
    <Panel title="Share the car" fold="g-share" hint={o ? `${who} owns ${Math.round(o.share * 100)}%` : undefined}>
      {o ? (
        <>
          <p>
            {who} pays {Math.round(o.share * 100)}% of repairs.
          </p>
          <div className="row">
            <button type="button" onClick={() => act((s) => buyOut(s, c.id))}>
              Buy them out, {money(buyoutPrice(c))}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>Sell part of it to a friend. They pay now, and pay their part of every repair after that.</p>
          <table className="cost">
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.name}
                    <small>
                      {Math.round(p.share * 100)}% of the car, {Math.round(p.odds * 100)}% likely
                    </small>
                  </td>
                  <td className="r">
                    <button
                      type="button"
                      className="small"
                      disabled={wait}
                      aria-label={`Offer ${p.name} a share for ${money(p.pays)}`}
                      onClick={() => {
                        const yes = act((s) => offerShare(s, c.id, p.id));
                        if (yes !== undefined) toast(yes ? `${p.name} is in` : `${p.name} said no`, !yes);
                      }}
                    >
                      Offer, {money(p.pays)}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {wait && <small>You asked recently. Try again on {fmtShort(g.asked!)}.</small>}
        </>
      )}
    </Panel>
  );
}
