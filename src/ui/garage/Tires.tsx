import { isOpen } from '../../sim/unfold';
import { buyWheels, rims, STRAIGHTEN, straighten, WHEEL } from '../../sim/wheels';
import { cycles, hardness, hardWord } from '../../sim/rubber';
import { BRANDS, type BrandId } from '../../data/tires';
import { inProgram, joinWheel, tireLabel } from '../../sim/tires';
import { yearOf } from '../../sim/dates';
import { buyTires, patchTire, sellTire, tirePrice, tireResale, type TireDeal } from '../../sim/vehicles';
import type { Tire } from '../../sim/types';
import { act, toast, useGame } from '../store';
import { Empty, money, Panel } from '../bits';
import { Auction } from './Auction';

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
export function TireTab() {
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
