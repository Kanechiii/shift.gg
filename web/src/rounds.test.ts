import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { testGrid } from './floor.fixture'
import { matchReview } from './fictional'
import { topicGroups, topics } from './questions'
import { arrange, byGame, nextPage, operatorRound, operatorStatus } from './Rounds'

test('Operator evidence follows the shooter, even when the utility cast is absent or elsewhere', () => {
  const s = analyze(matchReview, defaults(matchReview))
  const uncast = s.rows.find(({ round }) => round.date === '2026-11-12' && round.number === 11)!
  const other = s.rows.find(({ round }) => round.date === '2026-11-16' && round.number === 15)!
  expect(uncast.cast).toBeUndefined()
  expect(other.cast?.second).toBe(9.6)
  expect(operatorRound(uncast.round, false).shots).toMatchObject([
    { agent: 'Vesper', place: 'Site A', point: uncast.round.shots![0].point, time: '3.6 s after buy' },
  ])
  expect(operatorRound(other.round, false).shots).toMatchObject([
    { agent: 'Vesper', place: 'Site A', point: other.round.shots![0].point, time: '31.3 s after buy' },
  ])
})

test('Operator evidence keeps buy-end possession separate from multiple eliminations and unknowns', () => {
  const r = { ...matchReview.rounds[0], issue: '', inventory: 'with' as const, holders: ['Reef'] }
  const unlocated = { agent: 'Vesper', second: 17, point: null }
  const mixed = { ...r, shots: [unlocated, { agent: 'Orbit', second: 23, point: testGrid(-2, 4) }] }
  expect(operatorRound(mixed, true)).toMatchObject({
    possession: 'Reef',
    shots: [
      { agent: 'Vesper', place: 'Position missing', time: '17.0 s after buy', point: null },
      { agent: 'Orbit', place: 'X −10 m, Y 20 m', time: '23.0 s after buy', point: testGrid(-2, 4) },
    ],
  })
  expect(operatorStatus(mixed)).toBe('Located')
  expect(operatorStatus({ ...r, shots: [unlocated] })).toBe('Position missing')
  expect(operatorStatus({ ...r, shots: [] })).toBe('No recorded eliminations')
  expect(operatorStatus({ ...r, shots: null })).toBe('Weapon unreadable')
  expect(operatorStatus({ ...r, shots: undefined })).toBe('Weapon unreadable')
  expect(operatorRound({ ...mixed, issue: 'Missing buy boundary' }, true)).toMatchObject({
    status: 'Excluded', shots: [], possession: 'Unknown',
  })
})

test('rounding elimination times never moves a displayed shot into another time band', () => {
  const shots = [19.96, 20, 39.96, 40].map((second) => ({ agent: 'Reef', second, point: null }))
  expect(operatorRound({ ...matchReview.rounds[0], shots }, true).shots.map(s => s.time)).toEqual([
    '<20.0 s after buy', '20.0 s after buy', '<40.0 s after buy', '40.0 s after buy',
  ])
})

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

test('each brief topic appears once with a short descriptive label', () => {
  expect(topicGroups.flatMap(([, keys]) => keys).sort()).toEqual(Object.keys(topics).sort())
  expect(Object.values(topics).every(label => label.length <= 22 && !label.includes('?'))).toBe(true)
})
