import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PairMaps } from './PairMaps'
import { PairFacts } from './PairFacts'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { matchReview } from './fictional'
import type { XY } from './model'
import { canRehearse, practiceKey, thirdRound } from './rehearse'

const s = analyze(matchReview, defaults(matchReview))
const { rows } = s
const latest = (n: number) => rows.find(e => e.round.date === '2026-11-16' && e.round.number === n)!
const a = latest(18), b = latest(21), c = latest(15)
const pair: [Evidence, Evidence] = [a, b]

test('notes belong to an unordered pair of round keys, never just the round numbers', () => {
  expect(practiceKey(pair)).toBe(practiceKey([b, a]))
  expect(practiceKey(pair)).not.toBe(practiceKey([a, { ...b, round: { ...b.round, key: 'another game' } }]))
})

test('both casts and both first eliminations must be unambiguous and located', () => {
  expect(canRehearse(pair)).toBe(true)
  expect(canRehearse([a, { ...b, state: 'Excluded' }])).toBe(false)
  const shot = b.round.shots![0]
  for (const shots of [null, [], [shot, shot], [{ ...shot, point: null }]]) {
    expect(canRehearse([a, { ...b, round: { ...b.round, shots } }])).toBe(false)
  }
})

test('a third example requires the same game, inventory, ability and shooter near both origins', () => {
  expect(thirdRound(pair, rows)).toBe(c)
  expect(thirdRound([b, a], rows)).toBe(c)
  const changed = (changes: Partial<typeof c.round>) => ({ ...c, round: { ...c.round, ...changes } })
  // Five metres from A, just beyond the radius of B.
  const [x, y] = a.cast!.point!
  const edge: XY = [x + (x < b.cast!.point![0] ? -5 : 5), y]
  for (const other of [
    a, b, changed({ game: 'other' }), changed({ session: 20 }), changed({ inventory: 'unknown' }),
    changed({ inventory: 'without' }), changed({ shots: [{ ...c.round.shots![0], agent: 'Orbit' }] }),
    { ...c, cast: { ...c.cast!, ability: 'Smoke' } },
    { ...c, cast: { ...c.cast!, point: edge } },
  ]) expect(thirdRound(pair, [other])).toBeUndefined()
  expect(thirdRound([a, { ...b, round: { ...b.round, inventory: 'unknown' } }], [c])).toBeUndefined()
})

test('masked maps and facts keep cast origins while withholding shooters, carriers and outcomes', () => {
  const html = (masked: boolean) => renderToStaticMarkup(createElement(PairMaps, { s, pair, local: false, masked, showShots: true })) +
    renderToStaticMarkup(createElement(PairFacts, { pair, local: false, masked }))
  expect(html(true).match(/data-origin=/g)).toHaveLength(2)
  expect(html(true)).not.toMatch(/data-shooter|Operator eliminations|15.5 s|40.7 s|Lost|data-won/)
  expect(html(false).match(/data-shooter=/g)).toHaveLength(2)
  expect(html(false)).toMatch(/15.5 s.*40.7 s.*Lost/)
})
