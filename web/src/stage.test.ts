import { expect, test } from 'vitest'
import { fictional } from './fictional'
import { analyze, defaults, type Filters } from './analyze'
import { splitGames } from './periods'
import { stageLine } from './questions'
import { fanOut } from './fan'

const read = (patch: Partial<Filters> = {}, local = false) => {
  const f = { ...defaults(fictional), ...patch }
  const s = analyze(fictional, f)
  return stageLine(s, splitGames(s), { agent: 'Vesper', map: f.map, local })
}

test('names a place only when the change holds for that place in every covered game', () => {
  expect(read()).toEqual({
    title: 'Fewer Vesper casts came from Site A',
    detail: 'The latest game had 3 of 10 inside the usual area. The three games before had 60% to 80%.',
  })
  // Local coordinates have no verified place names.
  expect(read({}, true).title).toBe('Fewer Vesper casts came from the usual area')
})

test('a manual or thin selection never states a change', () => {
  const f = defaults(fictional)
  expect(read({ manual: [20, 20] }).title).toBe('Exploratory selection')
  expect(read({ matches: f.matches.slice(0, 1) }).title).toBe('Comparison unavailable')
})

test('numbers spread apart without losing their recorded position', () => {
  const at: [number, number][] = [[10, 10], [10, 10], [10.5, 10], [40, 40]]
  const placed = fanOut(at, 4)
  for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) {
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(4)
  }
  expect(placed[0]).toEqual(at[0])
  expect(placed[3]).toEqual(at[3])
  expect(fanOut(at, 4)).toEqual(placed)
})
