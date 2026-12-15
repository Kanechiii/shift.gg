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
