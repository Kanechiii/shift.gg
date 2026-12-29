import { expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { referenceEnabled } from '../tests/reference'
import type { Review } from './model'

// Runs alone after the other private checks, because it tests how the feed names weapons and positions.
test.skipIf(!referenceEnabled(process.env))('reads Operator holders and eliminations from the authorized sample', () => {
  const code =
    "from scout.importer import load; from dataclasses import asdict; from pathlib import Path; import json,os; print(json.dumps(asdict(load(Path(os.environ['STL_DATA_DIR'])))))"
  const review: Review = JSON.parse(execFileSync(process.env.SCOUT_PYTHON!, ['-c', code], {
    cwd: '..', stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 40e6,
  }))
  const rounds = [...review.rounds, ...(review.opponents ?? [])]
  expect(rounds.some((r) => r.holders?.length)).toBe(true)
  const points = rounds.flatMap((r) => (r.shots ?? []).flatMap((s) => (s.point ? [{ map: r.map, point: s.point }] : [])))
  expect(points.length > 0).toBe(true)
  // Both sources must use the same scale. Compare with the casts recorded on the same map.
  const near = points.filter(({ map, point }) => {
    const casts = rounds.filter((r) => r.map === map).flatMap((r) => r.casts.flatMap((c) => (c.point ? [c.point] : [])))
    return [0, 1].every((i) => {
      const values = casts.map((c) => c[i])
      const [low, high] = [Math.min(...values), Math.max(...values)]
      return point[i] >= low - 40 && point[i] <= high + 40
    })
  })
  expect(near.length >= points.length * 0.95).toBe(true)
  const spread = Math.max(...points.map((p) => p.point[0])) - Math.min(...points.map((p) => p.point[0]))
  expect(spread > 10).toBe(true)
}, 120000)
