import { expect, test } from 'vitest'
import { analyze, defaults, type Point } from './analyze'
import { matchReview } from './fictional'
import { splitGames } from './periods'
import { radiusCheck } from './radiusCheck'

const summary = analyze(matchReview, defaults(matchReview))
const periods = splitGames(summary)!

function check(before: number[], after: number[]) {
  const points = (values: number[]): Point[] =>
    values.map(x => ({ ...summary.points[0], xy: [x, 0], inside: x <= 5 }))
  return radiusCheck({ ...summary, center: [0, 0] }, {
    ...periods,
    earlier: { ...periods.earlier, points: points(before) },
    latest: { ...periods.latest, points: points(after) },
  })
}

test('the fixed centre reproduces the fictional Review Lab at every radius', () => {
  const { rows, stable } = radiusCheck(summary, periods)!
  expect(rows.map(r => [r.radius, r.earlier.hits, r.earlier.total, r.latest.hits, r.latest.total])).toEqual([
    [3, 17, 30, 1, 10],
    [4, 21, 30, 3, 10],
    [5, 21, 30, 3, 10],
    [6, 21, 30, 3, 10],
  ])
  expect(rows[0].change).toBeCloseTo(-46.6666667, 6)
  expect(rows[2].change).toBe(periods.change)
  expect(stable).toBe(true)
})

test('boundaries include decimal noise but exclude points just beyond the circle', () => {
  const { rows } = check([3 + 1e-12, 4, 5 + 1e-12, 6], [3.001, 4.001, 5.001, 6.001])!
  expect(rows.map(r => r.earlier.hits)).toEqual([1, 2, 3, 4])
  expect(rows.map(r => r.latest.hits)).toEqual([0, 1, 2, 3])
})

test('a reversal or a new tie changes the direction, while consistent ties stay level', () => {
  const flip = check([0, 4, 4], [2, 9])!
  expect(flip.rows[0].change).toBeGreaterThan(0)
  expect(flip.rows[2].change).toBeLessThan(0)
  expect(flip.stable).toBe(false)
  expect(check([0, 5], [4, 4])?.stable).toBe(false)
  const ties = check([0, 7], [3, 3, 7, 7])!
  expect(ties.stable).toBe(true)
  expect(ties.rows.every(row => row.change === 0)).toBe(true)
})

test('a narrow difference keeps its true direction even when both shares round to the same percent', () => {
  const outside = Array(300).fill(8)
  const result = check([1, ...outside], [4, ...outside, 8])!
  expect(result.rows[2].change).toBeLessThan(0)
  expect(result.stable).toBe(true)
})

test('manual placement and missing coverage never produce a zero-rate comparison', () => {
  expect(radiusCheck({ ...summary, manual: true }, periods)).toBeNull()
  expect(radiusCheck({ ...summary, center: null }, periods)).toBeNull()
  expect(radiusCheck(summary, null)).toBeNull()
  expect(check([], [2])).toBeNull()
  expect(check([2], [])).toBeNull()
})

test('drill-through retains only the original located rows whose 5 m classification changed', () => {
  const { rows } = radiusCheck(summary, periods)!
  expect(rows.map(row => row.changed.length)).toEqual([6, 0, 0, 0])
  const changed = rows[0].changed
  expect(changed.every(e => e.state === 'Inside area' && !!e.cast?.point)).toBe(true)
  expect(changed).toEqual(summary.rows.filter(e => changed.includes(e)))
  expect(changed.filter(e => periods.earlier.rows.includes(e))).toHaveLength(4)
  expect(changed.filter(e => periods.latest.rows.includes(e))).toHaveLength(2)
})
