import { practice } from './contrast'
import { loadoutGroups } from './scouting'
import { reviewFocus, questions } from './questions'
import { expect, test } from 'vitest'
import { analyze, defaults } from './analyze'
import { fictional } from './fictional'
import type { Round, XY } from './model'
import { assess, splitGames } from './periods'

const seed = fictional.rounds[0]
function game(session: number, hits: number, total = 10): Round[] {
  return Array.from({ length: total }, (_, i) => {
    const point: XY = i < hits ? [0, 0] : [25, 0]
    return {
      ...seed,
      key: session + '-' + i,
      session,
      startedAt: session * 100,
      number: i + 1,
      casts: [{ ...seed.casts[0], second: i, point }],
    }
  })
}
function sample(rounds: Round[], manual: XY | null = null) {
  const review = { ...fictional, rounds }
  return analyze(review, { ...defaults(review), manual })
}
const demo = analyze(fictional, defaults(fictional))
const earlier = [...game(1, 6), ...game(2, 8)]
const three = [...earlier, ...game(3, 3)]

test('test one latest cast against a fixed, rounded earlier range without altering the sample', () => {
  const before = JSON.stringify(demo)
  expect(assess(demo)).toMatchObject({ level: 'review', check: { low: 20, high: 40, changes: false } })
  expect(JSON.stringify(demo)).toBe(before)
  for (const hits of [5, 6, 8, 9]) {
    expect(assess(sample([...earlier, ...game(3, hits)]))).toMatchObject({
      level: 'sensitive',
      check: { changes: true },
    })
  }
  expect(assess(sample([...earlier, ...game(3, 0)])).check).toMatchObject({ low: 0, high: 10 })
  expect(assess(sample([...earlier, ...game(3, 10)])).check).toMatchObject({ low: 90, high: 100 })
})

test('manual, unordered, single and missing latest samples do not acquire a sensitivity result', () => {
  const latest = game(3, 2).map((r) => ({ ...r, casts: [{ ...r.casts[0], point: null }] }))
  const manual = assess(sample(three, [10, 10]))
  expect(manual.level).toBe('manual')
  expect(manual.check).toBeNull()
  for (const rows of [
    game(1, 7),
    earlier,
    [...earlier, ...latest],
    three.map((r) => ({ ...r, startedAt: null })),
  ]) {
    expect(assess(sample(rows))).toMatchObject({ level: 'unavailable', check: null })
  }
})

test('thin games and unreliable origins block practice even if pooled counts look sufficient', () => {
  expect(assess(sample([...game(1, 1, 1), ...game(2, 8), ...game(3, 3)])).level).toBe('thin')
  const lost = { ...game(3, 1, 11)[10], casts: [{ ...seed.casts[0], point: null }] }
  expect(assess(sample([...three, lost])).level).toBe('gaps')
  expect(assess(sample([...three, { ...lost, casts: [] }])).level).toBe('review')
  expect(assess(sample([...three, { ...lost, issue: 'Unavailable' }])).level).toBe('review')
})

test('focus chooses the latest exceptions or repeats, and reports coverage separately from area use', () => {
  const focus = reviewFocus(demo)
  expect(focus.headline).toContain('3/10')
  expect(focus.headline).toContain('below')
  expect(focus.headline).toContain('60–80%')
  expect(focus.coverage).toContain('40/44')
  expect(focus.coverage).toContain('4 games')
  expect(focus.link).toMatchObject({ label: 'Open 7 exceptions', state: 'Elsewhere' })
  expect(reviewFocus(sample([...earlier, ...game(3, 10)])).link).toMatchObject({
    label: 'Open 10 repeats',
    state: 'Inside area',
  })
  const within = reviewFocus(sample([...earlier, ...game(3, 7)]))
  expect(within.headline).toContain('within')
  expect(within.link?.state).toBeUndefined()
})
test('withhold the automatic focus and its shortcut for exploratory or inconclusive cases', () => {
  for (const s of [
    sample(three, [0, 0]),
    sample(earlier),
    sample([...earlier, ...game(3, 5)]),
    sample([...earlier, ...game(3, 2, 4)]),
  ]) {
    const focus = reviewFocus(s)
    expect(focus.link).toBeUndefined()
    expect(focus.headline).not.toMatch(/above|below|within/)
    expect(focus.reason).toBeTruthy()
  }
  expect(reviewFocus(sample(game(1, 2).map((r) => ({ ...r, issue: 'Unavailable' })))).coverage).not.toContain(
    '0/0',
  )
})

test('timing spread uses the period median and distances keep the unchanged earlier centre', () => {
  const rounds = [...game(1, 4, 4), ...game(2, 3, 4)]
  const coords: XY[] = [
    [0, 0],
    [0, 0],
    [1, 0],
    [0, 0],
    [3, 4],
    [0, 2],
    [0, 0],
    [10, 0],
  ]
  rounds.forEach((r, i) => {
    r.casts[0].point = coords[i]
    r.casts[0].second = [0, 1, 3, 12, 0, 2, 4, 6][i]
  })
  const p = splitGames(sample(rounds))!
  expect(p.earlier).toMatchObject({ median: 2, timeSpread: 1.5, distance: 0 })
  expect(p.latest).toMatchObject({ median: 3, timeSpread: 2, distance: 3.5 })
  const distance = questions(sample(rounds)).consistency.answer.split('Median distance')[1]
  expect(distance).toMatch(/earlier.*placed.*0\.0 m.*latest.*3\.5 m/i)
  expect(distance).not.toContain('→')
  const one = splitGames(sample([...rounds.slice(0, 5), { ...rounds[5], casts: [] }]))!
  expect(one.latest).toMatchObject({ median: 0, timeSpread: null, distance: 5 })
  expect(one.latest.points).toHaveLength(1)
})

test('loadout groups include every selected round, keep median ties together and separate unknown inventory', () => {
  const { cutoff, groups } = loadoutGroups(demo)
  expect(cutoff).toBe(13800)
  expect(groups.map((g) => g.rows.length)).toEqual([21, 23])
  expect(groups[0].possession).toEqual({ yes: 12, known: 21, total: 21 })
  expect(groups[1].possession).toEqual({ yes: 2, known: 21, total: 23 })
  expect(groups[0].outcomes.with).toEqual({ yes: 6, known: 12, total: 12 })
  expect(groups[1].outcomes.without).toEqual({ yes: 12, known: 19, total: 19 })
  expect(groups[1].rows.every((e) => e.round.loadout! >= 13800)).toBe(true)
  expect(new Set(groups.flatMap((g) => g.rows))).toEqual(new Set(demo.rows))
})
test('unknown loadouts never become zeroes or losses and cast exclusions do not change possession', () => {
  const rows = game(1, 5, 5).map((r, i): Round => ({
    ...r,
    issue: 'Missing ability',
    loadout: [0, 0, 50, 60, null][i],
    won: i === 0 ? null : false,
    inventory: i === 1 ? 'unknown' : 'with',
  }))
  const { groups, cutoff } = loadoutGroups(sample(rows))
  expect(cutoff).toBe(25)
  expect(groups.map((g) => g.rows.length)).toEqual([2, 2, 1])
  expect(groups[0].outcomes.with).toEqual({ yes: 0, known: 0, total: 1 })
  expect(groups[0].possession).toEqual({ yes: 1, known: 1, total: 2 })
  expect(groups[2].label).toBe('Unknown loadout')
  const missing = loadoutGroups(sample(rows.map((r) => ({ ...r, loadout: null }))))
  expect(missing.cutoff).toBeNull()
  expect(missing.groups.map((g) => g.label)).toEqual(['Unknown loadout'])
  const tied = loadoutGroups(sample(rows.map((r) => ({ ...r, loadout: 0 }))))
  expect(tied.cutoff).toBe(0)
  expect(tied.groups).toHaveLength(1)
})

test('new questions give the correct samples for timing, sensitivity and loadout evidence', () => {
  const q = questions(demo)
  expect(q.sensitivity.answer).toContain('20–40%')
  expect(q.sensitivity.answer).toContain('60–80%')
  expect(q.sensitivity.link?.group?.rows).toEqual(
    demo.rows.filter((r) => r.round.date === '2026-11-16' && r.cast?.point),
  )
  expect(q.consistency.answer).toContain('30 earlier')
  expect(q.consistency.answer).toContain('10 latest')
  expect(q.consistency.link?.group?.rows).toHaveLength(40)
  expect(q.loadout.answer).toContain('12/21')
  expect(q.loadout.answer).toContain('2/21')
  expect(q.loadout.link?.group?.rows).toHaveLength(42)
  expect(q.loadout.link?.group?.rows.every((e) => e.round.inventory !== 'unknown')).toBe(true)
  expect(q.loadout.answer).not.toMatch(/cause|likely|buy more/i)
})
test('questions keep unknown and manual comparisons out of conclusions', () => {
  for (const s of [sample(three, [0, 0]), sample(game(1, 3))]) {
    const q = questions(s)
    expect(q.sensitivity.link).toBeUndefined()
    expect(q.consistency.link).toBeUndefined()
    expect(q.sensitivity.answer).not.toMatch(/above|below|unchanged/)
  }
  const sparse = questions(sample([...earlier, ...game(3, 1, 1)]))
  expect(sparse.consistency.answer).toContain('unavailable')
  expect(sparse.sensitivity.advice).toContain('Small sample')
  const q = questions(sample(three.map((r) => ({ ...r, loadout: null }))))
  expect(q.loadout.answer).toContain('unavailable')
  expect(q.loadout.link).toBeUndefined()
  expect(q.loadout.answer).not.toContain('0/0')
})

test('practice chooses the closest times and breaks exact ties with the earliest earlier round', () => {
  const plan = practice(demo)!
  expect(plan.rows.map((e) => [e.round.date, e.round.number, e.state, e.cast?.second])).toEqual([
    ['2026-11-02', 4, 'Inside area', 14.6],
    ['2026-11-16', 20, 'Elsewhere', 14.6],
  ])
  expect(plan.prompt).toMatch(/outside/i)
  const rise = practice(sample([...earlier, ...game(3, 10)]))!
  expect(rise.rows.map((e) => e.state)).toEqual(['Elsewhere', 'Inside area'])
  const within = practice(sample([...earlier, ...game(3, 7)]))!
  expect(within.rows.map((e) => e.state)).toEqual(['Inside area', 'Inside area'])
  expect(within.prompt).toMatch(/repeat/i)
})

test('practice requires reliable evidence and a real match within two seconds, including zero time', () => {
  for (const s of [
    sample(three, [0, 0]),
    sample(earlier),
    sample([...earlier, ...game(3, 5)]),
    sample([...earlier, ...game(3, 0, 4)]),
  ]) {
    expect(practice(s)).toBeNull()
  }
  const isolated = (delay: number) =>
    three.map((r) => ({ ...r, casts: [{ ...r.casts[0], second: r.session === 3 ? delay : 0 }] }))
  expect(practice(sample(isolated(2.01)))).toBeNull()
  expect(practice(sample(isolated(2)))?.rows[0].cast?.second).toBe(0)
})

test('equal timing gaps keep the earliest round despite fractional second subtraction', () => {
  const rows = three.map((r) => ({
    ...r,
    casts: [{ ...r.casts[0], second: r.session === 3 ? 0.2 : r.number === 1 ? 0.1 : 0.3 }],
  }))
  expect(practice(sample(rows))?.rows[0].round.key).toBe('1-0')
})

test('sensitivity describes a bounded change when every cast is on the same side', () => {
  const outside = questions(sample([...earlier, ...game(3, 0)])).sensitivity
  const inside = questions(sample([...earlier, ...game(3, 10)])).sensitivity
  expect(outside.answer).toContain('0–10%')
  expect(inside.answer).toContain('90–100%')
  for (const result of [outside, inside]) expect(result.answer).toMatch(/at most one/i)
})

test('a pooled sample cannot hide a small game in the area and range comparisons', () => {
  const s = sample([...game(1, 1, 1), ...game(2, 12, 20), ...game(3, 4, 12)])
  expect(assess(s).level).toBe('thin')
  const q = questions(s)
  expect(q.variation.answer).toContain('60–100%')
  for (const finding of [q.area, q.variation, q.consistency, q.sensitivity])
    expect.soft(finding.advice).toContain(assess(s).reason)
  expect(reviewFocus(s).link).toBeUndefined()
  expect(practice(s)).toBeNull()
  expect(splitGames(s)?.small).toBe(true)
})

test('comparisons flag unreliable positions even with ten reliable casts per game', () => {
  const lost = { ...game(3, 1, 11)[10], casts: [{ ...seed.casts[0], point: null }] }
  const s = sample([...three, lost])
  expect(assess(s).level).toBe('gaps')
  const q = questions(s)
  for (const finding of [q.area, q.variation, q.consistency, q.sensitivity])
    expect.soft(finding.advice).toContain(assess(s).reason)
  expect(reviewFocus(s).link).toBeUndefined()
  expect(practice(s)).toBeNull()
})

test('tied timing bands open all leaders in round order and omit nonleaders', () => {
  const rounds = game(1, 5, 5)
  const times = [15, 5, 21, 15, 5]
  rounds.forEach((r, i) => {
    r.casts[0].second = times[i]
  })
  const q = questions(sample(rounds)).timing
  expect(q.answer).toContain('tied at 2/5')
  expect(q.link?.group?.rows.map((e) => e.round.number)).toEqual([1, 2, 4, 5])
  expect(q.link?.band).toBeUndefined()
  const tie = questions(sample(rounds.filter((r) => r.number !== 3))).timing
  expect(tie.link?.group?.rows).toHaveLength(4)
})

test('possession comparison opens both denominators without missing positions or unknown inventory', () => {
  const q = questions(demo).inventory
  const rows = q.link?.group?.rows
  expect(rows?.length).toBe(demo.groups.with.qualified + demo.groups.without.qualified)
  expect(rows?.map((e) => e.round.key)).toEqual(
    demo.rows.filter((e) => e.cast?.point && e.round.inventory !== 'unknown').map((e) => e.round.key),
  )
  expect(rows?.filter((e) => e.round.inventory === 'with')).toHaveLength(13)
  expect(rows?.filter((e) => e.round.inventory === 'without')).toHaveLength(25)
})
