import type { XY } from './model'

// Recorded positions on one map, reduced to the metre squares where any player stood.
// The squares list x and y in turn.
export type Footprint = { map: string; games: number; positions: number; cells: number[] }
export type Outline = { path: string; area: number; steps: XY[] }

// All local layers share this convention. Its alignment with game maps remains unverified.
export const toScreen = ([x, y]: XY, local: boolean): XY => (local ? [y, 0 - x] : [x, y])

// scout/floor.py floors positions strictly between -500 m and +500 m.
const limit = 500
export const isCellAxis = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= -limit && v < limit

const step = 0.5
const pad = 8
// Keep work on the UI thread bounded. Each raster buffer uses at most 4 MiB.
const maxCells = 32_768
const maxSamples = 1_048_576
// Less ground than this is a few footprints, not a map.
export const minimumArea = 600

// Whole-metre squares share one ordered neighbourhood. Pad each column so a lookup
// beyond one edge cannot wrap to the other. Stop searching at the third distinct hit.
const radius = 6
const cellId = (x: number, y: number) => x * (2 * limit + 2 * radius) + y
const neighbours: { offset: number; distance: number }[] = []
for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) {
  const distance = Math.hypot(x, y)
  if (distance > 0 && distance <= radius) neighbours.push({ offset: cellId(x, y), distance })
}
neighbours.sort((a, b) => a.distance - b.distance)
function reachAt(id: number, cells: Map<number, XY>) {
  let hits = 0
  for (const { offset, distance } of neighbours) {
    if (cells.has(id + offset) && ++hits === 3) return Math.min(3, Math.max(1.3, distance * 0.75))
  }
  return 0
}

function blur(field: Float32Array, columns: number, rows: number) {
  for (const stride of [1, columns]) {
    const from = field.slice()
    for (let i = 2 * stride; i < columns * rows - 2 * stride; i++)
      field[i] = (from[i - 2 * stride] + from[i + 2 * stride] + 4 * (from[i - stride] + from[i + stride]) + 6 * from[i]) / 16
  }
}

// Walk each edge of the covered ground once, keeping it on the same hand, so holes subtract.
function rings(field: Float32Array, columns: number, rows: number) {
  const next = new Map<number, [number, XY][]>()
  const at = (c: number, r: number) => field[r * columns + c]
  // Every crossing sits on one grid edge. Two ids per node name the edge to its right and below.
  const across = (c: number, r: number): [number, XY] => {
    const [a, b] = [at(c, r), at(c + 1, r)]
    return [2 * (r * columns + c), [c + (0.5 - a) / (b - a), r]]
  }
  const down = (c: number, r: number): [number, XY] => {
    const [a, b] = [at(c, r), at(c, r + 1)]
    return [2 * (r * columns + c) + 1, [c, r + (0.5 - a) / (b - a)]]
  }
  const link = (a: [number, XY], b: [number, XY]) => {
    next.set(a[0], [...(next.get(a[0]) ?? []), b])
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = at(c, r) >= 0.5, b = at(c + 1, r) >= 0.5
      const d = at(c, r + 1) >= 0.5, e = at(c + 1, r + 1) >= 0.5
      if (a === b && a === d && a === e) continue
      const inside = [a, b, e, d]
      const edges = [() => across(c, r), () => down(c + 1, r), () => across(c, r + 1), () => down(c, r)]
      // Leaving covered ground on one side always pairs with entering it on the next crossing.
      for (let i = 0; i < 4; i++) {
        if (!inside[i] || inside[(i + 1) % 4]) continue
        let j = (i + 3) % 4
        while (inside[j]) j = (j + 3) % 4
        link(edges[i](), edges[j]())
      }
    }
  }
  const loops: XY[][] = []
  for (const start of next.keys()) {
    const loop: XY[] = []
    let id = start
    for (;;) {
      const step = next.get(id)?.pop()
      if (!step) break
      loop.push(step[1])
      id = step[0]
    }
    if (loop.length > 2) loops.push(loop)
  }
  return loops
}

const signedArea = (loop: XY[]) =>
  loop.reduce((sum, [x, y], i) => {
    const [a, b] = loop[(i + 1) % loop.length]
    return sum + x * b - a * y
  }, 0) / 2

// Original drawing from recorded movement only. No game artwork or map file is read.
const drawn = new WeakMap<Footprint, Outline | null>()
export function outline(footprint: Footprint | undefined): Outline | null {
  if (!footprint) return null
  let shape = drawn.get(footprint)
  if (shape === undefined) {
    shape = draw(footprint)
    drawn.set(footprint, shape)
  }
  return shape
}

function draw(footprint: Footprint): Outline | null {
  if (footprint.cells.length > 2 * maxCells || footprint.cells.length % 2) return null
  const squares = new Map<number, XY>()
  for (let i = 0; i < footprint.cells.length; i += 2) {
    const x = footprint.cells[i], y = footprint.cells[i + 1]
    if (!isCellAxis(x) || !isCellAxis(y)) return null
    squares.set(cellId(x, y), toScreen([x + 0.5, y + 0.5], true))
  }
  const cells = [...squares.values()]
  const reach = Array.from(squares.keys(), (id) => reachAt(id, squares))
  const steps = cells.filter((_, i) => reach[i])
  if (!steps.length) return null
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of steps) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  left -= pad
  top -= pad
  const columns = Math.ceil((right + pad - left) / step) + 1
  const rows = Math.ceil((bottom + pad - top) / step) + 1
  if (columns * rows > maxSamples) return null
  const field = new Float32Array(columns * rows)
  cells.forEach(([x, y], i) => {
    const r = reach[i]
    if (!r) return
    for (let row = Math.ceil((y - r - top) / step); row <= (y + r - top) / step; row++)
      for (let column = Math.ceil((x - r - left) / step); column <= (x + r - left) / step; column++)
        if (Math.hypot(column * step + left - x, row * step + top - y) <= r) field[row * columns + column] = 1
  })
  blur(field, columns, rows)
  const loops = rings(field, columns, rows)
    .map((loop) => loop.map(([x, y]): XY => [x * step + left, y * step + top]))
    .map((loop) => ({ loop, area: signedArea(loop) }))
  if (!loops.length) return null
  // The largest ring is always an outer edge. Rings turning the other way are holes.
  const largest = loops.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a))
  const turn = Math.sign(largest.area)
  const kept = loops.filter(({ area }) => area * turn > 25 || area * turn < -12)
  const area = kept.reduce((sum, ring) => sum + ring.area * turn, 0)
  if (area < minimumArea) return null
  const path = kept
    .map(({ loop }) => 'M' + loop.filter((_, i) => i % 2 === 0).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z')
    .join('')
  // Frame only retained edges. Cache two corners so pointer moves never rescan the paths.
  const low: XY = [Infinity, Infinity], high: XY = [-Infinity, -Infinity]
  for (const { loop } of kept) for (const [x, y] of loop) {
    low[0] = Math.min(low[0], x)
    low[1] = Math.min(low[1], y)
    high[0] = Math.max(high[0], x)
    high[1] = Math.max(high[1], y)
  }
  return { path, area, steps: [low, high] }
}
