import { expect, test } from 'vitest'
import { defaults, analyze } from './analyze'
import { matchReview } from './fictional'
import { advice, findHabits, mainWindow, wilson } from './patterns'
import type { Review } from './model'

const base = defaults(matchReview)

test('every habit repeats the counts of the Utility analysis', () => {
  for (const team of ['aster', 'phoenix']) for (const side of ['defender', 'attacker'] as const) {
    const habits = findHabits(matchReview, { ...base, team }, side)
    expect(habits).toHaveLength(15)
    for (const { f, s } of habits) {
      const direct = analyze(matchReview, f)
      expect([s.hits, s.points.length]).toEqual([direct.hits, direct.points.length])
      expect(f).toMatchObject({ team, side })
    }
  }
})

test('a supported change leads and the rest follow by how sure the count is', () => {
  const [first, ...rest] = findHabits(matchReview, base, 'defender')
  expect(first).toMatchObject({ change: 'below', place: 'Site A', other: { place: 'Site C', casts: 7 } })
  expect(first.f).toMatchObject({ map: 'Meridian', agent: 'Vesper', ability: 'Tripwire' })
  expect(advice(first).facing).toContain('3 of the 10 latest casts')
  expect(rest.every((h) => !h.change)).toBe(true)
  expect(rest.map((h) => h.floor)).toEqual(rest.map((h) => h.floor).sort((a, b) => b - a))
})

test('round results split by spot without losing a round', () => {
  for (const { s, won } of findHabits(matchReview, base, 'attacker')) {
    expect(won.inside.total).toBe(s.hits)
    expect(won.inside.total + won.elsewhere.total).toBe(s.points.length)
  }
})

test('the ranking prefers steady evidence to a small perfect sample', () => {
  expect(wilson(0, 0)).toBe(0)
  expect(wilson(26, 36)).toBeGreaterThan(wilson(4, 5))
  expect(wilson(10, 10)).toBeLessThan(1)
})

test('timing needs a majority and keeps 10 and 20 seconds in the later window', () => {
  const at = (...seconds: number[]) => seconds.map((second) => ({ second }))
  expect(mainWindow(at(1, 9.9, 10))).toEqual({ label: 'before 10 s', casts: 2 })
  expect(mainWindow(at(10, 19.9, 20))).toEqual({ label: 'from 10 to 20 s', casts: 2 })
  expect(mainWindow(at(5, 15))).toBeNull()
  expect(mainWindow([])).toBeNull()
})

test('few casts give no plan and local reviews never name an invented place', () => {
  const rounds = matchReview.rounds.filter((r) => r.teamId === 'aster' && r.number <= 3)
  for (const h of findHabits({ ...matchReview, rounds }, base, 'defender')) {
    expect(h.small).toBe(h.s.points.length < 10)
    if (h.small) expect(advice(h).facing).toContain('Too few casts')
  }
  const local: Review = { ...matchReview, source: 'local' }
  for (const h of findHabits(local, base, 'defender')) {
    expect(h.place ?? h.other).toBeUndefined()
    const { facing, running } = advice(h)
    expect(facing + running).not.toMatch(/Site|Mid|East|West|Bridge|Spawn/)
  }
})
