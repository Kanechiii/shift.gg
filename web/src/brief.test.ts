import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence, type Summary } from './analyze'
import { BriefRounds, BriefSummary } from './Brief'
import { practice } from './contrast'
import { matchReview } from './fictional'
import { sites } from './zones'
import type { Round, XY } from './model'
import { operatorUse } from './operator'
import { reviewFocus } from './questions'

// Put the generated shooter in the middle of the fictional site's painted rectangle.
const [left, top, width, height] = sites[0]
const siteCenter: XY = [left + width / 2, top + height / 2]
const f = defaults(matchReview)
const sample = analyze(matchReview, f)
const plan = practice(sample)
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
function summary(s: Summary, local = false) {
  return text(renderToStaticMarkup(createElement(BriefSummary, {
    s, f, team: 'North', span: 'Nov 2 – Nov 16, 2026', event: 'Autumn', local,
    focus: reviewFocus(s), periods: null, topic: 'area', finding: { answer: 'Utility answer', advice: 'Utility advice' },
    warnings: '', operator: operatorUse(s, f.map, local),
  })))
}

const row = (key: string, changes: Partial<Round>): Evidence => ({
  ...sample.rows[0], round: { ...sample.rows[0].round, issue: '', key, ...changes },
})
function rounds(marked: Evidence[], reasons: Record<string, string>, local = false, operator = true) {
  return renderToStaticMarkup(createElement(BriefRounds, { marked, reasons, local, operator, plan }))
}

test('the Operator brief shows its own sample and timing without a utility question or suggested pair', () => {
  const result = summary(sample)
  expect(result).toContain('Meridian Defense, Operator')
  expect(result).toContain('Fictional data')
  expect(result).toContain('North at Autumn')
  expect(result).toContain('Patch ' + f.patch)
  expect(result).toContain('4 matches')
  expect(result).toContain('Nov 2 – Nov 16, 2026')
  expect(result).toContain('10 of 14 Operator eliminations')
  expect(result).toContain('9 of those 10')
  expect(result).toContain('after buying ended')
  expect(result).toContain('40 s or more')
  expect(result).toContain('All recorded Operator eliminations after buying ended')
  expect(result).toContain('across 4 games')
  expect(result).not.toMatch(/[·•/]/)
  expect(result).not.toMatch(/Tripwire|cast|Utility|What changed/i)
  expect(plan).not.toBeNull()
  expect(rounds([], {})).toBe('')
  expect(rounds([], {}, false, false)).toContain('Suggested rounds to watch')
})

test('local briefs keep their privacy notice and do not use fictional sites', () => {
  const result = summary(sample, true)
  expect(result).toContain('Local data. Keep private')
  expect(result).not.toMatch(/Fictional data|Site A|[·•/]/)
})

test('an unreadable weapon and unknown inventory stay separate from a known empty round', () => {
  const unread = row('unknown', { inventory: 'unknown', holders: null, shots: null })
  const empty = row('empty', { inventory: 'without', holders: [], shots: [] })
  const result = summary(analyze({ ...matchReview, rounds: [unread.round, empty.round] }, f))
  expect(result).toContain('1 of 2 rounds with readable weapon data')
  expect(result).toContain('1 round with unknown inventory')
  expect(result).not.toMatch(/0 of 0|0%|40 s or more/)
  const marked = text(rounds([unread, empty], { unknown: 'Review gap', empty: 'Review absence' }))
  expect(marked).toMatch(/Review gap.*Weapon unreadable.*Inventory unknown/)
  expect(marked).toMatch(/Review absence.*No Operator elimination recorded.*No Operator at buy end/)
})

test('one marked round keeps every shooter, time, location and carrier without duplicating the round', () => {
  const multi = row('multi', { inventory: 'with', holders: ['Reef'], shots: [
    { agent: 'Vesper', second: 0, point: siteCenter },
    { agent: 'Orbit', second: 40, point: null },
  ] })
  const result = rounds([multi], { multi: 'Operator, 40 s or more' })
  expect(result.match(/data-testid="marked-round"/g)).toHaveLength(1)
  const line = text(result)
  expect(line).toContain('Operator, 40 s or more')
  expect(line).toMatch(/Elimination by Vesper.*0\.0 s after buy.*Site A/)
  expect(line).toMatch(/Elimination by Orbit.*40\.0 s after buy.*Position missing/)
  expect(line).toContain('Carrier at buy end Reef')
  expect(line).not.toMatch(/Cast time|Inside|Outside|origin|[·•/]/)
  const local = text(rounds([multi], { multi: 'Early timing' }, true))
  expect(local).toContain('X 22 m, Y 23 m')
  expect(local).not.toContain('Site A')
})

test('a mixed brief preserves the order and original utility cells for untagged marks', () => {
  const utility = plan!.rows[0]
  const carrier = row('carrier', { inventory: 'with', holders: ['Echo'], shots: [] })
  const result = text(rounds([utility, carrier], { carrier: 'Echo with Operator' }, false, false))
  expect(result).toMatch(/Cast time from round start.*Cast origin.*Operator at buy end.*14\.6 s.*Inside.*Site A.*Echo with Operator.*No Operator elimination recorded/)
  const reversed = text(rounds([carrier, utility], { carrier: 'Echo with Operator' }))
  expect(reversed).toMatch(/Echo with Operator.*Cast time from round start.*14\.6 s.*Inside/)
  expect(result + reversed).not.toMatch(/[·•/]/)
})

test('a mark keeps all carriers and the correct timing band when rounding near a boundary', () => {
  const pair = row('pair', { inventory: 'with', holders: ['Reef', 'Echo'], shots: [
    { agent: 'Vesper', second: 19.99, point: null },
  ] })
  const line = text(rounds([pair], { pair: 'Under 20 s' }))
  expect(line).toMatch(/Elimination by Vesper.*&lt;20\.0 s after buy.*Position missing/)
  expect(line).toContain('Carriers at buy end Reef, Echo')
})

test('an unidentified carrier stays distinct from missing inventory and excluded rounds', () => {
  const carrier = row('carrier', { inventory: 'with', holders: null, shots: null })
  const excluded = row('other', { issue: 'Missing round boundary', holders: ['Vesper'],
    shots: [{ agent: 'Orbit', point: siteCenter, second: 9 }] })
  const result = summary(analyze({ ...matchReview, rounds: [carrier.round, excluded.round] }, f))
  expect(result).toContain('No readable Operator records')
  expect(result).toContain('1 excluded')
  expect(result).not.toMatch(/No Operator eliminations recorded|Vesper|Orbit|40 s or more|0%/)
  const marked = text(rounds([carrier, excluded], { carrier: 'Check carrier', other: 'Review gap' }))
  expect(marked).toMatch(/Check carrier.*Operator held at buy end.*Holder unknown.*Review gap.*Excluded/)
  expect(marked).not.toMatch(/Vesper|Orbit|Inventory unknown|Site A/)
})

test('buy-end possession counts a round once and discloses unidentified or overlapping carriers', () => {
  const rounds = [
    row('pair', { inventory: 'with', holders: ['Vesper', 'Reef'], shots: [] }),
    row('unidentified', { inventory: 'with', holders: null, shots: [] }),
    row('absent', { inventory: 'without', holders: [], shots: [] }),
    row('unread', { inventory: 'unknown', holders: null, shots: [] }),
    row('excluded', { issue: 'Missing round boundary', inventory: 'with', holders: ['Orbit'], shots: [] }),
  ].map(e => e.round)
  const result = summary(analyze({ ...matchReview, rounds }, f))
  expect(result).toContain('Operator at buy end in 2 of 3 known rounds')
  expect(result).toContain('1 round with unknown inventory')
  expect(result).toContain('1 round with unidentified carriers')
  expect(result).toContain('Rounds by carrier Reef 1, Vesper 1')
  expect(result).not.toMatch(/[·•/]/)
  expect(result).toContain('Carriers can share a round')
  expect(result).not.toContain('Orbit')
  const unknown = summary(analyze({ ...matchReview, rounds: [rounds[3]] }, f))
  expect(unknown).not.toMatch(/Operator at buy end in|Known carriers|0 of 0/)
})

test('a missing ability supplement does not erase independent weapon records', () => {
  const weapon = row('valid', { issue: 'Missing ability supplement', inventory: 'with', holders: ['Reef'],
    shots: [{ agent: 'Reef', point: siteCenter, second: 12 }] })
  const s = analyze({ ...matchReview, rounds: [weapon.round] }, f)
  expect(s.rows[0].state).toBe('Excluded')
  expect(summary(s)).toContain('1 Operator elimination at Site A')
  expect(summary(s)).toContain('Operator at buy end in 1 of 1 known round')
  expect(text(rounds([weapon], { valid: 'Check timing' }))).toMatch(/12\.0 s after buy.*Site A/)
})
