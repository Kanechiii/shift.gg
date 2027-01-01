import { useMemo } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Summary } from './analyze'
import { pct } from './Panels'
import { changeLabel, type Periods } from './periods'
import { radiusCheck } from './radiusCheck'
import type { EvidenceGroup } from './scouting'
import './radiusStudy.css'

export function RadiusStudy({ s, periods, open }: {
  s: Summary; periods: Periods; open: (group: EvidenceGroup) => void
}) {
  const study = useMemo(() => radiusCheck(s, periods), [s, periods])
  if (!study) return null
  const { rows, stable } = study
  const sign = Math.sign(rows[0].change)
  const direction = sign < 0 ? 'Lower' : sign > 0 ? 'Higher' : 'Equal'
  const changes = rows.filter(row => row.changed.length)
  return (
    <section className="radiusStudy" aria-label="Radius check">
      <div>
        <div className="radiusHeading">
          <svg viewBox="-33 -33 66 66" aria-hidden="true" fill="none" stroke="currentColor">
            {rows.map(({ radius }) => <circle key={radius} r={radius * 5}
              strokeWidth={radius === 5 ? 2.5 : 1} opacity={radius === 5 ? 1 : 0.55} />)}
            <circle r={3} fill="currentColor" />
          </svg>
          <div>
            <h3>How does the latest share compare?</h3>
            <strong className={stable ? undefined : 'scoutWarning'}>
              {stable ? direction + ' at all four radii' : 'The direction depends on the radius'}
            </strong>
          </div>
        </div>
        <p>Each circle uses the same centre and the same located first casts.
          The map and round labels keep the 5 m boundary.</p>
        {changes.length > 0 && <p>Check which casts move inside or outside when the radius changes.</p>}
        <div className="radiusActions">
          {changes.map(({ radius, changed }) => {
            const count = changed.length + (changed.length === 1 ? ' changed round' : ' changed rounds')
            return (
              <button key={radius} aria-label={radius + ' m, review ' + count}
                onClick={() => open({ label: radius + ' m vs 5 m, ' + count, rows: changed })}>
                {radius} m, review {count}<ArrowUpRight size={16} aria-hidden="true" />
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
          <tr key={radius} data-baseline={radius === 5}>
            <th scope="row">{radius} m{radius === 5 && <span className="srOnly"> map boundary</span>}</th>
            {[earlier, latest].map(({ hits, total }, i) => (
              <td key={i}>
                <b>{pct(hits, total)}</b>
                <span className="radiusTrack" aria-hidden="true"><i style={{ width: hits * 100 / total + '%' }} /></span>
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
