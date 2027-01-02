import { useId, useImperativeHandle, useMemo, useState, type Ref } from 'react'
import { ChevronDown, ChevronRight, GitCompareArrows, Info, MapPin, Network, ScanEye, TriangleAlert } from 'lucide-react'
import type { Evidence, Filters, Summary } from './analyze'
import { connections, type Coverage, type Slice } from './connections'
import { changeLabel, type Periods } from './periods'
import { sideNames, title } from './Panels'
import { usePlaces } from './places'
import { evidenceArea, type EvidenceGroup } from './scouting'
import { Detail } from './Detail'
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

export function CoverageLinks({ coverage, span, open }: {
  coverage: Coverage; span: Span; open: (span: Span, group: EvidenceGroup) => void
}) {
  const link = (label: string, rows: Evidence[]) => rows.length > 0 && (
    <button onClick={() => open(span, { label: time[span] + ', ' + label, rows })}>
      {label} ({rows.length})
    </button>
  )
  return <>
    {link('No observed cast', coverage.unobserved)}
    {link('Position unavailable', coverage.unlocated)}
    {link('Unknown inventory', coverage.unknownInventory)}
    {link('Excluded', coverage.excluded)}
  </>
}

function count(slice: Slice, key: typeof inventory[number]) {
  const { hits, located } = slice[key]
  return located.length ? hits.length + ' of ' + located.length : 'No sample'
}

function SplitChart({ area, local, ability, span, slice, current, open }: {
  area: string; local: boolean; ability: string; span: Span; slice: Slice; current: Span
  open: (span: Span, group: EvidenceGroup) => void
}) {
  const sample = slice.with.located.length
  const reference = slice.without.located.length
  const diff = sample && reference
    ? 100 * (slice.with.hits.length / sample - slice.without.hits.length / reference) : null
  const small = Math.min(sample, reference) < 10
  return (
    <section className="linkPeriod" role="group" aria-current={current === span} aria-label={time[span] + ' split'}>
      <div className="linkPeriodHead">
        <strong>{time[span]}</strong>
        <Detail className="linkGap" detail={<>
          <b>{time[span]} at {area}</b>
          <span>With Operator<strong>{count(slice, 'with')}</strong></span>
          <span>Without Operator<strong>{count(slice, 'without')}</strong></span>
          {diff === null ? 'Both groups need located casts to compare.' :
            'First cast share with an Operator at buy end minus the share without, in percentage points.'}
          {small && <span>Fewer than 10 casts in at least one group. Check other games before calling it a habit.</span>}
        </>}>
          {diff === null ? 'Incomplete split' : <b>{changeLabel(diff)}</b>}<Info size={15} aria-hidden="true" />
        </Detail>
      </div>
      {inventory.map(key => {
        const { hits, located, misses } = slice[key]
        const label = key === 'with' ? 'With' : 'Without'
        const link = (outside: boolean) => () => {
          const rows = outside ? misses : hits
          const location = (outside ? 'Outside ' : '') + evidenceArea(area, local)
          open(span, {
            label: [time[span], label + ' Operator', location].join(', '), rows,
            finding: {
              kind: 'Utility', hits: rows.length, total: located.length, unit: 'located first casts', small: located.length < 10,
              context: location + ', ' + label + ' Operator at buy end',
              basis: time[span] + ', ' + ability,
            },
          })
        }
        const fraction = count(slice, key)
        const share = located.length ? Number((hits.length * 100 / located.length).toFixed(1)) + '%' : '—'
        return (
          <div className="linkSample" data-stock={key} key={key}>
            <span className="linkRate">{label} Operator<strong>{share}</strong></span>
            {/* Never draw a partial sample. Large sets keep their exact count and percentage. */}
            {located.length > 0 && located.length <= 40 && (
              <span className="castMarks" aria-hidden="true">
                {located.map(row => <i key={row.round.key} data-in-area={hits.includes(row)} />)}
              </span>
            )}
            <button className="linkShare" disabled={!hits.length} onClick={link(false)}
              aria-label={label + ' inventory, ' + fraction + ' at ' + area}>
              {fraction}<ChevronRight size={15} aria-hidden="true" />
            </button>
            <button className="linkOther" disabled={!misses.length} onClick={link(true)}
              aria-label={label + ' inventory, ' + misses.length + ' elsewhere'}>
              {misses.length} elsewhere<ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        )
      })}
      <div className="linkCoverage">
        {small && <b><TriangleAlert size={15} aria-hidden="true" />Small sample</b>}
        <CoverageLinks coverage={slice} span={span} open={open} />
      </div>
    </section>
  )
}

// Cross-multiply to keep exact ties. Reclassifying one origin changes this
// margin by the opposite group's size, with both denominators held fixed.
function margin(slice: Slice) {
  const a = slice.with, b = slice.without
  if (!a.located.length || !b.located.length) return null
  return a.hits.length * b.located.length - b.hits.length * a.located.length
}

function CounterEvidence({ area, rows, local, open }: {
  area: ReturnType<typeof connections>['areas'][number]
  rows: Evidence[]; local: boolean; open: (span: Span, group: EvidenceGroup) => void
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const { earlier, latest, label } = area
  const span = earlier ? 'latest' : 'all'
  const gap = margin(latest)
  const prior = earlier && margin(earlier)
  const withHigher = gap !== null && gap > 0
  const higher = withHigher ? latest.with : latest.without
  const lower = withHigher ? latest.without : latest.with
  const opposed = new Set(gap ? [...higher.misses, ...lower.hits] : [])
  const small = Math.min(latest.with.located.length, latest.without.located.length) < 10
  const caution = !earlier ? 'All games pooled' : prior === null ? 'Incomplete earlier split'
    : prior === 0 ? 'Earlier shares tied' : gap && Math.sign(prior) !== Math.sign(gap) ? 'Earlier split reversed'
    : Math.abs(prior) <= Math.max(earlier.with.located.length, earlier.without.located.length)
      ? 'One cast could erase the earlier lead' : null
  const period = (name: string, slice: Slice) => (
    <tr><th scope="row">{name}</th><td>{count(slice, 'with')}</td><td>{count(slice, 'without')}</td></tr>
  )
  return (
    <div className="linkChallenge">
      <button aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        Challenge finding<ChevronDown size={16} aria-hidden="true" />
      </button>
      <section id={id} aria-label="Counter-evidence" hidden={!expanded}>
        <table>
          <thead><tr><th scope="col">{label}</th><th scope="col">With Operator</th><th scope="col">Without Operator</th></tr></thead>
          <tbody>{period(time[span], latest)}{earlier && period('Earlier', earlier)}</tbody>
        </table>
        <div className="linkCoverage">
          {small && <b>Small sample</b>}
          {caution && <span>{caution}</span>}
        </div>
        {gap === null ? <p>Both groups need located casts.</p> : gap === 0 ? <p>Equal shares. No direction to test.</p> :
          !opposed.size ? <p>No exceptions in these located casts.</p> : <>
            <p>{[
              higher.misses.length && higher.misses.length + ' elsewhere ' + (withHigher ? 'with' : 'without') + ' an Operator',
              lower.hits.length && lower.hits.length + ' here ' + (withHigher ? 'without' : 'with') + ' an Operator',
            ].filter(Boolean).join(' and ')}.</p>
            <button onClick={() => open(span, {
              label: [time[span], evidenceArea(label, local), 'Exceptions'].join(', '),
              rows: rows.filter(row => opposed.has(row)),
            })}>
              Review {opposed.size} {opposed.size === 1 ? 'exception' : 'exceptions'}<ChevronRight size={16} aria-hidden="true" />
            </button>
          </>}
      </section>
    </div>
  )
}

function Pairing({ s, f, local, periods, open, compare }: Context) {
  const places = usePlaces()
  const { areas, hasPeriods, needsArea, coverage } = useMemo(() => connections(s, f.map, local, periods), [s, f.map, local, periods, places])
  const [target, setTarget] = useState('')
  const [prior, setPrior] = useState(false)
  const area = areas.find(a => a.label === target) ?? areas[0]
  const span: Span = !hasPeriods ? 'all' : prior ? 'earlier' : 'latest'
  const chosen = area?.[span]
  function inspect(period: Span, group: EvidenceGroup) {
    setPrior(period === 'earlier')
    open(group)
  }
  const timeline = useMemo(() => {
    if (!chosen) return linkedEvents([])
    const keys = new Set([...chosen.with.hits, ...chosen.without.hits, ...chosen.unknown.hits].map(e => e.round.key))
    return linkedEvents(s.rows.filter(e => keys.has(e.round.key)))
  }, [s, chosen])
  const example = useMemo(() => nearbyContrast(timeline.events, local), [timeline, local, places])
  if (!area || !chosen) return <>
    <p className="linkCaveat">{needsArea ? 'Select comparable games or name a location to compare cast origins.' : 'No located first casts.'}</p>
    <div className="linkCoverage"><CoverageLinks coverage={coverage} span="all" open={inspect} /></div>
  </>
  const split = {
    area: area.label, local, ability: title(f.agent) + ' ' + title(f.ability), current: span, open: inspect,
  }
  return (
    <div className="connectionBody">
      <div className="connectionStudy">
        <div className="linkHeadline">
          <h3>
            <Detail className="castKey" detail={<>
              <b>First casts by area</b>
              <span>Each mark is a located first cast. Pins show this area and rings show other origins. Groups over 40 use totals only.</span>
              <span>Inventory is measured at buy end. A cast can happen earlier.</span>
              {areas.length > 1 && <span>Areas with both groups rank by the size of the latest gap.</span>}
            </>}>First casts by area<Info size={16} aria-hidden="true" /></Detail>
          </h3>
          <label><MapPin size={17} aria-hidden="true" />
            <select aria-label="Connection area" value={area.label} onChange={e => setTarget(e.target.value)}>
              {areas.map(a => <option key={a.label}>{a.label}</option>)}
            </select>
          </label>
        </div>
        <div className="linkCharts" key={area.label}>
          {area.earlier && <SplitChart span="earlier" slice={area.earlier} {...split} />}
          <SplitChart span={hasPeriods ? 'latest' : 'all'} slice={area.latest} {...split} />
        </div>
        <CounterEvidence key={'challenge-' + area.label} area={area} rows={s.rows} local={local} open={inspect} />
        {example && <div className="linkExample">
          <div>
            <strong>First casts {example.separation}</strong>
            <span>First Operator elimination by {title(example.agent)}</span>
            <div className="linkedPlaces">
              {example.pair.map(({ round }, index) => <span key={round.key}>
                <b>R{round.number}</b> {local && 'near '}{example.places[index]}
              </span>)}
            </div>
          </div>
          <button onClick={() => compare(example.pair)}>
            <GitCompareArrows size={17} />Compare rounds {example.pair[0].round.number} and {example.pair[1].round.number}
          </button>
        </div>}
      </div>
      <div className="connectionTimeline">
        {hasPeriods && <div role="group" aria-label="Timeline period" className="connectionTabs">
          <button aria-label="Earlier timeline" aria-pressed={prior} onClick={() => setPrior(true)}>Earlier</button>
          <button aria-label="Latest timeline" aria-pressed={!prior} onClick={() => setPrior(false)}>Latest</button>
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
        <div className="connectionTitle">
          <h2 tabIndex={-1} id="tacticalLinks"><Network size={18} />Tactical connections</h2>
          <Detail className="connectionScope" detail={<>
            <b>{team} on {title(f.map)}</b>
            <span>{sideNames[f.side]}<strong>Patch {f.patch}</strong></span>
            <span>{title(f.agent)}<strong>{title(f.ability)}</strong></span>
          </>}>
            <strong>{team}</strong>{title(f.agent)} {title(f.ability)}<Info size={15} aria-hidden="true" />
          </Detail>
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
        {/* Keep the timeline, area and selected radius when switching focus within one sample. */}
        <div hidden={self}><Pairing {...props} /></div>
        <div hidden={!self}><SelfScout {...props} /></div>
      </div>
    </section>
  )
}
