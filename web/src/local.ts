import { gameKey } from './analyze'
import type { Cast, Review, Round } from './model'

export type Entry = {
  key: string
  event: string
  stage: string
  team: string
  teamId: string
  patch: string
  date: string
  maps: string[]
}
export type Catalog = { entries: Entry[]; reference: string[] }

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(text)
const positive = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

function entry(v: unknown): v is Entry {
  return (
    record(v) &&
    [v.key, v.event, v.team, v.teamId, v.patch, v.date].every(text) &&
    typeof v.stage === 'string' &&
    strings(v.maps) &&
    v.maps.length > 0
  )
}

export function isCatalog(value: unknown): value is Catalog {
  if (!record(value)) return false
  const { entries, reference } = value
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    !entries.every(entry) ||
    !strings(reference) ||
    reference.length > 8 ||
    new Set(reference).size !== reference.length
  )
    return false
  const choices = new Map(entries.map((e) => [e.key, e]))
  if (choices.size !== entries.length) return false
  if (!reference.length) return true
  const first = choices.get(reference[0])
  if (!first) return false
  return reference.every((key) => {
    const row = choices.get(key)
    return row?.event === first.event && row.teamId === first.teamId && row.patch === first.patch
  })
}

function cast(v: unknown): v is Cast {
  if (!record(v) || !text(v.agent) || !text(v.ability)) return false
  const { second, point } = v
  return (
    typeof second === 'number' &&
    Number.isFinite(second) &&
    second >= 0 &&
    (point === null || (Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)))
  )
}

function round(v: unknown): v is Round {
  if (!record(v)) return false
  const { agents, casts, loadout } = v
  return (
    [v.key, v.team, v.teamId, v.date, v.match, v.game, v.map, v.patch].every(text) &&
    typeof v.issue === 'string' &&
    (v.side === 'attacker' || v.side === 'defender') &&
    (v.inventory === 'with' || v.inventory === 'without' || v.inventory === 'unknown') &&
    positive(v.number) &&
    (v.session === undefined || positive(v.session)) &&
    (v.startedAt == null || Number.isFinite(v.startedAt)) &&
    (loadout == null || loadout === 0 || positive(loadout)) &&
    [v.won, v.planted].every((x) => x == null || typeof x === 'boolean') &&
    strings(agents) &&
    Array.isArray(casts) &&
    casts.every(cast)
  )
}

// Check the incoming JSON before replacing a mounted review and its unsaved draft.
// The Python encoder remains responsible for interpreting the match evidence.
export function isLocalReview(
  value: unknown,
  selection?: { teamId: string; patch: string; count: number },
): value is Review {
  if (!record(value) || value.source !== 'local' || !strings(value.warnings)) return false
  const { rounds } = value
  if (!Array.isArray(rounds) || !rounds.length || !rounds.every(round)) return false
  const { teamId, patch } = selection ?? rounds[0]
  const keys = new Set<string>()
  const numbers = new Set<string>()
  const matches = new Set<string>()
  for (const row of rounds) {
    const number = gameKey(row) + ':' + row.number
    if (row.teamId !== teamId || row.patch !== patch || keys.has(row.key) || numbers.has(number)) return false
    keys.add(row.key)
    numbers.add(number)
    matches.add(row.match)
  }
  return !selection || matches.size === selection.count
}
