import { expect, test } from 'vitest'
import Ajv from 'ajv'
import schema from '../../schema/review.json'
import demo from './demo.json'
import config from '../vite.config'
const validate = new Ajv().compile(schema)
test('the preview ignores untracked public files and local environment variables', () => {
  expect(config.publicDir).toBe(false)
  expect(config.envDir).toBe(false)
  expect(config.envPrefix).toEqual([])
})
test('fictional and authorized sources are explicit', () => {
  expect(validate(demo)).toBe(true)
  expect(validate({ ...demo, source: undefined })).toBe(false)
  expect(validate({ ...demo, source: 'public' })).toBe(false)
  expect(demo.source).toBe('synthetic')
  expect(new Set(demo.rounds.map((r) => r.key)).size).toBe(demo.rounds.length)
  expect(new Set(demo.rounds.map((r) => r.map)).size).toBeGreaterThanOrEqual(2)
})
test('reject malformed inventory and positions', () => {
  for (const patch of [{ inventory: 'no' }, { casts: [{ agent: 'Nox', ability: 'Wall', point: [0] }] }])
    expect(validate({ ...demo, rounds: [{ ...demo.rounds[0], ...patch }] })).toBe(false)
})
test('team observations support unknowns and reject invalid values', () => {
  const accepts = (won: unknown, planted: unknown, loadout: unknown) =>
    validate({ ...demo, rounds: [{ ...demo.rounds[0], won, planted, loadout }] })
  expect(accepts(true, false, 0)).toBe(true)
  expect(accepts(null, null, null)).toBe(true)
  expect(accepts(false, false, -1)).toBe(false)
  expect(accepts(1, 'yes', 1.1)).toBe(false)
})
