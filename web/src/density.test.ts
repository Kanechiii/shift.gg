import { expect, test } from 'vitest'
import type { Evidence } from './analyze'
import { density } from './density'
import type { XY } from './model'

function cast(key: string, point: XY | null, state: Evidence['state'] = 'Observed'): Evidence {
  const first = { agent: 'Iris', ability: 'Glimmer', second: 3, point }
  return {
    round: {
      key, team: 'North', teamId: 'north', map: 'Valley', side: 'defender', match: 'm', game: 'g',
      patch: 'A', date: '2026-01-01', number: 1, agents: ['Iris'], inventory: 'unknown', issue: '',
      casts: [first],
    },
    suffix: '', reason: '', state, cast: first,
  }
}

test('ten-metre cells are half open on both axes and keep drill-down order', () => {
  const low = cast('a', [-0.1, -10])
  const edge = cast('b', [-10, -0.1], 'Elsewhere')
  const east = cast('c', [10, 9.99])
  const west = cast('d', [-10.01, 0])
  const south = cast('e', [-20, -10.01])
  const zero = cast('f', [0, 0], 'Inside area')
  const rows = [low, east, zero, west, edge, south]
  const result = density(rows)
  expect([result.total, result.base]).toEqual([6, 0])
  expect(result.cells.map(c => [c.x, c.y, c.rows.length, c.delta])).toEqual([
    [-10, -10, 2, null], [-20, -20, 1, null], [-20, 0, 1, null], [0, 0, 1, null], [10, 0, 1, null],
  ])
  expect(result.cells[0].rows).toEqual([low, edge])
  expect(result.cells[0].rows[0]).toBe(low)
  expect(result.cells[0].earlier).toEqual([])
  expect(rows).toEqual([low, east, zero, west, edge, south])
})

test('only the first selected cast per round can count, without substituting subsequent locations', () => {
  const first = cast('one', [18, 21])
  const rejected = cast('boundary', [11, 20])
  rejected.round.issue = 'Missing round boundary'
  const result = density([
    first, cast('one', [90, 90]), cast('gap', null, 'Unreliable position'), cast('gap', [80, 80]),
    cast('excluded', [15, 22], 'Excluded'), cast('absent', null, 'No observed cast'), rejected,
    cast('invalid', [NaN, 1]), cast('invalid-y', [1, Infinity]), cast('huge', [Number.MAX_VALUE, 0]),
  ])
  expect(result).toEqual({ total: 1, base: 0, cells: [{ x: 10, y: 20, rows: [first], earlier: [], delta: null }] })
})

test('each period uses its own located rounds, including new, disappearing and unchanged areas', () => {
  const now = [cast('a', [21, 1]), cast('b', [0, 0]), cast('c', [20, 8]), cast('d', [40, 9]), cast('miss', null)]
  const before = [0, 0, 0, 0, 30, 30, 40, 40].map((x, i) => cast('earlier-' + i, [x, 0]))
  const result = density(now, before)
  expect([result.total, result.base]).toEqual([4, 8])
  expect(result.cells.map(c => [c.x, c.rows.length, c.earlier.length, c.delta])).toEqual([
    [20, 2, 0, 50], [0, 1, 4, -25], [30, 0, 2, -25], [40, 1, 2, 0],
  ])
  expect(result.cells[0].rows).toEqual([now[0], now[2]])
  expect(result.cells[2].earlier).toEqual(before.slice(4, 6))
})

test('equal and opposite percentage-point changes tie without rounding the rates first', () => {
  const grid = (prefix: string, xs: number[]) => xs.map((x, i) => cast(prefix + i, [x, 0]))
  const result = density(grid('now', [20, 0, 0]), grid('before', [20, 20, 20, 0]))
  expect(result.cells.map(c => c.x)).toEqual([0, 20])
  expect(result.cells[0].delta).toBeCloseTo(100 * 5 / 12, 10)
  expect(result.cells[1].delta).toBe(-result.cells[0].delta!)
})

test('unavailable samples leave the change blank, distinct from a measured zero', () => {
  const one = cast('one', [1, 1])
  const absent = [cast('unknown', null)]
  expect(density([], absent)).toEqual({ total: 0, base: 0, cells: [] })
  expect(density([one], absent).cells[0].delta).toBeNull()
  expect(density(absent, [one]).cells[0]).toEqual({ x: 0, y: 0, rows: [], earlier: [one], delta: null })
})
