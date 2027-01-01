import { asText, review } from '../sim/review';
import { set, toast, useGame } from './store';
import { count, Modal, money, num, Stat } from './bits';

/** One season, told back to you. */
export function SeasonReview({ year, onClose }: { year: number; onClose: () => void }) {
  const g = useGame(),
    r = review(g, year),
    before = review(g, year - 1),
    top = r.cats[0]?.[1] ?? 1;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText(g, r));
      toast('Copied');
    } catch {
      toast('Your browser would not let the game copy that', true);
    }
  };
  return (
    <Modal wide title={`${year} season review`} spot="season review" onClose={onClose}>
      <div className="stack">
        <div className="tale">
          {r.text.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <div className="stats">
          <Stat
            label="Starts"
            value={r.reports.length}
            note={before.reports.length ? `${before.reports.length} in ${year - 1}` : undefined}
          />
          <Stat label="Finishes" value={r.reports.filter((x) => x.result === 'finished').length} />
          <Stat label="Stage miles" value={num(r.miles)} note={before.miles ? `${num(before.miles)} in ${year - 1}` : undefined} />
          <Stat label="Spent" value={money(r.spend)} note={before.reports.length ? `${money(before.spend)} in ${year - 1}` : undefined} />
          <Stat label="A mile" value={r.miles ? money(r.perMile) : 'None'} />
          {r.close?.hours !== undefined && <Stat label="Garage hours" value={num(r.close.hours)} />}
        </div>
        <div className="cols c111">
          <div>
            <h3>Where you went</h3>
            {r.reports.length ? (
              <table>
                <tbody>
                  {r.reports.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <button
                          type="button"
                          className="quiet"
                          style={{ textAlign: 'left' }}
                          onClick={() => {
                            onClose();
                            set({ report: x.id });
                          }}
                        >
                          {x.name}
                        </button>
                      </td>
                      <td className={`r ${x.result === 'finished' ? '' : 'neg'}`}>
                        {x.result === 'finished'
                          ? `P${x.pos} of ${x.of}`
                          : { crashed: 'Crashed', broke: 'Broke', retired: 'Retired', dq: 'Excluded', dns: 'Not started' }[x.result]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Nowhere.</p>
            )}
          </div>
          <div>
            <h3>Where the money went</h3>
            {!r.cats.length && <p>Nowhere, on paper.</p>}
            <table>
              <tbody>
                {r.cats.map(([k, v]) => (
                  <tr key={k}>
                    <td>
                      {k}
                      <span
                        style={{
                          display: 'block',
                          height: 6,
                          width: `${Math.max(2, (v / top) * 100)}%`,
                          background: 'var(--plain)',
                          borderRadius: '0 3px 3px 0',
                        }}
                      />
                    </td>
                    <td className="r">{money(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h3>Who came along</h3>
            {r.people.length ? (
              <table>
                <tbody>
                  {r.people.map((p) => (
                    <tr key={p.name}>
                      <td>{p.name}</td>
                      <td className="r">{count(p.n, 'rally', 'rallies')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Just you.</p>
            )}
          </div>
        </div>
        <div className="row">
          <button type="button" className="go" onClick={onClose}>
            {year + 1 === new Date(Date.UTC(2027, 0, 1 + g.day)).getUTCFullYear() ? `On to ${year + 1}` : 'Close'}
          </button>
          <button type="button" onClick={() => void copy()}>
            Copy as text
          </button>
        </div>
      </div>
    </Modal>
  );
}
