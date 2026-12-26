import type { Cast, Inventory, Review, Round, Side, XY } from './model'

export interface Filters {
  team: string
  patch: string
  matches: string[]
  map: string
  side: Side
  agent: string
  ability: string
  focused?: { game: string; label: string; back: Filters }
  manual: XY | null
}
export type State =
  'Inside area' | 'Elsewhere' | 'Observed' | 'No observed cast' | 'Unreliable position' | 'Excluded'
export interface Evidence {
  round: Round
  suffix: string
  state: State
  reason: string
  cast?: Cast
}
export type Point = { round: Round; suffix: string; second: number; xy: XY; inside: boolean }
export interface Stats {
  total: number
  eligible: number
  qualified: number
  hits: number
}
export interface Match extends Stats {
  game: string
  session?: number
  suffix: string
  match: string
  date: string
}
export type Group = Stats & { matches: Match[]; dominant?: Match }
export type Summary = {
  ordered: boolean
  manual: boolean
  heldOut: Pick<Stats, 'hits' | 'qualified'> | null
  center: XY | null
  points: Point[]
  rows: Evidence[]
  hits: number
  eligible: number
  excluded: Record<string, number>
  maps: ReturnType<typeof possession>
  matches: Match[]
  groups: Record<Inventory, Group>
  warning: string
  label: string
}
export const uniq = <T>(vals: T[]) => [...new Set(vals)]
export function perspective(input: Review, game?: string): Review {
  if (!game || !input.opponents) return input
  const rows = [...input.rounds, ...input.opponents].filter(r => gameKey(r) === game)
  return { source: input.source, warnings: input.warnings, rounds: rows }
}

export function pool(review: Review, f: Filters) {
  return review.rounds.filter(
    (r) => r.teamId === f.team && r.patch === f.patch && f.matches.includes(r.match),
  )
}
export function selected(review: Review, f: Filters) {
  return pool(review, f).filter((r) => r.map === f.map && r.side === f.side)
}
export function abilities(rounds: Round[]) {
  const options = new Map<string, Cast>()
  for (const r of rounds) for (const c of r.casts) options.set(JSON.stringify([c.agent, c.ability]), c)
  return [...options.values()]
}
export function defaults(review: Review): Filters {
  const first = review.rounds.find((r) => r.map === 'lotus' && r.side === 'defender') ?? review.rounds[0]
  const matches = uniq(
    review.rounds.filter((r) => r.teamId === first.teamId && r.patch === first.patch).map((r) => r.match),
  )
  const f = {
    team: first.teamId,
    patch: first.patch,
    matches,
    map: first.map,
    side: first.side,
    agent: '',
    ability: '',
    manual: null,
  }
  const available = abilities(selected(review, f))
  const target = available.find((c) => c.ability === 'shear') ?? available[0]
  return { ...f, agent: target?.agent ?? '', ability: target?.ability ?? '' }
}

function possession(rounds: Round[]) {
  return uniq(rounds.map((r) => r.map)).map((map) => {
    function counts(side: Side) {
      const rows = rounds.filter((r) => r.map === map && r.side === side)
      const unknown = rows.filter((r) => r.inventory === 'unknown').length
      return {
        with: rows.filter((r) => r.inventory === 'with').length,
        known: rows.length - unknown,
        unknown,
      }
    }
    return { map, attacker: counts('attacker'), defender: counts('defender') }
  })
}
export const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
// Decimal metres can subtract to just over 5 on the inclusive boundary.
const near = (a: XY, b: XY) => distance(a, b) <= 5 + 1e-9
function densest(points: XY[]) {
  let best: XY | null = null,
    count = 0
  for (const p of points) {
    const n = points.reduce((total, q) => total + Number(near(p, q)), 0)
    if (n > count) {
      count = n
      best = p
    }
  }
  return best
}
export const gameKey = (r: Pick<Round, 'match' | 'session' | 'game'>) =>
  JSON.stringify([r.match, r.session ?? 1, r.game])
const start = (r: Round) => r.startedAt ?? Date.parse(r.date) / 1000
export function compareGames(a: Round, b: Round) {
  return start(a) - start(b) || gameKey(a).localeCompare(gameKey(b)) || a.number - b.number
}
function alias(index: number): string {
  const prefix = index < 26 ? '' : alias(Math.floor(index / 26) - 1)
  return prefix + String.fromCharCode(65 + (index % 26))
}

function gamesByDay(rounds: Round[]) {
  const days = new Map<string, Map<string, Round>>()
  for (const round of rounds) {
    if (!days.has(round.date)) days.set(round.date, new Map())
    days.get(round.date)!.set(gameKey(round), round)
  }
  return days
}

function knownOrder(date: string, games: Map<string, Round>) {
  if (date === 'Undated') return false
  if (games.size === 1) return true
  const starts = [...games.values()].map((r) => r.startedAt)
  return starts.every(Number.isFinite) && new Set(starts).size === games.size
}

function gameOrder(rounds: Round[], review: Review, { team, patch }: Filters) {
  const selected = gamesByDay(rounds)
  const times = new Set<number>()
  let ordered = true
  const sharedDates = new Set<string>()
  for (const [date, games] of selected) {
    if (!knownOrder(date, games)) ordered = false
    if (games.size > 1) sharedDates.add(date)
    for (const round of games.values()) {
      const time = start(round)
      if (!Number.isFinite(time) || times.has(time)) ordered = false
      times.add(time)
    }
  }

  // The loaded team day supplies stable labels only. It never changes the analysis sample.
  const labels = new Map<string, string>()
  if (sharedDates.size) {
    const days = gamesByDay(
      review.rounds.filter((r) => r.teamId === team && r.patch === patch && sharedDates.has(r.date)),
    )
    for (const [date, games] of days) {
      const known = knownOrder(date, games)
      const keys = known ? [...games.values()].sort(compareGames).map(gameKey) : [...games.keys()].sort()
      keys.forEach((key, i) => labels.set(key, known ? ' G' + (i + 1) : ' Game ' + alias(i)))
    }
  }
  return { labels, ordered }
}
function summarize(rows: Evidence[]): Group {
  const games = new Map<string, Match>()
  const s: Group = { total: 0, eligible: 0, qualified: 0, hits: 0, matches: [] }
  for (const { round: r, suffix, state, cast } of rows) {
    const key = gameKey(r)
    if (!games.has(key))
      games.set(key, {
        game: r.game,
        session: r.session,
        suffix,
        match: r.match,
        date: r.date,
        total: 0,
        eligible: 0,
        qualified: 0,
        hits: 0,
      })
    for (const t of [s, games.get(key)!]) {
      t.total++
      if (state !== 'Excluded') t.eligible++
      if (cast?.point) t.qualified++
      if (state === 'Inside area') t.hits++
    }
  }
  s.matches = [...games.values()]
  return s
}
export function analyze(review: Review, f: Filters): Summary {
  const all = pool(review, f)
  const rounds = all.filter((r) => r.map === f.map && r.side === f.side).sort(compareGames)
  const { labels, ordered } = gameOrder(rounds, review, f)
  const excluded: Record<string, number> = {}
  const rows: Evidence[] = rounds.map((round) => {
    const suffix = labels.get(gameKey(round)) ?? ''
    const reason =
      round.issue || (!f.agent ? 'Select an ability' : !round.agents.includes(f.agent) ? 'Agent absent' :
        !f.ability ? 'No recorded ability' : '')
    if (reason) {
      excluded[reason] = (excluded[reason] ?? 0) + 1
      return { round, suffix, reason, state: 'Excluded' }
    }
    const cast = round.casts.find((c) => c.agent === f.agent && c.ability === f.ability)
    if (!cast)
      return { round, suffix, state: 'No observed cast', reason: 'No matching event before freeze end' }
    if (!cast.point)
      return { round, suffix, state: 'Unreliable position', reason: 'No reliable spatial match', cast }
    return { round, suffix, state: 'Observed', reason: 'First qualifying cast', cast }
  })
  const last = rounds.length ? gameKey(rounds[rounds.length - 1]) : null
  const earlier = rows.flatMap((r) => (r.cast?.point && gameKey(r.round) !== last ? [r.cast.point] : []))
  const center = earlier.length && ordered ? (f.manual ?? densest(earlier)) : null
  const points: Point[] = []
  for (const e of rows) {
    const xy = e.cast?.point
    if (!xy) continue
    const inside = !!center && near(center, xy)
    if (center) {
      e.state = inside ? 'Inside area' : 'Elsewhere'
      e.reason = inside ? 'Within 5 m of centre' : 'Beyond 5 m from centre'
    }
    points.push({ round: e.round, suffix: e.suffix, second: e.cast!.second, xy, inside })
  }
  const group = (status: Inventory) => summarize(rows.filter((e) => e.round.inventory === status))
  const groups = { with: group('with'), without: group('without'), unknown: group('unknown') }
  const size = Math.min(groups.with.qualified, groups.without.qualified)
  const { matches, eligible, hits } = summarize(rows)
  const latest = matches.at(-1)
  const manual = !!(center && f.manual)
  // One game's share is meaningful only in a supported automatic comparison.
  if (center && !manual && latest?.qualified && size >= 10) {
    for (const g of [groups.with, groups.without]) {
      if (g.hits >= 10) g.dominant = g.matches.find((m) => m.hits > g.hits / 2)
    }
  }
  return {
    ordered,
    manual,
    heldOut:
      center && !manual && latest?.qualified ? { hits: latest.hits, qualified: latest.qualified } : null,
    center,
    groups,
    hits,
    eligible,
    excluded,
    matches,
    points,
    rows,
    maps: possession(all),
    label: !size || !center ? 'Insufficient coverage' : 'Area recurrence',
    warning: size > 0 && size < 10 ? 'Small sample' : '',
  }
}
