import { expect, test } from 'vitest'
import { analyze, defaults, pool } from './analyze'
import { matchReview, teams } from './fictional'
import { overview } from './scouting'

test('two team views share one timeline with opposite sides and complementary outcomes', () => {
  const start = defaults(matchReview)
  const home = pool(matchReview, start)
  const away = pool(matchReview, { ...start, team: teams[1].id })
  expect(home).toHaveLength(220)
  expect(away).toHaveLength(home.length)
  expect(new Set(matchReview.rounds.map((r) => r.key)).size).toBe(440)
  expect(overview(home).results.yes + overview(away).results.yes).toBe(220)
  for (const [i, r] of home.entries()) {
    const other = away[i]
    expect([other.game, other.match, other.number, other.map]).toEqual([r.game, r.match, r.number, r.map])
    expect(other.side).not.toBe(r.side)
    expect(other.won).toBe(!r.won)
    expect(other.agents).toEqual(teams[1].players.map((p) => p.agent))
  }
})

test('every player has their own ability, and all counts come from the filtered rounds', () => {
  for (const team of teams) {
    for (const { agent, ability } of team.players) {
      for (const map of ['Meridian', 'Basin', 'Forge']) {
        for (const side of ['attacker', 'defender'] as const) {
          const f = { ...defaults(matchReview), team: team.id, agent, ability, map, side }
          const s = analyze(matchReview, f)
          const subset = pool(matchReview, f).filter((r) => r.map === map && r.side === side)
          const casts = subset.filter((r) => !r.issue && r.casts.some((c) => c.agent === agent && c.point))
          expect(s.rows.length).toBe(subset.length)
          expect(s.points.map((p) => p.round.key).sort()).toEqual(casts.map((r) => r.key).sort())
          expect(s.points.length).toBeGreaterThan(0)
        }
      }
    }
  }
})
