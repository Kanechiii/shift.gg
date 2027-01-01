import { expect, test } from 'vitest'
import { analyze, defaults, gameKey } from './analyze'
import { fictional } from './fictional'
import type { Round } from './model'
import { replayGame } from './replay'

const sample = fictional.rounds[0]
function game(session: number, xs: (number | null)[]): Round[] {
  return xs.map((x, i) => ({
    ...sample, key: session + '-' + i, session, startedAt: session * 100, number: i + 1,
    casts: [{ ...sample.casts[0], point: x == null ? null : [x, 0] }],
  }))
}

function summary(rounds: Round[]) {
  const data = { ...fictional, rounds }
  return analyze(data, defaults(data))
}

test('each fictional game uses only the games before it', () => {
  const s = analyze(fictional, defaults(fictional))
  for (const [i, hits] of [8, 6, 3].entries()) {
    const result = replayGame(s, i + 1)!
    expect(result.training).toBe(i + 1)
    expect(result.prior).toHaveLength((i + 1) * 10)
    expect(result.repeats).toHaveLength(hits)
    expect(result.exceptions).toHaveLength(10 - hits)
    expect(result.unavailable).toHaveLength(1)
    for (const row of [...result.repeats, ...result.exceptions, ...result.unavailable]) {
      expect(s.rows).toContain(row)
      expect(gameKey(row.round)).toBe(gameKey(s.matches[i + 1]))
    }
  }
})

test('the test game and future games cannot move its centre or supply its hit count', () => {
  const early = game(1, [0, 0])
  const target = game(2, [5, 30, 30, 30])
  const before = replayGame(summary([...early, ...target]), 1)!
  const s = summary([...game(4, [60]), ...game(3, [30, 30]), ...target, ...early])
  expect(s.center).toEqual([30, 0])
  const result = replayGame(s, 1)!
  expect(result.center).toEqual(before.center)
  expect(result.center).toEqual([0, 0])
  expect(result.repeats).toHaveLength(1)
  expect(result.repeats[0]).toBe(s.rows[2])
  expect(result.repeats[0].state).toBe('Elsewhere')
  expect(result.match.hits).toBe(1)
  expect(s.matches[1].hits).toBe(3)
  expect(result.prior).toHaveLength(2)
  expect(replayGame(s, 2)!.center).toEqual([0, 0]) // Three at each origin. Earliest point wins the tie.
  expect(replayGame(s, 3)!.center).toEqual([30, 0])
})

test('only games with located origins count toward training and gaps stay separate', () => {
  const gaps = game(3, [null, 0, 0, 12])
  gaps[1].casts = []
  gaps[2].issue = 'Missing buy boundary'
  const s = summary([...game(1, [0]), ...game(2, [null]), ...gaps, ...game(4, [null])])
  const result = replayGame(s, 2)!
  expect(result.training).toBe(1)
  expect(result.prior).toEqual([s.rows[0]])
  expect(result.exceptions).toEqual([s.rows[5]])
  expect(result.unavailable.map(row => row.state)).toEqual(['Unreliable position', 'No observed cast', 'Excluded'])
  expect(replayGame(s, 3)).toMatchObject({ training: 2, repeats: [], exceptions: [], unavailable: [s.rows[6]] })
})

test('unreliable chronology, manual areas and missing earlier points disable replay', () => {
  const a = game(1, [0])[0]
  const b = game(2, [10])[0]
  const data = { ...fictional, rounds: [a, b] }
  expect(replayGame(analyze(data, { ...defaults(data), manual: [10, 0] }), 1)).toBeNull()
  for (const startedAt of [a.startedAt, null]) {
    expect(replayGame(summary([a, { ...b, startedAt }]), 1)).toBeNull()
  }
  expect(replayGame(summary([...game(1, [null]), b, ...game(3, [0])]), 1)).toBeNull()
  for (const index of [-1, 0, 1.5, 2, NaN]) expect(replayGame(summary([a, b]), index)).toBeNull()
})
