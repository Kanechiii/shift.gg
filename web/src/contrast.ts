import { assess, splitGames } from './periods'
import { gameKey, type Evidence, type Match, type Summary } from './analyze'

export function contrast(summary: Summary, periods = splitGames(summary)): [Evidence, Evidence] | null {
  const { center, matches, rows } = summary
  if (!center || matches.length < 2) return null

  // Match the direction of a supported rise. Otherwise keep the repeat/exception shortcut.
  const rise = periods?.range?.position === 'above' && assess(summary, periods).level === 'review'
  const count = (game: Match) => rise ? game.qualified - game.hits : game.hits
  // Chronological order breaks ties and keeps both round choices deterministic.
  const earlier = matches.slice(0, -1).reduce((best, game) => (count(game) > count(best) ? game : best))
  if (!count(earlier)) return null

  const earlierKey = gameKey(earlier)
  const latestKey = gameKey(matches[matches.length - 1])
  const before = rows.find((e) => e.state === (rise ? 'Elsewhere' : 'Inside area') && gameKey(e.round) === earlierKey)
  const after = rows.find((e) => e.state === (rise ? 'Inside area' : 'Elsewhere') && gameKey(e.round) === latestKey)
  return before && after ? [before, after] : null
}

export type Practice = {
  label: string
  prompt: string
  rows: [Evidence, Evidence]
}

function candidates(rows: Evidence[], inside: boolean) {
  return rows
    .filter((e) => e.state === (inside ? 'Inside area' : 'Elsewhere'))
    .map((row, order) => ({ row, order, micros: Math.round(row.cast!.second * 1_000_000) }))
    .sort((a, b) => a.micros - b.micros)
}

// Walk the sorted times without building all pairs. On equal gaps prefer the
// first earlier round, then the first latest round in chronological order.
function takeClosest(before: ReturnType<typeof candidates>, after: ReturnType<typeof candidates>): Practice['rows'] | null {
  let best = 2_000_000
  let left = -1
  let right = -1
  let i = 0
  let j = 0
  while (i < before.length && j < after.length) {
    const a = before[i]
    const b = after[j]
    const gap = Math.abs(a.micros - b.micros)
    const earlier =
      left < 0 || a.order < before[left].order || (a.order === before[left].order && b.order < after[right].order)
    if (gap < best || (gap === best && earlier)) {
      best = gap
      left = i
      right = j
    }
    if (a.micros <= b.micros) i++
    else j++
  }
  if (left < 0) return null
  return [before.splice(left, 1)[0].row, after.splice(right, 1)[0].row]
}

const prompts = {
  within: 'Compare the two repeats. Ask teammates to recall each call independently, then practise a shared description.',
  below: 'Compare the earlier inside cast with the latest outside cast. Was the change planned? Rehearse the team call.',
  above: 'Compare the earlier outside cast with the latest inside cast. What cue did the team use? Rehearse that call.',
}

export function rankedPractice(s: Summary, periods = splitGames(s), limit: 1 | 3 = 3): Practice[] {
  if (!periods?.range || assess(s, periods).level !== 'review') return []
  const { position } = periods.range
  const before = candidates(periods.earlier.rows, position !== 'above')
  const after = candidates(periods.latest.rows, position !== 'below')
  const plans: Practice[] = []
  while (plans.length < limit) {
    const rows = takeClosest(before, after)
    if (!rows) break
    plans.push({ label: 'Practice pair', prompt: prompts[position], rows })
  }
  return plans
}

export function practice(s: Summary, periods = splitGames(s)): Practice | null {
  return rankedPractice(s, periods, 1)[0] ?? null
}
