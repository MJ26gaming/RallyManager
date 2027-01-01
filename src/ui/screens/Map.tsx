import { useMemo, useRef, useState } from 'react';
import outline from '../../data/geo/outline.json';
import { EVENTS, SERIES_CODE, SERIES_NAME, type Series } from '../../data/events';
import { cityOf } from '../../data/geo';
import { project, MAP_VIEW } from '../../data/projection';
import { fmtSpan, yearOf, ymd } from '../../sim/dates';
import { eventIn, eventsIn, offWhy, unsettled } from '../../sim/editions';
import { calledOff, addPlan, deadlines, draft, estimate, live } from '../../sim/plan';
import { act, go, set, useGame, useUi } from '../store';
import { jump, days, Modal, money, num, Panel, Seg, toggle } from '../bits';
import { CostTable, EventFacts, entryOf, surfaceText, TripEditor } from '../Trip';

type Sort = 'date' | 'miles' | 'total' | 'pto' | 'permile';
type View = { x: number; y: number; w: number };
const ratio = MAP_VIEW.h / MAP_VIEW.w;

export function MapScreen() {
  const g = useGame(), ui = useUi(), yr = yearOf(g.day);
  const [season, setSeason] = useState(() => (ymd(g.day).m >= 10 ? yr + 1 : yr)), [series, setSeries] = useState<Series | 'all'>('all'), [sort, setSort] = useState<Sort>('date');
  const [level, setLevel] = useState<'regional' | 'national'>('regional'), [cmp, setCmp] = useState<string[]>([]), [comparing, setComparing] = useState(false);
  const all = useMemo(() => eventsIn(g, season).filter((e) => series === 'all' || e.series === series).map((ev) => {
    const mine = entryOf(g, ev.id, season), e = mine ?? draft(g, ev.id, season), x = estimate(g, e), closed = !mine && (g.day > deadlines(ev, e.start).close || calledOff(g, ev.id, season));
    const rep = g.reports.find((r) => r.event === ev.id && r.season === season);
    return { ev, e, x, mine, closed, rep, permile: x.total / (e.level === 'national' ? ev.national!.miles : ev.regional.miles) };
  }).sort((a, b) => sort === 'date' ? a.e.start - b.e.start : sort === 'miles' ? a.x.roundTrip - b.x.roundTrip : sort === 'total' ? a.x.total - b.x.total : sort === 'pto' ? a.x.ptoDays - b.x.ptoDays || a.x.total - b.x.total : a.permile - b.permile), [g, season, series, sort]);
  // Rallies that have been run stay out of the way until asked for.
  const over = (r: { e: { end: number }; mine?: { status: string } }) => r.e.end < g.day && r.mine?.status !== 'active';
  const gone = all.filter(over).length, rows = ui.past ? all : all.filter((r) => !over(r)), picks = cmp.filter((id) => rows.some((r) => r.ev.id === id)), asked = all.find((r) => r.ev.id === ui.event);
  const selId = (asked && over(asked) && !ui.past ? null : ui.event) ?? rows.find((r) => r.mine && live(r.mine))?.ev.id ?? rows.filter((r) => !r.closed).sort((a, b) => a.x.roundTrip - b.x.roundTrip)[0]?.ev.id ?? rows[0]?.ev.id ?? EVENTS[0].id;
  const ev = eventIn(g, selId, season), mine = entryOf(g, selId, season), lv = mine ? mine.level : ev.national ? level : 'regional', e = mine ?? draft(g, selId, season, lv);
  const closed = !mine && g.day > deadlines(ev, e.start).close, rep = g.reports.find((r) => r.event === selId && r.season === season);
  const Th = ({ k, children }: { k: Sort; children: string }) => <button type="button" className="quiet" aria-pressed={sort === k} onClick={() => setSort(k)}>{children}</button>;
  return (
    <>
      <div className="head"><div><h1>Event map</h1><p>Every estimate starts at your door in {cityOf(g.home).name}, with your car, your rig and your calendar.</p></div>
        <div className="row">
          {gone > 0 && <button type="button" aria-pressed={ui.past} onClick={() => set({ past: !ui.past })}>{ui.past ? 'Hide finished' : `Show ${gone} finished`}</button>}
          <Seg label="Season" value={String(season)} options={[yr, yr + 1].map((v) => ({ id: String(v), label: String(v) }))} onChange={(v) => setSeason(Number(v))} />
          <Seg label="Sanctioning body" value={series} options={[{ id: 'all' as const, label: 'All' }, ...(['ARA', 'NRS', 'CRC'] as const).map((id) => ({ id, label: SERIES_CODE[id], title: SERIES_NAME[id] }))]} onChange={setSeries} />
        </div></div>
      <div className="cols c32 mapcols">
        <div className="stack first">
          <MapView rows={rows} sel={selId} onPick={(id) => set({ event: id })} />
          <Panel title="Compare events" fold="m-list" hint={`${rows.length} rallies`} side={<button type="button" disabled={picks.length < 2} onClick={() => setComparing(true)}>{picks.length < 2 ? 'Tick two to compare' : `Compare ${picks.length} side by side`}</button>}>
            {!rows.length && <p className="note">Every {season} rally here has been run. Look at {season + 1}, or show the finished ones.</p>}
            <div className="scroll" hidden={!rows.length} style={{ maxHeight: 900 }} tabIndex={0} aria-label="Event list"><table>
              <thead><tr><th><span className="soft">Pick</span></th><th>Event</th><th><Th k="date">Date</Th></th><th className="hm">Surface</th><th className="r hm"><Th k="miles">Tow, round trip</Th></th><th className="r hm"><Th k="pto">PTO</Th></th><th className="r"><Th k="total">Total</Th></th><th className="r hm"><Th k="permile">Per stage mile</Th></th></tr></thead>
              <tbody>{rows.map(({ ev: v, e: d, x, mine: m, closed: cl, rep: rr, permile }) => (
                <tr key={v.id} className={v.id === selId ? 'you' : ''}>
                  <td><input type="checkbox" aria-label={`Compare ${v.name}`} checked={picks.includes(v.id)} disabled={!picks.includes(v.id) && picks.length >= 4} onChange={() => setCmp(toggle(picks, v.id))} /></td>
                  <td><button type="button" className="quiet" style={{ textAlign: 'left' }} onClick={() => { set({ event: v.id }); jump('event'); }}>{v.name}</button>{(m || rr || cl || calledOff(g, v.id, season) || unsettled(g, v, season)) && <small> {calledOff(g, v.id, season) ? (v.dark ? 'Not running' : 'Called off') : rr ? 'Done' : m ? (m.status === 'planned' ? 'Planned' : 'Entered') : cl ? 'Closed' : 'Permits pending'}</small>}</td>
                  <td className="nowrap">{fmtSpan(d.start, d.end)}</td><td className="hm">{surfaceText(v)}</td><td className="r hm">{num(x.roundTrip)}</td><td className="r hm">{num(x.ptoDays, x.ptoDays % 1 ? 1 : 0)}</td><td className="r">{money(x.total)}</td><td className="r hm">{money(permile)}</td>
                </tr>))}</tbody></table></div>
          </Panel>
        </div>
        {(rows.length > 0 || series !== 'all') && <div className="stack" id="event">
          <Panel title={ev.name} side={<small>{ev.region}</small>}>
            <p className="soft">{ev.town}, {ev.state}. {SERIES_NAME[ev.series]}.</p>
            {!mine && ev.national && <Seg label="Entry level" value={lv} options={[{ id: 'regional', label: 'Regional' }, { id: 'national', label: 'National' }]} onChange={setLevel} />}
            <div className="stats"><div className="stat"><span>Expected total</span><strong>{money(estimate(g, e).total)}</strong></div><div className="stat"><span>PTO</span><strong>{days(estimate(g, e).ptoDays)}</strong></div><div className="stat"><span>Towing</span><strong>{num(estimate(g, e).check.hours)} h each way</strong></div></div>
            {rep && !mine ? <div className="row"><button type="button" onClick={() => set({ report: rep.id })}>See your result</button></div> : mine ? <TripEditor g={g} e={mine} /> : closed || calledOff(g, selId, season) ? <p className="note">{calledOff(g, selId, season) ? offWhy(g, selId, season) : e.start < g.day ? `The ${season} event has been run.` : `Entries for ${season} have closed.`}</p> : (
              <div className="row"><button type="button" className="go" onClick={() => { const n = act((s) => addPlan(s, selId, season, lv).id); if (n) set({ plan: n }); }}>Add to plan</button><small>Free until you enter. You can change dates, lodging and transport next.</small></div>
            )}
          </Panel>
          <Panel title="Cost from your door" fold="m-cost" hint={money(estimate(g, e).total)}><CostTable g={g} e={e} /></Panel>
          <Panel title="The event" fold="m-event" hint={surfaceText(ev)}><EventFacts g={g} ev={ev} level={e.level} start={e.start} end={e.end} /></Panel>
        </div>}
      </div>
      {comparing && <Compare ids={picks} season={season} onClose={() => setComparing(false)} />}
    </>
  );
}
function Compare({ ids, season, onClose }: { ids: string[]; season: number; onClose: () => void }) {
  const g = useGame(), cols = ids.map((id) => { const ev = eventIn(g, id, season), e = entryOf(g, id, season) ?? draft(g, id, season); return { ev, e, x: estimate(g, e), miles: e.level === 'national' ? ev.national!.miles : ev.regional.miles }; });
  const rows: [string, (c: (typeof cols)[number]) => number, (n: number) => string, boolean][] = [
    ['Stage miles', (c) => c.miles, (n) => num(n), true], ['Tow, round trip miles', (c) => c.x.roundTrip, (n) => num(n), false], ['Hours each way', (c) => c.x.check.hours, (n) => num(n), false], ['PTO days', (c) => c.x.ptoDays, (n) => num(n, n % 1 ? 1 : 0), false], ['Nights away', (c) => c.x.nights, (n) => num(n), false],
    ...(['entry', 'rental', 'fuel', 'rig', 'lodging', 'food', 'rallyfuel', 'tires', 'maintenance', 'crew', 'other', 'setup'] as const).map((k) => [({ entry: 'Entry', rental: 'Car rental', fuel: 'Towing fuel', rig: 'Tow rig', lodging: 'Lodging', food: 'Food', rallyfuel: 'Rally fuel', tires: 'Tires', maintenance: 'Maintenance', crew: 'Crew', other: 'Sundries', setup: 'License and gear' })[k], (c: (typeof cols)[number]) => c.x.lines.filter((l) => l.key === k).reduce((s, l) => s + l.amt, 0), money, false] as [string, (c: (typeof cols)[number]) => number, (n: number) => string, boolean]),
    ['Total', (c) => c.x.total, money, false], ['Per stage mile', (c) => c.x.total / c.miles, money, false],
  ];
  return (
    <Modal wide title="Compare events" onClose={onClose}>
      <div className="scroll"><table><thead><tr><th />{cols.map((c) => <th key={c.ev.id} className="r">{c.ev.name}<br />{fmtSpan(c.e.start, c.e.end)}</th>)}</tr></thead>
        <tbody>{rows.map(([label, f, fmt, high]) => { const v = cols.map(f), best = high ? Math.max(...v) : Math.min(...v), same = v.every((n) => n === v[0]); return <tr key={label}><td>{label}</td>{v.map((n, i) => <td key={i} className="r">{n === best && !same ? <b className="pos">{fmt(n)}</b> : fmt(n)}</td>)}</tr>; })}</tbody></table></div>
      <small>The best figure in each row is in bold green.</small>
      <div className="row">{cols.map((c) => <button key={c.ev.id} type="button" onClick={() => { go('map', { event: c.ev.id }); onClose(); }}>Open {c.ev.name}</button>)}</div>
    </Modal>
  );
}
interface PinRow { ev: (typeof EVENTS)[number]; mine?: { status: string }; closed: boolean; rep?: unknown; e: { start: number; end: number }; x: { total: number } }
function MapView({ rows, sel, onPick }: { rows: PinRow[]; sel: string; onPick: (id: string) => void }) {
  const g = useGame(), h = cityOf(g.home), [hx, hy] = project(h.lat, h.lon);
  const [v, setV] = useState<View>({ x: 0, y: 0, w: MAP_VIEW.w }), svg = useRef<SVGSVGElement>(null), drag = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(null);
  const k = v.w / MAP_VIEW.w;
  const fit = (n: View): View => { const w = Math.min(MAP_VIEW.w, Math.max(140, n.w)); return { w, x: Math.min(MAP_VIEW.w - w, Math.max(0, n.x)), y: Math.min((MAP_VIEW.w - w) * ratio, Math.max(0, n.y)) }; };
  const zoom = (f: number, cx = 0.5, cy = 0.5) => setV((o) => { const w = Math.min(MAP_VIEW.w, Math.max(140, o.w * f)); return fit({ w, x: o.x + (o.w - w) * cx, y: o.y + (o.w - w) * ratio * cy }); });
  const order = [...rows].sort((a, b) => Number(a.ev.id === sel) - Number(b.ev.id === sel));
  const s = rows.find((r) => r.ev.id === sel), p = s && project(s.ev.lat, s.ev.lon);
  // Two rallies share a town. Nudge the second so both can be picked.
  const seen = new Map<string, number>();
  const at = new Map(EVENTS.map((ev) => { const q = project(ev.lat, ev.lon), key = `${ev.town}`, n = seen.get(key) ?? 0; seen.set(key, n + 1); return [ev.id, [q[0] + n * 15 * k, q[1] + n * 5 * k] as [number, number]]; }));
  return (
    <div className="map">
      <svg ref={svg} viewBox={`${v.x} ${v.y} ${v.w} ${v.w * ratio}`} role="group" aria-label="Map of rallies in the US and Canada"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, v, moved: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (!d || !e.buttons) return; const s2 = v.w / svg.current!.clientWidth, dx = (e.clientX - d.x) * s2, dy = (e.clientY - d.y) * s2; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true; if (d.moved) setV(fit({ w: d.v.w, x: d.v.x - dx, y: d.v.y - dy })); }}
        onPointerLeave={() => { drag.current = null; }}>
        {outline.map((o) => <path key={`${o.c}${o.code}`} d={o.d} className={`land ${o.c === 'CA' ? 'ca' : ''}`} strokeWidth={0.8 * k} />)}
        {outline.filter((o) => !['DE', 'RI', 'CT', 'NJ', 'MD', 'DC', 'PE', 'MA', 'NH', 'VT'].includes(o.code)).map((o) => <text key={`t${o.c}${o.code}`} x={o.x} y={o.y} fontSize={10 * k} textAnchor="middle" fill="#78857c">{o.code}</text>)}
        {p && <line x1={hx} y1={hy} x2={p[0]} y2={p[1]} stroke="#17211c" strokeWidth={1.8 * k} strokeDasharray={`${5 * k} ${4 * k}`} />}
        {order.map(({ ev, mine, closed, rep, e, x }) => {
          const [cx, cy] = at.get(ev.id)!, on = ev.id === sel, r = (on ? 10 : 7.5) * k;
          const fill = rep ? '#256b41' : mine?.status === 'entered' || mine?.status === 'active' ? '#f2c200' : closed ? '#a9b5ab' : '#fff';
          return (
            <g key={ev.id} className="pin" role="button" tabIndex={0} aria-label={`${ev.name}, ${ev.town} ${ev.state}, ${fmtSpan(e.start, e.end)}, about ${money(x.total)}`} aria-pressed={on} onClick={() => { if (!drag.current?.moved) onPick(ev.id); }} onKeyDown={(k2) => { if (k2.key === 'Enter' || k2.key === ' ') { k2.preventDefault(); onPick(ev.id); } }}>
              <title>{`${ev.name}, ${fmtSpan(e.start, e.end)}, about ${money(x.total)}`}</title>
              <circle cx={cx} cy={cy} r={13 * k} fill="transparent" /><circle cx={cx} cy={cy} r={r} fill={fill} stroke={on ? '#b02a18' : '#17211c'} strokeWidth={(on ? 3.5 : 2) * k} />
              {mine?.status === 'planned' && <circle cx={cx} cy={cy} r={3.2 * k} fill="#17211c" />}
              {(on || k < 0.55) && <text x={cx} y={cy + (on && cy >= hy ? 26 : -15) * k} fontSize={14 * k} strokeWidth={4 * k} textAnchor={cx > v.x + v.w * 0.85 ? 'end' : cx < v.x + v.w * 0.15 ? 'start' : 'middle'}>{ev.name}</text>}
            </g>);
        })}
        <g pointerEvents="none"><rect x={hx - 6 * k} y={hy - 6 * k} width={12 * k} height={12 * k} fill="#b02a18" stroke="#fff" strokeWidth={2 * k} /><text x={hx} y={hy + (p && p[1] >= hy ? -11 : 20) * k} fontSize={13 * k} textAnchor="middle" fontWeight={600} style={{ paintOrder: 'stroke', stroke: '#f4f5ef', strokeWidth: 4 * k }}>Home</text></g>
      </svg>
      <div className="zoom"><button type="button" aria-label="Zoom in" onClick={() => zoom(0.65)}>+</button><button type="button" aria-label="Zoom out" onClick={() => zoom(1.5)}>−</button>{v.w < MAP_VIEW.w && <button type="button" aria-label="Show whole map" title="Whole map" onClick={() => setV({ x: 0, y: 0, w: MAP_VIEW.w })}>⤢</button>}</div>
      <div className="key"><span><i style={{ background: '#fff' }} />Open</span><span><i style={{ background: 'radial-gradient(#17211c 30%, #fff 35%)' }} />Planned</span><span><i style={{ background: '#f2c200' }} />Entered</span><span><i style={{ background: '#256b41' }} />Done</span><span><i style={{ background: '#a9b5ab' }} />Closed</span></div>
    </div>
  );
}
