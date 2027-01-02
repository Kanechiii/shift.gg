import { testGrid } from './floor.fixture'
import { expect, test } from 'vitest'
import { analyze, defaults, gameKey } from './analyze'
import { matchReview, teams } from './fictional'
import { carrierCoverage, carrierHistory, insideRows, operatorAdvice, operatorFinding, operatorMatrix, operatorUse, readOperator, tiedRows } from './operator'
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
  const finding = operatorFinding(use, false)
  expect(finding.headline).toBe('10 of 14 Operator eliminations came from a 5 m circle near Site A')
  expect(finding.timing).toContain('9 of those 10 came in the first 20 s after buying ended.')
  expect(finding.timing).toContain('10 rounds at this spot')
  expect(finding.timing).toContain('14 of 44')
  expect(operatorAdvice(use).running).toContain('12 of 14')
})

test('the repeated circle and the whole site have different counts on Meridian attack', () => {
  const use = readOperator(matchReview, { ...start, side: 'attacker', matches: ['S1', 'S4'] })
  expect(operatorFinding(use, false).headline).toBe('2 of 5 Operator eliminations came from a 5 m circle near Site B')
  expect(insideRows(use)).toHaveLength(2)
  expect(operatorMatrix(use, false)).toMatchObject({
    count: 5, areas: expect.arrayContaining([expect.objectContaining({ label: 'Site B', count: 3 })]),
  })
})

test('one elimination has a location and a time, with no claim that it repeats', () => {
  const use = readOperator(matchReview, { ...start, map: 'Basin', side: 'attacker', matches: ['S1'] })
  expect([use.shots.length, use.readable, use.repeats, use.center, use.window]).toEqual([1, 11, false, null, null])
  const finding = operatorFinding(use, false)
  expect(finding.headline).toBe('1 Operator elimination at Site A')
  expect(finding.timing).toContain('7.6 s after buying ended.')
  expect(finding.timing).toContain('1 of 11')
  expect(finding.timing).toContain('Small sample')
  expect(operatorAdvice(use).facing).toContain('Too few')
  expect(operatorAdvice(use).running).toContain('1 round')
})

test('a readable zero differs from unknown weapons and excluded rounds', () => {
  const zero = readOperator(sample([[], [], null]), start)
  const unknown = readOperator(sample([null]), start)
  const absent = readOperator(sample([[]], { issue: 'Missing round boundary' }), start)
  expect(operatorFinding(zero, false).headline).toBe('No Operator eliminations recorded')
  expect(operatorFinding(zero, false).timing).toContain('2 readable rounds')
  expect(operatorFinding(zero, false).timing).toContain('1 round without readable weapon data')
  expect(operatorFinding(unknown, false).headline).toBe('No readable Operator records')
  expect(operatorFinding(absent, false).headline).toBe('No eligible Operator rounds')
  expect(zero.held).toBe(3)
  expect(zero.window).toBeNull()
})

test('missing positions never remove timing or count against a marked circle', () => {
  const unlocated = { ...shot(1, 20), point: null }
  const use = readOperator(sample([[unlocated], [unlocated], [shot(100, 40)]]), start)
  expect(operatorFinding(use, false).headline).toContain('1 of 3 Operator eliminations has a known position')
  expect(operatorFinding(use, false).timing).toContain('2 of 3 came from 20 s to under 40 s')
  const none = readOperator(sample([[unlocated]]), start)
  expect(operatorFinding(none, false).headline).toBe('1 Operator elimination without a position')
  expect(operatorFinding(none, false).timing).toContain('20 s after buying ended')
  const partial = readOperator(sample([[shot(1, 40)], [shot(2, 40)], [unlocated]]), start)
  expect(operatorFinding(partial, false).headline).toContain('2 of 2 located Operator eliminations')
  expect(operatorFinding(partial, false).timing).toContain('2 of those 2 came at 40 s or later')
  expect(operatorFinding(partial, false).timing).toContain('1 of 3 without a position')
})

test('tied times preserve each leading band and open their distinct rounds together', () => {
  const use = readOperator(sample([[shot(2, 0), shot(1, 20)], [shot(1, 19.9)], [shot(2, 39.9)], [shot(2, 40)]]), start)
  expect(use.window).toBeNull()
  expect(operatorFinding(use, false).timing).toContain('Under 20 s and 20 to <40 s tied at 2 of 5 each')
  expect(tiedRows(use).map((r) => r.round.number)).toEqual([1, 2, 3])
  expect(use.bands.map((b) => b.count)).toEqual([2, 2, 1])
  expect(tiedRows(readOperator(sample([[]]), start))).toEqual([])
})

test('a multi-elimination round is not repeated evidence, even with many shots', () => {
  const use = readOperator(sample([Array.from({ length: 10 }, () => shot(0))]), start)
  expect([use.repeats, use.small, use.window]).toEqual([false, true, null])
  expect(insideRows(use)).toHaveLength(1)
  expect(operatorFinding(use, false).headline).toContain('10 Operator eliminations in 1 round')
  expect(operatorAdvice(use).running).toContain('1 round')
  expect(operatorAdvice(use).facing).toContain('Too few')
})

test('location, time and carrier advice each require their own supporting sample', () => {
  const missing = readOperator(sample(Array.from({ length: 10 }, () => [{ ...shot(0, 40), point: null }])), start)
  expect(operatorFinding(missing, false).headline).toBe('No positions for 10 Operator eliminations')
  expect(operatorAdvice(missing).facing).toContain('40 s or later')
  expect(operatorAdvice(missing).running).toContain('10 of 10')
  const review = sample(Array.from({ length: 10 }, () => [shot(0)]))
  for (const round of review.rounds.slice(1)) round.holders = null
  const use = readOperator(review, start)
  expect(operatorAdvice(use).running).not.toContain('Vesper')
  expect(operatorFinding({ ...use, place: 'West lane' }, true).headline).toContain('a 5 m circle near West lane')
})

test('the clock for a small circle cannot stand in for all timed eliminations', () => {
  const absent = { ...shot(0, 40), point: null }
  const use = readOperator(sample([[shot(1)], [shot(2)], ...Array.from({ length: 8 }, () => [absent])]), start)
  expect(operatorFinding(use, false).timing).toContain('2 of those 2 came in the first 20 s')
  expect(operatorFinding(use, false).timing).toContain('Small position sample')
  expect(operatorAdvice(use).facing).toContain('8 of 10 came at 40 s or later')
})

test('an elimination immediately before a band boundary stays on the earlier side', () => {
  for (const edge of [20, 40]) {
    const use = readOperator(sample([[shot(1, edge - .0001)]]), start)
    expect(operatorFinding(use, false).timing).toContain(`<${edge} s after buying ended`)
  }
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

test('carrier shares disclose missing holders and multiple carriers in the same round', () => {
  const review = sample([[], [], [], [], []])
  review.rounds[0].holders = ['Vesper', 'Orbit']
  review.rounds[1].holders = ['Orbit']
  review.rounds[2].holders = null
  Object.assign(review.rounds[3], { inventory: 'without', holders: [] })
  Object.assign(review.rounds[4], { inventory: 'unknown', holders: null })
  const use = readOperator(review, start)
  expect([use.held, use.present]).toEqual([2, 3])
  expect(use.holders.map((h) => [h.label, h.count])).toEqual([['Orbit', 2], ['Vesper', 1]])
  expect(carrierCoverage(use)).toBe('Carriers known in 2 of 3 rounds with an Operator. A round can include several carriers.')
  const one = readOperator(sample([[]]), start)
  expect(carrierCoverage(one)).toBe('Carriers known in 1 of 1 round with an Operator.')
})

test('a few multi-elimination rounds do not turn a minority of rounds into a practice priority', () => {
  const burst = Array.from({ length: 4 }, () => shot(0))
  const use = readOperator(sample([burst, burst, ...Array.from({ length: 8 }, (_, i) => [shot(20 + i * 10)])],
    { holders: null }), start)
  expect(use.repeats).toBe(true)
  expect(operatorFinding(use, false).headline).toContain('8 of 16')
  const advice = operatorAdvice(use)
  expect(advice.facing).toContain('2 of 10 rounds')
  expect(advice.facing).not.toContain('Practise clearing')
  expect(advice.running).not.toContain('Rehearse')
})

test('Operator matrix counts eliminations by agent, location and buy-end time, opening each round once per cell', () => {
  const site = (second: number): Shot => ({ agent: 'Orbit', point: testGrid(5, 4), second })
  const review = sample([
    [site(0), site(19.999), site(20), shot(0)],
    [site(39.999), site(40)],
    [{ ...site(12), point: null }],
    null,
    [site(2)],
  ])
  review.rounds[4].issue = 'Missing round boundary'
  const use = readOperator(review, start)
  expect(use.holders.map((h) => h.label)).toEqual(['Vesper'])
  const all = operatorMatrix(use, false)
  expect(all.agents).toEqual(['Orbit', 'Vesper'])
  expect([all.count, all.rounds]).toEqual([7, 3])
  expect(all.areas.map((a) => a.label)).toEqual(['Site A', 'West', 'Position missing'])
  const selected = operatorMatrix(use, false, 'Orbit')
  expect([selected.count, selected.rounds]).toEqual([6, 3])
  const [area, missing] = selected.areas
  expect(area).toMatchObject({ label: 'Site A', count: 5, rounds: 2, small: true })
  expect(area.cells.map((c) => c.count)).toEqual([2, 2, 1])
  expect(area.cells.map(c => c.shots.map(s => s.second))).toEqual([[0, 19.999], [20, 39.999], [40]])
  expect(area.cells.map((c) => c.rows.map((e) => e.round.number))).toEqual([[1], [1, 2], [2]])
  expect(missing.label).toBe('Position missing')
  expect(missing.cells.map((c) => c.count)).toEqual([1, 0, 0])
  expect(missing.cells[0].rows[0].round.number).toBe(3)
})

test('Operator matrix keeps inventory independent and weights the loadout median by distinct rounds', () => {
  const review = sample([[shot(0), shot(1)], [shot(2)], [shot(1)], [], null])
  Object.assign(review.rounds[0], { inventory: 'without', holders: [], loadout: 12000 })
  Object.assign(review.rounds[1], { inventory: 'unknown', holders: null, loadout: null })
  review.rounds[2].loadout = 20000
  const use = readOperator(review, start)
  expect(operatorMatrix(use, false)).toMatchObject({
    count: 4, rounds: 3, missingInventory: 1, knownLoadout: 2, loadout: 16000,
  })
  expect(operatorMatrix(use, false, 'Vesper', 'unknown')).toMatchObject({
    count: 1, rounds: 1, missingInventory: 1, knownLoadout: 0, loadout: null,
  })
  expect(operatorMatrix(use, false, '', 'without')).toMatchObject({ count: 2, rounds: 1 })
  expect(operatorMatrix(use, false, 'Orbit', 'with')).toMatchObject({ count: 0, rounds: 0, areas: [] })
})

test('Operator matrix uses the marked circle for unnamed local positions, never fictional map labels', () => {
  const use = readOperator(sample([[shot(1)], [shot(2)], [shot(25)]]), start)
  expect(operatorMatrix(use, true).areas.map((a) => [a.label, a.count])).toEqual([
    ['Marked circle', 2], ['Other positions', 1],
  ])
})

test('the fictional Site A matrix opens the exact early and middle elimination samples', () => {
  const matrix = operatorMatrix(readOperator(matchReview, start), false, 'Vesper')
  const area = matrix.areas.find((a) => a.label === 'Site A')!
  expect(area.cells.map((c) => c.count)).toEqual([9, 1, 0])
  expect(area.cells[1].rows.map((e) => e.round.number)).toEqual([15])
})

test('carrier history counts distinct rounds by game, independent of the shooter', () => {
  const { rows } = analyze(matchReview, start)
  const history = carrierHistory(rows)
  expect(history.map(g => g.holders.map(h => [h.label, h.count]))).toEqual([
    [['Vesper', 3]], [['Vesper', 2], ['Orbit', 1]], [['Vesper', 3], ['Wisp', 1]], [['Vesper', 4]],
  ])
  expect(history.map(g => g.unknownInventory.length)).toEqual([1, 0, 1, 0])
  expect(history.map(g => g.leader)).toEqual(Array(4).fill('Vesper'))
  expect(history[1].holders[1].rows[0].round.date).toBe('2026-11-06')
  expect(history[2].holders[1].rows[0].round.date).toBe('2026-11-12')
})

test('carrier history keeps shared possession, ties, missing holders and inventory separate', () => {
  const data = sample([[], [shot(4)], [], [], [], []])
  data.rounds[0].holders = ['Orbit', 'Wisp']
  data.rounds[1].holders = null
  Object.assign(data.rounds[2], { inventory: 'unknown', holders: null })
  Object.assign(data.rounds[3], { inventory: 'without', holders: [] })
  data.rounds[4].issue = 'Missing buy boundary'
  Object.assign(data.rounds[5], { session: 2, issue: 'Missing ability supplement' })
  const { rows } = analyze(data, start)
  const history = carrierHistory([...rows, rows[0]])
  expect(history).toHaveLength(2)
  const [a, b] = history
  expect(a.leader).toBeNull()
  expect([a.held, a.present]).toEqual([1, 2])
  expect(a.holders.map(h => [h.label, h.count])).toEqual([['Orbit', 1], ['Wisp', 1]])
  expect(a.holders[0].rows).toEqual(a.holders[1].rows)
  expect(a.unknownCarrier.map(e => e.round.number)).toEqual([2])
  expect(a.unknownInventory.map(e => e.round.number)).toEqual([3])
  expect(b.holders[0].rows.map(e => e.round.number)).toEqual([6])
})
