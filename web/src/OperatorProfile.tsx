import { useState } from 'react'
import { Crosshair, Users } from 'lucide-react'
import type { Evidence } from './analyze'
import { Deck } from './Deck'
import { eventsFor } from './encounters'
import { date, pct } from './Panels'
import type { EvidenceGroup, profile } from './scouting'
import { callout, floorTransform } from './zones'

type Stats = ReturnType<typeof profile>

export function teamShots(rows: Evidence[], local: boolean) {
  if (local) return []
  // The demo timeline contains both teams. A recorded elimination is independent of buy-end inventory.
  return eventsFor(rows).filter(e => e.round.agents.includes(e.shooter))
}

export function HolderSummary({ stats }: { stats: Stats }) {
  const { holders: h, possession } = stats
  if (!possession.yes) return <p>{possession.known ? 'No confirmed Operator rounds.' : 'Inventory unavailable.'}</p>
  return (
    <p>
      Agent known in {h.covered} of {possession.yes} Operator rounds.{' '}
      {h.multiple > 0 && 'Each holder counts once per round, so agent shares can overlap. '}
      {h.covered > 0 && h.small && 'Small sample. Check the rounds before changing the setup.'}
    </p>
  )
}

type Shots = ReturnType<typeof teamShots>

export function ShotDiagram({ selected, shots }: { selected: Shots[number]; shots: Shots }) {
  return (
    <svg viewBox="0 0 100 64" role="img" aria-label={shots.length + ' recorded Operator eliminations on ' + selected.round.map}>
      <g transform={floorTransform(selected.round.map)}><Deck name={selected.round.map} /></g>
      {shots.map(s => <circle key={s.round.key} cx={s.origin[0]} cy={s.origin[1]} r="1.4" fill="white" stroke="#13273b" strokeWidth=".4" />)}
      <line x1={selected.origin[0]} y1={selected.origin[1]} x2={selected.target[0]} y2={selected.target[1]}
        stroke="white" strokeWidth=".55" strokeDasharray="1.3 1" />
      <circle cx={selected.origin[0]} cy={selected.origin[1]} r="2" stroke="white" strokeWidth=".5" fill="#7651d8" />
      <circle cx={selected.target[0]} cy={selected.target[1]} r="1.25" stroke="white" strokeWidth=".5" fill="none" />
    </svg>
  )
}

type Props = {
  stats: Stats
  shots: ReturnType<typeof teamShots>
  rows: Evidence[]
  active?: string
  open: (group: EvidenceGroup) => void
}

export function OperatorProfile({ stats, shots, rows, active, open }: Props) {
  const { holders: h } = stats
  const [preview, setPreview] = useState('')
  const selected = shots.find(s => s.round.key === preview) ?? shots[0]
  return (
    <div className="opProfile">
      <section aria-label="Operator by agent" className="card">
        <h2><Users />Who held it at buy end?</h2>
        <HolderSummary stats={stats} />
        {h.covered > 0 && <>
          <div className="holderLine" data-compare={h.compare}>
            <span>Agent</span><span>All</span>
            {h.compare && <><span>Earlier</span><span>Latest</span></>}
          </div>
          {h.agents.map(a => (
            <button key={a.agent} className="holderLine" data-compare={h.compare}
              aria-pressed={active === a.label} onClick={() => open(a)}>
              <strong>{a.agent}</strong>
              <span>{a.rows.length} of {h.covered}
                <span className="bar"><i style={{ width: pct(a.rows.length, h.covered) }} /></span>
              </span>
              {h.compare && <><span>{a.earlier ?? '—'}</span><b>{a.latest ?? '—'}</b></>}
            </button>
          ))}
        </>}
        {!!h.missing.rows.length && (
          <button className="unknownHolder" aria-pressed={active === h.missing.label}
            onClick={() => open(h.missing)}>Agent unknown · {h.missing.rows.length}</button>
        )}
        {h.covered > 0 && <p>Choose an agent to review their rounds. A change between games cannot confirm a weapon transfer.</p>}
      </section>
      {selected && (
        <section aria-label="Operator eliminations" className="card">
          <h2><Crosshair />Where did the shots come from?</h2>
          <p>Fictional eliminations for this team. Times start at the round boundary.</p>
          <div className="shotGrid">
            <ShotDiagram selected={selected} shots={shots} />
            <div>
              {shots.map(s => {
                const r = s.round
                const label = date(r.date) + ' · R' + r.number
                return (
                  <button key={r.key} data-preview={s === selected}
                    onFocus={() => setPreview(r.key)} onMouseEnter={() => setPreview(r.key)}
                    onClick={() => open({ label, rows: rows.filter(e => e.round.key === r.key) })}>
                    <b>{s.shooter} · {callout(r.map, s.origin)}</b>
                    <span>{label} · +{s.second.toFixed(1)} s</span>
                  </button>
                )
              })}
            </div>
          </div>
          <p>Purple marks the shooter. The ring marks the target. Only recorded eliminations appear. Check footage for the angle held.</p>
        </section>
      )}
    </div>
  )
}
