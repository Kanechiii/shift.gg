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

export function isPlaces(value: unknown): value is Places {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.values(value).every((spots) => Array.isArray(spots) && spots.every((s) =>
      typeof s === 'object' && s !== null && typeof s.name === 'string' && s.name &&
      Number.isSafeInteger(s.x) && Number.isSafeInteger(s.y)))
}

// Returns the message to show, or nothing when the change is ready to save.
export function nameProblem(map: string, name: string, current?: Spot) {
  if (!name) return 'Type a name first.'
  const taken = spotsOn(map).some((s) => s !== current && s.name.toLowerCase() === name.toLowerCase())
  if (taken) return 'This map already has a spot with that name.'
  if (!current && spotsOn(map).length >= 40) return 'This map already has 40 names. Remove one first.'
}
export function renamed(map: string, xy: XY, name: string, current?: Spot): Spot[] {
  const others = spotsOn(map).filter((s) => s !== current)
  if (!name) return others
  return [...others, current ? { ...current, name } : { name, x: Math.round(xy[0]), y: Math.round(xy[1]) }]
}

export async function loadPlaces() {
  try {
    const answer = await fetch('/places.json', { cache: 'no-store' })
    const value: unknown = answer.ok ? await answer.json() : null
    if (isPlaces(value)) setPlaces(value)
  } catch {
    // The review works without names. Saving one reports its own failure.
  }
}
export async function savePlaces(map: string, spots: Spot[]) {
  const answer = await fetch('/places.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ map, spots }),
  })
  const value: unknown = answer.ok ? await answer.json() : null
  if (!isPlaces(value)) throw Error('Names were not saved.')
  setPlaces(value)
}
