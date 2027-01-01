import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { matchReview } from './fictional'
import { testGrid } from './floor.fixture'
import { linkedEvents, nearbyContrast, firstShooter } from './linkedEvents'
import { LinkedRounds } from './LinkedRounds'
import type { Round, Shot } from './model'
import { splitGames } from './periods'
import { callout } from './zones'

const sample = analyze(matchReview, defaults(matchReview))
const shot = (second: number): Shot => ({ agent: 'Orbit', point: testGrid(5, 4), second })
function row(key: string, changes: Partial<Round> = {}): Evidence {
  const cast = { agent: 'Vesper', ability: 'Tripwire', point: testGrid(15, 4), second: 14 }
  return {
    round: { ...sample.rows[0].round, issue: '', key, casts: [cast], shots: [], ...changes },
    suffix: '', reason: '', state: 'Observed', cast,
  }
}

test('the latest fictional Site C sample contains the team’s own three eliminations on the buy clock', () => {
  const latest = splitGames(sample)!.latest.rows
  const hits = latest.filter(e => e.cast?.point && callout(e.round.map, e.cast.point) === 'Site C')
  const result = linkedEvents(hits)
  expect([result.linked, result.readable]).toEqual([3, 3])
  expect(result.events.map(e => [e.row.round.number, e.shots?.map(s => [s.agent, s.second])])).toEqual([
    [15, [['Vesper', 31.3]]], [18, [['Vesper', 15.5]]], [21, [['Vesper', 40.7]]],
  ])
  expect(result.events.map(e => e.cast)).toEqual(hits.map(e => e.cast))
  const contrast = nearbyContrast(result.events, false)!
  expect(contrast.pair.map(e => e.round.number)).toEqual([18, 21])
  expect(contrast.places).toEqual(['Site A', 'East'])
  expect(contrast.separation).toBe('0.9 m apart')
  expect(nearbyContrast(result.events, true)).toBeNull()
})

test('only a unique, located first elimination can mark the shooter on a map', () => {
  const later = shot(42)
  const first = shot(3)
  expect(firstShooter([later, first])).toEqual(first)
  expect(firstShooter([first, { ...first, agent: 'Echo' }, later])).toBeNull()
  expect(firstShooter([{ ...first, point: null }, later])).toBeNull()
  expect(firstShooter([{ ...first, second: NaN }, later])).toBeNull()
  expect(firstShooter([{ ...first, point: [0, Infinity] }])).toBeNull()
  for (const empty of [undefined, null, []]) expect(firstShooter(empty)).toBeNull()
})

test('the contrast requires comparable rounds and never bridges missing evidence', () => {
  const one = row('one', { shots: [shot(7)], inventory: 'with', number: 1 })
  const two = row('two', { shots: [{ ...shot(12), point: testGrid(17, 6) }], inventory: 'with', number: 2 })
  const find = (...rows: Evidence[]) => nearbyContrast(linkedEvents(rows).events, false)
  expect(find(one, two)?.pair).toEqual([one, two])
  expect(find(one, row('gap', { shots: null }), two)).toBeNull()
  const differences: Partial<Round>[] = [
    { teamId: 'other' }, { game: 'other' }, { patch: 'other' }, { session: 88 },
    { inventory: 'without' }, { inventory: 'unknown' }, { shots: [shot(26)] },
    { shots: [{ ...two.round.shots![0], agent: 'Echo' }] },
  ]
  for (const change of differences) expect(find(one, { ...two, round: { ...two.round, ...change } })).toBeNull()
  two.cast!.point = testGrid(1, 3)
  expect(find(one, two)).toBeNull()
})

test('one first cast keeps every elimination on its own clock in the same round only', () => {
  const shots = [shot(41), shot(0), { ...shot(0), agent: 'Echo', point: null }]
  const one = row('one', { shots, number: 4, holders: ['Reef'] })
  const other = row('other', { game: 'other game', number: 4, shots: [shot(18)] })
  one.round.casts.push({ ...one.cast!, second: 20 })
  const result = linkedEvents([one, other, one])
  expect([result.linked, result.readable]).toEqual([2, 2])
  expect(result.events[0].row).toBe(one)
  expect(result.events[0].cast).toBe(one.cast)
  expect(result.events[0].shots).toEqual([shots[1], shots[2], shots[0]])
  expect(result.events[1].shots).toEqual(other.round.shots)
  expect(shots.map(s => s.second)).toEqual([41, 0, 0])
})

test('unreadable records stay out of the denominator and buy-end inventory never determines eliminations', () => {
  const result = linkedEvents([
    row('with', { inventory: 'with', shots: [] }),
    row('missing', { inventory: 'with', shots: null }),
    row('absent', { inventory: 'without', shots: undefined }),
    row('without', { inventory: 'without', shots: [shot(12)] }),
    row('unknown', { inventory: 'unknown', shots: [shot(30)] }),
  ])
  expect([result.linked, result.readable]).toEqual([2, 3])
  expect(result.events.map(e => e.shots)).toEqual([[], null, null, [shot(12)], [shot(30)]])
})

test('unlocated, excluded or missing first casts cannot acquire a link from later casts', () => {
  const first = row('missing', { shots: [shot(7)] })
  first.round.casts.push({ ...first.cast!, second: 25 })
  first.cast!.point = null
  const result = linkedEvents([
    first, row('missing'), { ...row('none'), cast: undefined }, { ...row('skip'), state: 'Excluded' },
    row('issue', { issue: 'Missing round boundary' }),
  ])
  expect(result.events).toEqual([])
  expect([result.linked, result.readable]).toEqual([0, 0])
})

function timeline(rows: Evidence[], local = false) {
  const html = renderToStaticMarkup(createElement(LinkedRounds, { timeline: linkedEvents(rows), local, open: () => {} }))
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('timeline separates shooter and cast locations, clocks, and inventory without exposing internal keys', () => {
  const one = row('not-for-display', { inventory: 'with', holders: ['Reef'], shots: [
    { agent: 'Echo', point: null, second: 19.999 }, shot(0),
  ] })
  const demo = timeline([one])
  expect(demo).toContain('Operator eliminations in 1 of 1 readable round')
  expect(demo).toContain('With Operator at buy end')
  expect(demo).toMatch(/Vesper.*Tripwire.*Site C.*14\.0 s from round start/)
  expect(demo).toMatch(/Orbit.*Site A.*0\.0 s from buy end.*Echo.*Position missing.*19\.999 s from buy end/)
  expect(demo).not.toMatch(/Reef|not-for-display/)
  const local = timeline([one], true)
  expect(local).toContain('X 25 m, Y 20 m')
  expect(local).not.toMatch(/Site A|Site C/)
})

test('timeline distinguishes an unavailable rate, incomplete coverage and zero recorded eliminations', () => {
  const unread = row('unread', { inventory: 'unknown', shots: null })
  expect(timeline([])).toContain('No located first casts')
  expect(timeline([unread])).toContain('No readable weapon data')
  expect(timeline([unread])).not.toMatch(/0 of 0|0%|No Operator elimination recorded/)
  const mixed = timeline([unread, row('empty')])
  expect(mixed).toContain('Operator eliminations in 0 of 1 readable round')
  expect(mixed).toContain('Unknown inventory')
  expect(mixed).toContain('Weapon data unavailable')
  expect(mixed).toContain('No Operator elimination recorded')
})
