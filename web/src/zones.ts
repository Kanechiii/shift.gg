import type { XY } from './model'
import type { Point } from './analyze'
import { toScreen, type Outline } from './floor'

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

// The original floors are drawn once. Two maps reuse that drawing reflected.
export const floorTransform = (map: string) =>
  map === 'Basin' ? 'translate(100 0) scale(-1 1)' : map === 'Forge' ? 'translate(0 64) scale(1 -1)' : ''

// The full map and the small round preview share one frame, so a cast sits at the same place in both.
// Local frames are in screen axes and cover the whole outline when there is one.
export function mapFrame(points: Pick<Point, 'xy'>[], local: boolean, shape?: Outline | null): { mid: XY; width: number } {
  const all = local ? [...points.map((p) => toScreen(p.xy, true)), ...(shape?.steps ?? [])] : []
  if (!all.length) return { mid: [50, 32], width: 106 }
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of all) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const margin = shape ? 12 : 22
  return {
    mid: [(left + right) / 2, (top + bottom) / 2],
    width: Math.max(30, right - left + margin, (bottom - top + margin) / 0.62),
  }
}
