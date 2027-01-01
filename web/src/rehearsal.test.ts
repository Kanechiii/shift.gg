import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Rehearsal } from './Rehearsal'
import { expect, test } from 'vitest'
import { analyze, defaults, type Evidence } from './analyze'
import { practice } from './contrast'
import { fictional } from './fictional'
import { testGrid } from './floor.fixture'
import { splitGames } from './periods'
import { rehearsal } from './rehearsalPlan'

const f = defaults(fictional)
const summary = analyze(fictional, f)
const periods = splitGames(summary)!
const base = fictional.rounds[0]

// Same date, same nominal game, independent sessions with known starts.
function sample(inside: number[], sizes = [10, 10, 10], latestShift = 0) {
  const rounds = inside.flatMap((hits, i) => Array.from({ length: sizes[i] }, (_, j) => ({
    ...base,
    key: i + '-' + j,
    session: i + 1,
    startedAt: (i + 1) * 100,
    number: j + 1,
    casts: [{
      ...base.casts[0],
      point: testGrid(j < hits ? 0 : 5, 0),
      second: base.casts[0].second + (i === inside.length - 1 ? latestShift : 0),
    }],
  })))
  const data = { ...fictional, rounds }
  return analyze(data, defaults(data))
}

const numbers = (rows: Evidence[]) => rows.map(row => row.round.number)
test('a drop links the earlier baseline and latest departures with separate counterexamples', () => {
  const plan = rehearsal(summary, periods)!
  expect(plan.direction).toBe('below')
  expect(plan.support.map(g => g.label)).toEqual(['Earlier, 21 of 30 inside', 'Latest, 7 of 10 outside'])
  expect(plan.challenge.map(g => g.label)).toEqual(['Earlier, 9 of 30 outside', 'Latest, 3 of 10 inside'])
  expect(numbers(plan.support[1].rows)).toEqual([15, 16, 17, 18, 19, 20, 21])
  const all = [...plan.support, ...plan.challenge].flatMap(g => g.rows)
  const located = summary.rows.filter(row => row.cast?.point)
  expect(all).toHaveLength(40)
  expect(new Set(all)).toEqual(new Set(located))
})

test('a rise reverses both comparisons and keeps original session identity', () => {
  const s = sample([6, 7, 9])
  const plan = rehearsal(s, splitGames(s))!
  expect(plan.direction).toBe('above')
  expect(plan.support.map(g => g.label)).toEqual(['Earlier, 7 of 20 outside', 'Latest, 9 of 10 inside'])
  expect(plan.challenge.map(g => g.label)).toEqual(['Earlier, 13 of 20 inside', 'Latest, 1 of 10 outside'])
  expect(plan.challenge[1].rows.map(e => e.round.key)).toEqual(['2-9'])
  expect(plan.support[0].rows.every(e => e.round.session !== 3)).toBe(true)
})

test('a zero count remains visible without manufacturing an example', () => {
  const s = sample([10, 10, 0])
  const plan = rehearsal(s, splitGames(s))!
  expect(plan.challenge.map(g => g.label)).toEqual(['Earlier, 0 of 20 outside', 'Latest, 0 of 10 inside'])
  expect(plan.challenge.flatMap(g => g.rows)).toEqual([])
})

test('withhold the drill for thin, sensitive, within-range, unlocated and exploratory evidence', () => {
  for (const s of [sample([6, 7, 1], [10, 10, 9]), sample([6, 7, 5]), sample([6, 9, 7])]) {
    expect(rehearsal(s, splitGames(s))).toBeNull()
  }
  expect(rehearsal(summary, null)).toBeNull()
  expect(rehearsal(summary, { ...periods, gaps: true })).toBeNull()
  expect(rehearsal({ ...summary, manual: true }, periods)).toBeNull()
})

test('the drill includes a pass criterion, disables both empty links and withholds unsupported changes', () => {
  const render = (s: typeof summary) =>
    renderToStaticMarkup(createElement(Rehearsal, { s, f, periods: splitGames(s), open: () => {} }))
  const html = render(sample([10, 10, 0]))
  expect(html.match(/ disabled=""/g)).toHaveLength(2)
  expect(html).toContain('Practice plan')
  expect(html).toMatch(/fell from.*100%.*to.*0%/)
  expect(render(sample([6, 7, 9]))).toMatch(/rose from.*65%.*to.*90%/)
  expect(html).toContain('both calls')
  expect(html).toContain('Earlier, 0 of 20 outside')
  expect(html).toContain('No counterexamples')
  expect(render(sample([6, 9, 7]))).toBe('')
  expect(render({ ...summary, manual: true })).toBe('')
})

test('a timing match within the earlier range opens the pair without suggesting a change drill', () => {
  const s = sample([6, 9, 7])
  const periods = splitGames(s)
  const pair = practice(s, periods)
  expect(pair).not.toBeNull()
  const plan = rehearsal(s, periods)
  expect(plan).toBeNull()
  const html = renderToStaticMarkup(createElement(Rehearsal, { s, f, periods, pair, plan, open: () => {} }))
  expect(html.match(/<summary/g)).toHaveLength(1)
  expect(html).toContain('Open practice pair')
  expect(html).not.toContain('Check exceptions')
})

test('a supported change keeps the drill when no casts are close enough in time to pair', () => {
  const s = sample([10, 10, 0], [10, 10, 10], 4)
  const periods = splitGames(s)
  const pair = practice(s, periods)
  expect(pair).toBeNull()
  const plan = rehearsal(s, periods)
  expect(plan).not.toBeNull()
  const html = renderToStaticMarkup(createElement(Rehearsal, { s, f, periods, pair, plan, open: () => {} }))
  expect(html.match(/<summary/g)).toHaveLength(1)
  expect(html).not.toContain('Open practice pair')
  expect(html).toContain('Check exceptions')
})
