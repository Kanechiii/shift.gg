import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { connections, type Slice } from './connections'
import { matchReview } from './fictional'
import type { Inventory, Round, XY } from './model'
import { splitGames } from './periods'
import { setPlaces } from './places'
import { CoverageLinks } from './TacticalLinks'

const filters = defaults(matchReview)
const base = matchReview.rounds[0]
const siteA: XY = [25, 20]
const siteC: XY = [75, 20]
const numbers = (rows: Evidence[]) => rows.map((e) => e.round.number)
const sizes = (slice: Slice) => [slice.with, slice.without, slice.unknown].map((g) => [g.hits.length, g.located.length])

function round(number: number, inventory: Inventory, point: XY | null, patch: Partial<Round> = {}): Round {
  return {
    ...base, key: 'r' + number, number, inventory, casts: [{ ...base.casts[0], point }], ...patch,
  }
}

function read(rounds: Round[], local = false) {
  const s = analyze({ ...matchReview, rounds }, filters)
  return connections(s, filters.map, local, splitGames(s))
}

test('Meridian Tripwire compares Site C in the latest game and earlier games with independent inventory denominators', () => {
  const s = analyze(matchReview, filters)
  const periods = splitGames(s)!
  const { areas, hasPeriods } = connections(s, filters.map, false, periods)
  expect(hasPeriods).toBe(true)
  const first = areas[0]
  expect(first.label).toBe('Site C')
  expect(sizes(first.latest)).toEqual([[3, 4], [0, 6], [0, 0]])
  expect(sizes(first.earlier!).slice(0, 2)).toEqual([[1, 9], [2, 19]])
  expect(first.earlier!.unknown.located).toHaveLength(2)
  expect(sizes(first.all).slice(0, 2)).toEqual([[4, 13], [2, 25]])
  expect(numbers(first.latest.unobserved)).toEqual([22])
  expect(numbers(first.earlier!.unobserved)).toEqual([11, 22, 11])
  expect(first.all.unlocated).toHaveLength(0)
  for (const inventory of ['with', 'without', 'unknown'] as const) {
    const located = periods.latest.rows.filter((e) => e.cast?.point && e.round.inventory === inventory)
    expect(first.latest[inventory].located).toEqual(located)
    expect(areas.flatMap((a) => a.latest[inventory].hits).map((e) => e.round.key).sort())
      .toEqual(located.map((e) => e.round.key).sort())
    expect(first.latest[inventory].misses).toEqual(located.filter((e) => !first.latest[inventory].hits.includes(e)))
  }
})

test('use the first selected cast, leave gaps and exclusions out of every rate and preserve review order', () => {
  const first = round(1, 'with', siteA)
  first.casts.push({ ...base.casts[0], point: siteC })
  const missing = round(2, 'with', null)
  missing.casts.push({ ...base.casts[0], point: siteA })
  const data = read([
    round(7, 'with', siteC), first, missing, round(3, 'without', siteC, { casts: [] }),
    round(4, 'unknown', siteC), round(5, 'with', siteA, { issue: 'Missing round boundary' }),
    round(6, 'without', siteC), round(8, 'without', siteA, { agents: [] }),
    round(9, 'without', siteA, { patch: 'different' }), round(10, 'without', siteA, { side: 'attacker' }),
    round(11, 'without', siteA, { teamId: 'another' }), round(12, 'without', siteA, { map: 'Basin' }),
  ])
  expect(data.hasPeriods).toBe(false)
  const area = data.areas.find((a) => a.label === 'Site A')!
  expect(area.latest).toBe(area.all)
  expect(area.earlier).toBeNull()
  expect(numbers(area.all.with.located)).toEqual([1, 7])
  expect(numbers(area.all.with.hits)).toEqual([1])
  expect(numbers(area.all.with.misses)).toEqual([7])
  expect(numbers(area.all.without.misses)).toEqual([6])
  expect(numbers(area.all.unknown.misses)).toEqual([4])
  expect(numbers(data.coverage.unknownInventory)).toEqual([4])
  expect(numbers(area.all.unlocated)).toEqual([2])
  expect(numbers(area.all.unobserved)).toEqual([3])
  expect(numbers(area.all.excluded)).toEqual([5, 8])
})

test('a selection with no located origins keeps each reason inspectable exactly once', () => {
  const data = read([
    round(1, 'unknown', null), round(2, 'without', null, { casts: [] }),
    round(3, 'with', null, { issue: 'Missing round boundary' }), round(1, 'unknown', null),
  ])
  expect(data.areas).toEqual([])
  expect(numbers(data.coverage.unlocated)).toEqual([1])
  expect(data.coverage.unknownInventory).toEqual([])
  expect(numbers(data.coverage.unobserved)).toEqual([2])
  expect(numbers(data.coverage.excluded)).toEqual([3])
})

test('no area is needed to inspect unavailable positions and absent observations separately', () => {
  const rounds = [round(1, 'with', null), round(2, 'without', null, { casts: [] }), round(3, 'without', null)]
  const html = renderToStaticMarkup(createElement(CoverageLinks, {
    coverage: read(rounds).coverage, span: 'all', open: () => {},
  }))
  expect(html).toContain('Position unavailable (2)')
  expect(html).toContain('No observed cast (1)')
})

test('equal and opposite rate differences break ties by frequency then name, even with floating-point tenths', () => {
  const many = Array.from({ length: 9 }, (_, i) => round(i + 1, 'with', siteC))
  const tie = read([...many, round(10, 'with', siteA), round(11, 'without', siteC)])
  expect(tie.areas.map((a) => a.label)).toEqual(['Site C', 'Site A'])
  const equal = read([round(1, 'with', siteC), round(2, 'without', siteA)])
  expect(equal.areas.map((a) => a.label)).toEqual(['Site A', 'Site C'])
  const oneSide = read([round(1, 'without', siteA), round(2, 'without', siteC), round(3, 'without', siteC)])
  expect(oneSide.areas[0].label).toBe('Site C')
  expect(oneSide.areas[0].latest.with.located).toEqual([])
  expect(read([round(1, 'with', null)]).areas).toEqual([])
})

test('local origins respect named places and the five-metre circle without borrowing fictional labels', () => {
  const rows = [
    round(1, 'with', siteA), round(2, 'without', [30, 20]),
    round(3, 'with', [36, 20]), round(4, 'without', siteC, { session: 2, date: '2026-11-03' }),
  ]
  expect(read(rows.slice(0, 2), true).areas).toHaveLength(0)
  expect(read(rows.slice(0, 2), true).needsArea).toBe(true)
  setPlaces({ [filters.map]: [{ name: 'Lane', x: 75, y: 20 }] })
  try {
    const { areas, hasPeriods } = read(rows, true)
    expect(hasPeriods).toBe(true)
    expect(areas.map((a) => a.label)).toEqual(['Near Lane', 'Unnamed inside circle', 'Unnamed outside circle'])
    expect(numbers(areas[0].latest.without.hits)).toEqual([4])
    expect(numbers(areas[1].all.without.hits)).toEqual([2])
    expect(numbers(areas[2].all.with.hits)).toEqual([3])
  } finally {
    setPlaces({})
  }
})
