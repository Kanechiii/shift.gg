import { Clock3, ScanSearch, UsersRound } from 'lucide-react'
import { circleLabel } from './places'
import { Deck } from './Deck'
import { carrierCoverage, insideRows, operatorAdvice, operatorFinding, tiedRows, type OperatorGroup, type OperatorUse } from './operator'
import { uniq } from './analyze'
import type { EvidenceGroup } from './scouting'
import { pct, sideNames, title } from './Panels'
import type { Side } from './model'
import { floorTransform, mapFrame } from './zones'
import { toScreen } from './floor'
import { Ground, GroundNote, NamePlace, useOutline } from './Ground'

function ShotMap({ use, map, local }: { use: OperatorUse; map: string; local: boolean }) {
  const { mid, width } = mapFrame(use.located.map((shot) => ({ xy: shot.point! })), local, useOutline(map, local))
  const height = width * 0.62
  const center = use.center && toScreen(use.center, local)
  const hits = use.located.filter((shot) => shot.inside).length
  return (
    <div className="castMap habitMap" role="img" aria-label={use.center
      ? `${hits} of ${use.located.length} located Operator eliminations ${circleLabel(use.place, local)}`
      : use.located.length === 1 ? '1 located Operator elimination' : `${use.located.length} located Operator eliminations`}>
      <svg viewBox={[mid[0] - width / 2, mid[1] - height / 2, width, height].join(' ')}>
        {local ? <Ground map={map} width={width} /> : <g transform={floorTransform(map)}><Deck name={map} /></g>}
        {center && <circle className="castArea" cx={center[0]} cy={center[1]} r="5" strokeWidth={0.005 * width} />}
        {use.located.map((shot, i) => {
          const [cx, cy] = toScreen(shot.point!, local)
          return (
            <circle key={i} className="habitDot" data-inside={shot.inside || undefined}
              cx={cx} cy={cy} r={0.0105 * width} strokeWidth={0.0032 * width} />
          )
        })}
      </svg>
    </div>
  )
}

function Bars({ groups, total, unit, open }: {
  groups: OperatorGroup[]
  total: number
  unit: string
  open: (group: OperatorGroup) => void
}) {
  return (
    <div className="opBars">
      {groups.map((group) => (
        <button key={group.label} disabled={!group.count} onClick={() => open(group)}>
          <span>
            {unit === 'rounds' ? title(group.label) : group.label}
            <br /><small aria-hidden="true">{pct(group.count, total)}
              {group.rows.length !== group.count && ` · ${group.rows.length} ${group.rows.length === 1 ? 'round' : 'rounds'}`}
            </small>
          </span>
          <span className="bar" aria-hidden="true"><i style={{ width: total ? pct(group.count, total) : 0 }} /></span>
          <strong>{group.count} <small>of {total}<span className="srOnly"> {total === 1 ? unit.slice(0, -1) : unit}
            {', ' + pct(group.count, total)}
            {group.rows.length !== group.count && ` in ${group.rows.length} ${group.rows.length === 1 ? 'round' : 'rounds'}`}
          </span></small></strong>
        </button>
      ))}
    </div>
  )
}

export function OperatorSpots({ use, map, side, local, open }: {
  use: OperatorUse
  map: string
  side: Side
  local: boolean
  open: (group: EvidenceGroup) => void
}) {
  const { shots, held, holders, bands } = use
  const where = `${title(map)} ${sideNames[side].toLowerCase()}`
  const finding = operatorFinding(use, local)
  const advice = operatorAdvice(use)
  const spots = use.center ? insideRows(use) : uniq(shots.map((shot) => shot.row))
  const tied = tiedRows(use)
  const label = use.center ? 'Operator near ' + (use.place ?? 'the marked spot') : 'Operator eliminations'
  return (
    <section className="card operatorUse" aria-label="Operator position and timing">
      <div className="habitText">
        <h2>{finding.headline}</h2>
        <p>{where}. {finding.timing}</p>
      </div>
      <div className="operatorUseGrid">
        <ShotMap use={use} map={map} local={local} />
        <div className="operatorUseSide">
          <div role="group" aria-label="Operator carriers">
            <h3><UsersRound size={16} />Who has it when buying ends</h3>
            <p>{carrierCoverage(use)}</p>
            {held > 0 && <Bars groups={holders} total={held} unit="rounds" open={(g) => open({ label: title(g.label) + ' with Operator', rows: g.rows })} />}
          </div>
          <div role="group" aria-label="Operator timing">
            <h3><Clock3 size={16} />All eliminations after buying ended</h3>
            {shots.length ? <Bars groups={bands} total={shots.length} unit="eliminations" open={(g) => open({ label: 'Operator, ' + g.label, rows: g.rows })} />
              : <p>No elimination times to compare.</p>}
          </div>
        </div>
      </div>
      {shots.length > 0 && (
        <div className="habitAdvice">
          <div><h3>If you face it</h3><p>{advice.facing}</p></div>
          <div><h3>If it is your team</h3><p>{advice.running}</p></div>
        </div>
      )}
      {spots.length > 0 && (
        <div className="habitActions">
          {(!tied.length || spots.length !== tied.length || spots.some((r, i) => r !== tied[i])) && (
            <button className="action" onClick={() => open({ label, rows: spots })}>
              <ScanSearch size={16} />Watch the {spots.length === 1 ? 'round' : spots.length + ' rounds'}
            </button>
          )}
          {tied.length > 0 && (
            <button className="action" onClick={() => open({ label: 'Tied Operator times', rows: tied })}>
              <Clock3 size={16} />Compare tied times
            </button>
          )}
          {local && use.center && <NamePlace map={map} xy={use.center} />}
        </div>
      )}
      {local && <GroundNote map={map} />}
      <p className="habitNote">
        Dots mark the shooter’s position at elimination. Misses and time holding an angle are unobserved.
        The carrier at buy end can differ from the shooter.
      </p>
    </section>
  )
}
