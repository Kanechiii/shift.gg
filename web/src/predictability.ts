import { gameKey, type Evidence, type Summary } from './analyze'
import type { Periods } from './periods'

function sample(rows: Evidence[]) {
  const repeats = rows.filter(e => e.state === 'Inside area')
  const exceptions = rows.filter(e => e.state === 'Elsewhere')
  return { rows, repeats, exceptions, located: repeats.length + exceptions.length }
}

// Keep the earlier centre and original classifications throughout. Omitting
// a game checks the weight of its observations, without refitting the circle.
export function predictability(s: Summary, periods: Periods | null) {
  if (s.manual || !s.heldOut || !periods) return null
  const byGame = new Map<string, Evidence[]>()
  for (const row of s.rows) {
    const key = gameKey(row.round)
    if (!byGame.has(key)) byGame.set(key, [])
    byGame.get(key)!.push(row)
  }
  const games = s.matches.map(match => ({ match, ...sample(byGame.get(gameKey(match))!) }))
  const earlier = sample(periods.earlier.rows)
  const latest = games.at(-1)!
  const covered = games.slice(0, -1).filter(g => g.located)
  const majority = covered.filter(g => g.repeats.length > g.exceptions.length).length
  const dominance = covered.length > 1
    ? covered.find(g => g.repeats.length * 2 > earlier.repeats.length) ?? null : null
  // Compare exact ratios. A tie after one omission also changes the comparison.
  const direction = (hits: number, n: number) => Math.sign(hits * latest.located - latest.repeats.length * n)
  const baseline = direction(earlier.repeats.length, earlier.located)
  const omitted = covered.length < 2 ? [] : covered.map(g => {
    const hits = earlier.repeats.length - g.repeats.length
    const n = earlier.located - g.located
    return { rate: 100 * hits / n, changes: direction(hits, n) !== baseline }
  })
  const rates = omitted.map(g => g.rate)
  const omission = omitted.length ? {
    low: Math.min(...rates), high: Math.max(...rates), changes: omitted.some(g => g.changes),
  } : null
  return { earlier, latest, games, covered: covered.length, majority, dominance, omission }
}
