import { useEffect, useId, useImperativeHandle, useMemo, useState, type Ref } from 'react'
import { ChevronDown, ChevronRight, Clock3, Crosshair, Grid2X2, Info, ScanSearch, UsersRound } from 'lucide-react'
import { Detail } from './Detail'
import { Deck } from './Deck'
import { bandLabels, operatorBand, carrierCoverage, carrierHistory, insideRows, operatorAdvice, operatorCircle, operatorFinding, operatorMatrix, tiedRows, timeGroups, type OperatorGroup, type OperatorUse } from './operator'
import { uniq, type Evidence } from './analyze'
import { teams } from './fictional'
import { sprite } from './Lineups'
import { evidenceArea, type EvidenceGroup } from './scouting'
import { date, pct, sideNames, title } from './Panels'
import type { Inventory, Side } from './model'
import { inventoryLabels } from './Rounds'
import { floorTransform, mapFrame } from './zones'
import { toScreen } from './floor'
import { Ground, GroundNote, NamePlace, useOutline } from './Ground'

type EvidenceProps = { use: OperatorUse; open: (group: EvidenceGroup) => void }
const roundsText = (n: number) => n + (n === 1 ? ' round' : ' rounds')
const eliminationsText = (n: number) => n + (n === 1 ? ' elimination' : ' eliminations')

type TimingPreview = { label: string; shots: Set<OperatorUse['shots'][number]> }
function ShotMap({ use, map, local, preview }: {
  use: OperatorUse; map: string; local: boolean; preview: TimingPreview | null
}) {
  const { mid, width } = mapFrame(use.located.map((shot) => ({ xy: shot.point! })), local, useOutline(map, local))
  const height = width * 0.62
  const center = use.center && toScreen(use.center, local)
  const hits = use.located.filter((shot) => shot.inside).length
  const radius = 0.0105 * width
  return (
    <div className="castMap habitMap">
      <svg viewBox={[mid[0] - width / 2, mid[1] - height / 2, width, height].join(' ')}
        role="img" aria-label={use.center
      ? `${hits} of ${use.located.length} located Operator eliminations in ${operatorCircle(use.place)}`
      : use.located.length === 1 ? '1 located Operator elimination' : `${use.located.length} located Operator eliminations`}>
        {local ? <Ground map={map} width={width} /> : <g transform={floorTransform(map)}><Deck name={map} /></g>}
        {center && <circle className="castArea" cx={center[0]} cy={center[1]} r="5" strokeWidth={0.005 * width} />}
        {use.located.map((shot, i) => {
          const [cx, cy] = toScreen(shot.point!, local)
          const highlight = preview ? (preview.shots.has(shot) ? 'match' : 'other') : undefined
          return shot.inside
            ? <circle key={i} className="habitDot" data-preview={highlight} data-inside cx={cx} cy={cy} r={radius} strokeWidth={0.0032 * width} />
            : <rect key={i} className="habitDot" data-preview={highlight} x={cx - radius} y={cy - radius}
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

function Bars({ groups, total, unit, open, preview }: {
  groups: OperatorGroup[]
  total: number
  unit: string
  open: (group: OperatorGroup) => void
  preview?: (index: number | null) => void
}) {
  return (
    <div className="opBars">
      {groups.map((group, index) => (
        <button key={group.label} disabled={!group.count}
          onPointerEnter={e => { if (e.pointerType === 'mouse' && group.count) preview?.(index) }}
          onPointerLeave={() => preview?.(null)}
          onFocus={() => preview?.(index)} onBlur={() => preview?.(null)}
          onClick={() => { preview?.(null); open(group) }}>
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

function Timing({ use, open, activePreview, preview }: EvidenceProps & {
  activePreview: TimingPreview | null
  preview: (data: TimingPreview | null) => void
}) {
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
        {activePreview ? (
          <p className="opPreview" role="status" aria-label="Timing preview">
            <b>{activePreview.label}</b>
            {use.located.filter(shot => activePreview.shots.has(shot)).length} of {activePreview.shots.size} located
          </p>
        ) : <p role="status">{events.length} of {eliminationsText(use.shots.length)} in {roundsText(rounds)}</p>}
        <Bars groups={name === 'All' ? use.bands : timeGroups(events)} total={events.length} unit="eliminations"
          preview={index => preview(index == null ? null : {
            label: bandLabels[index],
            // One round can have eliminations in two windows. Match the individual events.
            shots: new Set(events.filter(shot => operatorBand(shot.second) === index)),
          })}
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
      <div className="opMatrixSummary" role="status">
        {data.count ? <>
          <strong>{eliminationsText(data.count)} in {roundsText(data.rounds)}</strong>
          <Detail className="matrixInfo" detail={<>
            <b>Eliminations after buy end</b>
            <span>Each row counts one location. A round can appear in several cells.</span>
            <span>Team loadout known<strong>{data.knownLoadout} of {roundsText(data.rounds)}</strong></span>
          </>}>
            {data.loadout == null ? 'Loadout unknown' : 'Median loadout ' + data.loadout.toLocaleString('en-US')}
            <Info size={16} aria-hidden="true" />
          </Detail>
          {data.missingInventory > 0 && <span>Inventory unknown in {roundsText(data.missingInventory)}</span>}
        </> : 'No eliminations match these filters.'}
      </div>
      {data.count > 0 && <>
        <table aria-label="Operator eliminations by location and time">
          <thead><tr><th scope="col">From buy end</th>{bandLabels.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{data.areas.map((area) => (
            <tr key={area.label}>
              <th scope="row">
                {area.label}
                <small>{area.count} of {data.count}<span className="srOnly"> eliminations</span></small>
                <small>{roundsText(area.rounds)}</small>
                {area.small && <small className="opSample">Small sample</small>}
              </th>
              {area.cells.map((cell) => {
                const share = pct(cell.count, area.count)
                const rounds = roundsText(cell.rows.length)
                const location = evidenceArea(area.label, local)
                const label = ['Operator', location, cell.label, shooter, stock].filter(Boolean).join(', ')
                return (
                  <td key={cell.label}>
                    <button disabled={!cell.count} onClick={() => open({
                      label, rows: cell.rows,
                      finding: {
                        kind: 'Operator', shots: cell.shots, hits: cell.count, total: area.count, unit: 'eliminations', small: area.small,
                        context: location + ', ' + cell.label + ' after buy end',
                        basis: shooter + ', ' + (stock || 'All inventories'),
                      },
                    })}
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
  // Delay the first table calculation, then keep the selection across folds.
  const [expanded, setExpanded] = useState<boolean | null>(null)
  useImperativeHandle(reveal, () => () => setExpanded(true), [])
  return (
    <div className="opMatrix">
      <button id="agentMatrix" className="opMatrixToggle" aria-expanded={!!expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        <Grid2X2 size={16} />Location and timing by agent<ChevronDown size={16} />
      </button>
      <div id={id} hidden={!expanded}>{expanded !== null && <MatrixTable {...props} />}</div>
    </div>
  )
}

function CarrierHistory({ rows, local, open }: {
  rows: Evidence[]; local: boolean; open: (group: EvidenceGroup) => void
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const games = useMemo(() => expanded ? carrierHistory(rows) : [], [expanded, rows])
  const roster = local ? undefined : teams.find(team => team.id === rows[0]?.round.teamId)?.players
  return (
    <div className="opHistory">
      <button className="opMatrixToggle" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        <UsersRound size={16} />Carrier history<ChevronDown size={16} />
      </button>
      <section id={id} hidden={!expanded} aria-label="Carrier history">
        <p>Known carriers at buy end. The shooter can differ. Shared rounds count once per carrier.</p>
        <div className="opGames">
          {games.map(game => {
            const day = date(game.date) + game.suffix
            const gap = (label: string, missing: Evidence[]) => missing.length > 0 && (
              <button className="opGap" aria-label={[day, label, roundsText(missing.length)].join(', ')}
                onClick={() => open({ label: day + ', ' + label, rows: missing })}>
                <span>{label}</span><strong>{missing.length}</strong>
              </button>
            )
            return (
              <div key={game.key} role="group" aria-label={day}>
                <b>{day}</b>
                {game.holders.map(holder => {
                  const name = title(holder.label)
                  const portrait = roster?.find(p => p.agent === holder.label)?.portrait
                  const share = holder.count + ' of ' + game.held
                  const leader = holder.label === game.leader
                  return (
                    <button key={holder.label} data-lead={leader}
                      aria-label={[day, name, share + ' known carrier ' + (game.held === 1 ? 'round' : 'rounds') + ' at buy end'].join(', ')}
                      onClick={() => open({ label: day + ', ' + name + ' at buy end', rows: holder.rows })}>
                      {portrait != null && <i className="agentPhoto" aria-hidden="true" style={{ backgroundPosition: sprite(portrait) }} />}
                      <span>{name}{leader && game.holders.length > 1 && <small>Most rounds</small>}</span>
                      <strong>{share}</strong>
                    </button>
                  )
                })}
                {!game.present && <span>No confirmed Operator</span>}
                {gap('Unknown carrier', game.unknownCarrier)}
                {gap('Unknown inventory', game.unknownInventory)}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export function OperatorSpots({ use, rows, map, side, local, open, reveal }: {
  reveal?: Ref<() => void>
  rows: Evidence[]
  use: OperatorUse
  map: string
  side: Side
  local: boolean
  open: (group: EvidenceGroup) => void
}) {
  const { shots, held, holders } = use
  const [preview, setPreview] = useState<TimingPreview | null>(null)
  useEffect(() => {
    if (!preview) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [preview])
  const where = `${title(map)} ${sideNames[side].toLowerCase()}`
  const finding = operatorFinding(use, local)
  const advice = operatorAdvice(use)
  const spots = use.center ? insideRows(use) : uniq(shots.map((shot) => shot.row))
  const tied = tiedRows(use)
  const label = use.center ? 'Operator in the 5 m circle' : 'Operator eliminations'
  return (
    <section className="card operatorUse" aria-label="Operator position and timing">
      <div className="habitText">
        <h2>{finding.headline}</h2>
        <div className="opFinding">
          <b>{where}</b>
          {finding.clock && <span>{finding.clock}</span>}
          {finding.sample && <Detail className="opCoverage" detail={<>
            <b>Rounds with an Operator elimination</b>
            <span>{finding.coverage}</span>
            <span>Each round counts once, even with several eliminations.</span>
          </>}>
            <span>{finding.sample}{use.readable > 1 && <span className="srOnly"> had an elimination</span>}</span>
            <Info size={16} aria-hidden="true" />
          </Detail>}
          {finding.warnings.map(warning => <strong key={warning}>{warning}</strong>)}
        </div>
      </div>
      <div className="operatorUseGrid">
        <div className="opPositions" role="group" aria-label="Shooter positions at elimination">
          <h3>
            <Detail className="opMapLabel" detail={<>
              <b>Recorded eliminations only</b>
              <span>Misses and time holding an angle are unknown. The carrier at buy end can differ from the shooter.</span>
            </>}>
              <Crosshair size={16} />Shooter positions at elimination<Info size={16} aria-hidden="true" />
            </Detail>
          </h3>
          <ShotMap preview={preview} use={use} map={map} local={local} />
          {shots.length > 0 && <MapKey use={use} open={open} />}
        </div>
        <div className="operatorUseSide">
          <Timing activePreview={preview} preview={setPreview} use={use} open={open} />
          <div role="group" aria-label="Operator carriers">
            <h3><UsersRound size={16} />Operator carriers at buy end</h3>
            <p>{carrierCoverage(use)}</p>
            {held > 0 && <Bars groups={holders} total={held} unit="rounds" open={(g) => open({ label: title(g.label) + ' with Operator', rows: g.rows })} />}
          </div>
        </div>
      </div>
      {use.readable + use.unread > 0 && <div className="opDetails">
        <CarrierHistory rows={rows} local={local} open={open} />
        {shots.length > 0 && <OperatorMatrix reveal={reveal} key={JSON.stringify([map, side, shots[0].row.round.teamId])} use={use} local={local} open={open} />}
      </div>}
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
