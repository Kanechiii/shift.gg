import { useImperativeHandle, useMemo, useState, type Ref } from 'react'
import { ChevronDown, GitCompareArrows, Network, ScanEye } from 'lucide-react'
import type { Evidence, Filters, Summary } from './analyze'
import { connections, type Slice } from './connections'
import { changeLabel, type Periods } from './periods'
import { sideNames, title } from './Panels'
import { usePlaces } from './places'
import type { EvidenceGroup } from './scouting'
import { LinkedRounds } from './LinkedRounds'
import { linkedEvents, nearbyContrast } from './linkedEvents'
import { SelfScout } from './SelfScout'
import './connections.css'

type Context = {
  s: Summary; f: Filters; periods: Periods | null; team: string; local: boolean
  open: (group: EvidenceGroup) => void
  compare: (rows: [Evidence, Evidence]) => void
}

const inventory = ['with', 'without'] as const
const time = { earlier: 'Earlier', latest: 'Latest', all: 'All games' } as const
type Span = keyof typeof time

function SplitChart({ area, span, slice, open }: {
  area: string; span: Span; slice: Slice; open: Context['open']
}) {
  const sample = slice.with.located.length
  const reference = slice.without.located.length
  const diff = sample && reference
    ? 100 * (slice.with.hits.length / sample - slice.without.hits.length / reference) : null
  const link = (label: string, rows: Evidence[]) => () => open({ label: time[span] + ', ' + label, rows })
  const unknown = slice.unknown.located
  return (
    <section className="linkPeriod" role="group" aria-label={time[span] + ' split'}>
      <div className="linkPeriodHead">
        <strong>{time[span]}</strong>
        {diff === null ? <span>Incomplete split</span> : <b>{changeLabel(diff)}</b>}
      </div>
      {inventory.map(key => {
        const { hits, located, misses } = slice[key]
        const label = key === 'with' ? 'With' : 'Without'
        const fraction = hits.length + ' of ' + located.length
        const share = located.length ? Number((hits.length * 100 / located.length).toFixed(1)) + '%' : '—'
        return (
          <div className="linkSample" data-stock={key} key={key}>
            <button className="linkShare" disabled={!hits.length} onClick={link(label + ' Operator, ' + area, hits)}
              aria-label={label + ' inventory, ' + fraction + ' at ' + area}>
              <span>{label}</span><strong>{share}</strong>
              <span className="linkBar"><i style={{ width: located.length ? share : 0 }} /></span>
              <b>{located.length ? fraction : 'No sample'}</b>
            </button>
            <button className="linkOther" disabled={!misses.length} onClick={link(label + ' Operator, Outside ' + area, misses)}
              aria-label={label + ' inventory, ' + misses.length + ' elsewhere'}>
              {misses.length} elsewhere
            </button>
          </div>
        )
      })}
      <div className="linkCoverage">
        {Math.min(sample, reference) < 10 && <b>Small sample (under 10 casts)</b>}
        {unknown.length > 0 && <button onClick={link('Unknown inventory', unknown)}>
          {unknown.length === 1 ? '1 unknown inventory' : unknown.length + ' unknown inventories'}
        </button>}
        {!!slice.gaps.length && <button onClick={link('Origin gaps', slice.gaps)}>
          {slice.gaps.length} origin {slice.gaps.length === 1 ? 'gap' : 'gaps'}
        </button>}
        {!!slice.excluded.length && <button onClick={link('Excluded', slice.excluded)}>{slice.excluded.length} excluded</button>}
      </div>
    </section>
  )
}

function Pairing({ s, f, local, periods, open, compare }: Context) {
  const places = usePlaces()
  const { areas, hasPeriods, needsArea } = useMemo(() => connections(s, f.map, local, periods), [s, f.map, local, periods, places])
  const [target, setTarget] = useState('')
  const [prior, setPrior] = useState(false)
  const area = areas.find(a => a.label === target) ?? areas[0]
  const span = !hasPeriods ? 'all' : prior ? 'earlier' : 'latest'
  const chosen = area?.[span]
  const timeline = useMemo(() => {
    if (!chosen) return linkedEvents([])
    const keys = new Set([...chosen.with.hits, ...chosen.without.hits, ...chosen.unknown.hits].map(e => e.round.key))
    return linkedEvents(s.rows.filter(e => keys.has(e.round.key)))
  }, [s, chosen])
  const example = useMemo(() => nearbyContrast(timeline.events, local), [timeline, local, places])
  if (needsArea) return <p className="linkCaveat">Select comparable games or name a location to compare cast origins.</p>
  if (!area || !chosen) return (
    <p className="linkCaveat">No located first casts for this selection. Choose an observed ability or check round evidence for gaps.</p>
  )
  return (
    <div className="connectionBody">
      <div className="connectionStudy">
        <div className="linkHeadline">
          <h3>Where did the first cast come from?</h3>
          <label>Area
            <select aria-label="Connection area" value={area.label} onChange={e => setTarget(e.target.value)}>
              {areas.map(a => <option key={a.label}>{a.label}</option>)}
            </select>
          </label>
        </div>
        <p>Share of located first casts at <b>{area.label}</b> with and without an Operator at buy end.
          The gap is in percentage points (pp). Some casts happen before buy end.</p>
        <div className="linkCharts">
          {area.earlier && <SplitChart span="earlier" slice={area.earlier} area={area.label} open={open} />}
          <SplitChart span={hasPeriods ? 'latest' : 'all'} slice={area.latest} area={area.label} open={open} />
        </div>
        <p className="linkCaveat">
          {areas.length > 1 && 'Areas with both groups rank by the size of the latest gap. '}
          Check other games before treating a difference as a habit.
        </p>
        {example && <div className="linkExample">
          <div>
            <strong>First casts {example.separation}</strong>
            <p>{title(example.agent)} recorded the first Operator elimination for the team in both rounds,
              {' '}{local ? 'near ' : 'at '}{example.places[0]} in one and {example.places[1]} in the other.</p>
          </div>
          <button onClick={() => compare(example.pair)}>
            <GitCompareArrows size={17} />Compare rounds {example.pair[0].round.number} and {example.pair[1].round.number}
          </button>
        </div>}
      </div>
      <div className="connectionTimeline">
        {hasPeriods && <div role="group" aria-label="Timeline period" className="connectionTabs">
          <button aria-pressed={prior} onClick={() => setPrior(true)}>Earlier timeline</button>
          <button aria-pressed={!prior} onClick={() => setPrior(false)}>Latest timeline</button>
        </div>}
        <LinkedRounds key={JSON.stringify([span, area.label])} timeline={timeline} local={local} open={open} />
      </div>
    </div>
  )
}

export function TacticalLinks({ reveal, ...props }: Context & { reveal?: Ref<(self: boolean) => void> }) {
  const { f, team } = props
  const [self, setSelf] = useState(false)
  const [expanded, setExpanded] = useState(true)
  useImperativeHandle(reveal, () => showSelf => {
    setExpanded(true)
    setSelf(showSelf)
  }, [])
  return (
    <section className="card connections" aria-labelledby="tacticalLinks">
      <div className="connectionHead">
        <div>
          <h2 tabIndex={-1} id="tacticalLinks"><Network size={18} />Tactical connections</h2>
          <p><b>{team}</b> on {title(f.map)} ({sideNames[f.side]}), {title(f.agent)} {title(f.ability)}. Patch {f.patch}.</p>
        </div>
        <button className="ghost" aria-expanded={expanded} aria-controls="connectionsBody"
          aria-label={(expanded ? 'Collapse' : 'Expand') + ' connections'} onClick={() => setExpanded(!expanded)}>
          <ChevronDown size={18} />
        </button>
        <div className="connectionTabs" role="group" aria-label="Scouting focus">
          <button aria-pressed={!self} onClick={() => { setExpanded(true); setSelf(false) }}>
            <GitCompareArrows size={16} />Utility and Operator
          </button>
          <button id="selfScout" aria-pressed={self} onClick={() => { setExpanded(true); setSelf(true) }}>
            <ScanEye size={16} />Self-scout
          </button>
        </div>
      </div>
      <div id="connectionsBody" hidden={!expanded}>
        {/* Keep the chosen area, period and timeline page within this selection. */}
        <div hidden={self}><Pairing {...props} /></div>
        {self && <SelfScout {...props} />}
      </div>
    </section>
  )
}
