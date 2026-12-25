import { expect, test } from 'vitest'
import type { Evidence } from './analyze'
import { topicDecks, topics } from './questions'
import { arrange, byGame, nextPage } from './Rounds'

const row = (match: string, number: number, loadout?: number, x?: number) => ({
  round: { key: match + number, match, game: 1, number, loadout },
  cast: x == null ? undefined : { point: [x, 0] },
}) as unknown as Evidence
const names = (rows: Evidence[]) => rows.map((e) => e.round.key)
const sample = [row('a', 1, 500, 9), row('a', 2, undefined, 2), row('b', 1, 900), row('b', 2, 500, 30)]

test('newest first reverses games but keeps rounds in play order', () => {
  expect(names(arrange(sample, 'latest', null))).toEqual(['b1', 'b2', 'a1', 'a2'])
  expect(names(sample)).toEqual(['a1', 'a2', 'b1', 'b2'])
})

test('missing loadouts and positions sort last and ties keep their order', () => {
  expect(names(arrange(sample, 'loadout', null))).toEqual(['b1', 'a1', 'b2', 'a2'])
  expect(names(arrange(sample, 'distance', [0, 0]))).toEqual(['b2', 'a1', 'a2', 'b1'])
})

test('pages end on whole games and always make progress', () => {
  const rows = ['a', 'b', 'c'].flatMap((m) => Array.from({ length: 11 }, (_, i) => row(m, i + 1)))
  expect(nextPage(rows, 'date', 0, 12)).toBe(11)
  expect(nextPage(rows, 'date', 0, 24)).toBe(22)
  expect(nextPage(rows, 'date', 11, 5)).toBe(22)
  expect(nextPage(rows, 'date', 22, 12)).toBe(33)
  expect(nextPage(rows, 'loadout', 0, 12)).toBe(12)
  expect(nextPage([], 'date', 0, 12)).toBe(0)
})

test('ranked pairs stay in order instead of splitting into repeated game headings', () => {
  expect(byGame([sample[0], sample[2], sample[1], sample[3]], 'date')).toBe(false)
  expect(byGame(sample, 'date')).toBe(true)
})

test('every question belongs to exactly one deck', () => {
  expect(topicDecks.flatMap(([, keys]) => keys).sort()).toEqual(Object.keys(topics).sort())
  expect(topicDecks.every(([, keys]) => keys.length === 4)).toBe(true)
})
