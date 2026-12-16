import { questions } from './questions'
import { test, expect } from 'vitest'
import { analyze, defaults, pool } from './analyze'
import { overview, timing, profile } from './scouting'
import { fictional } from './fictional'
import type { Round } from './model'

const sample = fictional.rounds[0]
const row = (n: number, facts: Partial<Round>): Round => ({
  ...sample,
  key: 'test-' + n,
  number: n,
  side: 'attacker',
  won: null,
  loadout: null,
  planted: null,
  ...facts,
})

test('unknown results, objectives and loadouts never become losses or zeroes', () => {
  const rows = [
    row(1, { won: true, planted: true, loadout: 0 }),
    row(2, { won: false, planted: false, loadout: 3200 }),
    row(3, { side: 'defender', won: true, planted: true }),
    row(4, { issue: 'No supplement' }),
  ]
  const s = overview(rows)
  expect(s.games).toBe(1)
  expect(s.results).toEqual({ yes: 2, known: 3, total: 4 })
  expect(s.plants).toEqual({ yes: 1, known: 2, total: 3 })
  expect(s.loadout).toEqual({ mean: 1600, known: 2 })
  expect(s.maps[0].defender.yes).toBe(1)
  expect(overview([row(2, {})]).loadout.mean).toBeNull()
  expect(overview([]).games).toBe(0)
})

test('game counts use series, session and game together', () => {
  const rows = [row(1, {}), row(2, {}), row(1, { session: 2 }), row(1, { match: 'new', map: 'Hill' })]
  expect(overview(rows).maps.map((m) => m.games)).toEqual([2, 1])
  expect(overview(rows).games).toBe(3)
})

test('the offline example is fictional and responds to the chosen matches', () => {
  expect(fictional.source).toBe('synthetic')
  const f = defaults(fictional)
  expect(overview(pool(fictional, f)).games).toBe(10)
  const one = overview(pool(fictional, { ...f, matches: [f.matches[0]] }))
  expect(one.games).toBe(3)
  expect(one.results.known).toBe(66)
  expect(one.plants.known).toBe(33)
})

test('timing groups use the same eligible casts as the map, including exact boundaries', () => {
  const rounds = [0, 9.99, 10, 19.99, 20, 31, 6, 7].map((second, i) =>
    row(i + 1, {
      issue: i === 7 ? 'Missing source' : '',
      casts: [{ ...sample.casts[0], second, point: i === 6 ? null : [1, 3] }],
    }),
  )
  const review = { ...fictional, rounds }
  const s = analyze(review, defaults(review))
  const bands = timing(s)
  expect(bands.map((b) => b.rows.length)).toEqual([2, 2, 2])
  expect(bands.flatMap((b) => b.rows)).toHaveLength(s.points.length)
  expect(bands[1].rows[0].cast?.second).toBe(10)
})

test('ambiguous game order never produces a held-out area', () => {
  const rounds = [row(1, { game: 'a' }), row(2, { game: 'b' })]
  const data = { ...fictional, rounds }
  expect(analyze(data, defaults(data)).center).toBeNull()
})

test('possession history and outcome denominators stay separate from ability coverage', () => {
  const rows = [
    row(1, { inventory: 'with', won: true, issue: 'No casts', date: '2026-09-01', game: 'a' }),
    row(2, { inventory: 'with', won: null, date: '2026-09-01', game: 'a' }),
    row(3, { inventory: 'without', won: false, game: 'b' }),
    row(4, { inventory: 'unknown', won: true, game: 'b' }),
  ]
  const review = { ...fictional, rounds: rows }
  const p = profile(analyze(review, defaults(review)))
  expect(p.outcomes.with).toEqual({ yes: 1, known: 1, total: 2 })
  expect(p.outcomes.without).toEqual({ yes: 0, known: 1, total: 1 })
  expect(p.outcomes.unknown).toEqual({ yes: 1, known: 1, total: 1 })
  expect(p.games.map((g) => g.possession)).toEqual([
    { yes: 2, known: 2, total: 2 },
    { yes: 0, known: 1, total: 2 },
  ])
  expect(p.possession).toEqual({ yes: 2, known: 3, total: 4 })
})

test('no inventory readings give an unknown denominator', () => {
  const review = { ...fictional, rounds: [row(1, { inventory: 'unknown' })] }
  const p = profile(analyze(review, defaults(review)))
  expect(p.possession).toEqual({ yes: 0, known: 0, total: 1 })
  expect(p.outcomes.with.known).toBe(0)
})

test('review questions identify exceptions, show the sample and link to real evidence in the example', () => {
  const s = analyze(fictional, defaults(fictional))
  const q = questions(s)
  expect(q.area.answer).toContain('21/30')
  expect(q.area.answer).toContain('3/10')
  expect(q.area.link?.game).toEqual(s.matches.at(-1))
  expect(q.area.link?.state).toBe('Elsewhere')
  expect(q.timing.link?.band).toBe(0)
  expect(q.inventory.answer).toContain('unknown')
  expect(q.quality.answer).toContain('40/44')
})

test('sparse and single-game prompts withhold a comparison and never substitute an invented cast', () => {
  const single = { ...fictional, rounds: [row(1, { casts: [], inventory: 'unknown' })] }
  const q = questions(analyze(single, defaults(single)))
  expect(q.area.link).toBeUndefined()
  expect(q.area.answer).not.toMatch(/%|NaN|fell|rose/)
  expect(q.timing.link).toBeUndefined()
  expect(q.inventory.answer).toContain('Insufficient')
  const early = row(1, { date: '2026-04-25', game: 'early', inventory: 'with' })
  const latest = row(2, { inventory: 'without' })
  const data = { ...fictional, rounds: [early, latest] }
  const small = questions(analyze(data, defaults(data)))
  expect(small.area.advice).toContain('Small sample')
  expect(small.inventory.advice).toContain('Small sample')
  expect(small.area.link?.state).toBe('Inside area')
})

test('a missing start time in a same-day pair leaves the comparison open', () => {
  const day = '2026-04-03'
  const rows = [
    row(1, { date: day, game: 'a', startedAt: null }),
    row(2, { date: day, game: 'b', startedAt: Date.parse(day) / 1000 + 600 }),
  ]
  const review = { ...fictional, rounds: rows }
  expect(analyze(review, defaults(review)).center).toBeNull()
})
