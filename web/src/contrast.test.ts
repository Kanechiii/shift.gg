import { expect, test } from 'vitest'
import { analyze, defaults } from './analyze'
import { contrast } from './contrast'
import sample from './demo.json'
import type { Review, Round, XY } from './model'

const demo = sample as unknown as Review
const inside: XY = [0, 0]
const outside: XY = [20, 0]

// Each session reuses the same match, game ID and date.
function game(session: number, ...points: (XY | null)[]): Round[] {
  const first = demo.rounds[0]
  return points.map((point, i) => ({
    ...first,
    key: `${session}-${i + 1}`,
    session,
    startedAt: Date.parse(first.date) / 1000 + session * 3600,
    number: i + 1,
    casts: [{ ...first.casts[0], point }],
  }))
}

function summary(...rounds: Round[]) {
  return analyze({ ...demo, rounds }, { ...defaults(demo), manual: inside })
}

test('pairs the first inside round of Nov 6 with the first outside round of Nov 16', () => {
  expect(contrast(analyze(demo, defaults(demo)))).toMatchObject([
    { state: 'Inside area', round: { date: '2026-11-06', number: 12 } },
    { state: 'Elsewhere', round: { date: '2026-11-16', number: 15 } },
  ])
})

test('uses earlier hit counts across repeated game IDs, even when the latest session has more hits', () => {
  const s = summary(
    ...game(1, inside),
    ...game(2, outside, inside, inside, outside),
    ...game(3, null, inside, inside, inside, outside, outside),
  )
  expect(contrast(s)?.map((e) => e.round.key)).toEqual(['2-2', '3-5'])
})

test('breaks tied hit counts by game start time, regardless of input order', () => {
  const s = summary(...game(3, outside), ...game(2, inside), ...game(1, inside))
  expect(contrast(s)?.map((e) => e.round.key)).toEqual(['1-1', '3-1'])
})

test('returns no pair without a comparison area', () => {
  expect(contrast(summary(...game(1, inside, outside)))).toBeNull()
})

test('returns no pair when only the latest game has inside rounds', () => {
  expect(contrast(summary(...game(1, outside), ...game(2, inside, outside)))).toBeNull()
})

test('requires a qualifying outside round from the latest game', () => {
  expect(contrast(summary(...game(1, inside, outside), ...game(2, inside, null)))).toBeNull()
})
