import { expect, test } from 'vitest'
import { analyze, defaults, gameKey } from './analyze'
import { matchReview, teams } from './fictional'
import { insideRows, operatorAdvice, operatorUse, readOperator } from './operator'
import type { Review, Round, Shot } from './model'

const start = defaults(matchReview)
const shot = (x: number, second = 5): Shot => ({ agent: 'Vesper', point: [x, 0], second })

function sample(shots: (Shot[] | null)[], changes: Partial<Round> = {}): Review {
  return { ...matchReview, rounds: shots.map((list, i) => ({
    ...matchReview.rounds[0], key: 'r' + i, number: i + 1, inventory: 'with', holders: ['Vesper'], shots: list, ...changes,
  })) }
}

test('the opening selection names one spot, its time and its carrier', () => {
  const use = readOperator(matchReview, start)
  const hits = use.located.filter((s) => s.inside).length
  expect([use.shots.length, hits, use.place, use.repeats]).toEqual([14, 10, 'Site A', true])
  expect(use.window).toEqual({ label: 'in the first 20 s', casts: 9 })
  expect(use.holders[0]).toMatchObject({ label: 'Vesper', count: 12 })
  expect(insideRows(use)).toHaveLength(10)
  expect(operatorAdvice(use).facing).toContain('4 of 14 came from elsewhere')
})

test('every count matches an independent pass over the rounds, for both teams', () => {
  for (const { id } of teams) for (const map of ['Meridian', 'Basin', 'Forge']) for (const side of ['attacker', 'defender'] as const) {
    const f = { ...start, team: id, map, side }
    const use = readOperator(matchReview, f)
    const rounds = matchReview.rounds.filter((r) => r.teamId === id && r.map === map && r.side === side && !r.issue)
    expect(use.shots.length).toBe(rounds.flatMap((r) => r.shots!).length)
    expect(use.bands.reduce((n, b) => n + b.count, 0)).toBe(use.shots.length)
    expect(use.held).toBe(rounds.filter((r) => r.holders?.length).length)
    // Another ability never changes the answer.
    const other = operatorUse(analyze(matchReview, { ...f, agent: '', ability: '' }), map, false)
    expect(other.shots.length).toBe(use.shots.length)
  }
})

test('the spot includes its 5 m edge and the time bands include their lower edge', () => {
  const use = readOperator(sample([[shot(0, 0)], [shot(5, 19.9)], [shot(5.1, 20)], [shot(0, 40)]]), start)
  expect(use.located.filter((s) => s.inside)).toHaveLength(4)
  expect(use.bands.map((b) => b.count)).toEqual([2, 1, 1])
  expect(readOperator(sample([[shot(0)], [shot(5)], [shot(10.1)]]), start).located.map((s) => s.inside)).toEqual([true, true, false])
})

test('missing records never become a finding', () => {
  const lone = readOperator(sample([[shot(0)], [shot(50)]]), start)
  expect([lone.center, lone.repeats]).toEqual([null, false])
  const missing = readOperator(sample([null, [{ ...shot(0), point: null }], [shot(0)]]), start)
  expect([missing.unread, missing.shots.length, missing.located.length]).toEqual([1, 2, 1])
  expect(operatorAdvice(missing).facing).toContain('Too few')
  const excluded = readOperator(sample([[shot(0)], [shot(0)]], { issue: 'Missing round boundary' }), start)
  expect([excluded.shots.length, excluded.held]).toEqual([0, 0])
  expect(readOperator(sample([[]], { holders: null }), start).held).toBe(0)
})

test('spread out eliminations never read as a repeated angle', () => {
  const use = readOperator(sample(Array.from({ length: 12 }, (_, i) => [shot(i < 3 ? 0 : i * 20)])), start)
  expect(use.repeats).toBe(false)
  expect(operatorAdvice(use).facing).toContain('3 of 12')
})

test('two eliminations in one round count twice but open that round once', () => {
  const use = readOperator(sample([[shot(0), shot(1)], [shot(2)]]), start)
  expect(use.shots).toHaveLength(3)
  expect(insideRows(use)).toHaveLength(2)
  expect(new Set(insideRows(use).map((e) => gameKey(e.round))).size).toBe(1)
})
