import { median } from './scouting'
import { distance, gameKey, type Summary } from './analyze'

export const periodLabels = { all: 'All games', earlier: 'Earlier games', latest: 'Latest game' }
export type Period = keyof typeof periodLabels
export const minGameCasts = 10

function positionOf(share: number, low: number, high: number): 'below' | 'above' | 'within' {
  // Use the same precision for the question, the sensitivity check and the printed range.
  return Math.round(share) < Math.round(low)
    ? 'below'
    : Math.round(share) > Math.round(high)
      ? 'above'
      : 'within'
}

// Partition once, after analyze has fixed the centre using earlier games.
export function splitGames(s: Summary) {
  const last = s.matches.at(-1)
  if (!s.center || !last?.qualified || s.matches.length < 2) return null
  const center = s.center
  const id = gameKey(last)
  function part(latest: boolean) {
    const rows = s.rows.filter((e) => (gameKey(e.round) === id) === latest)
    const points = s.points.filter((p) => (gameKey(p.round) === id) === latest)
    const matches = s.matches.filter((m) => (gameKey(m) === id) === latest)
    // Both periods have reliable points when an earlier centre and a qualified latest game exist.
    const times = points.map((p) => p.second)
    const middle = median(times)!
    const distances = points.map((p) => distance(p.xy, center))
    const hits = points.filter((p) => p.inside).length
    return {
      rows,
      points,
      matches,
      hits,
      rate: (100 * hits) / points.length,
      median: middle,
      timeSpread: times.length < 2 ? null : median(times.map((t) => Math.abs(t - middle))),
      distance: median(distances)!,
      eligible: rows.filter((e) => e.state !== 'Excluded').length,
    }
  }
  const earlier = part(false)
  const latest = part(true)
  const times = new Map<string, number[]>()
  for (const p of earlier.points) {
    const key = gameKey(p.round)
    if (!times.has(key)) times.set(key, [])
    times.get(key)!.push(p.second)
  }
  const medians = [...times.values()].map((values) => Number(median(values)!.toFixed(1)))
  // Pooled change weights each cast equally. The range gives each covered game one rate.
  const rates = earlier.matches.flatMap((m) => (m.qualified ? [(100 * m.hits) / m.qualified] : []))
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  const position = positionOf(latest.rate, low, high)
  return {
    earlier,
    latest,
    earlierTimes: medians.length < 2 ? null : { low: Math.min(...medians), high: Math.max(...medians) },
    range: rates.length < 2 ? null : { low, high, games: rates.length, position },
    change: latest.rate - earlier.rate,
    small: s.matches.some((game) => game.qualified < minGameCasts),
    gaps: s.rows.some((row) => row.state === 'Unreliable position'),
  }
}
export type Periods = NonNullable<ReturnType<typeof splitGames>>

export function distanceLabel({ earlier, latest }: Periods) {
  return `Earlier (placed area) ${earlier.distance.toFixed(1)} m · Latest ${latest.distance.toFixed(1)} m`
}

export function spreadLabel(value: number | null) {
  return value === null ? '—' : value.toFixed(1) + ' s'
}

export function rangeLabel(range: Periods['range']) {
  if (!range) return 'One covered game'
  const a = Math.round(range.low)
  const b = Math.round(range.high)
  return a === b ? a + '%' : a + '–' + b + '%'
}

export function changeLabel(change: number) {
  if (change === 0) return '0 pp'
  const magnitude = Math.abs(change)
  const amount = magnitude < 0.05 ? '<0.1' : +magnitude.toFixed(1)
  return (change < 0 ? '−' : '+') + amount + ' pp'
}

export function coverageWarning(periods: Periods | null) {
  if (periods?.small)
    return {
      level: 'thin',
      reason: `Small sample. At least one game has fewer than ${minGameCasts} reliable casts.`,
    } as const
  if (periods?.gaps)
    return {
      level: 'gaps',
      reason: 'Some recorded casts have no reliable origin. Review those gaps first.',
    } as const
  return null
}

type Assessment = {
  level: 'manual' | 'unavailable' | 'thin' | 'gaps' | 'sensitive' | 'review'
  reason: string
  check: { low: number; high: number; changes: boolean } | null
}

// This is a descriptive sensitivity check. The centre, earlier rates and denominator stay fixed.
export function assess(s: Summary, periods = splitGames(s)): Assessment {
  if (s.manual)
    return {
      level: 'manual',
      reason: 'Manual area · Exploratory. Restore the automatic area to compare games.',
      check: null,
    }
  if (!periods?.range) {
    const reason = !s.center
      ? 'Select games in a known order with reliable earlier origins.'
      : !s.heldOut
        ? 'The latest game has no reliable origins.'
        : 'The range needs at least two earlier games with reliable origins.'
    return { level: 'unavailable', reason, check: null }
  }
  const { range, latest } = periods
  const n = latest.points.length
  const rates = [Math.max(0, latest.hits - 1), Math.min(n, latest.hits + 1)].map((h) =>
    Math.round((100 * h) / n),
  )
  const changes = rates.some((rate) => positionOf(rate, range.low, range.high) !== range.position)
  const check = { low: rates[0], high: rates[1], changes }
  const warning = coverageWarning(periods)
  if (warning) return { ...warning, check }
  if (changes)
    return {
      level: 'sensitive',
      reason: 'Moving one cast across the boundary could change how the latest game compares.',
      check,
    }
  return {
    level: 'review',
    reason: 'Moving one cast across the boundary in the latest game leaves the range comparison unchanged.',
    check,
  }
}
