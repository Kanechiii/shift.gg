import { practice, rankedPractice } from './contrast'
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

test('counterexamples link both sides of a drop and never count an unobserved cast', () => {
  const finding = questions(demo).counter
  expect(finding.answer).toContain('9 of 30 earlier')
  expect(finding.answer).toContain('3 of 10 latest')
  const rows = finding.link?.group?.rows
  expect(rows).toHaveLength(12)
  expect(rows).toEqual(demo.rows.filter((e) =>
    e.state === (e.round.date === '2026-11-16' ? 'Inside area' : 'Elsewhere'),
  ))
})

test('counterexamples reverse on a rise and never invent a change within the earlier range', () => {
  const rise = questions(sample([...earlier, ...game(3, 10)])).counter
  expect(rise.answer).toContain('14 of 20 earlier')
  expect(rise.answer).toContain('0 of 10 latest')
  expect(rise.link?.group?.rows).toHaveLength(14)
  expect(rise.link?.group?.rows.every((e) => e.round.session !== 3 && e.state === 'Inside area')).toBe(true)
  const stable = questions(sample([...earlier, ...game(3, 7)])).counter
  expect(stable.answer).toContain('within')
  expect(stable.link).toBeUndefined()
  const none = questions(sample([...game(1, 10), ...game(2, 10), ...game(3, 0)])).counter
  expect(none.link).toBeUndefined()
  expect(none.advice).toMatch(/another game/)
})

test('counterexamples need a supported automatic comparison', () => {
  for (const s of [sample(earlier), sample(three, [0, 0]), sample([...earlier, ...game(3, 5)]),
    sample([...earlier, ...game(3, 1, 3)]), sample(three.map((r) => ({ ...r, startedAt: null })))]) {
    const finding = questions(s).counter
    expect(finding.answer).not.toMatch(/above|below|higher|lower|\d+ of /)
    expect(finding.link).toBeUndefined()
  }
  expect(questions(demo, true).counter.answer).toMatch(/exploratory/i)
})

test('confidence explains coverage, sample size and sensitivity without assigning a probability', () => {
  const finding = questions(demo).confidence
  expect(finding.answer).toContain('4 of 4 games')
  expect(finding.answer).toContain('40 of 44')
  expect(finding.answer).toContain('0 missing')
  expect(finding.advice).toMatch(/one cast/i)
  expect(finding.answer).not.toMatch(/%|predict|probab/i)
  expect(finding.link?.group?.rows).toEqual(demo.rows.filter((r) => r.cast?.point))
  const fragile = questions(sample([...earlier, ...game(3, 5)])).confidence
  expect(fragile.advice).toContain('could change')
  const empty = analyze(fictional, { ...defaults(fictional), matches: [] })
  expect(questions(empty).confidence.answer).not.toMatch(/0 of 0|NaN/)
  expect(questions(demo, true).confidence.link).toBeUndefined()
})

test('confidence counts every weak game and gap even when one blocker takes precedence', () => {
  const lost = { ...game(3, 1, 11)[10], casts: [{ ...seed.casts[0], point: null }] }
  const rows = [...game(1, 1, 1), ...game(2, 8), ...game(3, 3), lost]
  const q = questions(sample(rows))
  expect(q.confidence.answer).toContain('2 of 3 games')
  expect(q.confidence.answer).toContain('1 missing')
  expect(q.confidence.advice).toContain('Small sample')
  expect(q.confidence.link?.group?.rows.map((e) => e.round.key)).toEqual(['1-0', '3-10'])
  expect(q.counter.link).toBeUndefined()
})

test('quality links the entire shortfall and distinguishes no event, missing position and exclusion', () => {
  const rows = game(1, 6)
  rows[1].issue = 'Uncertain roster'
  rows[5].casts = []
  rows[7].casts[0].point = null
  const finding = questions(sample(rows)).quality
  expect(finding.answer).toContain('7 of 9')
  expect(finding.answer).toContain('1 excluded')
  expect(finding.answer).toContain('1 without a recorded cast')
  expect(finding.answer).toContain('1 missing')
  expect(finding.link?.group?.rows.map((e) => e.round.number)).toEqual([2, 6, 8])
  expect(questions(sample(three)).quality.link).toBeUndefined()
  expect(questions(sample(rows.map((r) => ({ ...r, issue: 'Missing round boundary' })))).quality.answer)
    .toContain('10 excluded')
})

test('each other match contributes one share even across restarts, excluding the entire latest match', () => {
  const series = (match: string, session: number, hits: number) =>
    game(session, hits).map((r) => ({ ...r, match }))
  const s = sample([
    ...series('first', 1, 6), ...series('first', 2, 8), ...series('next', 3, 6),
    ...series('last', 4, 9), ...series('last', 5, 7),
  ])
  const finding = questions(s).matches
  expect(finding.answer).toContain('70%')
  expect(finding.answer).toContain('2 other matches')
  expect(finding.answer).toContain('0 higher, 1 tied, 1 lower')
  const linked = finding.link?.group?.rows
  expect(linked).toHaveLength(30)
  expect(linked?.every((e) => e.round.match !== 'last')).toBe(true)
  expect(questions(demo).matches.answer).toContain('3 higher, 0 tied, 0 lower')
})

test('games from one match cannot provide independent cross-match support', () => {
  for (const s of [sample(three), sample(three.map((r) => ({ ...r, match: r.session === 3 ? 'last' : 'one' })))]) {
    const finding = questions(s).matches
    expect(finding.answer).toMatch(/two other matches/)
    expect(finding.link).toBeUndefined()
  }
  expect(questions(demo, true).matches.link).toBeUndefined()
  expect(questions(sample([...earlier, ...game(3, 5)])).matches.link).toBeUndefined()
})

test('timing variation uses separate game medians at displayed precision and keeps the latest out', () => {
  const shifted = (second: number) => sample(three.map((r) => ({
    ...r,
    casts: [{ ...r.casts[0], second: [0, 1, 4, second][r.session!] }],
  })))
  const late = questions(shifted(9)).consistency
  expect(late.answer).toContain('9.0 s')
  expect(late.answer).toContain('later than')
  expect(late.answer).toContain('1.0–4.0 s')
  expect(questions(shifted(4.04)).consistency.answer).toContain('within')
  expect(questions(shifted(0)).consistency.answer).toContain('earlier than')
  expect(questions(sample([...earlier, ...game(3, 1, 3)])).consistency.answer).not.toContain('game medians')
})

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
  expect(focus.headline).toContain('3 of 10')
  expect(focus.headline).toContain('below')
  expect(focus.headline).toContain('60–80%')
  expect(focus.coverage).toContain('40 of 44')
  expect(focus.coverage).toContain('4 games')
  expect(focus.link).toMatchObject({ label: 'Review the 7 exceptions', state: 'Elsewhere' })
  expect(reviewFocus(sample([...earlier, ...game(3, 10)])).link).toMatchObject({
    label: 'Review the 10 repeats',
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
    '0 of 0',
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

test('loadout comparisons count both known groups within the same match and disclose small groups', () => {
  expect(questions(demo).loadout.answer).toContain('0 higher, 0 tied, 4 lower')
  expect(questions(demo).loadout.advice).toContain('Small')
  const rows = game(1, 6).map((r, i): Round => ({
    ...r,
    match: ['a', 'a', 'b', 'b', 'c', 'c', 'd', 'd', 'e', 'e'][i],
    loadout: i === 9 ? null : i % 2 || i === 8 ? 200 : 0,
    inventory: i === 7 ? 'unknown' : [1, 2, 3, 4, 7].includes(i) ? 'with' : 'without',
  }))
  // One higher, one tie, one lower. The last two matches lack a known group each.
  const finding = questions(sample(rows)).loadout
  expect(finding.answer).toContain('1 higher, 1 tied, 1 lower')
  expect(finding.link?.group?.rows.map((e) => e.round.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 9])
})

test('pooled inventory cannot stand in for a comparison within matches', () => {
  const rows = game(1, 6).map((r, i) => ({ ...r, match: i < 5 ? 'low' : 'high', loadout: i < 5 ? 0 : 200 }))
  const finding = questions(sample(rows)).loadout
  expect(finding.answer).toMatch(/fewer than two matches/i)
  expect(finding.answer).not.toMatch(/higher|lower|caused/)
  expect(finding.link?.group?.rows).toHaveLength(10)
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
  expect(q.loadout.answer).toContain('12 of 21')
  expect(q.loadout.answer).toContain('2 of 21')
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
  expect(q.loadout.answer).not.toContain('0 of 0')
})

test('ranked practice opens up to three distinct pairs in order and preserves the first suggestion', () => {
  const s = sample([...three].reverse())
  const before = JSON.stringify(s)
  const plans = rankedPractice(s)
  expect(plans.map((p) => p.rows.map((e) => e.round.key))).toEqual([
    ['1-3', '3-3'], ['1-4', '3-4'], ['1-5', '3-5'],
  ])
  expect(plans[0]).toEqual(practice(s))
  const priority = questions(s).priority
  expect(priority.link?.group?.rows).toEqual(plans.flatMap((p) => p.rows))
  expect(priority.answer).toContain('G1 R4')
  expect(priority.answer).toContain('G3 R6')
  expect(priority.advice).toContain('2 s')
  expect(JSON.stringify(s)).toEqual(before)
})

test('ranked practice uses the closest remaining times, including ties in reverse time order', () => {
  const rows = three.map((r) => {
    const seconds = r.session === 3 ? [0, 0, 0, 8, 4, 12] : [10, 4.2, 4.1]
    const second = r.session === 2 ? 90 : seconds[r.number - 1] ?? (r.session === 3 ? 40 : 80)
    return { ...r, casts: [{ ...r.casts[0], second }] }
  })
  const plans = rankedPractice(sample(rows))
  expect(plans.map((p) => p.rows.map((e) => e.round.key))).toEqual([
    ['1-2', '3-4'], ['1-0', '3-3'],
  ])
})

test('ranked practice is unavailable for unreliable samples or unmatched times', () => {
  const isolated = three.map((r) => ({
    ...r, casts: [{ ...r.casts[0], second: r.session === 3 ? 2.01 : 0 }],
  }))
  expect(questions(sample(isolated)).priority.answer).toContain('2 s')
  const lost = { ...game(3, 1, 11)[10], casts: [{ ...seed.casts[0], point: null }] }
  for (const s of [sample(earlier), sample([...three, lost]), sample(three, [0, 0]), sample(isolated),
    sample([...earlier, ...game(3, 5)]), sample([...earlier, ...game(3, 2, 4)])]) {
    expect(rankedPractice(s)).toEqual([])
    expect(questions(s).priority.link).toBeUndefined()
  }
  expect(questions(demo, true).priority.link).toBeUndefined()
})

test('practice prompts describe the observed order and direct a fragile comparison back to review', () => {
  expect(practice(demo)?.prompt).toMatch(/earlier inside.*latest outside/i)
  expect(practice(sample([...earlier, ...game(3, 10)]))?.prompt).toMatch(/earlier outside.*latest inside/i)
  expect(practice(sample([...earlier, ...game(3, 7)]))?.prompt).toMatch(/two repeats/i)
  const fragile = questions(sample([...earlier, ...game(3, 5)]))
  expect(fragile.priority.advice).toContain('another game')
  expect(fragile.priority.link).toBeUndefined()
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
  expect(q.answer).toContain('tied at 2 of 5')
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
