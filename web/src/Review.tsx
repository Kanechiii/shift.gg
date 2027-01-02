import { ThemeToggle } from './ThemeToggle'
import { ControlHint, Detail } from './Detail'
import { glide, useReflow } from './reflow'
import type { Layer } from './Heatmap'
import type { PlotView } from './Plot'
import { Footprints } from './Ground'
import { setPlaces, placeName, usePlaces } from './places'
import { teams } from './fictional'
import { Crest, illustrations, Lineups } from './Lineups'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import {
  Activity,
  ArrowDownUp,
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
  Layers3,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Presentation,
  Printer,
  Repeat2,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Swords,
  TriangleAlert,
  X,
} from 'lucide-react'
import { abilities, analyze, defaults, gameKey, perspective, pool, selected, uniq } from './analyze'
import type { Filters, Match } from './analyze'
import { OperatorSpots } from './OperatorUse'
import { operatorIssue, operatorUse } from './operator'
import { Compare, Operator, Utility, date, title } from './Panels'
import { periodLabels, splitGames, type Period } from './periods'
import { contrast, practice } from './contrast'
import type { Review, Round, Side } from './model'
import { overview, timing, profile, type EvidenceGroup } from './scouting'
import { Loadouts } from './Coaching'
import { questions, reviewFocus, type Topic } from './questions'
import { CastTiming, Possession, BriefFocus } from './Insights'
import { BriefRounds, BriefSummary, FindingCard } from './Brief'
import { CoachView } from './CoachView'
import { TeamOverview } from './Overview'
import { Habits, type HabitView } from './Habits'
import { findHabits } from './patterns'
import { arrange, GameStrip, inventoryLabels, nextPage, operatorStatus, orders, RoundDeck, type Order } from './Rounds'
import { RoundComparison, PairPickers, selectedPair, type PairChoice } from './RoundComparison'
import { practiceKey, type PracticeLog } from './rehearse'
import { ReviewPlaylist } from './ReviewPlaylist'
import { forgetRound, queueStart, sequence, type Playlist } from './playlist'
import { Rehearsal } from './Rehearsal'
import { rehearsal } from './rehearsalPlan'
import './sectionHeadings.css'
import { TacticalLinks } from './TacticalLinks'
import { JumpMenu } from './JumpMenu'

const viewIcons = { Team: ChartNoAxesCombined, Habits: Repeat2, Utility: Layers3, Operator: Crosshair, Compare: GitCompareArrows }
const modes = ['Team', 'Habits', 'Utility', 'Operator', 'Compare'] as const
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

// Five decorative line studies, independent of team data. Combine each family of curves
// into one path so changing views never schedules work for individual strands.
function strands(curve: (lane: number) => string) {
  return Array.from({ length: 23 }, (_, i) => curve(i - 11)).join(' ')
}
const traces = {
  Team: strands((i) => `M-8 ${72 + i * 5} Q165 ${-12 + i * 4} 315 ${49 - i} T668 ${58 - i * 6}`),
  Habits: strands((i) => `M-8 ${66 + i * 4} Q78 ${-30 + i * 5} 163 ${66 + i * 2} T334 ${66 - i * 2} T505 ${66 + i * 2}
    T676 ${66 - i * 4}`),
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
  Habits: 'Team habits',
  Utility: 'Utility review',
  Operator: 'Operator profile',
  Compare: 'Compare utility',
}
const labels = inventoryLabels
// Two games fill the height of the round preview on wide screens. A phone starts with one.
const pageSize = () => (matchMedia('(max-width: 760px)').matches ? 12 : 24)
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

const initialTopics: Record<'Utility' | 'Compare', Topic> = { Utility: 'area', Compare: 'inventory' }
type EvidenceFilters = {
  state: string
  inv: string
  outcome: string
  game: string
  period: Period
  timeBand: number | null
  group: EvidenceGroup | null
  markedOnly: boolean
  drill: EvidenceGroup | null
}
type Investigation = EvidenceFilters & {
  mode: Mode
  order: Order
  picked: string
  layer: Layer
  viewport: PlotView
  comparison: PairChoice | null
  topicsByView: typeof initialTopics
}
const fitMap: PlotView = { zoom: 1, pan: [0, 0] }
const resultOf = (r: Round) => r.won == null ? 'unknown' : r.won ? 'won' : 'lost'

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
  const places = usePlaces()
  useLayoutEffect(() => {
    if (input.source === 'local') return () => setPlaces({})
  }, [input])
  const local = review.source === 'local',
    source = local ? 'Local data' : 'Fictional data'
  const warningText = uniq(review.warnings).join(', ').replaceAll(' · ', ', ')
  const [pinned, setPinned] = useState(false)
  const [mode, setMode] = useState<Mode>('Utility')
  const operator = mode === 'Operator'
  const [dialog, setDialog] = useState<'' | 'help' | 'brief' | 'coach' | 'playlist' | 'matches'>('')
  const [guideTopic, setGuideTopic] = useState<'locations' | 'counts'>()
  function showGuide(topic?: 'locations' | 'counts') {
    setGuideTopic(topic)
    setDialog('help')
  }
  const revealLinks = useRef<(self: boolean) => void>(null)
  const revealPractice = useRef<() => void>(null)
  const revealPair = useRef<() => void>(null)
  const revealMatrix = useRef<() => void>(null)
  const [selectedKeys, mark] = useState<string[]>([])
  const [briefPair, setBriefPair] = useState<PairChoice['keys'] | null>(null)
  const [briefPin, setBriefPin] = useState<EvidenceGroup | null>(null)
  const [practiceLog, editPractice] = useState<PracticeLog>({})
  const [playlist, setPlaylist] = useState<Playlist>(queueStart)
  const [note, setNote] = useState('')
  const hasDraft = !!(selectedKeys.length || note || briefPin || Object.keys(practiceLog).length)
  // Record the reason at marking time. Later tab or filter changes cannot rewrite it.
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [outcome, setOutcome] = useState('all')
  const [picked, setPicked] = useState('')
  const [drill, setDrill] = useState<EvidenceGroup | null>(null)
  const [layer, setLayer] = useState<Layer>('origins')
  const [viewport, setViewport] = useState<PlotView>(fitMap)
  const drafts = useRef(new Map<string, {
    practiceLog: PracticeLog
    briefPin: EvidenceGroup | null
    keys: string[]; briefPair: PairChoice['keys'] | null; note: string; playlist: Playlist; reasons: Record<string, string>; view: Investigation
  }>())
  const [previous, setPrevious] = useState<Filters | null>(null)
  const [state, setState] = useState('All'),
    [inv, setInv] = useState('All'),
    [game, setGame] = useState('')
  const [habitView, setHabitView] = useState<HabitView>(() => ({ side: f.side, map: '', key: '', all: false }))
  const [comparison, setComparison] = useState<PairChoice | null>(null)
  const [topicsByView, setTopicsByView] = useState(initialTopics)
  const topicView = mode === 'Compare' ? 'Compare' : 'Utility'
  const topic = topicsByView[topicView]
  const [period, setPeriod] = useState<Period>('all')
  const [timeBand, setTimeBand] = useState<number | null>(null)
  const [group, setGroup] = useState<EvidenceGroup | null>(null)
  const [limit, setLimit] = useState(0)
  const [cleared, setCleared] = useState<(EvidenceFilters & { limit: number }) | null>(null)
  // A renamed area must never leave a stale selection under the previous name.
  useLayoutEffect(() => {
    setCleared(null)
    setGroup(null)
    setDrill(null)
    setBriefPin(null)
    for (const draft of drafts.current.values()) {
      draft.view.group = null
      draft.view.drill = null
      draft.briefPin = null
    }
    setLimit(0)
  }, [places])
  const [markedOnly, setMarkedOnly] = useState(false)
  const [order, setOrder] = useState<Order>('date')
  const workspace = useRef<HTMLElement>(null)
  useReflow(workspace, mode + (pinned ? '-pinned' : ''))
  const views = useRef<HTMLElement>(null)
  // Drafts live in memory. Ask before a reload or closed tab discards them.
  useEffect(() => {
    const warn = (event: Event) => {
      const parked = [...drafts.current.keys()].some((key) => key !== draftKey(f))
      if (hasDraft || parked) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasDraft, f])
  // Focus the rendered destination before paint. A later animation frame could
  // take focus back from a cast the coach has already selected.
  const [destination, setDestination] = useState<{ selector: string }>()
  function jump(selector: string) {
    setDestination({ selector })
  }
  useLayoutEffect(() => {
    if (!destination) return
    const target = workspace.current?.querySelector<HTMLElement>(destination.selector)
    if (target?.id === 'briefFocus') target.closest('details')!.open = true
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
  const spots = useMemo(() => operatorUse(s, f.map, local), [s, f.map, local, places])
  const plan = useMemo(() => practice(s, periods), [s, periods])
  const drillPlan = useMemo(() => rehearsal(s, periods), [s, periods])
  const pair = useMemo(() => (s.manual ? null : contrast(s, periods)), [s, periods])
  const addPair = (rows: NonNullable<typeof pair>, active = false) => {
    if (active) setBriefPair(selectedPair(rows, 'marked').keys)
    mark((prev) => uniq([...prev, ...rows.map((e) => e.round.key)]))
    setDialog('brief')
  }
  // Habits compare games, so they read the full sample behind a single focused game.
  const habitBase = f.focused?.back ?? f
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
    setCleared(null)
    setMarkedOnly(false)
    setDrill(null)
    setOutcome('all')
    setPeriod('all')
    setTimeBand(null)
    setGroup(null)
    setState(type)
    setInv(stock)
    setGame(m ? gameKey(m) : '')
    setLimit(0)
    if (scroll) jump('#roundEvidence')
  }
  function restoreFilters(view: EvidenceFilters) {
    setDrill(view.drill)
    setMarkedOnly(view.markedOnly)
    setState(view.state)
    setInv(view.inv)
    setOutcome(view.outcome)
    setPeriod(view.period)
    setGame(view.game)
    setTimeBand(view.timeBand)
    setGroup(view.group)
  }
  function selectView(name: Mode) {
    if (name !== mode) {
      setMode(name)
      inspect(undefined, 'All', 'All', false)
    }
    window.scrollTo({ top: 0, behavior: glide() })
  }
  function inspectPeriod(next: Period, state = 'All', scroll = false, refine = false) {
    // Map legend clicks refine the current investigation. Coverage shortcuts start a new one.
    if (refine) {
      setDrill(null)
      if (state !== 'All') setState(state)
      setLimit(0)
      jump('#roundEvidence')
      return
    }
    inspect(undefined, state, 'All', scroll)
    setPeriod(next)
  }
  function change(patch: Partial<Filters>, restore = false) {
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
    const view = restore ? drafts.current.get(nextKey)?.view : undefined
    if (currentKey !== nextKey) {
      if (hasDraft) drafts.current.set(currentKey, {
        keys: selectedKeys, briefPair, briefPin, practiceLog, note, reasons, playlist,
        view: { mode, state, inv, outcome, game, period, timeBand, group, order, markedOnly, picked, layer, drill, viewport, comparison, topicsByView },
      })
      else drafts.current.delete(currentKey)
      const saved = drafts.current.get(nextKey)
      setBriefPair(saved?.briefPair ?? null)
      setBriefPin(saved?.briefPin ?? null)
      editPractice(saved?.practiceLog ?? {})
      setPlaylist(saved?.playlist ?? queueStart)
      setReasons(saved?.reasons ?? {})
      mark(saved?.keys ?? [])
      setNote(saved?.note ?? '')
      if (saved) setPrevious(null)
      else if (hasDraft) setPrevious(f)
    }
    setF(next)
    setComparison(view?.comparison ?? null)
    setTopicsByView(view?.topicsByView ?? initialTopics)
    setPicked(view?.picked ?? (next.team === f.team && next.map === f.map && next.side === f.side &&
      onSide.some(r => r.key === picked) ? picked : ''))
    setLayer(view?.layer ?? 'origins')
    setViewport(view?.viewport ?? (Object.keys(patch).length === 1 && 'manual' in patch
      ? { zoom: viewport.zoom, pan: [0, 0] } : fitMap))
    inspect(undefined, 'All', 'All', false)
    if (view) {
      restoreFilters(view)
      setMode(view.mode)
      setOrder(view.order)
    }
  }
  function inspectGroup(next: EvidenceGroup) {
    inspect()
    setGroup(next)
  }
  const visible = group?.rows ?? scope.rows
  const narrowed =
    markedOnly || game !== '' || state !== 'All' || inv !== 'All' || outcome !== 'all' ||
    period !== 'all' || group !== null || drill !== null || timeBand !== null
  // Undo belongs to one investigation. A new selection or an edit to the marks retires it.
  useLayoutEffect(() => {
    if (narrowed) setCleared(null)
  }, [narrowed])
  useLayoutEffect(() => {
    setCleared(null)
  }, [selectedKeys, order, layer])
  function clearOrRestore() {
    if (narrowed) {
      inspect()
      setCleared({ state, inv, outcome, game, period, timeBand, group, markedOnly, drill, limit })
    } else if (cleared) {
      restoreFilters(cleared)
      setLimit(cleared.limit)
      jump('#roundEvidence')
    }
  }
  // Each control previews the matching rounds before applying its own constraint.
  const poolRows = useMemo(() => {
    if (!markedOnly && inv === 'All' && outcome === 'all') return visible
    const keys = markedOnly ? new Set(selectedKeys) : null
    return visible.filter(({ round: r }) =>
      (!keys || keys.has(r.key)) &&
      (inv === 'All' || r.inventory === inv) &&
      (outcome === 'all' || resultOf(r) === outcome),
    )
  }, [visible, markedOnly, selectedKeys, inv, outcome])
  const candidates = useMemo(() => state === 'All' ? poolRows : poolRows.filter(({ round, state: what }) =>
    state === (operator ? operatorStatus(round) : what)), [poolRows, state, operator])
  const timingRows = useMemo(() => game ? candidates.filter(e => gameKey(e.round) === game) : candidates,
    [game, candidates])
  const bands = useMemo(() => timing(s, timingRows), [s, timingRows])
  // Opening a cell or teammate narrows the deck, never its own map denominator.
  const drillKeys = useMemo(() => drill && new Set(drill.rows.map(e => e.round.key)), [drill])
  const withinDrill = (rows: typeof visible) => drillKeys ? rows.filter(e => drillKeys.has(e.round.key)) : rows
  const offered = withinDrill(timeBand === null ? candidates : timing(s, candidates)[timeBand].rows)
  const focusKeys = useMemo(() => timeBand === null ? undefined :
    new Set(bands[timeBand].rows.map(e => e.round.key)), [timeBand, bands])
  const evidence = withinDrill(timeBand === null ? timingRows : bands[timeBand].rows)
  // A legend button replaces the origin constraint and keeps every other filter.
  const origins = useMemo(() => {
    const rows = timeBand === null ? poolRows : timing(s, poolRows)[timeBand].rows
    const keys = new Set(rows.filter(e => !game || gameKey(e.round) === game).map(e => e.round.key))
    const points = scope.points.filter(p => keys.has(p.round.key))
    return { total: points.length, inside: points.filter(p => p.inside).length }
  }, [timeBand, poolRows, s, game, scope.points])
  const mapScope = useMemo(() => {
    if (timingRows === scope.rows) return scope
    const active = new Set(timingRows.map(e => e.round.key))
    const games = new Set(timingRows.map(e => gameKey(e.round)))
    const points = scope.points.filter(p => active.has(p.round.key))
    return {
      rows: timingRows, points, matches: scope.matches.filter(m => games.has(gameKey(m))),
      hits: points.filter(p => p.inside).length,
      eligible: timingRows.filter(e => e.state !== 'Excluded').length,
    }
  }, [scope, timingRows])
  const sorting = order === 'distance' && (operator || !s.center) ? 'date' : order
  const filtered = arrange(evidence, sorting, s.center)
  const shownKeys = new Set(filtered.map(e => e.round.key))
  const hiddenMarks = selectedKeys.filter(key => !shownKeys.has(key)).length
  // Zero means the first page. The first page depends on the games left after filtering.
  const visibleRounds = limit || nextPage(filtered, sorting, 0, pageSize())
  const marked = useMemo(() => {
    const keys = new Set(selectedKeys)
    return sequence(s.rows.filter(e => keys.has(e.round.key)), playlist.order)
  }, [s, selectedKeys, playlist.order])
  const locatedMarks = useMemo(() => marked.filter(e => e.cast?.point && e.state !== 'Excluded' &&
    e.state !== 'Unreliable position'), [marked])
  const compareMarks = useMemo((): typeof pair => {
    // Resolve only current marks. Adding an earlier example must not displace the active pair.
    const byKey = new Map(locatedMarks.map(e => [e.round.key, e]))
    const keys = briefPair ?? selectedKeys.filter(key => byKey.has(key))
    const a = byKey.get(keys[0])
    const b = byKey.get(keys[1])
    return a && b ? [a, b] : null
  }, [locatedMarks, selectedKeys, briefPair])
  const savedPractice = compareMarks && practiceLog[practiceKey(compareMarks)]
  const briefPractice = compareMarks && savedPractice && (savedPractice.objective.trim() || savedPractice.reviewed) && (
    <section className="briefPractice" aria-label="Practice objective">
      <h3>Practice objective</h3>
      <b>{compareMarks.map(({ round, suffix }) => date(round.date) + suffix + ', R' + round.number).join(' and ')}</b>
      {savedPractice.objective.trim() && <p>{savedPractice.objective}</p>}
      <span>{savedPractice.reviewed ? 'Footage reviewed' : 'Footage review pending'}</span>
    </section>
  )
  function toggle(key: string) {
    const removing = selectedKeys.includes(key)
    if (removing && briefPair?.includes(key)) setBriefPair(null)
    if (removing) setPlaylist(selectedKeys.length === 1 ? queueStart : forgetRound(playlist, key))
    if (removing && selectedKeys.length === 1) setMarkedOnly(false)
    if (operator || Object.hasOwn(reasons, key)) {
      const next = { ...reasons }
      if (removing) delete next[key]
      else {
        next[key] = group?.label ?? (inv !== 'All' ? labels[inv as Round['inventory']] :
          state !== 'All' ? 'Operator, ' + state : 'Operator review')
      }
      setReasons(next)
    }
    mark(removing ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key])
  }
  // Print and the editor share this analysis. Switching a visible layer, marking a row or
  // typing a note should not rebuild it.
  const operatorBrief = briefPin?.finding ? briefPin.finding.kind === 'Operator' :
    operator || (marked.length > 0 && marked.every(e => Object.hasOwn(reasons, e.round.key)))
  // Two weapon marks may have unrelated casts. Only an intentional pair belongs beside a pinned or Operator finding.
  const coachPair = !briefPair && !savedPractice && (operatorBrief || briefPin) ? null : compareMarks
  const briefSummary = useMemo(() => {
    const props = { s, f, team, event, local, span: range, focus, operator: operatorBrief ? spots : undefined,
      periods, topic, finding: findings[topic], warnings: warningText }
    const print = <BriefSummary {...props} pin={briefPin && <FindingCard group={briefPin} />} />
    const open = () => {
      if (!briefPin?.finding) return
      setDialog('')
      setMode(briefPin.finding.kind)
      inspectGroup(briefPin)
    }
    const dialog = briefPin ? <BriefSummary {...props} pin={
      <FindingCard group={briefPin} open={open} unpin={() => setBriefPin(null)} />
    } /> : print
    return { dialog, print }
  }, [s, f, team, event, local, range, focus, periods, topic, findings, warningText, places, operatorBrief, spots, briefPin])
  function removeMark(key: string, button: HTMLButtonElement, index: number) {
    const body = button.closest('dialog')
    toggle(key)
    requestAnimationFrame(() => {
      const remaining = body?.querySelectorAll<HTMLButtonElement>('.removeMark')
      const next = remaining?.[index] ?? remaining?.[index - 1] ?? body?.querySelector('textarea')
      next?.focus()
    })
  }
  const props = { s, f, inspect, local, looks }
  const excluded = Object.entries(
    evidence.reduce<Record<string, number>>((out, e) => {
      const reason = operator ? operatorIssue(e.round) : e.state === 'Excluded' ? e.reason : ''
      if (reason) out[reason] = (out[reason] ?? 0) + 1
      return out
    }, {}),
  )
  const sectionLinks = (
    <div className="jumpLinks" role="group" aria-label="Jump to section">
      <button onClick={() => jump(operator ? '#reviewDetails' : '#briefFocus')}>
        {operator ? <Crosshair size={15} /> : <ClipboardList size={15} />}
        {operator ? 'Results' : 'Brief focus'}
      </button>
      <button onClick={() => jump('#roundEvidence')}>
        <FileText size={15} /> Evidence <b>{filtered.length}</b>
      </button>
    </div>
  )
  const detail = mode !== 'Team' && mode !== 'Habits' && (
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
          <div className="leadFinding">
            <span role="status" aria-label="Main finding">{focus.lead}</span>
            {periods && s.heldOut && !s.manual && <button onClick={() => {
              revealLinks.current?.(true)
              jump('#selfScout')
            }}><Repeat2 size={17} />Review pattern</button>}
          </div>
        )}
        {mode === 'Utility' ? (
          <Utility
            {...props}
            period={period}
            viewport={viewport}
            onViewport={setViewport}
            scope={mapScope}
            layer={layer}
            setLayer={v => { setLayer(v); setDrill(null); setLimit(0) }}
            openLayer={next => {
              setDrill(next)
              setLimit(0)
              jump('#roundEvidence')
            }}
            origins={origins}
            activeOrigin={state}
            timingFocus={focusKeys}
            timingLabel={timeBand === null ? undefined : bands[timeBand].label}
            periods={periods}
            inspectPeriod={inspectPeriod}
            exception={focus.link ? { label: focus.link.label, open: () => {
              inspect(undefined, focus.link?.state)
              setPeriod('latest')
            } } : undefined}
            inspectZone={label => {
              // Keep a practice pair or other evidence group as the parent of this map selection.
              const rows = visible.filter(e => e.cast?.point && placeName(f.map, e.cast.point, local) === label)
              setDrill({ label, rows })
              setLimit(0)
              jump('#roundEvidence')
            }}
            pair={pair ? () => addPair(pair) : undefined}
            choose={(manual) => change({ manual })}
            help={showGuide}
          >
            <CastTiming
              s={s}
              rows={timingRows}
              bands={bands}
              selected={timeBand}
              open={(i) => {
                setLimit(0)
                setDrill(null)
                setTimeBand(timeBand === i ? null : i)
                jump('#roundEvidence')
              }}
            />
          </Utility>
        ) : mode === 'Operator' ? (
          <>
            <OperatorSpots key={draftKey(f)} rows={s.rows} reveal={revealMatrix} use={spots} map={f.map} side={f.side} local={local} open={inspectGroup} />
            <Operator
              {...props}
              jump={(map, side) => {
                if (f.map !== map || f.side !== side) change({ map, side })
                else inspect(undefined, 'All', 'All', false)
                setMode('Compare')
                jump('.toolbar select')
              }}
            />
          </>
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
        <TacticalLinks reveal={revealLinks} key={draftKey(f)} s={s} f={f} periods={periods} team={team} local={local}
          open={inspectGroup} compare={rows => {
            setComparison(selectedPair(rows, 'linked'))
            jump('#pairReview')
          }} />
      )}
      {mode === 'Utility' && (
        <Rehearsal reveal={revealPractice} pair={plan} local={local} plan={drillPlan} s={s} f={f}
          periods={periods} open={inspectGroup} />
      )}
      {(mode === 'Utility' || mode === 'Compare') && (
        <RoundComparison reveal={revealPair} s={s} local={local} area={pair} timing={plan?.rows} marked={compareMarks}
          practice={practiceLog} editPractice={editPractice}
          choice={comparison} select={setComparison} open={inspectGroup} add={rows => addPair(rows, true)} />
      )}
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
          </div>
          <div className="filters">
            {period !== 'all' && (
              <button className="matches" aria-label="Clear game period" onClick={() => { setPeriod('all'); setGroup(null); setDrill(null); setLimit(0) }}>
                {periodLabels[period]}
                <X size={15} />
              </button>
            )}
            {group && (
              <button
                className="matches"
                aria-label={'Clear evidence group, ' + group.label}
                onClick={() => { setGroup(null); setDrill(null); setLimit(0) }}
              >
                {group.label} <X size={15} />
              </button>
            )}
            {group?.finding && !drill && timeBand === null && !game && !markedOnly && state === 'All' && inv === 'All' && outcome === 'all' && (
              <button className="toggle" onClick={() => { setBriefPin(group); setDialog('brief') }}>
                <Pin size={15} />{briefPin === group ? 'View pinned finding' : briefPin ? 'Replace pinned finding' : 'Pin finding'}
              </button>
            )}
            {drill && (
              <button className="matches" aria-label={'Clear evidence group, ' + drill.label}
                onClick={() => { setDrill(null); setLimit(0) }}>
                {drill.label} <X size={15} />
              </button>
            )}
            {timeBand !== null && (
              <button className="matches" aria-label="Clear time filter" onClick={() => { setTimeBand(null); setDrill(null); setLimit(0) }}>
                {bands[timeBand].label}
                <X size={15} />
              </button>
            )}
            <Select
              name={operator ? 'Elimination status' : 'Evidence type'}
              value={state}
              options={[
                ['All', operator ? 'All weapon records' : 'All origins'],
                ...uniq([...visible.map(e => operator ? operatorStatus(e.round) : e.state),
                  ...(state === 'All' ? [] : [state])]).map((x) =>
                  [x, x === 'Inside area' ? 'Within 5 m' : x === 'Elsewhere' ? 'Beyond 5 m' : x] as [string, string]),
              ]}
              onChange={(v) => {
                setDrill(null)
                setState(v)
                setLimit(0)
              }}
              icon={<SlidersHorizontal />}
            />
            <Select
              name="Inventory"
              value={inv}
              options={[['All', 'Any inventory'], ...inventoryStates]}
              onChange={(v) => {
                setDrill(null)
                setInv(v)
                setLimit(0)
              }}
            />
            <Select
              name="Round outcome"
              value={outcome}
              options={[['all', 'All outcomes'], ['won', 'Won'], ['lost', 'Lost'], ['unknown', 'Result unknown']]}
              onChange={v => { setDrill(null); setOutcome(v); setLimit(0) }}
            />
            <Select
              name="Sort rounds"
              value={sorting}
              options={orders.filter(([key]) => key !== 'distance' || (!operator && s.center))}
              onChange={(v) => {
                setOrder(v as Order)
                setLimit(0)
              }}
              icon={<ArrowDownUp />}
            />
            <button
              className="toggle"
              aria-pressed={markedOnly}
              disabled={!marked.length}
              onClick={() => {
                setDrill(null)
                setMarkedOnly(!markedOnly)
                setLimit(0)
              }}
            >
              <Bookmark size={15} /> Marked only {marked.length > 0 && <b>{marked.length}</b>}
            </button>
            {(narrowed || cleared) && (
              <button className="toggle" aria-label={narrowed ? 'Clear evidence filters' : 'Undo clear'} onClick={clearOrRestore}>
                <RotateCcw size={14} /> {narrowed ? 'Clear' : 'Undo clear'}
              </button>
            )}
          </div>
        </div>
        {(mode === 'Utility' || mode === 'Compare') && (
          <BriefFocus
            topic={topic}
            choose={next => setTopicsByView(prev => ({ ...prev, [topicView]: next }))}
            finding={findings[topic]}
            open={({ game, state, band, group }) => {
              if (group) return inspectGroup(group)
              if (mode === 'Utility' && topic === 'variation') return inspectPeriod('latest', state, true)
              inspect(game, state)
              if (band != null) setTimeBand(band)
            }}
          />
        )}
        {hiddenMarks > 0 && (
          <button className="hiddenMarks" onClick={() => { inspect(); setMarkedOnly(true) }}>
            <Bookmark size={15} />
            {hiddenMarks} hidden {hiddenMarks === 1 ? 'mark' : 'marks'}. Show all marks
          </button>
        )}
        <GameStrip operator={operator} s={s} shown={offered} game={game} choose={(key) => { setGame(key); setLimit(0) }} />
        {excluded.length > 0 && (
          <div className="exclusions">
            Excluded from coverage, {excluded.map(([k, v]) => k.replaceAll(' · ', ', ') + ' (' + v + ')').join(', ')}
          </div>
        )}
        <RoundDeck
          key={JSON.stringify([operator, game, state, inv, outcome, period, group?.label, drill?.label, timeBand, sorting, markedOnly, f.map, f.side, f.agent])}
          picked={picked}
          onPick={setPicked}
          operator={operator}
          use={spots}
          rows={filtered}
          s={s}
          local={local}
          order={sorting}
          limit={visibleRounds}
          reveal={(from) => setLimit(nextPage(filtered, sorting, from, pageSize()))}
          selectedKeys={selectedKeys}
          toggle={(key) => {
            toggle(key)
            if (markedOnly) jump('#roundEvidence')
          }}
        />
        {!filtered.length && (
          <p className="blank" role="status">
            {s.rows.length
              ? 'No rounds match these filters. Clear the filters to see all rounds. Marks stay in the brief.'
              : 'No rounds for this side. Choose another side or map.'}
          </p>
        )}
        <div className="evMore">
          {filtered.length > visibleRounds && (
            <button
              className="more"
              onClick={() => {
                setLimit(nextPage(filtered, sorting, visibleRounds, pageSize()))
                requestAnimationFrame(() => {
                  workspace.current?.querySelectorAll<HTMLElement>('.roundFace')[visibleRounds]?.focus()
                })
              }}
            >
              Show more rounds <ChevronDown size={15} />
            </button>
          )}
          <button className="toggle" onClick={() => jump('.toolbar select')}>
            <ArrowUp size={15} /> Back to filters
          </button>
        </div>
      </section>
    </>
  )
  return (
    <Footprints value={input.floors}>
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
            <div data-hint="Review guide and Riot notice">
              <button className="ghost help" aria-label="Review guide and Riot notice" onClick={() => showGuide()}>
                <HelpCircle aria-hidden="true" /><span>Guide and Riot notice</span>
              </button>
            </div>
            {previous && !hasDraft && (
              <div data-hint="Return to saved selection">
                <button className="ghost restore" aria-label="Return to saved selection"
                  title="Restore the previous review and its saved findings"
                  onClick={() => change({ focused: undefined, ...previous }, true)}>
                  <History size={18} />
                </button>
              </div>
            )}
          </div>
          <div data-hint="Switch theme">
            <ThemeToggle hint={false} />
          </div>
          <JumpMenu
            items={[
              { label: 'Review brief', icon: ClipboardList, go: () => setDialog('brief') },
              { label: 'Coach view', icon: Presentation, go: () => setDialog('coach') },
              ...(mode === 'Team' || mode === 'Habits' ? [] : [
                { label: 'Round evidence', icon: FileText, go: () => jump('#roundEvidence') },
                {
                  label: operator ? 'Possession results' : 'Brief focus',
                  icon: operator ? Crosshair : ClipboardList,
                  go: () => jump(operator ? '#reviewDetails' : '#briefFocus'),
                },
              ]),
              ...(mode === 'Utility' || mode === 'Compare' ? [
                { label: 'Tactical connections', icon: GitCompareArrows, go: () => {
                  revealLinks.current?.(false)
                  jump('#tacticalLinks')
                } },
                { label: 'Self-scout', icon: Repeat2, go: () => {
                  revealLinks.current?.(true)
                  jump('#selfScout')
                } },
                ...(s.points.length >= 2 ? [{ label: 'Round comparison', icon: ArrowDownUp, go: () => {
                  revealPair.current?.()
                  jump('#pairReview')
                } }] : []),
              ] : []),
              ...(mode === 'Utility' && (drillPlan || plan) ? [
                { label: 'Practice plan', icon: ClipboardList, go: () => {
                  revealPractice.current?.()
                  jump('#practicePlan')
                } },
              ] : []),
              ...(mode === 'Operator' && spots.shots.length ? [
                { label: 'Location and timing by agent', icon: Crosshair, go: () => {
                  revealMatrix.current?.()
                  jump('#agentMatrix')
                } },
              ] : []),
              ...modes.map((name, i) => ({
                label: headings[name],
                icon: viewIcons[name],
                go: () => {
                  selectView(name)
                  views.current?.querySelectorAll('button')[i]?.focus({ preventScroll: true })
                },
              })),
              { label: 'Select matches', icon: CalendarDays, go: () => setDialog('matches') },
              ...(marked.length ? [
                { label: 'Review playlist', icon: Bookmark, go: () => setDialog('playlist') },
              ] : []),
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
        {mode === 'Habits' && (
          <Habits
            review={input}
            base={habitBase}
            looks={looks}
            view={habitView}
            setView={setHabitView}
            chooseTeam={(id) => {
              // Land on a real ability so Utility never opens on an empty selection.
              const next = { ...habitBase, team: id }
              change(findHabits(input, next, habitView.side)[0]?.f ?? next)
              setHabitView({ ...habitView, key: '', all: false })
            }}
            open={(target, toRounds, latestState) => {
              change(target)
              setMode('Utility')
              if (latestState) {
                inspect(undefined, latestState)
                setPeriod('latest')
              } else if (toRounds) inspect(undefined, 'Inside area')
              else window.scrollTo({ top: 0, behavior: glide() })
            }}
          />
        )}
        {detail}
      </main>
      {dialog && (
        <Modal
          key={dialog}
          title={{ brief: 'Review brief', coach: 'Coach view', playlist: 'Review brief', help: 'Review guide', matches: 'Select matches' }[dialog]}
          onClose={() => setDialog('')}
          footer={
            dialog === 'brief' || dialog === 'playlist' ? (
              <>
                <span className="footNote">
                  {marked.length} marked {marked.length === 1 ? 'round' : 'rounds'}
                  {note ? ', Note added' : ''}
                </span>
                <button className="toggle" onClick={() => setDialog('coach')}>
                  <Presentation size={16} aria-hidden="true" />Coach view
                </button>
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
            ) : dialog === 'coach' ? (
              <>
                <button className="toggle" onClick={() => setDialog('brief')}>
                  <ClipboardList size={16} aria-hidden="true" />Review brief
                </button>
                <button className="action" onClick={() => setDialog('')}>Back to analysis</button>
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
          {dialog === 'coach' ? (
            <CoachView s={s} f={f} team={team} local={local} pin={briefPin} pair={coachPair}
              marked={marked} note={note} practice={savedPractice ?? undefined}
              operator={operatorBrief ? spots : undefined} warnings={warningText} />
          ) : dialog === 'matches' ? (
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
            <div className="reviewGuide">
              <div className="guideNotice">
                <h3>Riot notice</h3>
                <Disclaimer />
              </div>
              <details open={guideTopic === 'locations'}>
                <summary><MapIcon />Cast locations<ChevronDown /></summary>
                <p>Markers estimate where a cast started. The landing point is unknown.</p>
                <p>Use the arrow keys to browse casts. Home and End jump to the first and last. Escape closes the preview.
                  Press Enter or Space to move the 5 m circle.{(!local || looks) && ' Tap a portrait once to preview, twice to move the circle.'}</p>
                {!local && <p>Site boundaries follow the painted rectangles. The circle can cross them. Open the agent portrait for skills. Only the first skill has recorded casts.</p>}
              </details>
              <details open={guideTopic === 'counts'}>
                <summary><Layers3 />Cast counts<ChevronDown /></summary>
                <p>The usual spot is the 5 m circle with the most earlier casts. Only the first cast in each round counts, and only if its origin is reliable. Coverage uses eligible rounds.</p>
                <p>The range compares rounded game percentages. Change in percentage points compares the latest share with all earlier casts pooled, before rounding.</p>
                <p>Cast times start at the round boundary. Spread measures the median absolute difference from the period’s median time and needs two casts. Both periods use the earlier centre.</p>
              </details>
              <details>
                <summary><FileText />Follow the evidence<ChevronDown /></summary>
                <p>Choose a game, then a round. In Round evidence, expand Brief focus to select a finding and open its supporting rounds. Findings use all selected games. Round filters narrow the map and timing samples.</p>
                <p>Dates keep their labels across filters. Letters mark games with unknown order.</p>
              </details>
              <details>
                <summary><Repeat2 />Team habits and practice<ChevronDown /></summary>
                <p>Team totals cover all selected maps. Wins and plants use known results. Habits ranks supported changes first, then the lower end of a 95% interval for the share.</p>
                <p>Review exceptions requires two earlier games and ten reliable casts per game. Unreliable origins or a single cast that could change the comparison disable the shortcut.</p>
                <p>Practice matches casts up to two seconds apart. The earliest pair breaks ties. Pair examples shows an earlier repeat and a latest exception, reversed for a clear rise above the earlier range.</p>
              </details>
              <details>
                <summary><Crosshair />Operator and loadout<ChevronDown /></summary>
                <p>Possession and team loadout are snapshots at buy end, which can follow a cast. Ties at the median go in the higher group. Unknowns stay separate. Fewer than ten observations is a small sample.</p>
                <p>Eliminations use seconds after buy end. The 5 m circle covers the most eliminations. Missed shots and quiet rounds leave no mark, so these locations cannot establish every angle held.</p>
                {!local && <p>A cast preview can include a later Operator elimination by either team in the same round.</p>}
              </details>
              <details>
                <summary><ClipboardList />Review brief and notes<ChevronDown /></summary>
                <p>Open an Operator timing cell or a first cast count in Tactical connections. Pin finding keeps that sample in the brief while you review other rounds.</p>
                <p>The brief prints your round order and coach note. Discussion cues and progress stay off the printout.</p>
                <p>Drafts stay in memory for each selection. Loading a new sample, closing the tab or reloading clears them.</p>
                <p>{local
                  ? 'Keep authorized records local. Illustrations identify agents only. The outline estimates observed ground. Orientation is unverified. Gaps can reflect missing observations. The nearest name within 8 m labels a position. The evidence circle stays at 5 m. Names clear on reload, close or sample change.'
                  : 'All teams, maps and events in this demo are fictional. Player and agent portraits are original illustrations.'}</p>
              </details>
            </div>
          ) : (
            <>
              {briefSummary.dialog}
              {!!marked.length && (
                <ReviewPlaylist startOpen={dialog === 'playlist'} rows={marked} local={local} reasons={reasons} list={playlist} edit={setPlaylist} />
              )}
              <BriefRounds pair={compareMarks} operator={operatorBrief} reasons={reasons} local={local} marked={marked} plan={plan} remove={removeMark} />
              {briefPractice}
              {compareMarks && (mode === 'Utility' || mode === 'Compare') && <>
                {locatedMarks.length > 2 && (
                  <PairPickers rows={locatedMarks} pair={compareMarks} label="Marked round"
                    change={rows => setBriefPair(selectedPair(rows, 'marked').keys)} />
                )}
                <button className="matches" onClick={() => {
                  setDialog('')
                  setComparison(selectedPair(compareMarks, 'marked'))
                  jump('#pairReview')
                }}>
                  <GitCompareArrows size={16} />Compare marked rounds
                </button>
              </>}
              <label className="note">
                Coach note
                <textarea
                  maxLength={700}
                  spellCheck={false}
                  autoComplete="off"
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
        {briefSummary.print}
        <BriefRounds pair={compareMarks} operator={operatorBrief} reasons={reasons} local={local} marked={marked} plan={plan} />
        {briefPractice}
        {note && (
          <section className="briefNote">
            <h3>Coach note</h3>
            <p className="printedNote">{note}</p>
          </section>
        )}
        <Disclaimer />
      </article>
    </Footprints>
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
