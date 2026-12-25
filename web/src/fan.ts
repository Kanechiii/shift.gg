import type { XY } from './model'

// Spread numbered markers so none covers another. The first marker at a spot keeps its place and
// the others step outward on a fixed spiral, so the same casts always give the same picture.
export function fanOut(points: XY[], gap: number): XY[] {
  const placed: XY[] = []
  for (const [x, y] of points) {
    let spot: XY = [x, y]
    for (let step = 0; placed.some((p) => Math.hypot(p[0] - spot[0], p[1] - spot[1]) < gap); step++) {
      const turn = step * 2.4
      const reach = gap * (0.3 + step * 0.055)
      spot = [x + Math.cos(turn) * reach, y + Math.sin(turn) * reach]
    }
    placed.push(spot)
  }
  return placed
}
