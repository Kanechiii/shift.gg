import type { Footprint } from './floor'

// Made-up rooms and lanes, in metres. No position here comes from a match.
export const rooms = [
  [0, 40, 18, 60], [18, 46, 30, 52], [30, 38, 52, 58], [36, 58, 42, 74], [26, 74, 52, 90], [52, 46, 64, 52],
  [64, 40, 84, 62], [70, 62, 76, 80], [52, 80, 70, 86], [70, 78, 90, 92], [6, 60, 12, 80], [0, 78, 26, 86],
  [38, 18, 46, 38], [28, 4, 56, 18], [4, 14, 28, 20], [4, 20, 10, 40], [56, 10, 78, 16], [72, 16, 78, 40],
]
export const walkable = (x: number, y: number) =>
  rooms.some(([left, low, right, high]) => x >= left && x < right && y >= low && y < high)

// Repeatable sampling. Six positions in ten gather around a few busy spots, as they do in a match.
export function wander(map: string, positions: number, games = 1): Footprint {
  let state = 7
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647
  const somewhere = () => {
    for (;;) {
      const [x, y] = [next() * 95, next() * 95]
      if (walkable(x, y)) return [x, y]
    }
  }
  const busy = Array.from({ length: 40 }, somewhere)
  const seen = new Map<string, number[]>()
  for (let n = 0; n < positions;) {
    const near = busy[Math.floor(next() * 40)]
    const [x, y] = next() < 0.6 ? near.map((v) => v + (next() + next() + next() - 1.5) * 7) : somewhere()
    if (!walkable(x, y)) continue
    n++
    seen.set(Math.floor(x) + ',' + Math.floor(y), [Math.floor(x), Math.floor(y)])
  }
  return { map, games, positions, cells: [...seen.values()].flat() }
}

// Artificial five-metre grid for checking both axis directions in map previews.
export const testGrid = (column: number, row: number): [number, number] => [5 * column, 5 * row]
