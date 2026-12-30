import type { XY } from './model'

// Recorded positions on one map, reduced to the metre squares where any player stood.
// The squares list x and y in turn.
export type Footprint = { map: string; games: number; positions: number; cells: number[] }
export type Outline = { path: string; area: number; steps: XY[] }

// The game measures X forwards and Y to the right, seen from above. Drawing X up and Y to the
// right keeps the map from appearing mirrored. The fictional diagrams already use screen axes.
export const toScreen = ([x, y]: XY, local: boolean): XY => (local ? [y, 0 - x] : [x, y])

const step = 0.5
const pad = 8
// Less ground than this is a few footprints, not a map.
export const minimumArea = 600

// Distance to the third nearest square. Busy ground needs small discs, so walls stay open.
// A square with nothing around it is a stray reading and gets no disc.
function reaches(cells: XY[]) {
  const buckets = new Map<string, XY[]>()
  const key = (x: number, y: number) => Math.floor(x / 6) + ',' + Math.floor(y / 6)
  for (const cell of cells) {
    const k = key(...cell)
    const list = buckets.get(k)
    if (list) list.push(cell)
    else buckets.set(k, [cell])
  }
  return cells.map(([x, y]) => {
    const near: number[] = []
    for (const dx of [-6, 0, 6]) for (const dy of [-6, 0, 6])
      for (const [a, b] of buckets.get(key(x + dx, y + dy)) ?? []) near.push(Math.hypot(a - x, b - y))
    const third = near.sort((a, b) => a - b)[3]
    return third === undefined || third > 6 ? 0 : Math.min(3, Math.max(1.3, third * 0.75))
  })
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
      const inside = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)].map((v) => v >= 0.5)
      if (inside.every((v) => v === inside[0])) continue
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
  const cells: XY[] = []
  for (let i = 0; i + 1 < footprint.cells.length; i += 2)
    cells.push(toScreen([footprint.cells[i] + 0.5, footprint.cells[i + 1] + 0.5], true))
  const reach = reaches(cells)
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
  return { path, area, steps }
}
