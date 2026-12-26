import { expect, test } from 'vitest'
import Ajv from 'ajv'
import schema from '../../schema/review.json'
import demo from './demo.json'
import { isCatalog, isLocalReview } from './local'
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

const row = demo.rounds[0]
const entry = {
  key: 'first',
  event: 'Sky Cup',
  team: row.team,
  teamId: row.teamId,
  patch: row.patch,
  maps: [row.map],
  stage: '',
  date: row.date,
}
test('catalog presets must name unique available matches in one group', () => {
  const second = { ...entry, key: 'second' }
  const entries = [entry, second]
  const reference = entries.map((e) => e.key)
  expect(isCatalog({ entries, reference })).toBe(true)
  expect(isCatalog({ entries, reference: [] })).toBe(true)
  expect(isCatalog({ entries: [entry, entry], reference: [] })).toBe(false)
  expect(isCatalog({ entries, reference: ['missing'] })).toBe(false)
  expect(isCatalog({ entries, reference: [entry.key, entry.key] })).toBe(false)
  for (const change of [{ teamId: 'other' }, { patch: 'other' }, { event: 'other' }, { maps: [] }])
    expect(isCatalog({ entries: [entry, { ...second, ...change }], reference })).toBe(false)
})

const local = { ...demo, source: 'local', rounds: [row] }
test('different keys cannot double-count a round in the same game and session', () => {
  const second = { ...row, key: 'repeat', session: 1 }
  expect(isLocalReview({ ...local, rounds: [row, second] })).toBe(false)
  expect(isLocalReview({ ...local, rounds: [row, { ...second, session: 2 }] })).toBe(true)
})

test('local responses must cover the requested team, patch and match count', () => {
  const selected = { teamId: row.teamId, patch: row.patch, count: 1 }
  expect(isLocalReview(local, selected)).toBe(true)
  expect(isLocalReview(demo)).toBe(false)
  for (const change of [{ teamId: 'other' }, { patch: 'other' }, { count: 2 }])
    expect(isLocalReview(local, { ...selected, ...change })).toBe(false)
  expect(isLocalReview({ ...local, rounds: [row, row] })).toBe(false)
  expect(isLocalReview({ ...local, rounds: [] })).toBe(false)
  expect(isLocalReview({ ...local, warnings: [null] })).toBe(false)
})

test('browser and schema reject missing required review fields at every depth', () => {
  const round = schema.properties.rounds.items
  const cast = row.casts[0]
  const invalid = [
    ...schema.required.map((field) => ({ ...local, [field]: undefined })),
    ...round.required.map((field) => ({ ...local, rounds: [{ ...row, [field]: undefined }] })),
    ...round.properties.casts.items.required.map((field) => ({
      ...local,
      rounds: [{ ...row, casts: [{ ...cast, [field]: undefined }] }],
    })),
  ]
  for (const value of invalid) {
    expect(validate(value)).toBe(false)
    expect(isLocalReview(value)).toBe(false)
  }
})

test('unknown observations are distinct from malformed positions and unsafe numbers', () => {
  const cast = row.casts[0]
  const accepts = (change: object) => isLocalReview({ ...local, rounds: [{ ...row, ...change }] })
  expect(accepts({ loadout: 0, won: false, planted: null, casts: [{ ...cast, point: null }] })).toBe(true)
  expect(accepts({ startedAt: null, loadout: null, won: null, casts: [] })).toBe(true)
  expect(accepts({ casts: [{ ...cast, point: [0] }] })).toBe(false)
  expect(accepts({ casts: [{ ...cast, second: Infinity }] })).toBe(false)
  expect(accepts({ loadout: Number.MAX_SAFE_INTEGER + 1 })).toBe(false)
  expect(accepts({ session: 0 })).toBe(false)
})

test('paired observations stay on the same game, opposite sides and distinct team keys', () => {
  const home = { ...row, agents: ['Mist', 'Lumen', 'Vesper', 'Dune', 'Quartz'], casts: [], side: 'attacker', won: true }
  const away = { ...home, teamId: 'away', team: 'Skybirds', key: 'other', side: 'defender', won: false, planted: null }
  const paired = { ...local, rounds: [home], opponents: [away] }
  expect(validate(paired)).toBe(true)
  expect(isLocalReview(paired)).toBe(true)
  for (const opponents of [null, [], [home], [away, away], ...[
    { session: 2 }, { number: 99 }, { map: 'else' }, { patch: 'changed' }, { teamId: home.teamId },
    { key: home.key }, { side: home.side }, { won: true }, { planted: false }, { agents: [] },
    { agents: [...away.agents.slice(1), 'quartz'] }, { casts: [{...row.casts[0], agent: 'Absent'}] },
  ].map(change => [{...away, ...change}])]) expect(isLocalReview({ ...paired, opponents })).toBe(false)
  expect(isLocalReview({ ...paired, opponents: [{ ...away, agents: [], issue: 'Uncertain roster' }] })).toBe(true)
  expect(isLocalReview({ ...paired, rounds: [home, { ...home, key: 'h2', number: 2 }],
    opponents: [away, { ...away, key: 'a2', number: 2, teamId: 'switched' }] })).toBe(false)
})

test('local Operator assignments require distinct agents on the roster and positive inventory', () => {
  const accepts = (operatorAgents: unknown, inventory = 'with') =>
    isLocalReview({ ...local, rounds: [{ ...row, inventory, operatorAgents }] })
  expect(accepts(['Vesper', 'Orbit'])).toBe(true)
  for (const invalid of [[], ['Vesper', 'Vesper'], ['Other'], 'Vesper', [null]]) expect(accepts(invalid)).toBe(false)
  expect(accepts(['Vesper'], 'unknown')).toBe(false)
  expect(accepts(['Vesper'], 'without')).toBe(false)
})
