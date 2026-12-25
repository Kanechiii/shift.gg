import { ThemeToggle } from './ThemeToggle'
import { ControlHint, Detail } from './Detail'
import { glide, useReflow } from './reflow'
import { callout } from './zones'
import { teams } from './fictional'
import { Crest, illustrations, Lineups } from './Lineups'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import {
  Activity,
  ArrowUp,
  Bookmark,
  ChartNoAxesCombined,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Crosshair,
  FileText,
  GitCompareArrows,
  HelpCircle,
  History,
  Info,
  Layers3,
  Map as MapIcon,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Swords,
  TriangleAlert,
  X,
} from 'lucide-react'
import { distance, abilities, analyze, defaults, gameKey, perspective, pool, selected, uniq } from './analyze'
import type { Filters, Match } from './analyze'
import { Compare, Operator, Utility, PeriodReport, date, title, takeaway, sideNames } from './Panels'
import { periodLabels, splitGames, type Period } from './periods'
import { contrast, practice } from './contrast'
import type { Review, Round, Side } from './model'
import { overview, timing, profile, facts, roundFacts, type EvidenceGroup } from './scouting'
import { Loadouts, LoadoutBrief, PracticeTopic, PracticeBrief } from './Coaching'
import { consistencyText, questions, reviewFocus, topics, type Topic } from './questions'
import { CastTiming, Possession, ReviewQuestions } from './Insights'
import { TeamOverview } from './Overview'
import { JumpMenu } from './JumpMenu'

const viewIcons = { Team: ChartNoAxesCombined, Utility: Layers3, Operator: Crosshair, Compare: GitCompareArrows }
const modes = ['Team', 'Utility', 'Operator', 'Compare'] as const
type Mode = (typeof modes)[number]
// Moving focus previews the available choices. Only activation changes the evidence.
function navigateViews(event: KeyboardEvent<HTMLButtonElement>, index: number) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  const count = modes.length
  let next: number
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % count
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + count - 1) % count
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = count - 1
  else return
  event.preventDefault()
  event.currentTarget.closest('nav')?.querySelectorAll('button')[next]?.focus()
}

// Four decorative line studies, independent of team data. Combine each family of curves
// into one path so changing views never schedules work for individual strands.
function strands(curve: (lane: number) => string) {
  return Array.from({ length: 23 }, (_, i) => curve(i - 11)).join(' ')
}
const traces = {
  Team: strands((i) => `M-8 ${72 + i * 5} Q165 ${-12 + i * 4} 315 ${49 - i} T668 ${58 - i * 6}`),
  Utility: strands((i) => `M-8 ${90 + i * 3} C180 ${105 - i * 6} 213 ${-49 + i * 4} 355 ${52 + i * 3}
    S536 ${116 - i * 6} 668 ${42 - i * 2}`),
  Operator: strands((i) => `M-8 ${103 - i * 3} L206 ${103 - i * 3} Q${255 + i * 5} ${103 - i * 3} 330 65
    T${468 + i * 3} ${33 + i * 2} H668`),
  Compare: strands((i) => `M-8 ${65 - i * 2} C143 ${-40 + i * 4} 223 ${-8 + i * 3} 334 65
    S524 ${167 + i * 6} 668 ${56 - i * 2} M-8 ${53 + i * 2} Q135 ${181 + i * 4} 334 65 T668 ${45 - i * 2}`),
}

function Trace({ mode }: { mode: Mode }) {
  return (
    <div className="contours" aria-hidden="true">
      <svg viewBox="0 0 660 130" preserveAspectRatio="none" fill="none" stroke="currentColor">
        <path d={traces[mode]} strokeWidth="0.9" />
      </svg>
      <span className="lightPass" />
    </div>
  )
}

const headings = {
  Team: 'Team overview',
  Utility: 'Utility review',
  Operator: 'Operator profile',
  Compare: 'Compare utility',
}
const labels = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown inventory' }
const inventoryStates = Object.entries(labels)
function Select({
  name,
  value,
  options,
  onChange,
  icon,
}: {
  name: string
  value: string
  options: [string, string][]
  onChange: (s: string) => void
  icon?: ReactNode
}) {
  const t = options.find((x) => x[0] === value)?.[1] ?? 'Unavailable'
  return (
    <label className="select" data-name={name}>
      {icon}
      <span>{t}</span>
      <ChevronDown className="chevron" size={14} />
      <select aria-label={name} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Mark() {
  return (
    <svg width="34" height="31" viewBox="0 0 34 31" fill="currentColor" aria-hidden="true">
      <path d="M11 2h23l-5 7H15l-2 3h11l-5 7H3L1 15z" />
      <path d="M23 29H0l5-7h14l2-3h-7l5-7h12l2 4z" />
    </svg>
  )
}
function RoundFacts({ round }: { round: Round }) {
  const { result, plant, loadout } = roundFacts(round)
  return (
    <Detail className="roundFacts" detail={
      <>
        <b>Round {round.number} on {title(round.map)}</b>
        <span>{sideNames[round.side]} on {date(round.date, true)}</span>
        <span>{round.loadout == null ? 'Team loadout unavailable' : 'Team loadout at buy end'}
          {round.loadout != null && <strong>{round.loadout.toLocaleString('en-US')}</strong>}
        </span>
        <span>{labels[round.inventory]}</span>
      </>
    }>
      <b data-result={round.won ?? undefined}>{result}</b>
      {plant && <span>{plant}</span>}
      <span>{loadout}</span>
    </Detail>
  )
}

// The title bar and action footer stay fixed while only the body scrolls, so Close and the primary
// action remain reachable in long content and focused body content is never covered.
function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialogTitle"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialogHead">
        <h2 id="dialogTitle">{title}</h2>
        <button className="close ghost" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </div>
      <div className="dialogBody">{children}</div>
      <div className="dialogFoot">{footer}</div>
    </dialog>
  )
}
function draftKey(f: Filters) {
  return JSON.stringify([f.focused?.game, f.team, f.patch, [...f.matches].sort(), f.map, f.side, f.agent, f.ability, f.manual])
}

export function ReviewPage({
  review: input,
  event,
  browse,
}: {
  review: Review
  event?: string
  browse?: (trigger: HTMLButtonElement) => void
}) {
  const [f, setF] = useState(() => defaults(input))
  const review = useMemo(() => perspective(input, f.focused?.game), [input, f.focused?.game])
  const looks = useMemo(() => illustrations(input), [input])
  const local = review.source === 'local',
    source = local ? 'Local data' : 'Fictional data'
  const warningText = uniq(review.warnings).join(', ').replaceAll(' · ', ', ')
  const [pinned, setPinned] = useState(false)
  const [mode, setMode] = useState<Mode>('Utility')
  const [dialog, setDialog] = useState<'' | 'help' | 'notice' | 'brief' | 'matches'>('')
  const [selectedKeys, mark] = useState<string[]>([])
  const [note, setNote] = useState('')
  const drafts = useRef(new Map<string, { keys: string[]; note: string }>())
  const [previous, setPrevious] = useState<Filters | null>(null)
  const [state, setState] = useState('All'),
    [inv, setInv] = useState('All'),
    [game, setGame] = useState('')
  const [topic, setTopic] = useState<Topic>('area')
  const [period, setPeriod] = useState<Period>('all')
  const [timeBand, setTimeBand] = useState<number | null>(null)
  const [group, setGroup] = useState<EvidenceGroup | null>(null)
  const [limit, setLimit] = useState(10)
  const [markedOnly, setMarkedOnly] = useState(false)
  const workspace = useRef<HTMLElement>(null)
  useReflow(workspace, mode + (pinned ? '-pinned' : ''))
  const views = useRef<HTMLElement>(null)
  // Drafts live in memory. Ask before a reload or closed tab discards them.
  useEffect(() => {
    const warn = (event: Event) => {
      const parked = [...drafts.current.keys()].some((key) => key !== draftKey(f))
      if (selectedKeys.length || note || parked) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [selectedKeys, note, f])
  // Focus the rendered destination before paint. A later animation frame could
  // take focus back from a cast the coach has already selected.
  const [destination, setDestination] = useState<{ selector: string }>()
  function jump(selector: string) {
    setDestination({ selector })
  }
  useLayoutEffect(() => {
    if (!destination) return
    const target = workspace.current?.querySelector<HTMLElement>(destination.selector)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start', behavior: glide() })
  }, [destination])
  const s = useMemo(() => analyze(review, f), [review, f])
  const periods = useMemo(() => splitGames(s), [s])
  const focus = useMemo(() => reviewFocus(s, periods), [s, periods])
  const scope = period !== 'all' && periods ? periods[period] : s
  const rounds = useMemo(() => pool(review, f), [review, f])
  const totals = useMemo(() => overview(rounds), [rounds])
  const stats = useMemo(() => profile(s), [s])
  const findings = useMemo(
    () => questions(s, !!f.manual, periods, stats.economy),
    [s, f.manual, periods, stats.economy],
  )
  const bands = useMemo(() => timing(s), [s])
  const plan = useMemo(() => practice(s, periods), [s, periods])
  const pair = useMemo(() => (s.manual ? null : contrast(s)), [s])
  const addPair = () => {
    if (!pair) return
    mark((prev) => uniq([...prev, ...pair.map((e) => e.round.key)]))
    setDialog('brief')
  }
  const matches = useMemo(
    () => review.rounds.filter((r) => r.patch === f.patch && r.teamId === f.team),
    [review, f.patch, f.team],
  )
  const matchIds = useMemo(() => uniq(matches.map((r) => r.match)), [matches])
  const mapOptions = useMemo(() => uniq(rounds.map((r) => r.map)), [rounds])
  const options = useMemo(() => abilities(selected(review, f)), [review, f])
  const abilityKey = (c: { agent: string; ability: string }) => JSON.stringify([c.agent, c.ability])
  const team = matches[0]?.team ?? 'Team'
  const range = useMemo(() => {
    const days = uniq(matches.filter((r) => f.matches.includes(r.match)).map((r) => r.date))
      .filter((d) => d !== 'Undated')
      .sort()
    const first = days[0]
    const last = days.at(-1)
    if (!first || !last) return ''
    if (first === last) return date(first, true)
    return date(first, first.slice(0, 4) !== last.slice(0, 4)) + ' – ' + date(last, true)
  }, [matches, f.matches])
  const inspect = (m?: Match, type = 'All', stock = 'All', scroll = true) => {
    setMarkedOnly(false)
    setPeriod('all')
    setTimeBand(null)
    setGroup(null)
    setState(type)
    setInv(stock)
    setGame(m ? gameKey(m) : '')
    setLimit(10)
    if (scroll) jump('#roundEvidence')
  }
  function selectView(name: Mode) {
    if (name !== mode) {
      setMode(name)
      inspect(undefined, 'All', 'All', false)
    }
    window.scrollTo({ top: 0, behavior: glide() })
  }
  function inspectPeriod(next: Period, state = 'All', scroll = false) {
    inspect(undefined, state, 'All', scroll)
    setPeriod(next)
  }
  function change(patch: Partial<Filters>) {
    const next = { ...f, manual: null, ...patch }
    const target = perspective(input, next.focused?.game)
    const available = pool(target, next)
    if (!available.some((r) => r.map === next.map)) next.map = available[0]?.map ?? ''
    const onSide = selected(target, next)
    const choices = abilities(onSide)
    if (!choices.some((c) => abilityKey(c) === abilityKey(next))) {
      const onRoster = next.focused && onSide.some(r => r.agents.includes(next.agent))
      if (!onRoster) next.agent = ''
      next.ability = onRoster ? choices.find(c => c.agent === next.agent)?.ability ?? '' : ''
    }
    // Keep drafts in this mounted sample only. Never carry one selection's evidence into another.
    const currentKey = draftKey(f)
    const nextKey = draftKey(next)
    if (currentKey !== nextKey) {
      const hasDraft = !!(selectedKeys.length || note)
      if (hasDraft) drafts.current.set(currentKey, { keys: selectedKeys, note })
      else drafts.current.delete(currentKey)
      const saved = drafts.current.get(nextKey)
      mark(saved?.keys ?? [])
      setNote(saved?.note ?? '')
      if (saved) setPrevious(null)
      else if (hasDraft) setPrevious(f)
    }
    setF(next)
    setTopic('area')
    inspect(undefined, 'All', 'All', false)
  }
  function inspectGroup(next: EvidenceGroup) {
    inspect()
    setGroup(next)
  }
  const visible = group?.rows ?? (timeBand === null ? scope.rows : bands[timeBand].rows)
  const narrowed =
    markedOnly || game !== '' || state !== 'All' || inv !== 'All' ||
    period !== 'all' || group !== null || timeBand !== null
  const filtered = visible.filter(
    ({ round: r, state: what }) =>
      (!markedOnly || selectedKeys.includes(r.key)) &&
      (!game || game === gameKey(r)) &&
      (state === 'All' || state === what) &&
      (inv === 'All' || r.inventory === inv),
  )
  const activeGame = s.matches.find((m) => gameKey(m) === game)
  const marked = useMemo(() => s.rows.filter((e) => selectedKeys.includes(e.round.key)), [s, selectedKeys])
  function toggle(key: string) {
    const removing = selectedKeys.includes(key)
    if (removing && selectedKeys.length === 1) setMarkedOnly(false)
    mark(removing ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key])
  }
  // Print and the editor share this analysis. Switching a visible layer, marking a row or
  // typing a note should not rebuild the tables for the full selection.
  const briefSummary = useMemo(() => (
    <>
      <div className="sourceLine">
        {local ? 'Local data. Keep private' : 'Fictional data'}, {event && event + ', '}
        {team}, Patch {f.patch}, {f.focused ? 'One game on ' + f.focused.label :
          f.matches.length + (f.matches.length === 1 ? ' match' : ' matches')}
      </div>
      <h3>Team summary</h3>
      <p>
        {totals.games} {totals.games === 1 ? 'game' : 'games'} across {totals.maps.length}{' '}
        {totals.maps.length === 1 ? 'map' : 'maps'}, {totals.results.total} rounds. Round wins,{' '}
        {totals.results.known ? totals.results.yes + ' of ' + totals.results.known : 'Unavailable'}. Attack
        plants {totals.plants.known ? totals.plants.yes + ' of ' + totals.plants.known : 'Unavailable'}. Mean
        team loadout {totals.loadout.mean?.toLocaleString('en-US') ?? 'Unavailable'} ({totals.loadout.known}{' '}
        observed).
      </p>
      {review.warnings.length > 0 && <p>{warningText}</p>}
      <h3>
        {title(f.map)} on {sideNames[f.side]},{' '}
        {f.ability ? title(f.agent) + ' ' + title(f.ability) : 'No ability selected'}
      </h3>
      <p>
        <b>{focus.headline}.</b>{' '}
        {!s.center || (!s.manual && !s.heldOut) ? takeaway(s) : focus.reason}{' '}
        {topic !== 'quality' && findings.quality.answer}
      </p>
      <p>
        {periods
          ? (f.manual ? 'Manual area (Exploratory)' : 'Automatic area') +
            ', 5 m radius, ' +
            s.hits +
            ' of ' +
            s.points.length +
            ' qualifying rounds inside across all selected games. '
          : ''}
        {s.points.length > 0 &&
          'Cast timing, ' + bands.map((b) => b.label + ' (' + b.rows.length + ')').join(', ')}
      </p>
      {periods && <PeriodReport periods={periods} manual={s.manual} />}
      {periods && !s.manual && topic !== 'consistency' && (
        <p>Earlier → latest, {consistencyText(periods)}</p>
      )}
      <div className="briefRows">
        {s.matches.map((m) => (
          <div key={gameKey(m)}>
            <b>
              {date(m.date, true)}
              {m.suffix}
            </b>
            <span>
              {s.center && m.qualified
                ? m.hits + ' of ' + m.qualified + ' inside'
                : m.eligible
                  ? m.qualified + ' of ' + m.eligible + ' reliable'
                  : 'No eligible rounds'}
            </span>
          </div>
        ))}
      </div>
      <h3>{topics[topic]}</h3>
      <p>
        {findings[topic].answer} {findings[topic].advice}
      </p>
      {plan && <PracticeBrief plan={plan} />}
      <h3>Possession and utility</h3>
      <p>
        {stats.possession.known
          ? 'Operator present in ' +
            stats.possession.yes +
            ' of ' +
            stats.possession.known +
            ' known rounds at buy end.'
          : 'Possession unavailable.'}{' '}
        Purchases are unverified.
      </p>
      {inventoryStates.map(([key, text]) => {
        const g = s.groups[key as keyof typeof labels]
        const wins = stats.outcomes[key as keyof typeof labels]
        return (
          <p key={key}>
            {text}, {g.total} rounds,{' '}
            {wins.known ? wins.yes + ' of ' + wins.known + ' won' : 'results unavailable'},{' '}
            {g.eligible ? g.qualified + ' of ' + g.eligible + ' coverage' : 'no eligible casts'}
            {s.center && g.qualified ? ', ' + g.hits + ' of ' + g.qualified + ' inside' : ''}
          </p>
        )
      })}
      {(['with', 'without'] as const).map((k) => {
        const g = s.groups[k]
        return (
          g.dominant && (
            <p key={k}>
              {labels[k]}, {date(g.dominant.date)}
              {g.dominant.suffix} supplied {g.dominant.hits} of {g.hits} in-area casts.
            </p>
          )
        )
      })}
      <LoadoutBrief economy={stats.economy} />
      <p className="caution">
        {s.label === 'Insufficient coverage'
          ? 'Operator comparison unavailable. '
          : s.warning
            ? 'Operator comparison, ' + s.warning + '. '
            : ''}
        Estimated cast origins only. Unknown inventory is separate. These counts cannot establish cause.
      </p>
    </>
  ), [local, source, event, team, f, totals, review.warnings, warningText, focus, s, topic, findings, periods, bands, plan, stats])
  const brief = (editable: boolean) => (
    <>
      {briefSummary}
      <h3>Marked rounds ({marked.length})</h3>
      {pair && pair.every((e) => selectedKeys.includes(e.round.key)) && (
        <p>
          The pair shows the first repeat from the earlier game with the most hits and the latest game’s first
          exception.
        </p>
      )}
      {!marked.length && <p>Mark contrasting rounds in Round evidence to add them here.</p>}
      {marked.map((e, index) => (
        <p className="markedRound" data-testid="marked-round" key={e.round.key}>
          {editable && (
            <button
              className="removeMark"
              title="Remove from brief"
              aria-label={`Remove ${date(e.round.date)}${e.suffix} round ${e.round.number} from brief`}
              onClick={(event) => {
                const body = event.currentTarget.closest('dialog')
                toggle(e.round.key)
                requestAnimationFrame(() => {
                  const remaining = body?.querySelectorAll<HTMLButtonElement>('.removeMark')
                  const next = remaining?.[index] ?? remaining?.[index - 1] ?? body?.querySelector('textarea')
                  next?.focus()
                })
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
          {date(e.round.date)}
          {e.suffix}, Round {e.round.number}, {e.state}, {labels[e.round.inventory]}, {facts(e.round)}
          {e.cast?.point && ' at +' + e.cast.second.toFixed(1) + 's'}
        </p>
      ))}
    </>
  )
  const props = { s, f, inspect, local, looks }
  const excluded = Object.entries(
    scope.rows.reduce<Record<string, number>>((out, e) => {
      if (e.state === 'Excluded') out[e.reason] = (out[e.reason] ?? 0) + 1
      return out
    }, {}),
  )
  const sectionLinks = (
    <div className="jumpLinks" role="group" aria-label="Jump to section">
      <button onClick={() => jump('#reviewDetails')}>
        {mode === 'Operator' ? <Crosshair size={15} /> : <MessagesSquare size={15} />}
        {mode === 'Operator' ? 'Results' : 'Questions'}
      </button>
      <button onClick={() => jump('#roundEvidence')}>
        <FileText size={15} /> Evidence <b>{filtered.length}</b>
      </button>
    </div>
  )
  const detail = mode !== 'Team' && (
    <>
      <div className={mode === 'Utility' ? 'reviewStage tacticalStage' : 'reviewStage'}>
        <div
          className={mode === 'Operator' ? 'toolbar operatorToolbar' : 'toolbar'}
          role="group"
          aria-label="Review filters"
        >
          <Select
            name="Map"
            icon={<MapIcon />}
            value={f.map}
            onChange={(map) => change({ map })}
            options={mapOptions.map((x) => [x, title(x)])}
          />
          <Select
            name="Side"
            icon={f.side === 'defender' ? <Shield /> : <Swords />}
            value={f.side}
            onChange={(side) => change({ side: side as Side })}
            options={[
              ['defender', 'Defense'],
              ['attacker', 'Attack'],
            ]}
          />
          {mode !== 'Operator' && (
            <Select
              name="Ability"
              icon={<Activity />}
              value={f.ability ? abilityKey(f) : ''}
              onChange={(v) => {
                if (v) {
                  const [agent, ability] = JSON.parse(v)
                  change({ agent, ability })
                }
              }}
              options={[
                ...(!f.ability
                  ? [['', f.agent ? 'No recorded ability' : options.length ? 'Select ability' : 'No abilities'] as [string, string]]
                  : []),
                ...options.map(
                  (c) => [abilityKey(c), title(c.agent) + ' (' + title(c.ability) + ')'] as [string, string],
                ),
              ]}
            />
          )}
          <button className="reset" onClick={() => change({ ...defaults(input), focused: undefined })} aria-label="Reset filters">
            <RotateCcw size={15} />
            <span className="resetLabel">Reset</span>
          </button>
          {mode === 'Utility' && (!local || looks) && (
            <Lineups filters={f} change={change} rows={scope.rows} input={input} looks={looks} />
          )}
          {mode !== 'Utility' && sectionLinks}
        </div>
        {mode !== 'Operator' && !f.agent && (
          <div className="message" role="status">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              Previous ability unavailable.{' '}
              {options.length ? 'Select another ability.' : 'Choose a different map or side.'}
            </span>
          </div>
        )}
        {mode === 'Utility' && f.agent && (
          <p className="leadFinding" role="status" aria-label="Main finding">{focus.headline}</p>
        )}
        {mode === 'Utility' ? (
          <Utility
            {...props}
            period={period}
            scope={scope}
            periods={periods}
            inspectPeriod={inspectPeriod}
            exception={focus.link ? { label: focus.link.label, open: () => inspectPeriod('latest', focus.link?.state, true) } : undefined}
            inspectZone={label => {
              inspectPeriod(period, 'All', true)
              setGroup({ label, rows: scope.rows.filter(e => e.cast?.point && callout(f.map, e.cast.point) === label) })
            }}
            pair={pair ? addPair : undefined}
            choose={(manual) => change({ manual })}
            help={() => setDialog('help')}
          >
            <CastTiming
              s={s}
              bands={bands}
              selected={timeBand}
              open={(i) => {
                inspect()
                setTimeBand(i)
              }}
            />
          </Utility>
        ) : mode === 'Operator' ? (
          <Operator
            {...props}
            jump={(map, side) => {
              if (f.map !== map || f.side !== side) change({ map, side })
              else inspect(undefined, 'All', 'All', false)
              setMode('Compare')
              jump('.toolbar select')
            }}
          />
        ) : (
          <Compare {...props} />
        )}
        {mode === 'Utility' && sectionLinks}
      </div>
      {mode === 'Operator' && (
        <>
          <Possession f={f} stats={stats} inspect={inspect} />
          <Loadouts economy={stats.economy} active={group?.label} open={inspectGroup} />
        </>
      )}
      {(mode === 'Utility' || mode === 'Compare') && (
        <ReviewQuestions
          topic={topic}
          choose={setTopic}
          finding={findings[topic]}
          open={({ game, state, band, group }) => {
            if (group) return inspectGroup(group)
            if (mode === 'Utility' && topic === 'variation') return inspectPeriod('latest', state, true)
            inspect(game, state)
            if (band != null) setTimeBand(band)
          }}
        />
      )}
      {mode === 'Utility' && plan && <PracticeTopic local={local} plan={plan} open={inspectGroup} />}
      <section className="card evidence" aria-labelledby="roundEvidence">
        <div className="evTitle">
          <div className="evHeading">
            <h2 id="roundEvidence" tabIndex={-1}>
              <FileText />
              Round evidence{' '}
              <small data-testid="evidence-count" aria-live="polite" aria-atomic="true">
                {filtered.length} {filtered.length === 1 ? 'round' : 'rounds'}
              </small>
            </h2>
            <p className="evHint">
              {sideNames[f.side]} on {title(f.map)}.{' '}
              {marked.length ? marked.length + ' marked in brief' : 'Mark rounds to add them to the brief.'}
            </p>
          </div>
          <div className="filters">
            {period !== 'all' && (
              <button className="matches" aria-label="Clear game period" onClick={() => { setPeriod('all'); setGroup(null) }}>
                {periodLabels[period]}
                <X size={15} />
              </button>
            )}
            {group && (
              <button
                className="matches"
                aria-label={'Clear evidence group, ' + group.label}
                onClick={() => setGroup(null)}
              >
                {group.label} <X size={15} />
              </button>
            )}
            {timeBand !== null && (
              <button className="matches" aria-label="Clear time filter" onClick={() => setTimeBand(null)}>
                {bands[timeBand].label}
                <X size={15} />
              </button>
            )}
            {game && (
              <button className="matches" onClick={() => setGame('')}>
                {date(activeGame?.date ?? 'Undated')}
                {activeGame?.suffix} <X size={15} />
              </button>
            )}
            <Select
              name="Evidence type"
              value={state}
              options={[
                ['All', 'All origins'],
                ...uniq(
                  visible
                    .map((e) => e.state)
                    .concat(state === 'All' ? [] : [state as (typeof s.rows)[number]['state']]),
                ).map((x) => [x, x === 'Inside area' ? 'Within 5 m' : x === 'Elsewhere' ? 'Beyond 5 m' : x] as [string, string]),
              ]}
              onChange={(v) => {
                setState(v)
                setLimit(10)
              }}
              icon={<SlidersHorizontal />}
            />
            <Select
              name="Inventory"
              value={inv}
              options={[['All', 'Any inventory'], ...inventoryStates]}
              onChange={(v) => {
                setInv(v)
                setLimit(10)
              }}
            />
          </div>
        </div>
        <div className="evidenceActions">
          <button
            aria-pressed={markedOnly}
            disabled={!marked.length}
            onClick={() => {
              setMarkedOnly(!markedOnly)
              setLimit(10)
            }}
          >
            <Bookmark size={15} /> Marked only
          </button>
          {narrowed && (
            <button aria-label="Clear evidence filters" onClick={() => inspect()}>
              <RotateCcw size={14} /> Clear
            </button>
          )}
          <button onClick={() => jump('.toolbar select')}>
            <ArrowUp size={15} /> Back to filters
          </button>
        </div>
        {excluded.length > 0 && (
          <div className="exclusions">
            Excluded from coverage, {excluded.map(([k, v]) => k.replaceAll(' · ', ', ') + ' (' + v + ')').join(', ')}
          </div>
        )}
        <div role="table" aria-labelledby="roundEvidence" className="evTable">
        <div className="eRow eHead" role="row">
          {['Mark', 'Match date', 'Round', 'Side', 'Inventory', 'Cast origin', 'Evidence'].map((name) => (
            <span role="columnheader" key={name}>{name}</span>
          ))}
        </div>
        {filtered.slice(0, limit).map(({ round: r, suffix, cast, state: what, reason }) => (
          <div
            className={'eRow row ' + (selectedKeys.includes(r.key) ? 'marked' : '')}
            key={r.key}
            role="row"
            onClick={(e) => {
              // React also bubbles clicks from the preview portalled to the document body.
              const target = e.target
              if (!(target instanceof Element) || !e.currentTarget.contains(target) || target.closest('button,input')) return
              e.currentTarget.querySelector('input')?.click()
            }}
          >
            <div role="cell" className="pick"><input
              type="checkbox"
              aria-label={`Mark round ${r.number} ${r.date}${suffix}, Side ${sideNames[r.side]}, Inventory ${labels[r.inventory]}, Cast origin ${what}`}
              checked={selectedKeys.includes(r.key)}
              onChange={() => {
                toggle(r.key)
                if (markedOnly) jump('#roundEvidence')
              }}
            /></div>
            <b role="cell">
              {date(r.date, true)}
              {suffix}
            </b>
            <span role="cell" className="roundCode">R{String(r.number).padStart(2, '0')}</span>
            <span role="cell">{sideNames[r.side]}</span>
            <span role="cell">{labels[r.inventory]}</span>
            <span role="cell">
              <i
                className={
                  'dot ' + (what === 'Inside area' ? 'warm' : what === 'Elsewhere' ? 'cool' : 'neutral')
                }
              />
              {!local && cast?.point ? (
                <><span className="srOnly">{what}, </span>{callout(r.map, cast.point) ?? what}</>
              ) : what}
            </span>
            <small role="cell">
              <RoundFacts round={r} />
              <span className="castFacts">
                {reason && !(cast?.point && s.center) && <span>{reason.replaceAll(' · ', ', ')}</span>}
                {cast?.point && <span>+{cast.second.toFixed(1)}s</span>}
                {cast?.point && s.center && <span>{distance(cast.point, s.center).toFixed(1)} m from centre</span>}
              </span>
            </small>
          </div>
        ))}
        </div>
        {!filtered.length && (
          <p className="blank" role="status">
            {s.rows.length
              ? 'No rounds match these filters. Clear the filters to see all rounds. Marks stay in the brief.'
              : 'No rounds for this side. Choose another side or map.'}
          </p>
        )}
        {filtered.length > limit && (
          <div className="evMore">
            <span>
              Showing {limit} of {filtered.length}
            </span>
            <button
              className="more"
              onClick={() => {
                setLimit(limit + 10)
                requestAnimationFrame(() => {
                  workspace.current?.querySelectorAll<HTMLInputElement>('.row input')[limit]?.focus()
                })
              }}
            >
              Show more rounds <ChevronDown size={15} />
            </button>
          </div>
        )}
      </section>
    </>
  )
  return (
    <>
      <ControlHint />
      <header>
        <div className="frame top">
          <div className="brand">
            <Mark />
            shift.gg
          </div>
          {local && <span className="source local">{source}</span>}
          <div
            className="viewRail"
            data-pinned={pinned}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setPinned(false)
                event.currentTarget.closest('header')?.querySelector<HTMLButtonElement>('.help')?.focus()
              }
            }}
          >
            <button
              type="button"
              className="pinRail"
              aria-pressed={pinned}
              aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
              onClick={() => setPinned(!pinned)}
            >
              {pinned ? <PanelLeftClose /> : <PanelLeftOpen />}
              <span>{pinned ? 'Unpin' : 'Pin sidebar'}</span>
            </button>
            <nav
              ref={views}
              aria-label="Review views"
              style={{ '--view': modes.indexOf(mode), '--views': modes.length } as CSSProperties}
            >
              {modes.map((name, i) => {
                const Icon = viewIcons[name]
                return (
                  <button
                    key={name}
                    aria-pressed={name === mode}
                    onKeyDown={(event) => navigateViews(event, i)}
                    onClick={() => selectView(name)}
                  >
                    <Icon />
                    <span>{name}</span>
                  </button>
                )
              })}
            </nav>
          </div>
          <div className="reviewTools">
            <div data-hint="Review guide">
              <button className="ghost help" aria-label="Review guide" onClick={() => setDialog('help')}>
                <HelpCircle />
              </button>
            </div>
            {previous && !selectedKeys.length && !note && (
              <div data-hint="Return to saved selection">
                <button className="ghost restore" aria-label="Return to saved selection"
                  title="Restore notes and marks for the previous sample"
                  onClick={() => change({ focused: undefined, ...previous })}>
                  <History size={18} />
                </button>
              </div>
            )}
            <button className="ghost policy" aria-label="Riot notice" aria-haspopup="dialog"
              onClick={() => setDialog('notice')}>
              <Info size={16} />Riot notice
            </button>
          </div>
          <div data-hint="Switch theme">
            <ThemeToggle hint={false} />
          </div>
          <JumpMenu
            items={[
              ...(mode === 'Team' ? [] : [
                { label: 'Round evidence', icon: FileText, go: () => jump('#roundEvidence') },
                {
                  label: mode === 'Operator' ? 'Possession results' : 'Review questions',
                  icon: mode === 'Operator' ? Crosshair : MessagesSquare,
                  go: () => jump('#reviewDetails'),
                },
              ]),
              ...modes.map((name, i) => ({
                label: headings[name],
                icon: viewIcons[name],
                go: () => {
                  selectView(name)
                  views.current?.querySelectorAll('button')[i]?.focus({ preventScroll: true })
                },
              })),
              { label: 'Select matches', icon: CalendarDays, go: () => setDialog('matches') },
              { label: 'Review brief', icon: ClipboardList, go: () => setDialog('brief') },
            ]}
          />
          {/* The count slot keeps a fixed width so marking rounds never moves the header controls. */}
          <button className="brief" onClick={() => setDialog('brief')}
            aria-label={'Review brief ' + selectedKeys.length + (selectedKeys.length === 1 ? ' marked round' : ' marked rounds')}>
            <ClipboardList size={16} />
            <span className="briefName">Review brief </span>
            <span className="briefShort" aria-hidden="true">Brief</span>
            <b key={selectedKeys.length} className={selectedKeys.length ? undefined : 'empty'}>
              {selectedKeys.length}
            </b>
          </button>
        </div>
      </header>
      <main className="frame" data-view={mode} ref={workspace}>
        <div className="titleRow cover reviewCover">
          <div className="teamBanner" aria-hidden="true">
            {local ? <Mark /> : (
              <div className="matchup">
                {teams.map(t => (
                  <span key={t.id} className={t.id === f.team ? 'current' : undefined}>
                    <Crest team={t.id} />
                    <b>{t.name}</b>
                  </span>
                ))}
                <i>vs</i>
              </div>
            )}
          </div>
          <Trace key={'trace-' + mode} mode={mode} />
          <div className="eyebrow">
            {event || (local ? 'Completed matches' : 'Aster Invitational')}
          </div>
          <h1 key={mode}>{headings[mode]}</h1>
          <div className="scope">
            <Detail className="team" detail={
              <>
                <b>{team}</b>
                <span>{totals.results.total} rounds across {totals.games} {totals.games === 1 ? 'game' : 'games'}</span>
                <span>Rounds won<strong>{totals.results.known
                  ? totals.results.yes + ' of ' + totals.results.known
                  : 'Unknown'}</strong></span>
              </>
            }>
              {team}
            </Detail>
            <Detail className="patch" detail={
              <><b>Maps on patch {f.patch}</b><span>{mapOptions.map(title).join(', ')}</span></>
            }>Patch {f.patch}</Detail>
            {range && (
              <Detail className="range" detail={
                <>
                  <b>Selected dates</b>
                  <span>{range}</span>
                  <span>Matches selected<strong>{f.matches.length} of {matchIds.length}</strong></span>
                </>
              }>{range}</Detail>
            )}
            <button className="matches" onClick={() => setDialog('matches')}>
              <CalendarDays size={16} />
              {f.matches.length} {f.matches.length === 1 ? 'match' : 'matches'}
              <ChevronDown size={14} />
            </button>
            {browse && (
              <button className="matches changeSample" onClick={(e) => browse(e.currentTarget)}>
                Change sample
              </button>
            )}
          </div>
        </div>
        {f.focused && (
          <div className="message draftNotice" role="status">
            Reviewing one game on {f.focused.label}
            <button onClick={() => change({ ...f.focused!.back, focused: undefined })}>Return to sample</button>
          </div>
        )}
        {review.warnings.length > 0 && (
          <div className="message">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{warningText}</span>
          </div>
        )}
        {mode === 'Team' && (
          <TeamOverview
            team={totals}
            open={(map, side, gameId) => {
              if (f.map !== map || f.side !== side) change({ map, side })
              setMode('Utility')
              if (gameId) {
                setGame(gameId)
                jump('#roundEvidence')
              } else jump('.toolbar select')
            }}
          />
        )}
        {detail}
        <Disclaimer />
      </main>
      {dialog && (
        <Modal
          title={{ notice: 'Riot notice', brief: 'Review brief', help: 'Review guide', matches: 'Select matches' }[dialog]}
          onClose={() => setDialog('')}
          footer={
            dialog === 'brief' ? (
              <>
                <span className="footNote">
                  {marked.length} marked {marked.length === 1 ? 'round' : 'rounds'}
                  {note ? ', Note added' : ''}
                </span>
                <button
                  className="action"
                  onClick={() => {
                    setDialog('')
                    setTimeout(() => window.print(), 150)
                  }}
                >
                  <Printer size={16} />
                  Print brief
                </button>
              </>
            ) : dialog === 'matches' ? (
              <>
                <span className="footNote">
                  {f.matches.length} of {matchIds.length} selected
                </span>
                <button className="action" onClick={() => setDialog('')}>
                  <Check size={17} />
                  Done
                </button>
              </>
            ) : (
              <button className="action" onClick={() => setDialog('')}>
                Back to review
              </button>
            )
          }
        >
          {dialog === 'notice' ? <Disclaimer /> : dialog === 'matches' ? (
            <>
              <p>
                {team}, {source}
              </p>
              <Select
                name="Patch"
                value={f.patch}
                options={uniq(review.rounds.filter((r) => r.teamId === f.team).map((r) => r.patch)).map(
                  (p) => [p, 'Patch ' + p],
                )}
                onChange={(patch) =>
                  change({
                    patch,
                    matches: uniq(
                      review.rounds
                        .filter((r) => r.teamId === f.team && r.patch === patch)
                        .map((r) => r.match),
                    ),
                  })
                }
              />
              {matchIds.map((m, i) => {
                const checked = f.matches.includes(m)
                return (
                  <label className="matchChoice" key={m}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={checked && f.matches.length === 1}
                      onChange={() =>
                        change({ matches: checked ? f.matches.filter((x) => x !== m) : [...f.matches, m] })
                      }
                    />
                    {date(matches.find((r) => r.match === m)!.date, true)}
                    <span>Match {i + 1}</span>
                  </label>
                )
              })}
              <p className="dialogHint">
                Changes apply immediately. At least one match stays selected. Changing the patch selects all
                of its matches.
              </p>
            </>
          ) : dialog === 'help' ? (
            <>
              <h3>Read the team overview</h3>
              <p>
                Team covers the selected matches across all maps. Wins and plants use known results. Loadout
                value is the team total when buying ends. Select a map and side to review its rounds.
              </p>
              <h3>Start with a location</h3>
              <p>
                Markers estimate where a cast started. They do not show where an ability landed.
                Tab to the map and use the arrow keys to browse casts. Home and End jump to the first and last.
                Escape closes the preview.
                {!local && ' Site counts use the painted rectangles. Lanes cover the remaining ground. The 5 m circle can cross boundaries.'}
                {' '}Press Enter or Space, or click a cast to move the five-metre area.
                {(!local || looks) && ' On touchscreens, tap a portrait to preview it and tap again to move the area.'}
              </p>
              {!local && (
                <p>
                  Open the map name for landmarks or the agent portrait for skills. Only the first skill has
                  recorded casts. A cast preview shows a later Operator elimination when the same fictional
                  round has one. The shooter can be on either team. Inventory alone never counts as a shot.
                </p>
              )}
              <h3>Check what repeats</h3>
              <p>
                shift.gg selects the densest area from earlier games and checks it against the latest one.
                Switch between earlier and latest to filter the map and evidence. The bars, timing groups,
                questions and brief always cover all selected games. Same-day labels stay fixed across filters
                within the loaded team review. Letters distinguish games when the order is unknown.
              </p>
              <p>
                Cast coverage counts reliable positions among eligible rounds. The earlier range uses each
                covered game separately. The range question compares rounded percentages. The change in
                percentage points (pp) compares the unrounded latest share with all earlier casts pooled. The
                median measures seconds from round start. Timing spread is the median absolute difference from
                each period’s median cast time. It needs at least two casts. Both periods use the same centre.
                Earlier casts helped place it, so a larger latest distance alone cannot establish a shift.
              </p>
              <h3>Review exceptions</h3>
              <p>
                The shortcut under Latest game needs an automatic area, at least two earlier games and ten reliable casts per
                game. It pauses for unreliable origins or if moving one latest cast across the boundary could
                change the range comparison. This is a sensitivity check on observed casts.
              </p>
              <p>
                Practice compares the closest cast times up to two seconds apart. The earliest pair breaks
                ties. It shows two repeats within the range, or a repeat and an exception outside it. Opening
                the pair preserves your marks.
              </p>
              <h3>Compare fairly</h3>
              <p>
                Pair examples adds a repeat and a recent exception when both are available. The Operator table
                counts possession when buying ends. Unknowns are separate. The snapshot can follow the cast.
                Fewer than ten qualifying observations in either group is a small sample. The loadout split
                uses the median of all observed team totals on the selected map and side. Ties go in the upper
                group. Unknown loadouts stay separate.
              </p>
              <h3>Follow the evidence</h3>
              <p>
                Cast times start at the round boundary. Each question uses local calculations. Its button
                opens the supporting rounds. The brief includes the selected question and your notes.
              </p>
              <h3>Prepare a review</h3>
              <p>
                Mark rounds, add a note and print the brief. Each selection keeps its own marks and note in
                memory. Return to that selection to restore them. Loading a new sample or reloading the page
                clears all drafts.{' '}
                {local
                  ? 'Keep authorized records local. Portraits are illustrative keys for agents, never player identities. Select an agent to review one game. The grid shows measured coordinates without invented map features.'
                  : 'All teams, maps and events in this demo are fictional. Player and agent portraits are original illustrations.'}
              </p>
            </>
          ) : (
            <>
              {brief(true)}
              <label className="note">
                Coach note
                <textarea
                  maxLength={700}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What should the team review?"
                  aria-describedby="noteHint"
                />
              </label>
              <p className="noteHint" id="noteHint">
                Printed with the brief. Saved in memory for this selection only. {note.length} of 700 characters
              </p>
            </>
          )}
        </Modal>
      )}
      <article data-testid="print">
        <h1>shift.gg review brief</h1>
        {brief(false)}
        {note && (
          <>
            <h3>Coach note</h3>
            <p className="printedNote">{note}</p>
          </>
        )}
        <Disclaimer />
      </article>
    </>
  )
}

export function Disclaimer() {
  return (
    <footer>
      shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone
      officially involved in producing or managing Riot Games properties. Riot Games, and all associated
      properties are trademarks or registered trademarks of Riot Games, Inc.
    </footer>
  )
}
