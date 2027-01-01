import { useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, Info, MapPin } from 'lucide-react'
import { Detail } from './Detail'
import type { linkedEvents } from './linkedEvents'
import type { Shot } from './model'
import { date, title } from './Panels'
import { placeName } from './places'
import type { EvidenceGroup } from './scouting'
import './linkedRounds.css'

const pageSize = 3
const inventory = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown inventory' }
const seconds = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 3 })

function Track({ event, map, local, ability }: {
  event: Shot; map: string; local: boolean; ability?: string
}) {
  const { point, second, agent } = event
  const name = point && placeName(map, point, local)
  const place = !point ? 'Position missing' : name ? (local ? 'Near ' + name : name)
    : 'X ' + Number(point[0].toFixed(1)) + ' m, Y ' + Number(point[1].toFixed(1)) + ' m'
  const cast = ability !== undefined
  const Icon = cast ? MapPin : Crosshair
  const crossesBand = Math.floor(Number(second.toFixed(3)) / 10) > Math.floor(second / 10)
  return (
    <span className="linkedTrack" data-clock={cast ? 'round' : 'buy'}>
      <span><Icon size={16} aria-hidden="true" />{title(agent)} {cast ? title(ability) : 'Operator'}, {place}</span>
      <b>{crossesBand && '<'}{seconds.format(second)} s<span className="srOnly"> from {cast ? 'round start' : 'buy end'}</span></b>
    </span>
  )
}

export function LinkedRounds({ timeline, local, open }: {
  timeline: ReturnType<typeof linkedEvents>; local: boolean; open: (g: EvidenceGroup) => void
}) {
  const { events, linked, readable } = timeline
  const [index, setIndex] = useState(0)
  const pages = Math.ceil(events.length / pageSize)
  const current = Math.min(index, pages - 1)
  const start = current * pageSize
  const missing = events.length - readable
  return (
    <section className="linkedRounds" aria-label="Same-round timeline">
      <div className="linkedHeading">
        <h3>Operator eliminations</h3>
        {readable > 0 && <Detail className="linkedTotal" detail={<>
          <b>Same-round timeline</b>
          <span>Operator eliminations in {linked} of {readable} readable {readable === 1 ? 'round' : 'rounds'}.</span>
          <span>Cast times and elimination times use separate clocks.</span>
          <span>The buy-end inventory does not identify the shooter.</span>
        </>}>
          <span><span className="srOnly">in </span>{linked} of {readable} <span className={missing ? undefined : 'srOnly'}>readable </span>{readable === 1 ? 'round' : 'rounds'}</span><Info size={15} aria-hidden="true" />
        </Detail>}
        {pages > 1 && <div className="linkedPager">
          <button aria-label="Previous linked rounds" disabled={!current} onClick={() => setIndex(current - 1)}>
            <ChevronLeft size={16} />
          </button>
          <span aria-live="polite">{current + 1} of {pages}</span>
          <button aria-label="Next linked rounds" disabled={current === pages - 1} onClick={() => setIndex(current + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>}
      </div>
      {events.length === 0 ? <p>No located first casts in this area for this period.</p> : <>
        {missing > 0 && <p className="linkedWarning">
          {readable ? missing + (missing === 1 ? ' round' : ' rounds') + ' without readable weapon data'
            : 'No readable weapon data'}
        </p>}
        <div className="linkedClocks">
          <span><MapPin size={16} aria-hidden="true" />Cast from round start</span>
          <span><Crosshair size={16} aria-hidden="true" />Operator from buy end</span>
        </div>
        {events.slice(start, start + pageSize).map(({ row, cast, shots }) => {
          const { round, suffix } = row
          const label = 'Round ' + round.number + ', ' + date(round.date, true) + suffix
          return (
            <button key={round.key} className="linkedRound" onClick={() => open({ label, rows: [row] })}>
              <span className="linkedRoundHead">
                <strong><span className="srOnly">Review linked round </span><span aria-hidden="true">R</span>{round.number}
                  {', '}{date(round.date)}{suffix}</strong>
                <span>{inventory[round.inventory]} <span>at buy end</span></span>
                <ChevronRight size={15} aria-hidden="true" />
              </span>
              <Track event={cast} ability={cast.ability} map={round.map} local={local} />
              {shots?.length ? shots.map((shot, i) => (
                <Track key={i} event={shot} map={round.map} local={local} />
              )) : <span>{shots ? 'No Operator elimination recorded' : 'Weapon data unavailable'}</span>}
            </button>
          )
        })}
      </>}
    </section>
  )
}
