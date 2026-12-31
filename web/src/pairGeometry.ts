import type { XY } from './model'

// Inputs are screen coordinates in metres. Keep a common crop for both snapshots,
// centring the pair until it no longer fits, then follow the selected origin.
export function pairFrame(frame: { mid: XY; width: number }, points: [XY, XY], zoom: number, anchor: 0 | 1) {
  const width = frame.width / zoom
  const height = width * 0.62
  const [a, b] = points
  const together = Math.abs(a[0] - b[0]) <= width * 0.89 && Math.abs(a[1] - b[1]) <= height - width * 0.11
  const start = (axis: 0 | 1, size: number) => {
    const aim = together ? (a[axis] + b[axis]) / 2 : points[anchor][axis]
    const full = frame.width * (axis === 0 ? 1 : 0.62)
    const edge = frame.mid[axis] - full / 2
    return Math.max(edge, Math.min(edge + full - size, aim - size / 2))
  }
  const x = start(0, width)
  const y = start(1, height)
  return {
    box: [x, y, width, height],
    visible: points.map(([px, py]) => px >= x && px <= x + width && py >= y && py <= y + height),
  }
}
