import { expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { outline } from './floor'
import { referenceEnabled } from '../tests/reference'
import type { Review } from './model'

// Runs alone after the other private checks. It answers one question: do real files hold enough positions?
test.skipIf(!referenceEnabled(process.env))('draws a clear outline for a map in the authorized sample', () => {
  const code =
    "from scout.importer import load; from dataclasses import asdict; from pathlib import Path; import json,os; print(json.dumps(asdict(load(Path(os.environ['STL_DATA_DIR'])))))"
  const review: Review = JSON.parse(execFileSync(process.env.SCOUT_PYTHON!, ['-c', code], {
    cwd: '..', stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 40e6,
  }))
  const floors = review.floors ?? []
  expect(floors.length > 0).toBe(true)
  // A playable area covers several thousand square metres. Half of one is too patchy to read.
  expect(floors.some((f) => (outline(f)?.area ?? 0) > 2000)).toBe(true)
}, 120000)
