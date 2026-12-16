import { assess, splitGames } from './periods'
import { gameKey, type Evidence, type Summary } from './analyze'

export function contrast(summary: Summary): [Evidence, Evidence] | null {
  const { center, matches, rows } = summary
  if (!center || matches.length < 2) return null

  // analyze orders games chronologically, so keep the first game on a tie.
  const earlier = matches.slice(0, -1).reduce((best, game) => (game.hits > best.hits ? game : best))
  if (!earlier.hits) return null

  const earlierKey = gameKey(earlier)
  const latestKey = gameKey(matches[matches.length - 1])
  const inside = rows.find((e) => e.state === 'Inside area' && gameKey(e.round) === earlierKey)
  const outside = rows.find((e) => e.state === 'Elsewhere' && gameKey(e.round) === latestKey)
  return inside && outside ? [inside, outside] : null
}

export type Practice = {
  label: string
  prompt: string
  rows: [Evidence, Evidence]
}

// Match the closest cast times across periods, retaining chronological order on ties.
export function practice(s: Summary, periods = splitGames(s)): Practice | null {
  if (!periods?.range || assess(s, periods).level !== 'review') return null
  const { position } = periods.range
  const before = periods.earlier.rows.filter(
    (e) => e.state === (position === 'above' ? 'Elsewhere' : 'Inside area'),
  )
  const after = periods.latest.rows.filter(
    (e) => e.state === (position === 'below' ? 'Elsewhere' : 'Inside area'),
  )
  let pair: Practice['rows'] | null = null
  // Match the importer's microsecond precision so equal gaps stay tied after subtraction.
  const micros = (row: Evidence) => Math.round(row.cast!.second * 1_000_000)
  let best = Infinity
  for (const a of before) {
    for (const b of after) {
      const gap = Math.abs(micros(a) - micros(b))
      if (gap <= 2_000_000 && gap < best) {
        best = gap
        pair = [a, b]
      }
    }
  }
  if (!pair) return null
  const prompt =
    position === 'within'
      ? 'Compare the two repeats. Ask teammates to recall each call independently, then practise a shared description.'
      : 'Compare the inside and outside casts. Was the difference planned? Rehearse how the team communicated the change.'
  return { label: 'Practice pair', prompt, rows: pair }
}
