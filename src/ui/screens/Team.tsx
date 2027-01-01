import { useState } from 'react';
import { LODGING } from '../../data/constants';
import { fmtShort } from '../../sim/dates';
import { ask, eventOf } from '../../sim/plan';
import { personOf, uninvite, willing } from '../../sim/people';
import { calm, calmWord, KNACK, knack } from '../../sim/knack';
import type { Person } from '../../sim/types';
import { act, go, set, useGame, useUi } from '../store';
import { Bar, CardTable, Empty, money, Panel, Seg, useShort } from '../bits';

const word = (v: number, w: [string, string, string, string]) => w[v < 35 ? 0 : v < 55 ? 1 : v < 72 ? 2 : 3];
const payText = (p: Person) => p.pay === 'dayrate' ? `${money(p.rate)} a day` : p.pay === 'expenses' ? `${money(p.rate)} travel money` : 'Food and a bed';

export function Team() {
  const g = useGame(), ui = useUi(), trips = g.entries.filter((e) => e.status === 'planned' || e.status === 'entered'), e = trips.find((x) => x.id === ui.plan) ?? trips[0];
  const [role, setRole] = useState<'crew' | 'codriver'>(e && e.codriver ? 'crew' : 'codriver');
  const people = g.people.filter((p) => p.role === role).map((p) => ({ p, w: e ? willing(g, p, e) : null })).sort((a, b) => b.p.rel - a.p.rel);
  const short = useShort(people, 4, ({ p }) => !!e && (e.codriver === p.id || e.crew.includes(p.id) || e.invites[p.id]?.state === 'asked'));
  return (
    <>
      <div className="head"><div><h1>Team</h1><p>People have jobs and limits. Good lodging, finishing, and not asking every month keeps them around.</p></div><Seg label="Role" value={role} options={[{ id: 'codriver', label: 'Co-drivers' }, { id: 'crew', label: 'Crew' }]} onChange={setRole} /></div>
      <Panel title={e ? `Who is coming to ${eventOf(g, e).name}` : 'No trip to staff'} side={trips.length > 1 && e && <select aria-label="Trip" style={{ width: 'auto' }} value={e.id} onChange={(x) => set({ plan: x.target.value })}>{trips.map((t) => <option key={t.id} value={t.id}>{eventOf(g, t).name}, {fmtShort(t.start)}</option>)}</select>}>
        {e ? (
          <>
            <p>Leaving {fmtShort(e.depart)}, back {fmtShort(e.back)}. {LODGING[e.lodging].name}. {e.status === 'planned' ? 'You can ask before you have entered.' : ''}</p>
            <div className="row">
              <span className={`tag ${e.codriver ? 'train' : 'due'}`} style={{ width: 'auto', padding: '4px 10px' }}>Co-driver: {personOf(g, e.codriver)?.name ?? 'nobody yet'}</span>
              {e.crew.map((id) => <span key={id} className="tag train" style={{ width: 'auto', padding: '4px 10px' }}>{personOf(g, id)!.name}</span>)}{!e.crew.length && <span className="soft">No service crew. You and your co-driver would do all the work.</span>}
              <button type="button" className="quiet" onClick={() => go('calendar', { plan: e.id })}>Change lodging or dates</button>
            </div>
          </>
        ) : <Empty>Plan a rally first, then ask people to come. <button type="button" className="quiet" onClick={() => go('map')}>Open event map</button></Empty>}
      </Panel>
      <Panel title={role === 'crew' ? 'People with tools' : 'People who can read in a moving car'}>
        <CardTable>
          <thead><tr><th>Name</th><th>{role === 'crew' ? 'Mechanical skill' : 'Pace notes'}</th><th className="hm">Organized</th><th className="hm">Reliable</th><th className="hm">Schedule</th><th>Wants</th><th style={{ minWidth: 110 }}>Relationship</th><th>{e ? 'This trip' : ''}</th></tr></thead>
          <tbody>{short.rows.map(({ p, w }) => { const inv = e?.invites[p.id], booked = e && (e.codriver === p.id || e.crew.includes(p.id)); return (
            <tr key={p.id} className={booked ? 'you' : ''}>
              <td style={{ minWidth: 210 }}><b>{p.name}</b><br /><small>{p.job}, {p.town}. {p.role === 'crew' && `Good with ${KNACK[knack(p)].name.toLowerCase()}. ${calmWord(calm(p))}. `}{p.note}<span className="ph"> Organization: {word(p.org, ['chaotic', 'fair', 'tidy', 'meticulous'])}. Turns up: {word(p.reliable - 12, ['not always', 'usually', 'almost always', 'always'])}. Schedule: {word(p.flex, ['very tight', 'limited', 'flexible', 'wide open'])}.</span></small></td>
              <td><Bar plain v={p.skill} /><br /><small>{word(p.skill, ['Learning', 'Capable', 'Strong', 'Expert'])}</small></td>
              <td className="hm">{word(p.org, ['Chaotic', 'Fair', 'Tidy', 'Meticulous'])}</td><td className="hm">{word(p.reliable - 12, ['Flaky', 'Usually', 'Solid', 'Always'])}</td><td className="hm">{word(p.flex, ['Very tight', 'Limited', 'Flexible', 'Wide open'])}</td>
              <td>{payText(p)}{p.share > 0 && <><br /><small>Pays {Math.round(p.share * 100)}% of entry</small></>}</td>
              <td><Bar plain v={p.rel} /><br /><small>{word(p.rel, ['Knows your name', 'Friendly', 'Good friend', 'Would do anything'])}{p.events ? `, ${p.events} event${p.events > 1 ? 's' : ''}` : ''}</small></td>
              <td style={{ minWidth: 170 }}>{e && w && (booked ? <span className="row"><b className="pos">Coming</b><button type="button" className="small" onClick={() => act((s) => uninvite(s, s.entries.find((x) => x.id === e.id)!, p.id))}>Uninvite</button></span> : inv?.state === 'asked' ? <span className="soft">Waiting for an answer</span> : inv?.state === 'no' ? <span className="soft">Said no. {inv.why}</span> : <span className="row"><button type="button" className="small" disabled={w.p === 0 || (role === 'codriver' && !!e.codriver) || (role === 'crew' && e.crew.length >= 5)} aria-label={`Ask ${p.name}`} onClick={() => act((s) => ask(s, s.entries.find((x) => x.id === e.id)!, p.id))}>Ask</button><small>{w.p === 0 ? '' : w.p > 0.72 ? 'Very likely. ' : w.p > 0.48 ? 'Probably. ' : w.p > 0.25 ? 'Maybe. ' : 'Unlikely. '}{w.why}</small></span>)}</td>
            </tr>); })}</tbody>
        </CardTable>
        {short.more}
      </Panel>
    </>
  );
}
