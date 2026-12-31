import type { Evidence } from './analyze'

export type DensityCell = {
  x: number
  y: number
  rows: Evidence[]
  earlier: Evidence[]
  delta: number | null
}

// Allocate only occupied 10 m squares. Widely separated casts never allocate an empty grid.
export function density(rows: Evidence[], earlier: Evidence[] = []) {
  const occupied = new Map<string, DensityCell>()
  function collect(sample: Evidence[], period: 'rows' | 'earlier') {
    const seen = new Set<string>()
    let count = 0
    for (const row of sample) {
      // analyze already selected the first matching cast. Never fill a missing origin from a later cast.
      if (seen.has(row.round.key)) continue
      seen.add(row.round.key)
      const point = row.cast?.point
      if (!point || row.round.issue || row.state === 'Excluded' || row.state === 'Unreliable position' ||
          row.state === 'No observed cast') continue
      const x = Math.floor(point[0] / 10) * 10
      const y = Math.floor(point[1] / 10) * 10
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) continue
      const key = x + ',' + y
      let cell = occupied.get(key)
      if (!cell) {
        cell = { x, y, rows: [], earlier: [], delta: null }
        occupied.set(key, cell)
      }
      cell[period].push(row)
      count++
    }
    return count
  }
  const total = collect(rows, 'rows')
  const base = collect(earlier, 'earlier')
  const cells = [...occupied.values()]
  if (total && base) {
    for (const cell of cells) {
      // Subtract over a common denominator so equal changes have exactly equal magnitudes.
      cell.delta = 100 * (cell.rows.length * base - cell.earlier.length * total) / (total * base)
    }
  }
  const rank = (cell: DensityCell) => cell.delta === null
    ? cell.rows.length + cell.earlier.length : Math.abs(cell.delta)
  cells.sort((a, b) => rank(b) - rank(a) || a.x - b.x || a.y - b.y)
  return { total, base, cells }
}
