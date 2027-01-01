import type { Evidence, Summary } from './analyze'
import type { Inventory } from './model'
import type { Periods } from './periods'
import { placeName } from './places'

export type Split = { located: Evidence[]; hits: Evidence[]; misses: Evidence[] }
export type Coverage = { unobserved: Evidence[]; unlocated: Evidence[]; unknownInventory: Evidence[]; excluded: Evidence[] }
export type Slice = Coverage & Record<Inventory, Split>
type Area = { label: string; latest: Slice; earlier: Slice | null; all: Slice }

// Every area uses the same two denominators. Compare their numerators over the
// common product to preserve exact ties. With one group absent, rank by frequency.
function difference({ latest }: Area) {
  const a = latest.with
  const b = latest.without
  if (!a.located.length || !b.located.length) return 0
  return Math.abs(a.hits.length * b.located.length - b.hits.length * a.located.length)
}

const frequency = ({ latest }: Area) =>
  latest.with.hits.length + latest.without.hits.length + latest.unknown.hits.length

export function connections(s: Summary, map: string, local: boolean, periods: Periods | null) {
  // Use only the first selected cast already resolved by analyze. A later cast
  // cannot fill a gap. Reuse the same area assignments across both periods.
  const origins = new Map<string, string>()
  function sample(rows: Evidence[]) {
    const located: Record<Inventory, Evidence[]> = { with: [], without: [], unknown: [] }
    const coverage: Coverage = { unobserved: [], unlocated: [], unknownInventory: located.unknown, excluded: [] }
    const seen = new Set<string>()
    for (const row of rows) {
      const { key, inventory, issue } = row.round
      if (seen.has(key)) continue
      seen.add(key)
      const point = row.cast?.point
      if (issue || row.state === 'Excluded') {
        coverage.excluded.push(row)
      } else if (!row.cast || row.state === 'No observed cast') {
        coverage.unobserved.push(row)
      } else if (!point || !point.every(Number.isFinite) || row.state === 'Unreliable position') {
        coverage.unlocated.push(row)
      } else {
        located[inventory].push(row)
        if (origins.has(key)) continue
        const name = placeName(map, point, local)
        const label = name ? (local ? 'Near ' + name : name) : !s.center ? 'Other origins'
          : row.state === 'Inside area' ? 'Unnamed inside circle' : 'Unnamed outside circle'
        origins.set(key, label)
      }
    }
    function forArea(label: string): Slice {
      function split(rows: Evidence[]): Split {
        const hits: Evidence[] = []
        const misses: Evidence[] = []
        for (const row of rows) (origins.get(row.round.key) === label ? hits : misses).push(row)
        return { located: rows, hits, misses }
      }
      return { with: split(located.with), without: split(located.without), unknown: split(located.unknown), ...coverage }
    }
    return { forArea, coverage }
  }
  const pooled = sample(s.rows)
  const earlier = periods && sample(periods.earlier.rows)
  const latest = periods && sample(periods.latest.rows)
  const areas: Area[] = [...new Set(origins.values())].map((label) => {
    const all = pooled.forArea(label)
    return { label, all, earlier: earlier && earlier.forArea(label), latest: latest ? latest.forArea(label) : all }
  })
  areas.sort((a, b) => difference(b) - difference(a) || frequency(b) - frequency(a) || a.label.localeCompare(b.label))
  // One unnamed catch-all is the entire sample, never a meaningful location.
  const needsArea = local && areas.length === 1 && areas[0].label === 'Other origins'
  return { areas: needsArea ? [] : areas, needsArea, hasPeriods: !!periods, coverage: pooled.coverage }
}
