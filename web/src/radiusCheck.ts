import { distance, type Point, type Summary } from './analyze'
import type { Periods } from './periods'

const radii = [3, 4, 5, 6]

// Only the radius varies. The earlier 5 m centre and located casts stay fixed.
export function radiusCheck(s: Summary, periods: Periods | null) {
  const center = s.center
  if (s.manual || !center || !periods?.earlier.points.length || !periods.latest.points.length) return null

  const distances = new Map<string, number>()
  // Match near() and the fictional Review Lab at inclusive decimal boundaries.
  const inside = (metres: number, radius: number) => metres <= radius + 1e-9
  const count = (points: Point[]) => {
    const counts = radii.map(() => ({ hits: 0, total: points.length }))
    for (const point of points) {
      const metres = distance(point.xy, center)
      distances.set(point.round.key, metres)
      for (const [i, radius] of radii.entries()) {
        if (inside(metres, radius)) counts[i].hits++
      }
    }
    return counts
  }

  const before = count(periods.earlier.points)
  const after = count(periods.latest.points)
  const rows = radii.map((radius, i) => {
    const earlier = before[i]
    const latest = after[i]
    // Compare integer products before converting to percentage points, including exact ties.
    const difference = latest.hits * earlier.total - earlier.hits * latest.total
    const change = 100 * difference / (earlier.total * latest.total)
    const changed = s.rows.filter(e => {
      if (!e.cast?.point || (e.state !== 'Inside area' && e.state !== 'Elsewhere')) return false
      const metres = distances.get(e.round.key)
      return metres !== undefined && inside(metres, radius) !== (e.state === 'Inside area')
    })
    return { radius, earlier, latest, change, changed }
  })
  const direction = Math.sign(rows[radii.indexOf(5)].change)
  return { rows, stable: rows.every(row => Math.sign(row.change) === direction) }
}
