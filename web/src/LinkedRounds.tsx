import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Evidence } from './analyze'
import { linkedEvents } from './linkedEvents'
import type { Shot } from './model'
import { date, title } from './Panels'
import { placeName } from './places'
import type { EvidenceGroup } from './scouting'
import './linkedRounds.css'

const pageSize = 3
const inventory = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown inventory' }
const seconds = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 3 })

function Track({ event, map, local, max, ability }: {
  event: Shot; map: string; local: boolean; max: number; ability?: string
}) {
  const { point, second, agent } = event
  const name = point && placeName(map, point, local)
  const place = !point ? 'Position missing' : name ? (local ? 'Near ' + name : name)
    : 'X ' + Number(point[0].toFixed(1)) + ' m, Y ' + Number(point[1].toFixed(1)) + ' m'
  const cast = ability !== undefined
  const crossesBand = Math.floor(Number(second.toFixed(3)) / 10) > Math.floor(second / 10)
  return (
    <span className="linkedTrack" data-clock={cast ? 'round' : 'buy'}>
      <span>{title(agent)} · {cast ? title(ability) : 'Operator'} · {place}</span>
      <span><b>{crossesBand && '<'}{seconds.format(second)} s</b> from {cast ? 'round start' : 'buy end'}</span>
      <span className="linkedAxis" aria-hidden="true"><i style={{ width: second / max * 100 + '%' }} /></span>
    </span>
  )
}

export function LinkedRounds({ rows, local, open }: {
  rows: Evidence[]; local: boolean; open: (g: EvidenceGroup) => void
}) {
  const { events, linked, readable } = useMemo(() => linkedEvents(rows), [rows])
  const [index, setIndex] = useState(0)
  const pages = Math.ceil(events.length / pageSize)
  const current = Math.min(index, pages - 1)
  const start = current * pageSize
  const missing = events.length - readable
  // Give every page the same scale. Each track starts at its own measured boundary.
  const latest = events.reduce((high, e) => Math.max(high, e.cast.second, e.shots?.at(-1)?.second ?? 0), 0)
  const max = Math.max(1, Math.ceil(latest / 10)) * 10
  return (
    <section className="linkedRounds" aria-label="Same-round timeline">
      <div className="linkedHeading">
        <h3>Same-round timeline</h3>
        {pages > 1 && <div className="linkedPager">
          <button aria-label="Previous linked rounds" disabled={!current} onClick={() => setIndex(current - 1)}>
            <ChevronLeft size={16} />
          </button>
          <span aria-live="polite">{current + 1} / {pages}</span>
          <button aria-label="Next linked rounds" disabled={current === pages - 1} onClick={() => setIndex(current + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>}
      </div>
      {events.length === 0 ? <p>No located first casts in this area for this period.</p> : <>
        <p>{readable ? <>
          Operator eliminations in {linked} of {readable} readable {readable === 1 ? 'round' : 'rounds'}.
          {missing > 0 && ' Unreadable in ' + missing + ' more.'}
        </> : 'No readable weapon data.'} Separate clocks, 0–{max} s.</p>
        {events.slice(start, start + pageSize).map(({ row, cast, shots }) => {
          const { round, suffix } = row
          const label = 'Round ' + round.number + ' · ' + date(round.date, true) + suffix
          return (
            <button key={round.key} className="linkedRound" onClick={() => open({ label, rows: [row] })}>
              <span className="linkedRoundHead">
                <strong><span className="srOnly">Review linked round </span><span aria-hidden="true">R</span>{round.number}
                  {' · '}{date(round.date)}{suffix}</strong>
                <span>{inventory[round.inventory]} at buy end</span>
                <ChevronRight size={15} aria-hidden="true" />
              </span>
              <Track event={cast} ability={cast.ability} map={round.map} local={local} max={max} />
              {shots?.length ? shots.map((shot, i) => (
                <Track key={i} event={shot} map={round.map} local={local} max={max} />
              )) : <span>{shots ? 'No Operator elimination recorded' : 'Weapon data unavailable'}</span>}
            </button>
          )
        })}
      </>}
    </section>
  )
}
