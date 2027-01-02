import { crowned } from '../../sim/whale';
import { isOpen } from '../../sim/unfold';
import { StillToCome } from '../Later';
import { placed } from '../../sim/decals';
import { WorksPanel } from '../Works';
import { restrictable } from '../../sim/plan';
import { PLACES, TOOLS } from '../../data/workshop';
import {
  askHelp,
  buyTool,
  canWeld,
  effort,
  freezing,
  friendWelder,
  hasTool,
  helpOdds,
  PIZZA,
  placeOf,
  rent,
  rentFor,
  sellTool,
  toolResale,
  weldBlock,
  where,
} from '../../sim/workshop';
import { FAULT, FAULTS } from '../../data/faults';
import { certFee, certified, certify, faultsOf, orderFix } from '../../sim/tech';
import { TRAILERS, TRUCKS } from '../../data/rigs';
import { borrowsLeft, eventOf, nextEntry, restricted, route } from '../../sim/plan';
import { need, type Need, type Road, triage, USUAL } from '../../sim/triage';
import { learned, teaching } from '../../sim/intro';
import { bent, bodyCost, bodyHours, dent, dentWord, hanging, orderBody, SIDE, SIDES, starved } from '../../sim/body';
import { orderRust, rot, rustCost, rustHours, rustOf, rustWord, seized, symptomOf, verdict, WELD_AT } from '../../sim/parts';
import { choices, LABEL_NAME, labelText, LABELS, lapsed, onList, RENEW, renew } from '../../sim/labels';
import { buyWheels, rims, STRAIGHTEN, straighten, WHEEL } from '../../sim/wheels';
import { buyGear, dated, goodUntil, WORN, WORNS } from '../../sim/gear';
import { cycles, hardness, hardWord } from '../../sim/rubber';
import { room } from '../../sim/cargo';
import { brakeRisk, brakesCost, doBrakes, hubsCost, kit, newRubber, packHubs, plateCost, renewPlate, rubberCost } from '../../sim/trailer';
import {
  CDL,
  clearLien,
  DRIVER,
  semi,
  setCover,
  studyCdl,
  TRUCK_MONTHS,
  truckLoanBlock,
  truckRate,
  truckTerms,
  buyTrailer,
  buyTruck,
  lender,
  lenderWord,
  offerFavor,
  rigValue,
  sellRig,
  serviceCost,
  serviceRig,
  tow,
  towMpg,
  towTrouble,
  trailerOf,
  trailerPrice,
  truckOf,
  truckPrice,
} from '../../sim/towing';
import { howCommon } from '../../data/entries';
import { useState } from 'react';
import { BRANDS, KITANO, type BrandId } from '../../data/tires';
import { askingNow, bidOn, inProgram, joinWheel, tireLabel } from '../../sim/tires';
import { K } from '../../data/constants';
import { CLASS_NAME, COMP, COMPS, type CompKey } from '../../data/cars';
import type { GameState } from '../../sim/types';
import { coverCost, atHome, boss, car, disposable, rentNow, storage } from '../../sim/core';
import { fmtShort, yearOf } from '../../sim/dates';
import {
  buyOut,
  buyoutPrice,
  offerShare,
  partners,
  buyCar,
  buySpare,
  buyTires,
  carName,
  carValue,
  failChance,
  inspectListing,
  listForSale,
  model,
  orderRepair,
  patchTire,
  proInspect,
  quickOffer,
  quotes,
  readiness,
  reshell,
  sellNow,
  sellTire,
  sparePrice,
  tirePrice,
  tireResale,
  wearRate,
  type TireDeal,
  ownerName,
} from '../../sim/vehicles';
import type { Car, Listing, Tire } from '../../sim/types';
import { act, toast, useGame, useUi } from '../store';
import { count, Bar, condWord, days, Empty, money, num, jump, Panel, Seg, Stat, useShort } from '../bits';
import { buyLights, LIGHTS } from '../../sim/rally';
import { PaintPanel, ProjectPanel, UpgradePanel } from '../BuildPanels';
import { STEPS, swapFor, SWAP_BY_ID, UP } from '../../data/builds';
import { toFinish } from '../../sim/build';
import { CarDiagram } from '../CarDiagram';
import { WorkList } from '../WorkList';
import { CarStory, GoneCars, ThenNow } from '../CarStory';
import { farewell, routine, when } from '../../sim/story';

type Tab = 'car' | 'shop' | 'tires' | 'rig' | 'market';
export function Garage() {
  const g = useGame(),
    want = useUi().tab,
    [tab, setTab] = useState<Tab>(want === 'own' ? 'car' : ((want as Tab | null) ?? (g.cars.length ? 'car' : 'market')));
  return (
    <>
      <div className="head">
        <div>
          <h1>Garage</h1>
          <p>Condition is what you can see. Hatching on a bar shows how unsure you are.</p>
        </div>
        <Seg
          label="Garage section"
          value={tab}
          options={[
            { id: 'car', label: 'Car' },
            { id: 'shop', label: 'Workshop' },
            { id: 'tires', label: `Tires, ${g.tires.filter((t) => t.status === 'ok').length}` },
            { id: 'rig', label: 'Tow rig and spares' },
            { id: 'market', label: `Cars for sale, ${g.market.length + (isOpen(g, 'build') ? (g.finds?.length ?? 0) : 0)}` },
          ]}
          onChange={setTab}
        />
      </div>
      {tab === 'car' ? (
        <CarTab toMarket={() => setTab('market')} start={want === 'own' ? 'own' : undefined} />
      ) : tab === 'shop' ? (
        <Workshop />
      ) : tab === 'tires' ? (
        <TireTab />
      ) : tab === 'rig' ? (
        <RigTab />
      ) : (
        <Market onBuy={() => setTab('car')} />
      )}
      <StillToCome parts={tab === 'market' ? ['build', 'works'] : tab === 'tires' ? ['contingency'] : tab === 'car' ? ['upgrades'] : []} />
    </>
  );
}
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
              jump('system');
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
function CarTab({ toMarket, start }: { toMarket: () => void; start?: 'own' }) {
  const g = useGame(),
    c = car(g),
    [k, setK] = useState<CompKey>('suspension'),
    [sell, setSell] = useState(false),
    [view, setView] = useState<'cond' | 'own' | 'story'>(start === 'own' ? 'own' : 'cond'),
    own = view === 'own',
    cond = view === 'cond',
    story = view === 'story';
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
                onPick={setK}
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
              {!c.totalled && !c.project?.length && <Triage c={c} onPick={setK} />}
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
                        setK(y);
                        jump('system');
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
        <div className="stack" id="system">
          {cond && (
            <>
              <Panel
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
              </Panel>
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
export function TireCard({ t, cls = '', onClick, children }: { t: Tire; cls?: string; onClick?: () => void; children?: React.ReactNode }) {
  const day = useGame().day;
  const body = (
    <>
      <strong>{t.status === 'ok' ? `${Math.round(t.tread)}%` : t.status === 'flat' ? 'Flat' : 'Scrap'}</strong>
      <span>{tireLabel(t)}</span>
      <small>
        {t.status === 'ok' && `${hardWord(hardness(t, day))}, ${cycles(t)} heat cycles. `}
        {t.origin === 'new' ? 'Bought new' : t.origin === 'award' ? 'Contingency' : 'Bought used'}
        {t.promo && t.brand !== 'mt' ? ', invoice' : ''}
      </small>
    </>
  );
  const c = `tire ${cls} ${t.status === 'dead' ? 'dead' : ''}`;
  return onClick ? (
    <button type="button" className={c} onClick={onClick} aria-pressed={cls === 'on'}>
      {body}
      {children}
    </button>
  ) : (
    <div className={c}>
      {body}
      {children}
    </div>
  );
}
function TireTab() {
  const g = useGame(),
    ts = [...g.tires].sort(
      (a, b) => a.kind.localeCompare(b.kind) || Number(a.status !== 'ok') - Number(b.status !== 'ok') || b.tread - a.tread,
    );
  const buy = (k: TireDeal, n: number, b?: BrandId) =>
    act((s) => {
      buyTires(s, k, n, 1, b);
      return true;
    }) && toast(`Bought ${n} tire${n > 1 ? 's' : ''}`);
  const row = (k: TireDeal, n: string, d: string, b?: BrandId) => (
    <tr key={n}>
      <td>
        <b>{n}</b>
        <br />
        <small>{d}</small>
      </td>
      <td className="r">{money(tirePrice(g, k, b))}</td>
      <td>
        <div className="row" style={{ justifyContent: 'end', flexWrap: 'nowrap' }}>
          {[1, 2, 4].map((q) => (
            <button key={q} type="button" className="small" aria-label={`Buy ${q} ${n}`} onClick={() => buy(k, q, b)}>
              {q}
            </button>
          ))}
        </div>
      </td>
    </tr>
  );
  return (
    <div className="cols c32">
      <div className="stack">
        <Panel
          title="Tires"
          side={
            <small>
              {ts.filter((t) => t.kind === 'gravel' && t.status === 'ok').length} gravel,{' '}
              {ts.filter((t) => t.kind === 'winter' && t.status === 'ok').length} winter usable
            </small>
          }
        >
          {ts.length ? (
            <div className="tires">
              {ts.map((t) => (
                <TireCard key={t.id} t={t}>
                  <div className="row">
                    {t.status === 'flat' && (
                      <button type="button" className="small" onClick={() => act((s) => patchTire(s, t.id))}>
                        Repair, $25
                      </button>
                    )}
                    <button type="button" className="small" onClick={() => act((s) => sellTire(s, t.id))}>
                      {tireResale(t) ? `Sell, ${money(tireResale(t))}` : 'Discard'}
                    </button>
                  </div>
                </TireCard>
              ))}
            </div>
          ) : (
            <Empty>No tires. You need four to start and two more to finish with any confidence.</Empty>
          )}
        </Panel>
        <Panel
          title="Wheels"
          side={
            <small>
              {rims(g).ok} straight, {rims(g).bent} bent
            </small>
          }
        >
          <div className="row sb">
            <small>Every tire you take to a rally needs one.</small>
            <div className="row">
              {[1, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="small"
                  onClick={() =>
                    act((s) => {
                      buyWheels(s, n);
                      return true;
                    })
                  }
                >
                  Buy {n} used, {money(n * WHEEL)}
                </button>
              ))}
              {rims(g).bent > 0 && (
                <button
                  type="button"
                  className="small"
                  onClick={() =>
                    act((s) => {
                      straighten(s);
                      return true;
                    })
                  }
                >
                  Straighten one, {money(STRAIGHTEN)}
                </button>
              )}
            </div>
          </div>
        </Panel>
        {isOpen(g, 'contingency') && (
          <Panel title="Tire contingency" fold="g-cont" hint="Small print">
            <p>Finish on four matching tires you bought new. Each maker has its own small print.</p>
            <table>
              <tbody>
                {BRANDS.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <b>{b.name}</b>
                      <br />
                      <small>{b.deal}</small>
                    </td>
                    <td className="r">
                      {b.id === 'lake' ? (
                        g.promoYear === yearOf(g.day) ? (
                          <span className="pos">Registered</span>
                        ) : (
                          <small>Register when you enter</small>
                        )
                      ) : b.id === 'wheel' ? (
                        inProgram(g) ? (
                          <span className="pos">Driver program</span>
                        ) : g.wheel?.closed === yearOf(g.day) ? (
                          <span className="neg">Closed</span>
                        ) : (
                          <button
                            type="button"
                            className="small"
                            onClick={() =>
                              act((s) => {
                                joinWheel(s);
                                return true;
                              }) && toast('Approved. 20% off Wheel Road tires')
                            }
                          >
                            Join, free
                          </button>
                        )
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </div>
      <div className="stack">
        <Panel title="Buy tires" fold={ts.length ? 'g-buy' : undefined} hint="Prices">
          <table>
            <tbody>
              {BRANDS.map((b) =>
                row(
                  'new',
                  b.name,
                  `${b.note} ${b.pace ? `${b.pace}% off the pace` : 'Fastest'}, ${b.wear < 0.95 ? 'wears slowly' : b.wear > 1.1 ? 'wears fast' : 'normal wear'}, ${b.punct < 0.9 ? 'hard to puncture' : b.punct > 1.2 ? 'punctures easily' : 'average punctures'}.`,
                  b.id,
                ),
              )}
              {row('used', 'Used gravel', 'Whatever takeoffs turn up, 38 to 68% tread')}
              {row('winter', 'Winter', 'Studded. Needed for snow and ice')}
            </tbody>
          </table>
        </Panel>
        <Auction />
      </div>
    </div>
  );
}
function Logbook({ c }: { c: Car }) {
  const g = useGame(),
    y = yearOf(g.day),
    ok = certified(c, y),
    known = faultsOf(c).filter((f) => f.known && f.id !== 'belts' && f.id !== 'ext'),
    fee = certFee(g, c),
    off = c.readyDay > g.day || c.totalled || c.shopUntil > g.day,
    cls = model(c).cls;
  const busy = (id: string) => g.tasks.some((t) => t.car === c.id && t.ref?.endsWith(`:${id}`)),
    mods = FAULTS.filter((f) => f.kind === 'class' && (!f.cls || f.cls.includes(cls)) && !known.some((k) => k.id === f.id));
  return (
    <Panel
      title="Logbook"
      fold={known.length || !ok ? undefined : 'g-log'}
      hint={`Signed for ${y}`}
      side={ok ? <span className="pos">Signed for {y}</span> : <span className="neg">Not signed for {y}</span>}
    >
      {!ok && (
        <div className="row sb">
          <span>Get it signed here, or let the next rally do the full inspection and hope.</span>
          <button
            type="button"
            disabled={off}
            onClick={() =>
              act((s) => {
                certify(s, c.id);
                return true;
              }) && toast('The inspector wrote to you')
            }
          >
            {fee ? `Annual inspection, ${money(fee)}` : 'Bring it back, free'}
          </button>
        </div>
      )}
      <ul className="list">
        {LABELS.map((l) => {
          const bad = lapsed(c, l, g.day) || faultsOf(c).some((f) => f.id === l && f.known),
            on = onList(g, c, l);
          return (
            <li key={l} className="row sb">
              <div>
                <b>{LABEL_NAME[l]}</b>
                <br />
                <small className={bad ? 'neg' : ''}>{labelText(c, l, g.day)}.</small>
              </div>
              <div className="row">
                {on ? (
                  <span>On the work list</span>
                ) : (
                  choices(g, c, l).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className="small"
                      disabled={off}
                      onClick={() =>
                        act((s) => {
                          renew(s, c.id, w);
                          return true;
                        }) && toast('Added to the work list')
                      }
                    >
                      {RENEW[w].name}, {money(RENEW[w].cost)}
                    </button>
                  ))
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {known.length > 0 && (
        <ul className="list">
          {known.map((k) => {
            const f = FAULT[k.id];
            return (
              <li key={k.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                <div>
                  <b>{f.name}</b>
                  {FAULT[k.id].from && FAULT[k.id].from! > g.day && (
                    <span className="amb">
                      {' '}
                      Needed by {fmtShort(FAULT[k.id].from!)}, {yearOf(FAULT[k.id].from!)}
                    </span>
                  )}
                  {k.due && <span className="neg"> Due before your next rally</span>}
                  <br />
                  <small>
                    {f.detail} {f.gain ? `Worth ${f.gain}%. ` : ''}
                    {f.hours} hour{f.hours === 1 ? '' : 's'}.
                  </small>
                </div>
                <button
                  type="button"
                  style={{ whiteSpace: 'nowrap' }}
                  disabled={off || busy(k.id)}
                  onClick={() =>
                    act((s) => {
                      orderFix(s, c.id, k.id);
                      return true;
                    }) && toast('Added to the work list')
                  }
                >
                  {busy(k.id) ? 'Queued' : `${f.gain ? 'Make legal' : 'Fix'}, ${money(f.cost)}`}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <details>
        <summary>Bend the rules</summary>
        <p>
          Small events rarely check a finished car. National events put podium cars on scales and take them apart. Get caught on purpose and
          you lose the result and some reputation. A second time costs your USRA license for the rest of the season, and a third time costs
          the license.
        </p>
        {g.strikes ? (
          <p className="neg">
            Caught {g.strikes} time{g.strikes === 1 ? '' : 's'}.
            {(g.ban ?? 0) > g.day ? ` No national entries until ${fmtShort(g.ban!)}, ${yearOf(g.ban!)}.` : ''}
            {(g.suspended ?? 0) > g.day ? ` USRA license suspended until ${fmtShort(g.suspended!)}, ${yearOf(g.suspended!)}.` : ''}
          </p>
        ) : null}
        <ul className="list">
          {mods.map((f) => (
            <li key={f.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
              <div>
                <b>
                  {
                    {
                      cams: 'Port the cylinder head',
                      diff: 'Longer control arms',
                      restrictor: 'A generous restrictor',
                      ballast: 'Forget the ballast',
                    }[f.id as string]
                  }
                </b>
                <br />
                <small>
                  About {f.gain}% quicker. {f.hours} hour{f.hours === 1 ? '' : 's'}.
                </small>
              </div>
              <button
                type="button"
                disabled={off || busy(f.id)}
                onClick={() =>
                  act((s) => {
                    orderFix(s, c.id, f.id, true);
                    return true;
                  }) && toast('Added to the work list')
                }
              >
                {busy(f.id) ? 'Queued' : f.fit ? money(f.fit) : 'Free'}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}
function Workshop() {
  const g = useGame(),
    at = where(g),
    p = placeOf(g),
    own = boss(g),
    friend = friendWelder(g),
    spots = own ? [] : (['shared', 'unit', 'pro'] as const);
  const people = g.people
      .filter((x) => x.rel >= 35)
      .sort((a, b) => b.rel - a.rel)
      .slice(0, 8),
    jobs = g.tasks.some((t) => t.car);
  const pace = Math.round(100 / (effort(g) * 1.0));
  return (
    <div className="cols c32">
      <div className="stack">
        <Panel title={at.name} side={<small>{rentNow(g) ? `${money(rentNow(g))} a month` : 'No rent'}</small>}>
          <p>{at.note}</p>
          <div className="stats">
            <Stat label="Work speed" value={`${pace}%`} note={freezing(g) ? 'Slowed by the cold' : 'Of a plain garage'} bad={pace < 80} />
            <Stat label="Room for" value={`${at.cars} car${at.cars === 1 ? '' : 's'}`} />
            <Stat
              label="Welding"
              value={canWeld(g) ? 'Yes' : 'No'}
              bad={!canWeld(g)}
              note={canWeld(g) && !hasTool(g, 'welder') ? `${friend!.name} will do it` : weldBlock(g)}
            />
          </div>
          {own ? (
            <p>Your shop has everything. Your own car waits behind the paying ones.</p>
          ) : (
            <ul className="list">
              {p.rent && (
                <li className="row sb">
                  <div>
                    <b>{PLACES[p.home].name}</b>
                    <br />
                    <small>{PLACES[p.home].note} No rent.</small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    onClick={() =>
                      act((s) => {
                        rent(s, null);
                        return true;
                      }) && toast('You moved home, and got the deposit back')
                    }
                  >
                    Move home
                  </button>
                </li>
              )}
              {spots
                .filter((x) => x !== p.rent)
                .map((x) => (
                  <li key={x} className="row sb" style={{ flexWrap: 'nowrap' }}>
                    <div>
                      <b>
                        {PLACES[x].name}, {money(rentFor(g, x))} a month
                      </b>
                      <br />
                      <small>
                        {PLACES[x].note} {Math.round(PLACES[x].speed * 100)}% work speed. One month of deposit, which you get back.
                      </small>
                    </div>
                    <button
                      type="button"
                      className="small"
                      onClick={() =>
                        act((s) => {
                          rent(s, x);
                          return true;
                        }) && toast(`Moved into the ${PLACES[x].name.toLowerCase()}`)
                      }
                    >
                      Rent
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
        <Panel title="Tools" fold="g-tools" hint={`${p.tools.length} of ${TOOLS.length} yours`}>
          <table>
            <tbody>
              {TOOLS.map((t) => {
                const mine = p.tools.includes(t.id),
                  here = at.tools.includes(t.id);
                return (
                  <tr key={t.id}>
                    <td>
                      <b>{t.name}</b>
                      <br />
                      <small>{t.note}</small>
                    </td>
                    <td className="r">
                      {mine ? (
                        <button
                          type="button"
                          className="small"
                          aria-label={`Sell ${t.name}`}
                          onClick={() =>
                            act((s) => {
                              sellTool(s, t.id);
                              return true;
                            }) && toast('Sold')
                          }
                        >
                          Sell, {money(toolResale(t.id))}
                        </button>
                      ) : (
                        <>
                          {here && <small>Provided here </small>}
                          <button
                            type="button"
                            className="small"
                            aria-label={`Buy ${t.name}`}
                            onClick={() =>
                              act((s) => {
                                buyTool(s, t.id);
                                return true;
                              }) && toast('Yours')
                            }
                          >
                            {money(t.price)}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </div>
      <div className="stack">
        <WorkList />
        <Panel title="Ask for help on Saturday" fold="g-help" hint={count(people.length, 'person', 'people')}>
          <p>
            An extra pair of hands does most of a day's work, for {money(PIZZA)} of pizza each. Have a car job on the list, and do not ask
            the same person every week.{!jobs && <b className="neg"> There is no car job on your list right now.</b>}
          </p>
          {people.length ? (
            <table>
              <tbody>
                {people.map((x) => {
                  const h = g.helpers?.find((y) => y.id === x.id);
                  return (
                    <tr key={x.id}>
                      <td>
                        <b>{x.name}</b>
                        <br />
                        <small>
                          {x.job}. {x.role === 'crew' ? `Wrenching ${Math.round(x.skill)}` : 'Co-driver, willing hands'}
                        </small>
                      </td>
                      <td className="r">
                        {h ? (
                          <span className={h.yes ? 'pos' : 'soft'}>{h.yes ? `Coming ${fmtShort(h.day)}` : 'Cannot make it'}</span>
                        ) : (
                          <button
                            type="button"
                            className="small"
                            aria-label={`Ask ${x.name}`}
                            onClick={() =>
                              act((s) => {
                                askHelp(s, x.id);
                                return true;
                              })
                            }
                          >
                            Ask, {Math.round(helpOdds(g, x) * 100)}%
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>You do not know anyone well enough yet. Take people to rallies first.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}
function Auction() {
  const g = useGame(),
    a = g.auction,
    [v, setV] = useState('');
  if (!a) return null;
  const now = askingNow(g),
    lead = a.max > now,
    left = a.end - g.day;
  return (
    <Panel
      title="Auction: four Kitano W34"
      side={
        <small>
          Ends in {left} day{left === 1 ? '' : 's'}
        </small>
      }
    >
      <p>
        {KITANO.note} About {a.tread}% tread. “{a.text}”
      </p>
      <p>
        <b>{money(now)}</b> right now.{' '}
        {a.max ? (
          lead ? (
            <span className="pos">You are winning. Your limit is {money(a.max)}.</span>
          ) : (
            <span className="neg">You are behind. Your limit was {money(a.max)}.</span>
          )
        ) : (
          'You have not bid.'
        )}
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            act((s) => {
              bidOn(s, Number(v));
              return true;
            })
          ) {
            toast('Bid placed');
            setV('');
          }
        }}
      >
        <label className="f">
          Your limit for the set
          <input type="number" min={now + 5} step="5" required value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <button type="submit">{a.max ? 'Raise bid' : 'Bid'}</button>
      </form>
      <small>A new set of ordinary winter tires is {money(tirePrice(g, 'winter') * 4)}. These are worth about 1% on snow.</small>
    </Panel>
  );
}
function RigTab() {
  const g = useGame(),
    c = car(g);
  return (
    <div className="cols c11">
      <Rig />
      <div className="stack">
        <Panel title="Spares for the service van">
          <table>
            <tbody>
              {COMPS.map((k) => (
                <tr key={k}>
                  <td>
                    {COMP[k].spare}
                    <br />
                    <small>For {COMP[k].name.toLowerCase()}</small>
                  </td>
                  <td className="r">
                    <b>{g.spares[k]}</b>
                  </td>
                  <td className="r">
                    <button
                      type="button"
                      className="small"
                      aria-label={`Buy ${COMP[k].spare}`}
                      disabled={!c}
                      onClick={() => act((s) => buySpare(s, k))}
                    >
                      {money(sparePrice(g, c, k))}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>{c ? `Priced for the ${model(c).short}. You choose what to bring when you load up.` : 'Buy a car first.'}</small>
        </Panel>
        {g.gear && (
          <Panel title="What you wear" fold="g-worn" hint={WORNS.some((w) => dated(g, w, g.day)) ? 'Out of date' : 'In date'}>
            <ul className="list">
              {WORNS.map((w) => (
                <li key={w} className="row sb" style={{ flexWrap: 'nowrap' }}>
                  <div>
                    <b>{WORN[w].name}</b>
                    <br />
                    <small>
                      {dated(g, w, g.day) ? <span className="neg">Out of date. An inspector would keep it</span> : goodUntil(g, w)}.{' '}
                      {WORN[w].note}.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    aria-label={`Replace ${WORN[w].name.toLowerCase()}`}
                    onClick={() =>
                      act((s) => {
                        buyGear(s, w);
                        return true;
                      }) && toast('New label, good for years')
                    }
                  >
                    Replace, {money(WORN[w].price)}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
function Rig() {
  const g = useGame(),
    t = tow(g),
    l = lender(g),
    left = borrowsLeft(g),
    [shop, setShop] = useState(false);
  const row = (id: string, name: string, note: string, mine: boolean, price: number, no: boolean, buy: () => void) => (
    <tr key={id} className={mine ? 'you' : ''}>
      <td>
        <b>{name}</b>
        <br />
        <small>{note}</small>
      </td>
      <td className="r">
        {mine ? (
          'Yours'
        ) : (
          <button type="button" className="small" aria-label={`Buy ${name}`} disabled={no} onClick={buy}>
            {price >= 0 ? money(price) : `${money(-price)} back`}
          </button>
        )}
      </td>
    </tr>
  );
  return (
    <Panel
      title="Tow rig"
      side={
        <button type="button" className="small" onClick={() => setShop(!shop)}>
          {shop ? 'Done' : t ? 'Trade in' : 'Shop for one'}
        </button>
      }
    >
      {t ? (
        <>
          <p>
            <b>
              {semi(g) ? 'Highway tractor' : truckOf(t).name}, {trailerOf(t).name.toLowerCase()}.
            </b>{' '}
            About {num(towMpg(g, 'owned'), 1)} mpg towing, {Math.round(towTrouble(g, 'owned') * 100)}% chance of trouble every 1,000 miles.
            Carries {room(g, { transport: 'owned' })} tires' worth of wheels, spares and bags.
          </p>
          <Bar v={t.cond} label={`Truck condition ${Math.round(t.cond)}%`} />
          <div className="row">
            <button type="button" className="small" disabled={t.cond >= 88} onClick={() => act(serviceRig)}>
              {t.cond >= 88 ? 'Serviced' : `Service the truck, ${money(serviceCost(g))}`}
            </button>
            <button type="button" className="small" onClick={() => act(sellRig)}>
              Sell both, {money(rigValue(g))}
            </button>
          </div>
          {semi(g) && (
            <div className="row sb note">
              <span>
                <b>{g.cdl ? 'You have a commercial license' : 'You need a driver'}</b>
                <br />
                <small>
                  {g.cdl
                    ? 'You drive it yourself. Nobody else in the team can take a turn, so long trips are better with a motel.'
                    : `Until you have a commercial license, somebody drives it for about ${money(DRIVER.day)} a day and ${(DRIVER.mile * 100).toFixed(0)} cents a mile. The insurer insists.`}
                </small>
              </span>
              {!g.cdl && (
                <button
                  type="button"
                  className="small"
                  disabled={g.tasks.some((x) => x.kind === 'cdl')}
                  onClick={() =>
                    act((s) => {
                      studyCdl(s);
                      return true;
                    }) && toast('Added to your work list')
                  }
                >
                  {g.tasks.some((x) => x.kind === 'cdl') ? 'On your work list' : `Take the course, ${money(CDL.cost)}, ${CDL.hours} h`}
                </button>
              )}
            </div>
          )}
          <Trailer g={g} />
          {g.lien && (
            <div className="row sb">
              <small>
                {money(g.lien.left)} still owed on the truck, {money(g.lien.monthly)} a month.
              </small>
              <button type="button" className="small" disabled={g.cash < g.lien.left} onClick={() => act(clearLien)}>
                Pay it off
              </button>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={!!g.cover} disabled={!!g.lien} onChange={(x) => act((s) => setCover(s, x.target.checked))} />
            <span>
              Insure the rig and the car on it, {money(coverCost(g))} a month.{' '}
              <small>
                {g.lien
                  ? 'The lender insists.'
                  : `An accident on the highway then costs you ${money(K.rigExcess)}. Ordinary insurance stops at the word “race”.`}
              </small>
            </span>
          </label>
        </>
      ) : (
        <p>Without a rig you rent at about {money(K.rentPerDay)} a day, or borrow.</p>
      )}
      {shop && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{!t ? 'Trucks, with an open trailer' : semi(g) ? 'Trade both for, with an open trailer' : 'Trade your truck for'}</th>
                <th className="r">Price</th>
              </tr>
            </thead>
            <tbody>
              {TRUCKS.map((x) =>
                row(
                  x.id,
                  x.name,
                  `${x.note} ${x.mpg} mpg.`,
                  t?.truck === x.id,
                  truckPrice(g, x.id),
                  t?.trailer === 'enclosed' && !x.heavy,
                  () => act((s) => buyTruck(s, x.id)),
                ),
              )}
              {t &&
                !semi(g) &&
                TRAILERS.filter((x) => x.id !== 'semi').map((x) =>
                  row(x.id, x.name, x.note, t.trailer === x.id, trailerPrice(g, x.id), x.id === 'enclosed' && !truckOf(t).heavy, () =>
                    act((s) => buyTrailer(s, x.id)),
                  ),
                )}
            </tbody>
          </table>
        </div>
      )}
      {shop && TRUCKS.some((x) => x.id !== t?.truck && truckPrice(g, x.id) > 2500 && !(t?.trailer === 'enclosed' && !x.heavy)) && (
        <div className="tight">
          <small>
            Or pay over {TRUCK_MONTHS / 12} years at {(truckRate(g) * 100).toFixed(1)}%, insurance required:
          </small>
          <ul className="list">
            {TRUCKS.filter((x) => x.id !== t?.truck && truckPrice(g, x.id) > 2500 && !(t?.trailer === 'enclosed' && !x.heavy)).map((x) => {
              const k = truckTerms(g, x.id),
                no = truckLoanBlock(g, x.id);
              return (
                <li key={x.id} className="row sb" style={{ flexWrap: 'nowrap' }}>
                  <div>
                    <b>{x.name}</b>
                    <br />
                    <small>{no ?? `${money(k.down)} today, then ${money(k.monthly)} a month`}</small>
                  </div>
                  <button
                    type="button"
                    className="small"
                    aria-label={`Finance ${x.name}`}
                    disabled={!!no}
                    onClick={() => act((s) => buyTruck(s, x.id, true))}
                  >
                    Finance
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="row sb">
        <span>
          <b>{l.name}</b>, your {l.who}, has a truck.
          <br />
          <small>
            {lenderWord(l.mood)}. {left > 0 ? `Good for ${left} more loan${left === 1 ? '' : 's'}` : 'No more loans for now'}. Breaking it
            costs extra goodwill.
          </small>
        </span>
        <button
          type="button"
          className="small"
          disabled={g.tasks.some((x) => x.kind === 'favor')}
          onClick={() =>
            act((s) => {
              offerFavor(s);
              return true;
            }) && toast('Added to your work list')
          }
        >
          Help them move, 7 h
        </button>
      </div>
    </Panel>
  );
}
function Trailer({ g }: { g: GameState }) {
  const k = kit(g)!,
    y = yearOf(g.day),
    fee = storage(g);
  const row = (name: string, v: number, note: string, cost: number, f: (s: GameState) => void) => (
    <li className="row sb" style={{ flexWrap: 'nowrap' }}>
      <div style={{ flex: 1 }}>
        <b>{name}</b>
        <br />
        <small>{note}</small>
        <Bar plain v={v} />
      </div>
      <button type="button" className="small" disabled={v > 92} aria-label={`Replace ${name.toLowerCase()}`} onClick={() => act(f)}>
        {v > 92 ? 'Fresh' : `Replace, ${money(cost)}`}
      </button>
    </li>
  );
  return (
    <ul className="list">
      {row(
        'Trailer tires',
        k.rub,
        k.rub < 30 ? 'Cracked, and older than some of your crew' : k.rub < 45 ? 'Getting thin' : 'Good',
        rubberCost(g),
        newRubber,
      )}
      {row(
        'Trailer bearings',
        k.hubs,
        k.hubs < 30 ? 'They hum along with the radio' : k.hubs < 45 ? 'Due for grease' : 'Quiet',
        hubsCost(g),
        packHubs,
      )}
      {row(
        'Trailer brakes',
        k.brk,
        k.brk < 50
          ? `The truck does all the stopping. A highway accident is ${Math.round((brakeRisk(g) - 1) * 100)}% more likely`
          : k.brk < 65
            ? 'They pull to one side'
            : 'They stop straight',
        brakesCost(g),
        doBrakes,
      )}
      <li className="row sb" style={{ flexWrap: 'nowrap' }}>
        <div>
          <b>Registration</b>
          <br />
          <small>
            {k.plate >= y ? `Good through ${k.plate}` : <span className="neg">Ran out at the end of {k.plate}</span>}
            {fee
              ? `. Storage costs ${money(fee)} a month, because ${semi(g) ? 'it is longer than your street allows. A rented unit has room' : 'you park at an apartment'}`
              : ''}
            .
          </small>
        </div>
        {k.plate < y && (
          <button type="button" className="small" onClick={() => act((s) => renewPlate(s, y))}>
            Renew, {money(plateCost(g))}
          </button>
        )}
      </li>
    </ul>
  );
}
function Market({ onBuy }: { onBuy: () => void }) {
  const g = useGame(),
    [id, setId] = useState(g.market[0]?.id),
    finds = isOpen(g, 'build') ? (g.finds ?? []) : [],
    l: Listing | undefined = [...g.market, ...finds].find((x) => x.id === id) ?? g.market[0];
  const short = useShort(g.market, 5, (x) => x.id === l?.id);
  if (!l)
    return (
      <Panel>
        <Empty>No cars listed. Check again in two weeks.</Empty>
      </Panel>
    );
  const m = model(l.car),
    left = g.cash - l.price - l.haul,
    wear = COMPS.reduce((s, k) => s + (wearRate(l.car, k) / 100) * m.parts[k], 0),
    tires = 0.65 * m.tireWear * 4 * 170,
    fuel = (100 / m.stageMpg) * K.rallyFuel,
    todo = toFinish(g, l.car),
    raw = !!l.car.project || l.car.totalled,
    swap = swapFor(l.car.model);
  return (
    <div className="cols c32">
      <div className="stack">
        <Panel title="Cars for sale" side={<small>New listings every two weeks</small>}>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Car</th>
                  <th className="hm">Class</th>
                  <th>Overall look</th>
                  <th className="r hm">Distance</th>
                  <th className="r">Price</th>
                </tr>
              </thead>
              <tbody>
                {short.rows.map((x) => (
                  <tr key={x.id} className={x.id === l.id ? 'you' : ''}>
                    <td>
                      <div className="carcell">
                        <CarDiagram car={x.car} plain />
                        <button
                          type="button"
                          className="quiet"
                          style={{ textAlign: 'left' }}
                          onClick={() => {
                            setId(x.id);
                            jump('listing');
                          }}
                        >
                          {carName(x.car)}
                        </button>
                      </div>
                    </td>
                    <td className="hm">{CLASS_NAME[model(x.car).cls]}</td>
                    <td>
                      <Bar v={readiness(x.car)} err={x.inspected ? 0 : 12} />
                    </td>
                    <td className="r hm">{num(x.miles)} mi</td>
                    <td className="r">{money(x.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {short.more}
        </Panel>
        {isOpen(g, 'works') && <WorksPanel />}
        {finds.length > 0 && (
          <Panel
            title="Cars to build"
            fold="g-finds"
            hint={count(finds.length, 'car')}
            side={<small>Street cars, unfinished projects and wrecks</small>}
          >
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Car</th>
                    <th className="hm">Class when built</th>
                    <th className="r hm">Distance</th>
                    <th className="r">To finish</th>
                    <th className="r">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {finds.map((x) => {
                    const t = toFinish(g, x.car);
                    return (
                      <tr key={x.id} className={x.id === l.id ? 'you' : ''}>
                        <td>
                          <div className="carcell">
                            <CarDiagram car={x.car} plain />
                            <div>
                              <button
                                type="button"
                                className="quiet"
                                style={{ textAlign: 'left' }}
                                onClick={() => {
                                  setId(x.id);
                                  jump('listing');
                                }}
                              >
                                {carName(x.car)}
                              </button>
                              {(x.car.totalled || x.car.project!.length < STEPS.length) && (
                                <>
                                  <br />
                                  <small style={{ paddingLeft: 7 }}>
                                    {x.car.totalled
                                      ? 'Crashed, needs a shell'
                                      : `Unfinished, ${x.car.project!.length} step${x.car.project!.length === 1 ? '' : 's'} left`}
                                  </small>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="hm">{CLASS_NAME[model(x.car).cls]}</td>
                        <td className="r hm">{num(x.miles)} mi</td>
                        <td className="r">{money(t.low)} up</td>
                        <td className="r">{money(x.price)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
      <div className="stack" id="listing">
        <Panel title={carName(l.car)} side={<b>{money(l.price)}</b>}>
          <CarDiagram car={l.car} />
          <p>{m.blurb}</p>
          <p className="soft">
            "{l.blurb}" {l.seller} {l.city}.
          </p>
          <table>
            <tbody>
              <tr>
                <td>Class</td>
                <td className="r">
                  {CLASS_NAME[m.cls]}, {m.drive}
                </td>
              </tr>
              {restricted(g) && restrictable(m) && (
                <tr>
                  <td>Novice restrictor</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    Needed at USRA rallies until you have four finishes
                  </td>
                </tr>
              )}
              <tr>
                <td>Off the pace of a top car</td>
                <td className="r">
                  {m.pace.gravel}% gravel, {m.pace.snow}% snow
                </td>
              </tr>
              <tr>
                <td>
                  Seen on entry lists
                  <br />
                  <small>More of them means more people with parts to lend</small>
                </td>
                <td className="r">{howCommon(m.id)}</td>
              </tr>
              {raw && (
                <>
                  <tr>
                    <td>{l.car.totalled ? 'New shell and logbook' : 'To make it a rally car'}</td>
                    <td className="r">{todo.low === todo.high ? money(todo.low) : `${money(todo.low)} to ${money(todo.high)}`}</td>
                  </tr>
                  <tr>
                    <td>Your hours, doing it at home</td>
                    <td className="r">About {todo.hours}</td>
                  </tr>
                </>
              )}
              {swap && !l.car.swap && (
                <tr>
                  <td>Engine swap people do</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    {swap.name}
                  </td>
                </tr>
              )}
              {(l.car.swap || l.car.kit?.length) && (
                <tr>
                  <td>Already fitted</td>
                  <td className="r" style={{ whiteSpace: 'normal' }}>
                    {[...(l.car.swap ? [SWAP_BY_ID[l.car.swap].name] : []), ...(l.car.kit ?? []).map((u) => UP[u].name)].join('; ')}
                  </td>
                </tr>
              )}
              {!raw && (
                <>
                  <tr>
                    <td>Logbook</td>
                    <td className="r">
                      {certified(l.car, yearOf(g.day)) ? (
                        `Signed for ${yearOf(g.day)}`
                      ) : (
                        <span className="neg">Lapsed, needs an inspection</span>
                      )}
                    </td>
                  </tr>
                  {l.inspected && !l.car.project?.length && (
                    <tr>
                      <td>Dates</td>
                      <td className="r" style={{ whiteSpace: 'normal' }}>
                        {LABELS.map((x) => `${LABEL_NAME[x]}: ${labelText(l.car, x, g.day).toLowerCase()}`).join('. ')}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td>Inspection problems</td>
                    <td className="r" style={{ whiteSpace: 'normal' }}>
                      {l.inspected
                        ? faultsOf(l.car)
                            .filter((f) => f.known)
                            .map((f) => FAULT[f.id].name)
                            .join('; ') || 'None found'
                        : 'Unknown until you look'}
                    </td>
                  </tr>
                </>
              )}
              <tr>
                <td>Running cost per 100 stage miles</td>
                <td className="r">{money(wear + tires + fuel)}</td>
              </tr>
              <tr>
                <td>
                  <small>Parts, tires, fuel</small>
                </td>
                <td className="r">
                  <small>
                    {money(wear)}, {money(tires)}, {money(fuel)}
                  </small>
                </td>
              </tr>
              <tr>
                <td>Bring it home</td>
                <td className="r">
                  {money(l.haul)}, {num(l.miles)} mi
                </td>
              </tr>
              <tr>
                <td>Listing ends</td>
                <td className="r">{fmtShort(l.expires)}</td>
              </tr>
              <tr>
                <td>Cash left after buying</td>
                <td className={`r ${left < 3000 ? 'neg' : ''}`}>{money(left)}</td>
              </tr>
            </tbody>
          </table>
          {l.car.before && (
            <details>
              <summary>
                {count(l.car.before.events, 'rally', 'rallies')}, {count(l.car.before.owners, 'owner')} before you
              </summary>
              <ul className="list">
                {l.car.history
                  .filter((h) => !routine(h.text))
                  .map((h, i) => (
                    <li key={i}>
                      {h.text} <small>{when(h.day)}</small>
                    </li>
                  ))}
              </ul>
            </details>
          )}
          {raw && (
            <p className="note">
              {l.car.totalled
                ? 'The shell is scrap. Buy a caged one and move everything across, which takes a couple of months.'
                : l.car.project!.length < STEPS.length
                  ? 'Somebody else started this. An inspection shows more of what they skipped.'
                  : 'This is a street car. Plan on a couple of months of evenings before it can start a rally.'}
            </p>
          )}
          {left < 4000 && (
            <p className="note bad">
              A first event usually needs $4,000 or more, including your helmet and license. At {money(disposable(g))} a month that takes a
              while to save.
            </p>
          )}
          <div className="row">
            <button
              type="button"
              className="go"
              onClick={() => {
                if (
                  act((s) => {
                    buyCar(s, l.id);
                    return true;
                  })
                ) {
                  toast('It is yours');
                  onBuy();
                }
              }}
            >
              Buy for {money(l.price + l.haul)}
            </button>
            <button type="button" disabled={l.inspected} onClick={() => act((s) => inspectListing(s, l.id))}>
              {l.inspected ? 'Inspected' : 'Have it inspected, $220'}
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
