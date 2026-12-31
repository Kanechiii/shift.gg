import { useSyncExternalStore } from 'react'
import { distance, near } from './analyze'
import type { XY } from './model'
import { callout } from './zones'

// Names a coach typed for a local map, in game coordinates. The fictional maps keep their painted names.
export type Spot = { name: string; x: number; y: number }
export type Places = Record<string, Spot[]>
export const maxName = 24
// About the size of one callout. Beyond this a cast has no name instead of a wrong one.
const reach = 8

let book: Places = {}
const listeners = new Set<() => void>()
export function setPlaces(next: Places) {
  book = next
  listeners.forEach((tell) => tell())
}
export const usePlaces = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell)
    return () => listeners.delete(tell)
  }, () => book)

const at = ({ x, y }: Spot): XY => [x, y]
export const spotsOn = (map: string) => (Object.hasOwn(book, map) ? book[map] : [])
const closest = (map: string, xy: XY) =>
  [...spotsOn(map)].sort((a, b) => distance(at(a), xy) - distance(at(b), xy))[0] as Spot | undefined

export function placeName(map: string, xy: XY, local: boolean) {
  if (!local) return callout(map, xy)
  const spot = closest(map, xy)
  return spot && distance(at(spot), xy) <= reach ? spot.name : undefined
}
// The name being edited sits inside the marked five-metre circle. A neighbour stays its own spot.
export function namedHere(map: string, xy: XY) {
  const spot = closest(map, xy)
  return spot && near(at(spot), xy) ? spot : undefined
}

export function zoneCounts(map: string, points: { xy: XY }[], local = false) {
  const totals = new Map<string, number>()
  for (const { xy } of points) {
    const label = placeName(map, xy, local)
    if (label) totals.set(label, 1 + (totals.get(label) ?? 0))
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

function validName(name: unknown): name is string {
  return typeof name === 'string' && name.length > 0 && name.length <= maxName &&
    name.trim() === name && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(name)
}
const coordinate = (value: number) => Number.isSafeInteger(value) && Math.abs(value) <= 500

export function isPlaces(value: unknown): value is Places {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.entries(value).every(([map, spots]) => map.trim() && Array.isArray(spots) && spots.length <= 40 &&
      spots.every((s) => typeof s === 'object' && s !== null && Object.keys(s).length === 3 &&
        validName(s.name) && coordinate(s.x) && coordinate(s.y)) &&
      new Set(spots.map(s => s.name.toLowerCase())).size === spots.length)
}

// Returns the message to show, or nothing when the change is ready to save.
export function nameProblem(map: string, name: string, current?: Spot) {
  if (!name) return 'Type a name first.'
  if (!validName(name)) return 'Use up to 24 visible characters.'
  const taken = spotsOn(map).some((s) => s !== current && s.name.toLowerCase() === name.toLowerCase())
  if (taken) return 'This map already has a spot with that name.'
  if (!current && spotsOn(map).length >= 40) return 'This map already has 40 names. Remove one first.'
}
export function renamed(map: string, xy: XY, name: string, current?: Spot): Spot[] {
  const others = spotsOn(map).filter((s) => s !== current)
  if (!name) return others
  return [...others, current ? { ...current, name } : { name, x: Math.round(xy[0]), y: Math.round(xy[1]) }]
}

// Map labels and coordinates are scoped to the mounted review. Never serialize them.
export function savePlaces(map: string, spots: Spot[]) {
  if (!isPlaces({ [map]: spots })) throw Error('Invalid map label.')
  const next = { ...book, [map]: spots }
  if (!spots.length) delete next[map]
  setPlaces(next)
}

// A local name can be up to 8 m from the measured centre.
export const circleLabel = (name: string | undefined, local: boolean) =>
  local && name ? `in a 5 m circle near ${name}` : `within 5 m of ${name ?? 'one spot'}`
