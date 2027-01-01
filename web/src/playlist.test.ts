import { expect, test } from 'vitest'
import { analyze, defaults } from './analyze'
import { matchReview } from './fictional'
import { forgetRound, queueStart, sequence, shiftRound } from './playlist'

const rows = analyze(matchReview, defaults(matchReview)).rows.slice(0, 3)
const [early, middle, late] = rows.map(e => e.round.key)

test('the shared starting state cannot carry changes into a fresh selection', () => {
  expect(queueStart).toEqual({ order: [], selected: null, done: [], cues: {} })
  for (const value of [queueStart, queueStart.order, queueStart.done, queueStart.cues]) {
    expect(Object.isFrozen(value)).toBe(true)
  }
})

test('custom order keeps the moved round selected and appends new marks in date order', () => {
  expect(sequence(rows, [])).toEqual(rows)
  const list = shiftRound(rows.slice(0, 2), queueStart, 1, -1)
  expect(list.order).toEqual([middle, early])
  expect(list.selected).toBe(middle)
  const sorted = sequence(rows, list.order)
  expect(sorted.map(e => e.round.key)).toEqual([middle, early, late])
  expect(shiftRound(sorted, list, 0, 1).order).toEqual([early, middle, late])
  expect(list.order).toEqual([middle, early])
})

test('out of bounds moves leave the current playlist untouched', () => {
  expect(shiftRound(rows, queueStart, 0, -1)).toBe(queueStart)
  expect(shiftRound(rows, queueStart, 2, 1)).toBe(queueStart)
  expect(shiftRound(rows, queueStart, 3, -1)).toBe(queueStart)
  expect(shiftRound([], queueStart, 0, 1)).toBe(queueStart)
})

test('stale keys and duplicates cannot revive a round or count twice', () => {
  expect(sequence(rows.slice(1), [early, late, late])).toEqual([rows[2], rows[1]])
  expect(sequence([...rows, rows[0]], [])).toEqual(rows)
})

test('moving a round keeps its cues and progress until the mark is removed', () => {
  const list = { ...queueStart, done: [middle, early], cues: { [middle]: 'What changed?', [early]: 'Check timing' } }
  const moved = shiftRound(rows.slice(0, 2), list, 1, -1)
  expect(moved.done).toEqual(list.done)
  expect(moved.cues).toEqual(list.cues)
  expect(forgetRound(moved, middle)).toEqual({
    selected: null, order: [early], done: [early], cues: { [early]: 'Check timing' },
  })
  expect(forgetRound(moved, early).selected).toBe(middle)
  expect(moved.cues[middle]).toBe('What changed?')
})
