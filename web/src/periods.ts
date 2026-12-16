import { gameKey, type Summary } from './analyze'

export const periodLabels = { all: 'All games', earlier: 'Earlier games', latest: 'Latest game' }
export type Period = keyof typeof periodLabels

// Partition once, after analyze has fixed the centre using earlier games.
export function splitGames(s: Summary) {
  const last = s.matches.at(-1)
  if (!s.center || !last?.qualified || s.matches.length < 2) return null
  const id = gameKey(last)
  function part(latest: boolean) {
    const rows = s.rows.filter((e) => (gameKey(e.round) === id) === latest)
    const points = s.points.filter((p) => (gameKey(p.round) === id) === latest)
    const matches = s.matches.filter((m) => (gameKey(m) === id) === latest)
    const times = rows.flatMap((r) => (r.cast?.point ? [r.cast.second] : [])).sort((a, b) => a - b)
    const middle = Math.floor(times.length / 2)
    const hits = points.filter((p) => p.inside).length
    return {
      rows,
      points,
      matches,
      hits,
      rate: (100 * hits) / points.length,
      median: times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2,
      eligible: rows.filter((e) => e.state !== 'Excluded').length,
    }
  }
  const earlier = part(false)
  const latest = part(true)
  // Pooled change weights each cast equally. The range gives each covered game one rate.
  const rates = earlier.matches.flatMap((m) => (m.qualified ? [(100 * m.hits) / m.qualified] : []))
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  // Classify the same whole percentages that the question displays.
  const share = Math.round(latest.rate)
  const position = share < Math.round(low) ? 'below' : share > Math.round(high) ? 'above' : 'within'
  return {
    earlier,
    latest,
    range: rates.length < 2 ? null : { low, high, games: rates.length, position },
    change: latest.rate - earlier.rate,
    small: Math.min(earlier.points.length, latest.points.length) < 10,
  }
}
export type Periods = NonNullable<ReturnType<typeof splitGames>>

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
