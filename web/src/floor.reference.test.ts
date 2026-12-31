import { expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { outline, type Footprint } from './floor'
import { referenceEnabled } from '../tests/reference'

// Runs alone after the other private checks. It answers one question: do real files hold enough positions?
test.skipIf(!referenceEnabled(process.env))('draws a clear outline for a map in the authorized sample', () => {
  const code =
    "from scout.importer import load; from pathlib import Path; import json,os; print(json.dumps(load(Path(os.environ['STL_DATA_DIR'])).floors))"
  const floors: Footprint[] = JSON.parse(execFileSync(process.env.SCOUT_PYTHON!, ['-c', code], {
    cwd: '..', stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 40e6,
  }))
  expect(floors.length > 0).toBe(true)
  // A playable area covers several thousand square metres. Half of one is too patchy to read.
  expect(floors.some((f) => (outline(f)?.area ?? 0) > 2000)).toBe(true)
}, 120000)
