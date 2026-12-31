import { afterEach, expect, test, vi } from 'vitest'
import { circleLabel, isPlaces, placeName, savePlaces, setPlaces, spotsOn } from './places'

const spot = { name: 'Arch', x: 1, y: 0 }
afterEach(() => {
  setPlaces({})
  vi.unstubAllGlobals()
})

test('names never leave this review, even when switching maps or clearing a label', async () => {
  const request = vi.fn(async () => new Response('{}'))
  vi.stubGlobal('fetch', request)
  await savePlaces('north', [spot])
  await savePlaces('south', [{ ...spot, name: 'Gate' }])
  expect(request).not.toHaveBeenCalled()
  expect(placeName('north', [9, 0], true)).toBe('Arch')
  expect(placeName('north', [9.1, 0], true)).toBeUndefined()
  await savePlaces('north', [])
  expect(spotsOn('north')).toEqual([])
  expect(spotsOn('south')[0].name).toBe('Gate')
  setPlaces({})
  expect(spotsOn('south')).toEqual([])
})

test('only bounded coordinates and distinct readable names are accepted', () => {
  for (const spots of [
    [{ ...spot, x: 501 }], [{ ...spot, y: -501 }], [{ ...spot, name: ' Arch' }],
    [{ ...spot, name: 'A\nB' }], [{ ...spot, name: 'a'.repeat(25) }], [{ ...spot, note: 'extra' }],
    [spot, { ...spot, name: 'arch' }], Array.from({ length: 41 }, (_, i) => ({ ...spot, name: String(i) })),
  ]) expect(isPlaces({ north: spots })).toBe(false)
  expect(isPlaces({ '': [spot] })).toBe(false)
  expect(isPlaces({ north: [{ name: 'Entrée', x: 500, y: -500 }] })).toBe(true)
})

test('a nearby name does not become the measured centre of a circle', () => {
  expect(circleLabel('Arch', true)).toBe('in a 5 m circle near Arch')
  expect(circleLabel('Site A', false)).toBe('within 5 m of Site A')
  expect(circleLabel(undefined, true)).toBe('within 5 m of one spot')
})
