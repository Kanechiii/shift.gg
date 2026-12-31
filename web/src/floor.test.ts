import { afterEach, expect, test } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Footprints, GroundNote } from './Ground'
import { outline, toScreen } from './floor'
import { rooms, walkable, wander } from './floor.fixture'
import { advice, findHabits } from './patterns'
import { defaults } from './analyze'
import { matchReview } from './fictional'
import { isLocalReview } from './local'
import { isPlaces, nameProblem, namedHere, placeName, renamed, setPlaces, spotsOn, zoneCounts } from './places'
import { mapFrame } from './zones'
import type { Review, XY } from './model'

afterEach(() => setPlaces({}))

// Even-odd test against the drawn path, the same rule the browser fills with.
function drawn(path: string) {
  const loops = path.split('Z').filter(Boolean).map((l) => l.slice(1).split('L').map((p) => p.split(' ').map(Number)))
  // All 106 probes on the same scanline cross the same edges. Reuse the
  // intersections, keeping the strict even-odd test at every sample point.
  const lines = new Map<number, number[]>()
  return ([x, y]: XY) => {
    let crossings = lines.get(y)
    if (!crossings) {
      crossings = []
      for (const loop of loops) for (let i = 0; i < loop.length; i++) {
        const [a, b] = loop[i]
        const [c, d] = loop[(i + 1) % loop.length]
        if ((b > y) !== (d > y)) crossings.push(((c - a) * (y - b)) / (d - b) + a)
      }
      lines.set(y, crossings)
    }
    return crossings.reduce((inside, hit) => x < hit ? !inside : inside, false)
  }
}
test('scanlines retain holes, strict boundaries and diagonal edges across repeated rows', () => {
  const contains = drawn('M0 0L8 0L8 8L0 8ZM2 2L6 2L4 6Z')
  expect([0, 1, 3, 4, 5, 7, 8].map(x => contains([x, 4]))).toEqual([true, true, false, false, true, true, false])
  expect(contains([4, 6])).toBe(true)
  expect(contains([4, 8])).toBe(false)
  expect(contains([4, 4])).toBe(false)
})

function agreement(positions: number) {
  const shape = outline(wander('north', positions))!
  const inside = drawn(shape.path)
  let [both, either] = [0, 0]
  for (let x = -6; x < 100; x++) for (let y = -6; y < 100; y++) {
    const [real, shown] = [walkable(x + 0.5, y + 0.5), inside(toScreen([x + 0.5, y + 0.5], true))]
    both += Number(real && shown)
    either += Number(real || shown)
  }
  return both / either
}

test('the outline follows made-up rooms and improves with more games', () => {
  const [one, two, eight] = [880, 1760, 7040].map(agreement)
  expect(one).toBeGreaterThan(0.65)
  expect(two).toBeGreaterThan(one)
  // The line sits about a metre outside the last footprint, so it never matches exactly.
  expect(eight).toBeGreaterThan(0.8)
  // Walls between rooms stay open instead of filling in.
  const inside = drawn(outline(wander('north', 7040))!.path)
  for (const gap of [[24, 65], [60, 70], [20, 30], [60, 28]] as XY[]) {
    expect(walkable(...gap)).toBe(false)
    expect(inside(toScreen(gap, true))).toBe(false)
  }
  for (const [left, low, right, high] of rooms)
    expect(inside(toScreen([(left + right) / 2, (low + high) / 2], true))).toBe(true)
})

test('a few positions never pass for a map and stray readings do not stretch it', () => {
  expect(outline(undefined)).toBeNull()
  expect(outline({ map: 'north', games: 1, positions: 1, cells: [4, 5] })).toBeNull()
  expect(outline(wander('north', 40))).toBeNull()
  const clean = wander('north', 1760)
  const stray = { ...clean, cells: [...clean.cells, 400, 400] }
  expect(mapFrame([], true, outline(stray))).toEqual(mapFrame([], true, outline(clean)))
})

test('local metre squares respect the importer bounds including negative rounding', () => {
  const row = matchReview.rounds[0]
  const accepts = (cells: number[]) => isLocalReview({
    source: 'local', warnings: [], rounds: [row], floors: [{ map: row.map, games: 1, positions: 1, cells }],
  })
  expect(accepts([-500, 499])).toBe(true)
  for (const cells of [[-501, 0], [0, 500], [0, 1.5], [0], [0, Number.MAX_SAFE_INTEGER]]) {
    expect(accepts(cells)).toBe(false)
  }
})

test('distant clusters and oversized cell lists fall back to the grid without dropping events', () => {
  const sample = wander('north', 880)
  const distant = { ...sample, cells: [
    ...sample.cells.map((v) => v - 450), ...sample.cells.map((v) => v + 400),
  ] }
  const dense = { ...sample, cells: Array.from({ length: 200 * 200 }, (_, i) => [i % 200, Math.floor(i / 200)]).flat() }
  for (const footprint of [distant, dense]) {
    const shape = outline(footprint)
    expect(shape === null).toBe(true)
    expect(mapFrame([{ xy: [3, 8] }], true, shape).mid).toEqual([8, -3])
  }
})

test('duplicate squares cannot inflate coverage or change which neighbours contribute', () => {
  const clean = wander('north', 880)
  const repeated = { ...clean, cells: [...clean.cells, ...clean.cells] }
  expect(outline(repeated)?.area).toEqual(outline(clean)?.area)
})

test('a discarded island cannot shrink the useful ground in the viewport', () => {
  const clean = wander('north', 880)
  const island = { ...clean, cells: [...clean.cells, 400, 400, 400, 401, 401, 400, 401, 401] }
  const expected = mapFrame([], true, outline(clean))
  const actual = mapFrame([], true, outline(island))
  expect(actual.width).toBeCloseTo(expected.width)
  expect(actual.mid[0]).toBeCloseTo(expected.mid[0])
  expect(actual.mid[1]).toBeCloseTo(expected.mid[1])
})

test('local axes draw +X up and +Y right while fictional maps keep their screen coordinates', () => {
  expect(toScreen([10, 0], true)).toEqual([0, -10])
  expect(toScreen([0, 10], true)).toEqual([10, 0])
  expect(toScreen([10, 4], false)).toEqual([10, 4])
})

test('the map discloses exploratory coverage and unverified axes even for several games', () => {
  const note = (positions: number, games: number) => renderToStaticMarkup(
    createElement(Footprints.Provider, { value: [wander('north', positions, games)] },
      createElement(GroundNote, { map: 'north' })),
  )
  const coverage = note(3520, 4)
  expect(coverage).toContain('Exploratory outline')
  expect(coverage).toContain('4 games')
  expect(coverage).toContain('3,520 positions')
  expect(coverage).toContain('Orientation unverified')
  const grid = note(40, 1)
  expect(grid).toContain('Grid only')
  expect(grid).toContain('Orientation unverified')
  expect(grid).not.toContain('Exploratory outline')
})

const local: Review = { ...matchReview, source: 'local' }
const base = defaults(matchReview)

test('a typed name reaches habits and their advice, and only near the spot', () => {
  const before = findHabits(local, base, 'defender')[0]
  expect(before.place).toBeUndefined()
  expect(advice(before).facing).toContain('the usual spot')
  const [x, y] = before.s.center!
  setPlaces({ [before.f.map]: renamed(before.f.map, before.s.center!, 'A main') })
  expect(spotsOn(before.f.map)).toEqual([{ name: 'A main', x: Math.round(x), y: Math.round(y) }])
  const after = findHabits(local, base, 'defender')[0]
  expect(after).toMatchObject({ place: 'A main', key: before.key })
  expect(advice(after).facing).toContain('A main')
  expect(zoneCounts(before.f.map, after.s.points, true)[0][1]).toBeGreaterThanOrEqual(after.s.hits)
  expect(placeName(before.f.map, [x + 30, y], true)).toBeUndefined()
  expect(placeName('Elsewhere', [x, y], true)).toBeUndefined()
  // The example never borrows a coach's name.
  expect(findHabits(matchReview, base, 'defender')[0].place).toBe('Site A')
})

test('names can be corrected or removed, and duplicates are refused', () => {
  setPlaces({ north: renamed('north', [10.4, -3.6], 'Garage') })
  const spot = namedHere('north', [12, -4])!
  expect(spot).toEqual({ name: 'Garage', x: 10, y: -4 })
  expect(namedHere('north', [17, -4])).toBeUndefined()
  expect(placeName('north', [17, -4], true)).toBe('Garage')
  expect(nameProblem('north', '')).toBe('Type a name first.')
  expect(nameProblem('north', 'garage')).toContain('already')
  expect(nameProblem('north', 'garage', spot)).toBeUndefined()
  expect(renamed('north', [12, -4], 'Back garage', spot)).toEqual([{ ...spot, name: 'Back garage' }])
  expect(renamed('north', [12, -4], '', spot)).toEqual([])
  expect(isPlaces({ north: [spot] })).toBe(true)
  for (const wrong of [null, [], { north: {} }, { north: [{ name: '', x: 1, y: 1 }] }, { north: [{ name: 'A', x: 0.5, y: 1 }] }])
    expect(isPlaces(wrong)).toBe(false)
})
