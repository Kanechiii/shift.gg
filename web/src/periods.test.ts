import { takeaway } from './Panels'
import { expect, test } from 'vitest'
import { analyze, defaults, type Summary } from './analyze'
import { fictional } from './fictional'
import { splitGames } from './periods'
import { questions } from './questions'
import type { Round, XY } from './model'

const sample = fictional.rounds[0]
function round(session: number, number: number, second: number | null, point: XY = [0, 0]): Round {
  return {
    ...sample,
    session,
    number,
    key: session + '-' + number,
    startedAt: session * 100,
    casts: second == null ? [] : [{ ...sample.casts[0], point, second }],
  }
}
function summary(rounds: Round[], manual: XY | null = null): Summary {
  const data = { ...fictional, rounds }
  return analyze(data, { ...defaults(data), manual })
}
const demo = analyze(fictional, defaults(fictional))
test('the same origin and five metre radius apply to the earlier and latest layers', () => {
  const before = JSON.stringify(demo)
  const p = splitGames(demo)!
  expect(p.earlier).toMatchObject({ hits: 21, eligible: 33 })
  expect(p.earlier.points).toHaveLength(30)
  expect(p.latest).toMatchObject({ hits: 3, eligible: 11 })
  expect(p.latest.points).toHaveLength(10)
  expect(p.earlier.rows.concat(p.latest.rows)).toEqual(demo.rows)
  expect(p.earlier.points.concat(p.latest.points)).toEqual(demo.points)
  expect(JSON.stringify(demo)).toBe(before)
})

test('same-day games with matching game IDs are split by session, preserving missing outcomes', () => {
  const s = summary([round(3, 1, 7, [40, 40]), round(1, 1, 4), round(2, 1, 5, [3, 4]), round(3, 2, null)])
  const p = splitGames(s)!
  expect(s.center).toEqual([0, 0])
  expect(p.earlier.hits).toBe(2)
  expect(p.latest.hits).toBe(0)
  expect(p.latest.rows).toHaveLength(2)
  expect(p.latest.points).toHaveLength(1)
  expect(p.latest.rows[0].suffix).toContain('G3')
})

test('missing positions, unreliable chronology and a single game do not create a comparison', () => {
  for (const rounds of [
    [round(1, 1, 9)],
    [round(1, 1, null), round(2, 1, 1)],
    [round(1, 1, 2), round(2, 1, null)],
    [round(1, 1, 2), { ...round(2, 1, 0), startedAt: 100 }],
  ])
    expect(splitGames(summary(rounds))).toBeNull()
})

test('pool the earlier casts for the rate, but compare the latest with individual earlier games', () => {
  const p = splitGames(demo)!
  expect(p.range).toEqual({ low: 60, high: 80, games: 3, position: 'below' })
  expect(p.change).toBeCloseTo(-40)
  expect(p.earlier.median).toBeCloseTo(8.75)
  expect(p.latest.median).toBeCloseTo(10.6)
  expect(p.small).toBe(false)
})

test('keep zero seconds and zero hits, omit missing evidence and never call one game a range', () => {
  const s = summary([round(1, 1, 0), round(2, 1, null), round(3, 1, 4, [40, 0]), round(3, 2, null)])
  const p = splitGames(s)!
  expect(p.earlier.median).toBe(0)
  expect(p.earlier.eligible).toBe(2)
  expect(p.latest.median).toBe(4)
  expect(p.change).toBe(-100)
  expect(p.range).toBeNull()
  expect(p.small).toBe(true)
})

test('weight pooled rates by casts, skip games with no positions and include a tied bound', () => {
  const s = summary([
    round(1, 1, 6),
    round(1, 2, 4, [11, 11]),
    round(2, 1, 2),
    round(3, 1, null),
    round(4, 1, 7),
  ])
  const p = splitGames(s)!
  expect(p.earlier.median).toBe(4)
  expect(p.change).toBeCloseTo(100 / 3)
  expect(p.range).toEqual({ low: 50, high: 100, games: 2, position: 'within' })
})

test('ask about variation and open exactly the latest exceptions when the share drops', () => {
  const q = questions(demo).variation
  expect(q.answer).toContain('30%')
  expect(q.answer).toContain('below')
  expect(q.answer).toContain('60–80%')
  expect(q.answer).toContain('8.8 s')
  expect(q.answer).toContain('10.6 s')
  expect(q.advice).toContain('7')
  expect(q.link).toMatchObject({ game: demo.matches.at(-1), state: 'Elsewhere' })
})

test('variation distinguishes a rise and an unchanged rate, with small sample warnings', () => {
  const mixed = [round(1, 1, 0), round(1, 2, 2, [50, 0]), round(2, 1, 3), round(2, 2, 2, [50, 0])]
  const rise = questions(summary([...mixed, round(3, 1, 0)])).variation
  expect(rise.answer).toContain('above')
  expect(rise.link?.state).toBe('Inside area')
  expect(rise.advice).toContain('Small sample')
  const same = questions(summary([...mixed, round(3, 1, 1), round(3, 2, 2, [50, 0])])).variation
  expect(same.answer).toContain('within')
  expect(same.link?.state).toBeUndefined()
  expect(same.link?.game?.session).toBe(3)
})

test('variation gives no automatic recommendation for a manual, missing or isolated sample', () => {
  for (const rounds of [
    [round(1, 1, 0)],
    [round(1, 1, 2), round(2, 1, 3)],
    [round(1, 1, 0), round(2, 1, 0), round(3, 1, null)],
    [round(1, 1, 0), round(2, 1, 3), { ...round(3, 1, 3), startedAt: 200 }],
  ]) {
    const q = questions(summary(rounds)).variation
    expect(q.link).toBeUndefined()
    expect(q.answer).not.toMatch(/%|above|below|within|NaN/)
  }
  const q = questions(demo, true).variation
  expect(q.answer).toContain('Manual area')
  expect(q.link).toBeUndefined()
})

test('manual areas have no directional finding or review link', () => {
  const s = summary(
    [round(1, 1, 0), round(2, 1, 0), round(3, 1, 2, [30, 0]), round(3, 2, 2, [31, 0])],
    [30, 0],
  )
  const q = questions(s, true).area
  expect(q.answer + q.advice).toMatch(/manual|exploratory/i)
  expect(q.link).toBeUndefined()
  expect(s).toHaveProperty('heldOut', null)
})

test('unreliable latest casts do not turn earlier positions into a finding', () => {
  const missing = [1, 2].map((i) => ({ ...round(3, i, 1), casts: [{ ...sample.casts[0], point: null }] }))
  const s = summary([round(1, 1, 1), round(2, 1, 1), ...missing])
  expect(splitGames(s)).toBeNull()
  expect(s.matches.at(-1)).toMatchObject({ qualified: 0, eligible: 2 })
  expect(s).toHaveProperty('heldOut', null)
  expect(questions(s).area.link).toBeUndefined()
  expect(demo).toHaveProperty('heldOut', { hits: 3, qualified: 10 })
})

test('a missing possession group suppresses the dominance flag', () => {
  const s = summary(
    [round(1, 1, 1), round(1, 2, 1), round(1, 3, 1), round(2, 1, 1), round(3, 1, 1)].map((r) => ({
      ...r,
      inventory: 'with',
    })),
  )
  expect(s.label).toBe('Insufficient coverage')
  expect(s.groups.with.dominant).toBeUndefined()
})

function game(session: number, hits: number, total: number) {
  return Array.from({ length: total }, (_, i) => round(session, i + 1, 2, i < hits ? [0, 0] : [25, 0]))
}

test.each([
  [2, 3, 19, 27],
  [8, 10, 16, 23],
])('range respects the printed boundary with %i/%i earlier and %i/%i latest', (hits, total, last, n) => {
  const s = summary([...game(1, hits, total), ...game(2, 7, 10), ...game(3, last, n)])
  const q = questions(s, false).variation
  expect(q.answer).toContain('(70%) was within')
  expect(q.link?.state).toBeUndefined()
})

test('the brief does not describe a change between equal displayed shares', () => {
  const s = summary([...game(1, 7, 10), ...game(2, 19, 27)])
  expect(takeaway(s)).not.toMatch(/rose from|fell from/)
})
