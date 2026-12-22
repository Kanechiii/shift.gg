import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { overview, timing, profile } from './scouting'
import { analyze, defaults } from './analyze'
import { isLocalReview } from './local'
import type { Review } from './model'
import schema from '../../schema/review.json'
import Ajv from 'ajv'
import { resolve } from 'node:path'
import { referenceEnabled } from '../tests/reference'

test('local reference checks require explicit opt-in outside CI', () => {
  const local = { STL_DATA_DIR: resolve('fictional'), SCOUT_PYTHON: resolve('python') }
  const enabled = { ...local, SHIFT_GG_REFERENCE: '1' }
  expect(referenceEnabled(local)).toBe(false)
  expect(referenceEnabled(enabled)).toBe(true)
  expect(referenceEnabled({ ...enabled, CI: 'true' })).toBe(false)
  expect(referenceEnabled({ ...enabled, GITHUB_ACTIONS: '' })).toBe(false)
  expect(referenceEnabled({ ...enabled, STL_DATA_DIR: 'relative' })).toBe(false)
  expect(referenceEnabled({ ...enabled, SCOUT_PYTHON: undefined })).toBe(false)
})

test.skipIf(!referenceEnabled(process.env))(
  'reproduce the authorized four-series reference locally',
  () => {
    const code =
      "from scout.importer import load; from dataclasses import asdict; from pathlib import Path; import json,os; print(json.dumps(asdict(load(Path(os.environ['STL_DATA_DIR'])))))"
    const review: Review = JSON.parse(
      execFileSync(process.env.SCOUT_PYTHON!, ['-c', code], {
        cwd: '..',
        stdio: ['ignore', 'pipe', 'ignore'],
        encoding: 'utf8',
        maxBuffer: 10e6,
      }),
    )
    expect(new Ajv().validate(schema, review)).toBe(true)
    expect(isLocalReview(review)).toBe(true)
    expect(review.opponents?.length === review.rounds.length).toBe(true)
    expect(review.rounds.some((r, i) => r.agents.length === 5 && review.opponents?.[i].agents.length === 5)).toBe(true)
    expect(review.rounds.every((r) => typeof r.won === 'boolean')).toBe(true)
    expect(review.rounds.some((r) => r.loadout != null && r.loadout > 0)).toBe(true)
    expect(review.rounds.some((r) => r.planted === true)).toBe(true)
    expect(review.rounds.every((r) => r.side === 'attacker' || r.planted == null)).toBe(true)
    const team = overview(review.rounds)
    expect(team.results.yes).toBe(review.rounds.filter((r) => r.won).length)
    expect(team.plants.yes).toBe(review.rounds.filter((r) => r.planted).length)
    expect(team.history.flat().length).toBe(review.rounds.length)
    const filters = defaults(review)
    const s = analyze(review, filters)
    expect(filters.matches.length).toBe(4)
    expect(new Set(review.rounds.map((r) => r.key)).size).toBe(review.rounds.length)
    expect(s.matches).toHaveLength(filters.matches.length)
    expect(s.center).not.toBeNull()
    const scope = review.rounds.filter((r) => r.map === filters.map && r.side === filters.side)
    const outcomes = profile(s).outcomes
    for (const k of ['with', 'without', 'unknown'] as const) {
      const cohort = scope.filter((r) => r.inventory === k)
      expect(outcomes[k].known).toBe(cohort.length)
      expect(outcomes[k].yes).toBe(cohort.filter((r) => r.won).length)
    }
    expect(timing(s).flatMap((b) => b.rows).length).toBe(s.points.length)
    const [x, y] = s.center!
    // Independently partition the local observations. No saved per-match outputs.
    const observations = review.rounds.flatMap((r) => {
      if (r.map !== filters.map || r.side !== filters.side || r.issue || !r.agents.includes(filters.agent))
        return []
      const at = r.casts.find((c) => c.ability === filters.ability && c.agent === filters.agent)?.point
      if (!at) return []
      return [{ round: r, inside: (at[0] - x) ** 2 + (at[1] - y) ** 2 <= 25 }]
    })
    const count = (rows: typeof observations) => [rows.length, rows.filter((o) => o.inside).length]
    expect(observations.length).toBeGreaterThan(0)
    expect([s.points.length, s.hits]).toEqual(count(observations))
    for (const m of s.matches) {
      const rows = observations.filter(
        (o) => o.round.match === m.match && o.round.session === m.session && o.round.game === m.game,
      )
      expect([m.qualified, m.hits]).toEqual(count(rows))
    }
    for (const [key, group] of Object.entries(s.groups)) {
      const entries = observations.filter((o) => o.round.inventory === key)
      expect([group.qualified, group.hits]).toEqual(count(entries))
    }
    const group = s.groups.without
    const concentrated = group.matches.find((m) => m.hits > group.hits / 2)
    expect(concentrated).toBeDefined()
    const supported = s.heldOut && s.groups.with.qualified >= 10 && group.hits >= 10
    expect(group.dominant).toEqual(supported ? concentrated : undefined)
    expect(s.maps.length).toBe(new Set(review.rounds.map((r) => r.map)).size)
    for (const map of s.maps) {
      for (const side of ['attacker', 'defender'] as const) {
        const rows = review.rounds.filter((r) => r.map === map.map && r.side === side)
        const unknown = rows.filter((r) => r.inventory === 'unknown').length
        const present = rows.filter((r) => r.inventory === 'with').length
        expect(map[side]).toEqual({ with: present, known: rows.length - unknown, unknown })
      }
    }
  },
  120000,
)
