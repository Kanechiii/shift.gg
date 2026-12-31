import { expect, test } from 'vitest'
import { analyze, defaults, type Summary } from './analyze'
import { fictional } from './fictional'
import type { Round, XY } from './model'
import { splitGames } from './periods'
import { predictability } from './predictability'

const sample = fictional.rounds[0]
function game(session: number, points: (XY | null)[]): Round[] {
  return points.map((point, i) => ({
    ...sample, key: session + '-' + i, session, startedAt: session * 100, number: i + 1,
    casts: [{ ...sample.casts[0], point }],
  }))
}
const area: XY = [0, 0]
function summary(rounds: Round[]) {
  const data = { ...fictional, rounds }
  return analyze(data, defaults(data))
}
function read(s: Summary) {
  return predictability(s, splitGames(s))
}

test('the full selection shows who supported the earlier share and the exact latest exceptions', () => {
  const s = analyze(fictional, defaults(fictional))
  const result = read(s)!
  expect(result.earlier.repeats).toHaveLength(21)
  expect(result.earlier.exceptions).toHaveLength(9)
  expect(result.latest.repeats).toHaveLength(3)
  expect(result.latest.exceptions.map(e => e.round.number)).toEqual([15, 16, 17, 18, 19, 20, 21])
  expect(result.latest.exceptions[0]).toBe(s.rows[36])
  expect(result.games.map(g => g.repeats.length)).toEqual([7, 8, 6, 3])
  expect(result.games.map(g => g.rows.length)).toEqual([11, 11, 11, 11])
  expect(result).toMatchObject({
    majority: 3, covered: 3, dominance: null, omission: { low: 65, high: 75, changes: false },
  })
})

test('omitting games never moves the centre and exposes a one-game concentration', () => {
  const s = summary([
    ...game(1, [area, area, area, area]),
    ...game(2, [[20, 0], [25, 0]]),
    ...game(3, [area, [20, 0]]),
  ])
  const result = read(s)!
  expect(result).toMatchObject({
    majority: 1, covered: 2, dominance: { match: { session: 1 } },
    omission: { low: 0, high: 100, changes: true },
  })
  expect(result.games[1].exceptions).toHaveLength(2)
  expect(result.games.map(g => g.match.suffix)).toEqual([' G1', ' G2', ' G3'])
  expect(s.center).toEqual(area)
})

test('missing positions, absent casts and excluded rounds never become exceptions or zero rates', () => {
  const s = summary([
    ...game(1, [area, [3, 4], [20, 0], [50, 0]]),
    ...game(2, [null]), { ...game(3, [area])[0], casts: [] },
    { ...game(4, [area])[0], issue: 'Missing buy boundary' }, ...game(5, [[15, 0]]),
  ])
  const result = read(s)!
  expect(result).toMatchObject({ covered: 1, majority: 0, dominance: null, omission: null })
  expect(result.earlier.repeats).toHaveLength(2)
  expect(result.earlier.exceptions).toHaveLength(2)
  expect(result.games.map(g => g.located)).toEqual([4, 0, 0, 0, 1])
  expect(result.latest.repeats).toHaveLength(0)
  expect(result.latest.exceptions).toHaveLength(1)
})

test('a manual centre, ambiguous order or unavailable comparison produces no self-scout claim', () => {
  const a = game(1, [area])[0]
  const b = game(2, [[20, 0]])[0]
  expect(read(summary([a]))).toBeNull()
  expect(read(summary([a, { ...b, startedAt: a.startedAt }]))).toBeNull()
  expect(read(summary([a, ...game(2, [null])]))).toBeNull()
  const data = { ...fictional, rounds: [a, b] }
  expect(read(analyze(data, { ...defaults(data), manual: [20, 0] }))).toBeNull()
})
