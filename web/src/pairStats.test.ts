import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PairFacts } from './PairFacts'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { contrast, practice } from './contrast'
import { matchReview } from './fictional'
import { pairStats } from './pairStats'

const s = analyze(matchReview, defaults(matchReview))
const examples = contrast(s)!
const [a, b] = examples

test('the two suggested pairs measure first cast times and straight-line separation independently', () => {
  expect(pairStats(examples)).toEqual({ timing: 'B cast 0.2 s later', separation: '41.4 m apart' })
  expect(pairStats([b, a])).toEqual({ timing: 'B cast 0.2 s earlier', separation: '41.4 m apart' })
  expect(pairStats(practice(s)!.rows)).toEqual({ timing: 'Same cast time', separation: '23.5 m apart' })
})

test('a close call is not an exact timing tie, even when the clock displays one decimal', () => {
  const close = { ...b, cast: { ...b.cast!, second: a.cast!.second + 0.001 } }
  expect(pairStats([a, close])?.timing).toBe('B cast 0.001 s later')
})

test('rejects duplicate, unreliable and incompatible rounds instead of fabricating a comparison', () => {
  const unusable: Evidence[] = [
    a, { ...b, cast: undefined }, { ...b, cast: { ...b.cast!, point: null } },
    { ...b, cast: { ...b.cast!, second: NaN } }, { ...b, state: 'Excluded' },
    { ...b, cast: { ...b.cast!, second: -1 } },
    { ...b, state: 'Unreliable position' }, { ...b, state: 'No observed cast' },
    { ...b, round: { ...b.round, issue: 'Incomplete' } },
    { ...b, round: { ...b.round, side: 'attacker' } },
    { ...b, round: { ...b.round, teamId: 'another' } },
    { ...b, round: { ...b.round, patch: 'different' } },
    { ...b, round: { ...b.round, map: 'Basin' } },
    { ...b, cast: { ...b.cast!, agent: 'Orbit' } },
    { ...b, cast: { ...b.cast!, ability: 'Smoke' } },
  ]
  for (const row of unusable) expect(pairStats([a, row])).toBeNull()
})

const render = (pair: [Evidence, Evidence]) => renderToStaticMarkup(createElement(PairFacts, { pair, local: false }))

test('both maps have matching columns, and first casts and eliminations keep their own clocks', () => {
  const view = render(examples)
  for (const value of [
    'Round comparison facts', 'Round A', 'Round B', 'B cast 0.2 s later', '41.4 m apart', 'Straight-line',
    'cast origins', 'route', 'From round start', '9.4 s', '9.6 s', 'Team loadout', '17,800', '6,800',
    'At buy end', 'Operator eliminations', '31.3 s after buy', 'Result', 'Site A', 'Site C',
  ]) expect(view).toContain(value)
  expect(render([a, a])).toBe('')
})

test('missing evidence stays distinct from a zero, loss or a round without eliminations', () => {
  const unknown: Evidence = { ...a, round: {
    ...a.round, inventory: 'unknown', holders: null, shots: null, won: null, loadout: null,
  } }
  const none: Evidence = { ...b, round: {
    ...b.round, inventory: 'without', holders: [], shots: [], won: false, loadout: 0,
  } }
  const view = render([unknown, none])
  for (const value of [
    'Unknown inventory', 'Weapon unreadable', 'Result unknown', 'Unknown loadout',
    'Without Operator', 'No recorded eliminations', 'Lost', '>0<',
  ]) expect(view).toContain(value)
})

test('a known buy-end holder stays separate from later shooters and unlocated eliminations', () => {
  const shots = [
    { agent: 'Echo', point: null, second: 12 },
    { agent: 'Reef', point: a.cast!.point, second: 23 },
  ]
  const round: Evidence = { ...a, round: { ...a.round, inventory: 'with', holders: ['Orbit'], shots } }
  const view = render([round, b])
  for (const value of ['With Operator', 'Orbit', 'Echo, 12.0 s after buy', 'Position missing', 'Reef, 23.0 s after buy']) {
    expect(view).toContain(value)
  }
})
