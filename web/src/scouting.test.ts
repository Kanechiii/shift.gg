import { execFileSync } from 'node:child_process'
import Ajv from 'ajv'
import schema from '../../schema/review.json'
import { questions, reviewFocus } from './questions'
import { test, expect } from 'vitest'
import { analyze, defaults, gameKey, perspective, pool } from './analyze'
import { overview, timing, profile } from './scouting'
import { fictional } from './fictional'
import type { Review, Round } from './model'

const sample = fictional.rounds[0]
const row = (n: number, facts: Partial<Round>): Round => ({
  ...sample,
  key: 'test-' + n,
  number: n,
  side: 'attacker',
  won: null,
  loadout: null,
  planted: null,
  ...facts,
})

// The full verifier supplies its interpreter. Standalone web tests need no Python installation.
const python = process.env.SCOUT_PYTHON
test.skipIf(!python)('generated matches reconcile from the Python importer through the coaching summary', () => {
  const code = `
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from scout.importer import load
from scout.serve import encode_review
from tools.profile_backend import _prepare

with TemporaryDirectory(prefix='shift-gg-fiction-') as folder:
    root = Path(folder)
    series = _prepare(root)
    sys.stdout.buffer.write(encode_review(load(root, series, 'Comets')))
`
  const review: Review = JSON.parse(execFileSync(python!, ['-c', code], { cwd: '..', encoding: 'utf8' }))
  expect(new Ajv().validate(schema, review)).toBe(true)
  const f = defaults(review)
  const team = overview(pool(review, f))
  // Each of eight games ends 13–11, with twelve attacking wins and one defensive win.
  expect(team.games).toBe(8)
  expect(team.results).toEqual({ yes: 104, known: 192, total: 192 })
  expect(team.maps[0].defender).toEqual({ yes: 8, known: 96, total: 96 })
  expect(team.plants).toEqual({ yes: 0, known: 0, total: 96 })
  expect(team.loadout).toEqual({ mean: 1250, known: 192 })
  const s = analyze(review, f)
  // Two attacking rounds per game carry an Operator. The eighth game changes the agent.
  expect(profile(s).possession).toEqual({ yes: 16, known: 96, total: 96 })
  expect(profile(s).holders.agents.map(a => [a.agent, a.earlier, a.latest])).toEqual([
    ['Mist', '14 of 14', '0 of 2'], ['Quartz', '0 of 14', '2 of 2'],
  ])
  expect(profile(analyze(review, { ...f, side: 'defender' })).possession).toEqual({
    yes: 0, known: 96, total: 96,
  })
  expect(profile(s).economy.cutoff).toBe(650)
  expect(timing(s).map((band) => band.rows.length)).toEqual([96, 0, 0])
  expect(s.heldOut).toEqual({ hits: 12, qualified: 12 })
  const away = review.opponents![0]
  const game = perspective(review, gameKey(away))
  const rival = { ...f, team: away.teamId, side: away.side, agent: 'Breeze', ability: 'gust' }
  expect(overview(pool(game, rival)).results).toEqual({ yes: 11, known: 24, total: 24 })
  const defense = analyze(game, rival)
  expect(defense.points).toHaveLength(12)
  expect(defense.points[0]).toMatchObject({ xy: [-1, 7], second: 2 })
  expect(defense.points.every(p => p.round.teamId === away.teamId && p.round.side === 'defender')).toBe(true)
  expect(analyze(game, { ...rival, side: 'attacker' }).points[0].xy).toEqual([-13, 7])
  expect(analyze(game, { ...rival, team: f.team }).points).toHaveLength(0)
  expect(reviewFocus(s)).toMatchObject({ level: 'sensitive', link: undefined })
}, 15000)

test('unknown results, objectives and loadouts never become losses or zeroes', () => {
  const rows = [
    row(1, { won: true, planted: true, loadout: 0 }),
    row(2, { won: false, planted: false, loadout: 3200 }),
    row(3, { side: 'defender', won: true, planted: true }),
    row(4, { issue: 'No supplement' }),
  ]
  const s = overview(rows)
  expect(s.games).toBe(1)
  expect(s.results).toEqual({ yes: 2, known: 3, total: 4 })
  expect(s.plants).toEqual({ yes: 1, known: 2, total: 3 })
  expect(s.loadout).toEqual({ mean: 1600, known: 2 })
  expect(s.maps[0].defender.yes).toBe(1)
  expect(overview([row(2, {})]).loadout.mean).toBeNull()
  expect(overview([]).games).toBe(0)
})

test('game counts use series, session and game together', () => {
  const rows = [row(1, {}), row(2, {}), row(1, { session: 2 }), row(1, { match: 'new', map: 'Hill' })]
  expect(overview(rows).maps.map((m) => m.games)).toEqual([2, 1])
  expect(overview(rows).games).toBe(3)
})

test('team totals, possession and evidence reconcile after a restart and a narrow selection', () => {
  const restart = { session: 2, date: '2026-11-03' }
  const rounds = [
    row(1, { won: true, planted: true, loadout: 0, inventory: 'with' }),
    row(2, { won: false, planted: false, loadout: 200, inventory: 'unknown', issue: 'Uncertain roster' }),
    row(3, { ...restart, inventory: 'without', casts: [] }),
    row(4, { ...restart, won: true, planted: false, loadout: 400, inventory: 'without' }),
    row(5, { ...restart, side: 'defender', won: false, loadout: 600, inventory: 'with' }),
    row(6, { patch: 'other', won: true }),
    row(7, { teamId: 'other', won: true }),
    row(8, { match: 'deselected', won: true }),
  ]
  const review = { ...fictional, rounds }
  const filters = { ...defaults(review), matches: [sample.match] }
  const team = overview(pool(review, filters))
  expect(team.games).toBe(2)
  expect(team.results).toEqual({ yes: 2, known: 4, total: 5 })
  expect(team.plants).toEqual({ yes: 1, known: 3, total: 4 })
  expect(team.loadout).toEqual({ mean: 300, known: 4 })
  expect(team.maps[0].defender).toEqual({ yes: 0, known: 1, total: 1 })
  const s = analyze(review, filters)
  expect(s.eligible).toBe(3)
  expect(s.points.map((p) => p.round.key)).toEqual(['test-1', 'test-4'])
  expect(s.heldOut).toEqual({ hits: 1, qualified: 1 })
  const p = profile(s)
  expect(p.possession).toEqual({ yes: 1, known: 3, total: 4 })
  expect(p.outcomes.without).toEqual({ yes: 1, known: 1, total: 2 })
  expect(p.economy.cutoff).toBe(200)
  expect(p.economy.groups.map((g) => g.rows.length)).toEqual([1, 2, 1])
  expect(questions(s).inventory.link?.group?.rows.map((e) => e.round.key)).toEqual(['test-1', 'test-4'])
})

test('the offline example is fictional and responds to the chosen matches', () => {
  expect(fictional.source).toBe('synthetic')
  const f = defaults(fictional)
  expect(overview(pool(fictional, f)).games).toBe(10)
  const one = overview(pool(fictional, { ...f, matches: [f.matches[0]] }))
  expect(one.games).toBe(3)
  expect(one.results.known).toBe(66)
  expect(one.plants.known).toBe(33)
})

test('timing groups use the same eligible casts as the map, including exact boundaries', () => {
  const rounds = [0, 9.99, 10, 19.99, 20, 31, 6, 7].map((second, i) =>
    row(i + 1, {
      issue: i === 7 ? 'Missing source' : '',
      casts: [{ ...sample.casts[0], second, point: i === 6 ? null : [1, 3] }],
    }),
  )
  const review = { ...fictional, rounds }
  const s = analyze(review, defaults(review))
  const bands = timing(s)
  expect(bands.map((b) => b.rows.length)).toEqual([2, 2, 2])
  expect(bands.flatMap((b) => b.rows)).toHaveLength(s.points.length)
  expect(bands[1].rows[0].cast?.second).toBe(10)
})

test('ambiguous game order never produces a held-out area', () => {
  const rounds = [row(1, { game: 'a' }), row(2, { game: 'b' })]
  const data = { ...fictional, rounds }
  expect(analyze(data, defaults(data)).center).toBeNull()
})

test('possession history and outcome denominators stay separate from ability coverage', () => {
  const rows = [
    row(1, { inventory: 'with', won: true, issue: 'No casts', date: '2026-09-01', game: 'a' }),
    row(2, { inventory: 'with', won: null, date: '2026-09-01', game: 'a' }),
    row(3, { inventory: 'without', won: false, game: 'b' }),
    row(4, { inventory: 'unknown', won: true, game: 'b' }),
  ]
  const review = { ...fictional, rounds: rows }
  const p = profile(analyze(review, defaults(review)))
  expect(p.outcomes.with).toEqual({ yes: 1, known: 1, total: 2 })
  expect(p.outcomes.without).toEqual({ yes: 0, known: 1, total: 1 })
  expect(p.outcomes.unknown).toEqual({ yes: 1, known: 1, total: 1 })
  expect(p.games.map((g) => g.possession)).toEqual([
    { yes: 2, known: 2, total: 2 },
    { yes: 0, known: 1, total: 2 },
  ])
  expect(p.possession).toEqual({ yes: 2, known: 3, total: 4 })
})

test('no inventory readings give an unknown denominator', () => {
  const review = { ...fictional, rounds: [row(1, { inventory: 'unknown' })] }
  const p = profile(analyze(review, defaults(review)))
  expect(p.possession).toEqual({ yes: 0, known: 0, total: 1 })
  expect(p.outcomes.with.known).toBe(0)
})

test('review questions identify exceptions, show the sample and link to real evidence in the example', () => {
  const s = analyze(fictional, defaults(fictional))
  const q = questions(s)
  expect(q.area.answer).toContain('21 of 30')
  expect(q.area.answer).toContain('3 of 10')
  expect(q.area.link?.game).toEqual(s.matches.at(-1))
  expect(q.area.link?.state).toBe('Elsewhere')
  expect(q.timing.link?.band).toBe(0)
  expect(q.inventory.answer).toContain('unknown')
  expect(q.quality.answer).toContain('40 of 44')
})

test('sparse and single-game prompts withhold a comparison and never substitute an invented cast', () => {
  const single = { ...fictional, rounds: [row(1, { casts: [], inventory: 'unknown' })] }
  const q = questions(analyze(single, defaults(single)))
  expect(q.area.link).toBeUndefined()
  expect(q.area.answer).not.toMatch(/%|NaN|fell|rose/)
  expect(q.timing.link).toBeUndefined()
  expect(q.inventory.answer).toContain('Insufficient')
  const early = row(1, { date: '2026-04-25', game: 'early', inventory: 'with' })
  const latest = row(2, { inventory: 'without' })
  const data = { ...fictional, rounds: [early, latest] }
  const small = questions(analyze(data, defaults(data)))
  expect(small.area.advice).toContain('Small sample')
  expect(small.inventory.advice).toContain('Small sample')
  expect(small.area.link?.state).toBe('Inside area')
})

test('a missing start time in a same-day pair leaves the comparison open', () => {
  const day = '2026-04-03'
  const rows = [
    row(1, { date: day, game: 'a', startedAt: null }),
    row(2, { date: day, game: 'b', startedAt: Date.parse(day) / 1000 + 600 }),
  ]
  const review = { ...fictional, rounds: rows }
  expect(analyze(review, defaults(review)).center).toBeNull()
})

test('Operator shifts use covered rounds, independent of utility, with missing roles kept separate', () => {
  const f = { ...defaults(fictional), agent: '', ability: '' }
  const { holders } = profile(analyze(fictional, f))
  expect(holders.covered).toBe(13)
  expect(holders.missing.rows.map(e => e.round.number)).toEqual([11])
  expect(holders.agents.map(a => [a.agent, a.rows.length, a.earlier, a.latest])).toEqual([
    ['Vesper', 8, '7 of 9', '1 of 4'], ['Orbit', 5, '2 of 9', '3 of 4'],
  ])
  const rounds = [
    row(1, { inventory: 'with', operatorAgents: ['Vesper', 'Orbit'] }),
    row(2, { inventory: 'with', operatorAgents: undefined }),
    row(3, { inventory: 'unknown', operatorAgents: undefined }),
  ]
  const local: Review = { source: 'local', rounds, warnings: [] }
  const multi = profile(analyze(local, defaults(local))).holders
  expect(multi.covered).toBe(1)
  expect(multi.multiple).toBe(1)
  expect(multi.agents.map(a => [a.rows.length, a.latest])).toEqual([[1, null], [1, null]])
  expect(multi.missing.rows).toHaveLength(1)
  rounds[1].game = 'different'
  rounds[1].operatorAgents = ['Orbit']
  const undated = profile(analyze(local, defaults(local))).holders
  expect(undated.agents[0].latest).toBeNull()
})
