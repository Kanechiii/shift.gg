import { useId, useImperativeHandle, useMemo, useState, type Ref } from 'react'
import { ChevronDown, ChevronRight, Clock3, Crosshair, Grid2X2, ScanSearch, UsersRound } from 'lucide-react'
import { circleLabel } from './places'
import { Deck } from './Deck'
import { bandLabels, carrierCoverage, insideRows, operatorAdvice, operatorFinding, operatorMatrix, tiedRows, timeGroups, type OperatorGroup, type OperatorUse } from './operator'
import { uniq } from './analyze'
import type { EvidenceGroup } from './scouting'
import { pct, sideNames, title } from './Panels'
import type { Inventory, Side } from './model'
import { inventoryLabels } from './Rounds'
import { floorTransform, mapFrame } from './zones'
import { toScreen } from './floor'
import { Ground, GroundNote, NamePlace, useOutline } from './Ground'

type EvidenceProps = { use: OperatorUse; open: (group: EvidenceGroup) => void }
const roundsText = (n: number) => n + (n === 1 ? ' round' : ' rounds')
const eliminationsText = (n: number) => n + (n === 1 ? ' elimination' : ' eliminations')

function ShotMap({ use, map, local }: { use: OperatorUse; map: string; local: boolean }) {
  const { mid, width } = mapFrame(use.located.map((shot) => ({ xy: shot.point! })), local, useOutline(map, local))
  const height = width * 0.62
  const center = use.center && toScreen(use.center, local)
  const hits = use.located.filter((shot) => shot.inside).length
  const radius = 0.0105 * width
  return (
    <div className="castMap habitMap" role="img" aria-label={use.center
      ? `${hits} of ${use.located.length} located Operator eliminations ${circleLabel(use.place, local)}`
      : use.located.length === 1 ? '1 located Operator elimination' : `${use.located.length} located Operator eliminations`}>
      <svg viewBox={[mid[0] - width / 2, mid[1] - height / 2, width, height].join(' ')}>
        {local ? <Ground map={map} width={width} /> : <g transform={floorTransform(map)}><Deck name={map} /></g>}
        {center && <circle className="castArea" cx={center[0]} cy={center[1]} r="5" strokeWidth={0.005 * width} />}
        {use.located.map((shot, i) => {
          const [cx, cy] = toScreen(shot.point!, local)
          return shot.inside
            ? <circle key={i} className="habitDot" data-inside cx={cx} cy={cy} r={radius} strokeWidth={0.0032 * width} />
            : <rect key={i} className="habitDot" x={cx - radius} y={cy - radius}
                width={radius * 2} height={radius * 2} strokeWidth={0.0032 * width} />
        })}
      </svg>
      {!use.located.length && <span>No recorded shooter positions</span>}
    </div>
  )
}

function MapKey({ use, open }: EvidenceProps) {
  const groups = [
    { mark: 'inside', name: 'Inside 5 m', shots: use.located.filter((shot) => shot.inside) },
    { mark: 'other', name: use.center ? 'Outside 5 m' : 'Position known', shots: use.located.filter((shot) => !shot.inside) },
    { mark: 'missing', name: 'Position missing', shots: use.shots.filter((shot) => !shot.point) },
  ]
  return (
    <div className="opMapKey">
      {groups.map(({ mark, name, shots }) => {
        if (!shots.length) return null
        const rows = uniq(shots.map((shot) => shot.row))
        const sample = eliminationsText(shots.length) + ' in ' + roundsText(rows.length)
        return (
          <button key={mark} data-mark={mark} aria-label={name + ', ' + sample + '. Open rounds'}
            onClick={() => open({ label: 'Operator ' + name.toLowerCase(), rows })}>
            <i aria-hidden="true" />
            <span>{name}<small>{sample}</small></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )
      })}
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
              {group.rows.length !== group.count && ' in ' + roundsText(group.rows.length)}
            </small>
          </span>
          <span className="bar" aria-hidden="true"><i style={{ width: total ? pct(group.count, total) : 0 }} /></span>
          <strong>{group.count} <small>of {total}<span className="srOnly"> {total === 1 ? unit.slice(0, -1) : unit}
            {', ' + pct(group.count, total)}
            {group.rows.length !== group.count && ' in ' + roundsText(group.rows.length)}
          </span></small></strong>
        </button>
      ))}
    </div>
  )
}

function Timing({ use, open }: EvidenceProps) {
  const [filter, setFilter] = useState('All')
  const scopes = [
    { name: 'All', events: use.shots },
    { name: 'Inside 5 m', events: use.located.filter(shot => shot.inside) },
    { name: 'Outside 5 m', events: use.located.filter(shot => !shot.inside) },
  ]
  const active = use.center && scopes.find(scope => scope.name === filter && scope.events.length)
  const { name, events } = active || scopes[0]
  const label = name === 'All' ? 'Operator' : 'Operator ' + name.toLowerCase()
  const rounds = uniq(events.map(shot => shot.row)).length
  return (
    <div role="group" aria-label="Operator timing">
      <h3><Clock3 size={16} />Eliminations after buy end</h3>
      {use.shots.length ? <>
        {use.center && <div className="opScope">
          {scopes.map(scope => <button key={scope.name} aria-pressed={name === scope.name}
            disabled={!scope.events.length} onClick={() => setFilter(scope.name)}>{scope.name}</button>)}
        </div>}
        <p role="status">{events.length} of {eliminationsText(use.shots.length)} in {roundsText(rounds)}.
          {' '}Misses and time holding an angle are unknown.</p>
        <Bars groups={name === 'All' ? use.bands : timeGroups(events)} total={events.length} unit="eliminations"
          open={g => open({ label: label + ', ' + g.label, rows: g.rows })} />
      </> : <p>No elimination times to compare.</p>}
    </div>
  )
}

type MatrixProps = EvidenceProps & { local: boolean }

function MatrixTable({ use, local, open }: MatrixProps) {
  const [agent, setAgent] = useState('')
  const [inventory, setInventory] = useState<Inventory | ''>('')
  const selected = use.shots.some((s) => s.agent === agent) ? agent : ''
  const data = useMemo(() => operatorMatrix(use, local, selected, inventory), [use, local, selected, inventory])
  const shooter = selected ? title(selected) : 'All agents'
  const stock = inventory ? inventoryLabels[inventory] + ' at buy end' : ''
  return (
    <div className="opMatrixContent">
      <div className="opMatrixFilters">
        <label>Agent at elimination
          <select value={selected} onChange={(e) => setAgent(e.target.value)}>
            <option value="">All agents</option>
            {data.agents.map((a) => <option value={a} key={a}>{title(a)}</option>)}
          </select>
        </label>
        <label>Team inventory at buy end
          <select value={inventory} onChange={(e) => setInventory(e.target.value as Inventory | '')}>
            <option value="">All inventories</option>
            {Object.entries(inventoryLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <p role="status">{data.count ? <>
        <strong>{eliminationsText(data.count)} in {roundsText(data.rounds)}.</strong>{' '}
        {data.loadout == null ? 'Team loadout unknown.' :
          `Median team loadout ${data.loadout.toLocaleString('en-US')} (${data.knownLoadout} of ${roundsText(data.rounds)} known).`}
        {data.missingInventory > 0 && ` Inventory unknown in ${roundsText(data.missingInventory)}.`}
      </> : 'No recorded eliminations match these filters.'}</p>
      {data.count > 0 && <>
        <p>Each row shows when eliminations happened at one location, timed from buy end. Select a count to open its rounds. A round can appear in several cells.</p>
        <table aria-label="Operator eliminations by location and time">
          <thead><tr><th scope="col">Location</th>{bandLabels.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{data.areas.map((area) => (
            <tr key={area.label}>
              <th scope="row">{area.label}<small>{roundsText(area.rounds)}</small>{area.small && <small className="opSample">Small sample</small>}</th>
              {area.cells.map((cell) => {
                const share = pct(cell.count, area.count)
                const rounds = roundsText(cell.rows.length)
                // A saved evidence reason must not retain a coach's editable map label.
                const location = local && area.label.startsWith('Near ') ? 'Named area' : area.label
                const label = ['Operator', location, cell.label, shooter, stock].filter(Boolean).join(', ')
                return (
                  <td key={cell.label}>
                    <button disabled={!cell.count} onClick={() => open({ label, rows: cell.rows })}
                      aria-label={`${area.label}, ${cell.label} after buy end, ${share}, ${cell.count} of ${eliminationsText(area.count)} in ${rounds}, ${shooter}`}>
                      <strong>{share}</strong>
                      <small>{cell.count} of {area.count}</small>
                      <small>{rounds}</small>
                      <span aria-hidden="true"><i style={{ width: share }} /></span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}</tbody>
        </table>
      </>}
    </div>
  )
}

function OperatorMatrix({ reveal, ...props }: MatrixProps & { reveal?: Ref<() => void> }) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  useImperativeHandle(reveal, () => () => setExpanded(true), [])
  return (
    <div className="opMatrix">
      <button id="agentMatrix" className="opMatrixToggle" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        <Grid2X2 size={16} />Location and timing by agent<ChevronDown size={16} />
      </button>
      <div id={id} hidden={!expanded}>{expanded && <MatrixTable {...props} />}</div>
    </div>
  )
}

export function OperatorSpots({ use, map, side, local, open, reveal }: {
  reveal?: Ref<() => void>
  use: OperatorUse
  map: string
  side: Side
  local: boolean
  open: (group: EvidenceGroup) => void
}) {
  const { shots, held, holders } = use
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
        <div className="opPositions" role="group" aria-label="Shooter positions at elimination">
          <h3><Crosshair size={16} />Shooter positions at elimination</h3>
          <ShotMap use={use} map={map} local={local} />
          {shots.length > 0 && <MapKey use={use} open={open} />}
        </div>
        <div className="operatorUseSide">
          <Timing key={JSON.stringify([map, side, shots[0]?.row.round.teamId, use.center])} use={use} open={open} />
          <div role="group" aria-label="Operator carriers">
            <h3><UsersRound size={16} />Operator carriers at buy end</h3>
            <p>{carrierCoverage(use)} {held > 0 && 'The carrier can differ from the shooter.'}</p>
            {held > 0 && <Bars groups={holders} total={held} unit="rounds" open={(g) => open({ label: title(g.label) + ' with Operator', rows: g.rows })} />}
          </div>
        </div>
      </div>
      {shots.length > 0 && <OperatorMatrix reveal={reveal} key={JSON.stringify([map, side, shots[0].row.round.teamId])} use={use} local={local} open={open} />}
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
    </section>
  )
}
