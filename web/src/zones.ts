import type { XY } from './model'
import type { Point } from './analyze'

// The painted sites and the hit test share geometry in the unreflected floor plan.
export const sites = [
  [13, 16, 18, 14, 'Site A'],
  [41, 30, 15, 12, 'Site B'],
  [65, 15, 18, 14, 'Site C'],
] as const

export function callout(map: string, [x, y]: XY) {
  if (map === 'Basin') x = 100 - x
  else if (map === 'Forge') y = 64 - y
  else if (map !== 'Meridian') return
  const site = sites.find(([left, top, width, height]) =>
    x >= left && x <= left + width && y >= top && y <= top + height)
  if (site) return site[4]
  if (x < 37) return 'West'
  if (x > 65) return 'East'
  if (y < 18) return 'Bridge'
  if (y >= 47) return 'Spawn'
  return 'Mid'
}

export function zoneCounts(map: string, points: Point[]) {
  const totals = new Map<string, number>()
  for (const { xy } of points) {
    const label = callout(map, xy)
    if (label) totals.set(label, 1 + (totals.get(label) ?? 0))
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
