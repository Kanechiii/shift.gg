import { expect, test } from 'vitest'
import { analyze, defaults } from './analyze'
import type { Review, Round, XY, Inventory } from './model'
import sample from './demo.json'
const demo = sample as unknown as Review
function row(
  id: number,
  point: XY | null,
  inventory: Inventory = 'without',
  extra: Partial<Round> = {},
): Round {
  return {
    ...demo.rounds[0],
    game: id < 7 ? 'a' : 'b',
    match: id < 7 ? 'a' : 'b',
    date: id < 7 ? '2026-01-01' : '2026-01-02',
    key: String(id),
    inventory,
    casts: [{ agent: 'Vesper', ability: 'Tripwire', point, second: 3 }],
    ...extra,
  }
}
const run = (rounds: Round[]) => {
  const review = { ...demo, rounds }
  return analyze(review, defaults(review))
}
test('empty groups and small samples carry different warnings', () => {
  const empty = run([row(1, [0, 0]), row(7, null)])
  expect(empty.label).toBe('Insufficient coverage')
  const seven = run(Array.from({ length: 17 }, (_, i) => row(i, [0, 0], i < 7 ? 'with' : 'without')))
  expect(seven.warning).toBe('Small sample')
  expect(seven.groups.with.dominant).toBeUndefined()
})
test('keep the baseline fixed, include the radius boundary and sort chronologically', () => {
  const s = run([row(7, [44, 30]), row(0, [3, 5]), row(1, [6, 9]), row(8, [44, 30]), row(9, [44, 30])])
  expect(s.center).toEqual([3, 5])
  expect(s.hits).toBe(2)
  expect(s.matches.map((x) => x.hits)).toEqual([2, 0])
  expect(run([row(1, [2, 0])]).center).toBeNull()
})
test('the inclusive five-metre boundary survives decimal coordinate subtraction', () => {
  // 300 cm east and 400 cm north is exactly 500 cm from the original cast.
  const s = run([
    row(1, [4.05, 4.05]),
    row(7, [7.05, 8.05]),
    row(8, [7.05, 8.050001]),
  ])
  expect(s.points.map((p) => p.inside)).toEqual([true, true, false])
  expect(s.heldOut).toEqual({ hits: 1, qualified: 2 })
})
test('coverage and inventory denominators remain independent', () => {
  const s = run([
    row(1, [0, 0]),
    row(2, null),
    row(3, null, 'with', { casts: [] }),
    row(4, null, 'without', { agents: [] }),
    row(7, [0, 0], 'unknown'),
    row(8, null, 'with', { issue: 'Missing feed' }),
  ])
  expect([s.eligible, s.points.length, s.groups.unknown.hits]).toEqual([4, 2, 1])
  expect(s.excluded).toEqual({ 'Missing feed': 1, 'Agent absent': 1 })
  expect(s.rows.map((r) => r.state)).toContain('Unreliable position')
  expect(s.rows.map((r) => r.state)).toContain('No observed cast')
  expect(s.maps[0].defender).toMatchObject({ known: 5, with: 2, unknown: 1 })
})
test('the synthetic selection supports a manual area and independent match filters', () => {
  const f = defaults(demo)
  const s = analyze(demo, f)
  expect([s.matches.length, s.points.length, s.hits]).toEqual([4, 40, 24])
  expect(analyze(demo, { ...f, manual: [-1, -1] }).hits).toBe(0)
  expect(analyze(demo, { ...f, matches: [f.matches[0]] }).matches).toHaveLength(1)
  expect(analyze(demo, { ...f, ability: 'Missing' }).maps).toEqual(s.maps)
})
test('same-day game order uses the start time and separates repeated session IDs', () => {
  const early = row(1, [1, 2], 'with', {
    date: '2026-01-01',
    match: 'Z',
    game: 'a',
    session: 1,
    startedAt: 100,
  })
  const middle = row(2, [3, 3], 'with', {
    date: '2026-01-01',
    match: 'Z',
    game: 'a',
    session: 2,
    startedAt: 200,
  })
  const latest = row(7, [50, 50], 'without', {
    date: '2026-01-01',
    match: 'A',
    game: 'a',
    session: 1,
    startedAt: 300,
  })
  const s = run([latest, middle, early])
  expect(s.matches.map((m) => m.total)).toEqual([1, 1, 1])
  expect(s.center).toEqual([1, 2])
  expect(s.matches.map((m) => m.hits)).toEqual([1, 1, 0])
})

test('the latest share warns about small samples independently of possession coverage', async () => {
  const { takeaway } = await import('./Panels')
  const s = run([row(1, [0, 0]), row(7, [20, 0])])
  expect(takeaway(s)).toMatch(/small sample/i)
  expect(s.heldOut).toEqual({ hits: 0, qualified: 1 })
})

test('dominance needs ten observations in each group and ten in-area casts in the flagged group', () => {
  const rows = Array.from({ length: 20 }, (_, i) => row(i, [0, 0], i < 10 ? 'with' : 'without'))
  expect(run(rows).groups.with.dominant?.game).toBe('a')
  expect(run(rows.slice(0, 19)).groups.with.dominant).toBeUndefined()
  rows[9] = row(9, [25, 0], 'with')
  expect(run(rows).groups.with.dominant).toBeUndefined()
})

test.each([
  ['2026-11-06', null, null],
  ['Undated', null, null],
  ['2026-11-06', 100, 100],
  ['2026-11-06', 100, null],
] as const)('same-day labels do not imply order on %s with starts %s and %s', (date, a, b) => {
  const s = run([
    row(1, [0, 0], 'without', { match: 'm1', game: 'g-b', startedAt: a, date }),
    row(7, [0, 0], 'without', { match: 'm2', game: 'g-a', startedAt: b, date }),
  ])
  expect(s.center).toBeNull()
  const suffixes = s.rows.map((r) => r.suffix)
  expect(new Set(suffixes).size).toBe(2)
  for (const suffix of suffixes) expect(suffix).toMatch(/Game [A-Z]/)
})

test('a deselected game no longer contributes a same-day suffix', () => {
  const date = '2026-11-06'
  const review = {
    ...demo,
    rounds: [
      row(1, [0, 0], 'without', { match: 'm1', game: 'g-b', startedAt: null, date }),
      row(7, [0, 0], 'without', { match: 'm2', game: 'g-a', startedAt: null, date }),
    ],
  }
  const s = analyze(review, { ...defaults(review), matches: ['m1'] })
  expect(s.center).toBeNull()
  expect(s.rows[0].suffix).toBe('')
})

test.each([
  { starts: [100, 200, 300], labels: [' · G1', ' · G3'], ordered: true },
  { starts: [null, null, null], labels: [' · Game A', ' · Game C'], ordered: false },
  { starts: [100, null, 300], labels: [' · Game A', ' · Game C'], ordered: true },
])(
  'same-day labels survive filtering, with analysis scoped to the selected starts $starts',
  ({ starts, labels, ordered }) => {
    const rounds = starts.map((startedAt, i) =>
      row(i + 1, [i, 0], 'without', {
        date: '2026-11-06',
        match: 'm' + (i + 1),
        game: 'g' + (i + 1),
        startedAt,
      }),
    )
    const review = { ...demo, rounds }
    const s = analyze(review, { ...defaults(review), matches: ['m1', 'm3'] })
    expect(s.matches.map((m) => m.suffix)).toEqual(labels)
    expect(s.rows.map((r) => r.suffix)).toEqual(labels)
    expect(!!s.center).toBe(ordered)
    expect(s.points).toHaveLength(2)
  },
)

test('daily numbering spans the team’s other maps but excludes other teams', () => {
  const game = (i: number, extra: Partial<Round> = {}) =>
    row(i, [i, 0], 'without', {
      match: 'm' + i,
      game: 'g' + i,
      date: '2026-11-06',
      startedAt: i * 100,
      ...extra,
    })
  const s = run([game(1), game(2, { teamId: 'unrelated' }), game(3, { map: 'Other map' }), game(4)])
  expect(s.matches.map((m) => m.suffix)).toEqual([' · G1', ' · G3'])
})

test('an unselected patch cannot change game labels, evidence or the held-out comparison', () => {
  const shared = { date: '2026-11-06', game: 'same-id' }
  const first = row(1, [0, 0], 'with', { ...shared, startedAt: 100 })
  const second = row(7, [6, 0], 'without', { ...shared, startedAt: 200 })
  const other = row(3, [10, 0], 'with', { ...shared, startedAt: null, match: 'other', patch: 'unselected' })
  expect(run([first, other, second])).toEqual(run([first, second]))
})
