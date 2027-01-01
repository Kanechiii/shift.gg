import { useMemo, useState } from 'react'
import { ArrowUpRight, Info } from 'lucide-react'
import type { Summary } from './analyze'
import { Detail } from './Detail'
import { toScreen } from './floor'
import { pct } from './Panels'
import { changeLabel, type Periods } from './periods'
import { radiusCheck } from './radiusCheck'
import type { EvidenceGroup } from './scouting'
import './radiusStudy.css'

export function RadiusStudy({ s, periods, local, open }: {
  s: Summary; periods: Periods; local: boolean; open: (group: EvidenceGroup) => void
}) {
  const study = useMemo(() => radiusCheck(s, periods), [s, periods])
  const [selected, select] = useState(5)
  const [preview, show] = useState<number | null>(null)
  if (!study || !s.center) return null
  const { rows, stable } = study
  const sign = Math.sign(rows[0].change)
  const direction = sign < 0 ? 'Lower' : sign > 0 ? 'Higher' : 'Equal'
  const active = rows.find(row => row.radius === (preview ?? selected))!
  const outer = rows.at(-1)!
  const [x, y] = toScreen(s.center, local)
  // Reuse the exact boundary decisions from the drill-through rather than rounding positions.
  const changed = new Set(active.changed.map(e => e.round.key))
  const edge = new Set(outer.changed.map(e => e.round.key))
  return (
    <section className="radiusStudy" aria-label="Radius check">
      <div>
        <div className="radiusHeading">
          <h3>{stable ? direction + ' at all four radii' : 'The change depends on the radius'}</h3>
          <strong>{active.radius} m</strong>
        </div>
        <div className="radiusPlots">
          {(['earlier', 'latest'] as const).map(period => {
            const label = period === 'earlier' ? 'Earlier' : 'Latest'
            const { hits, total } = active[period]
            const shown = outer[period].hits
            return (
              <Detail key={period} className="radiusPlot" detail={<>
                <b>{label} first casts</b>
                <span>Within {active.radius} m<strong>{hits} of {total}</strong></span>
                {active !== outer && <span>Outside, up to {outer.radius} m<strong>{shown - hits}</strong></span>}
                <span>Beyond {outer.radius} m<strong>{total - shown}</strong></span>
                <span>Rounds<strong>{periods[period].rows.length - total} unavailable</strong></span>
                Filled dots mark casts inside the ring. Only origins within {outer.radius} m appear. Dots can overlap.
              </>}>
                <svg viewBox="-68 -68 136 136" aria-hidden="true">
                  <circle r="60" className="radiusEdge" />
                  <path d="M-60 0H60M0 -60V60" />
                  <circle r="50" className="radiusMap" />
                  <circle r="50" className="radiusRing" style={{ transform: 'scale(' + active.radius / 5 + ')' }} />
                  {periods[period].points.map(({ xy, round, inside }) => {
                    if (!inside && !edge.has(round.key)) return null
                    const [cx, cy] = toScreen(xy, local)
                    return <circle key={round.key} cx={(cx - x) * 10} cy={(cy - y) * 10} r={3.5}
                      data-inside={inside !== changed.has(round.key)} />
                  })}
                </svg>
                <span>{label}<Info size={14} aria-hidden="true" /> <b>{hits} of {total}</b></span>
              </Detail>
            )
          })}
        </div>
        <div className="radiusActions">
          <span>Map stays at 5 m</span>
          {rows.filter(row => row.changed.length).map(({ radius, changed }) => {
            const count = changed.length + (changed.length === 1 ? ' changed round' : ' changed rounds')
            return (
              <button key={radius} aria-label={radius + ' m, review ' + count}
                onClick={() => open({ label: radius + ' m vs 5 m, ' + count, rows: changed })}>
                {radius} m, {count}<ArrowUpRight size={16} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>
      <table aria-label="Located first casts within four radii of the same centre">
        <thead><tr>
          <th scope="col">Radius</th>
          <th scope="col">Earlier</th>
          <th scope="col">Latest</th>
          <th scope="col">Change</th>
        </tr></thead>
        <tbody>{rows.map(({ radius, earlier, latest, change }) => (
          <tr key={radius} data-active={radius === active.radius}
            onPointerMove={e => { if (e.pointerType === 'mouse') show(radius) }}
            onPointerLeave={() => show(null)}>
            <th scope="row">
              <button aria-pressed={radius === selected} aria-label={'Preview ' + radius + ' m'}
                onFocus={() => show(radius)} onBlur={() => show(null)} onClick={() => select(radius)}>
                {radius} m
              </button>
              {radius === 5 && <span className="srOnly"> map boundary</span>}
            </th>
            {[earlier, latest].map(({ hits, total }, i) => (
              <td key={i}>
                <b>{pct(hits, total)}</b>
                {hits} of {total}
              </td>
            ))}
            <td>{changeLabel(change)}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  )
}
