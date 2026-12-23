import { expect, test } from 'vitest'
import { analyze, defaults, pool } from './analyze'
import { callout, sites, zoneCounts } from './zones'
import { matchReview, teams, kit, skillCounts } from './fictional'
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

test('callouts follow the painted sites and map reflections without annotating local grids', () => {
  for (const [x, y, w, h, name] of sites) {
    expect(callout('Meridian', [x, y])).toBe(name)
    expect(callout('Basin', [100 - x - w, y + h])).toBe(name)
    expect(callout('Forge', [x + w, 64 - y - h])).toBe(name)
  }
  expect(callout('Meridian', [77, 41])).toBe('East')
  expect(callout('Meridian', [23, 45])).toBe('West')
  expect(callout('Meridian', [49, 55])).toBe('Spawn')
  expect(callout('Meridian', [50, 12])).toBe('Bridge')
  expect(callout('Unknown', [49, 37])).toBeUndefined()
  const s = analyze(matchReview, defaults(matchReview))
  const counts = zoneCounts('Meridian', s.points)
  expect(counts.reduce((sum, [, n]) => sum + n, 0)).toBe(s.points.length)
  expect(counts.some(([name]) => name === 'Site A')).toBe(true)
})

test('all ten skill counts follow the same round keys even on the opposite team', () => {
  const rows = analyze(matchReview, defaults(matchReview)).rows.slice(-11)
  for (const team of teams) for (const member of team.players) {
    const keys = new Set(rows.map(e => e.round.key))
    const observed = matchReview.rounds.filter(r => keys.has(r.key.replace(/^cinder:/, '')) && !r.issue)
      .flatMap(r => r.casts).filter(c => c.agent === member.agent && c.ability === member.ability)
    expect(skillCounts(rows, member)).toEqual({ observed: observed.length, located: observed.filter(c => c.point).length })
    expect(kit[member.agent].charges).toBeGreaterThan(0)
  }
  expect(skillCounts([], teams[0].players[0]).observed).toBe(0)
})
