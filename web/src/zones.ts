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

// The original floors are drawn once. Two maps reuse that drawing reflected.
export const floorTransform = (map: string) =>
  map === 'Basin' ? 'translate(100 0) scale(-1 1)' : map === 'Forge' ? 'translate(0 64) scale(1 -1)' : ''

// The full map and the small round preview share one frame, so a cast sits at the same place in both.
export function mapFrame(points: Pick<Point, 'xy'>[], local: boolean): { mid: XY; width: number } {
  if (!local || !points.length) return { mid: [50, 32], width: 106 }
  const xs = points.map((p) => p.xy[0])
  const ys = points.map((p) => p.xy[1])
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return {
    mid: [(left + right) / 2, (top + bottom) / 2],
    width: Math.max(30, right - left + 22, (bottom - top + 22) / 0.62),
  }
}
