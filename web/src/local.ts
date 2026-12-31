import { gameKey } from './analyze'
import { isCellAxis, type Footprint } from './floor'
import type { Cast, Review, Round, Shot } from './model'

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

function shot(v: unknown): v is Shot {
  return record(v) && cast({ ...v, ability: 'operator' })
}

function round(v: unknown): v is Round {
  if (!record(v)) return false
  const { agents, casts, loadout, holders, shots } = v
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
    (holders == null || (strings(holders) && holders.every((agent) => agents.includes(agent)) &&
      (v.inventory === 'with' ? holders.length > 0 : !holders.length))) &&
    (shots == null || (Array.isArray(shots) && shots.every((s) => shot(s) && agents.includes(s.agent)))) &&
    Array.isArray(casts) &&
    casts.every(cast)
  )
}

function footprint(v: unknown): v is Footprint {
  return record(v) && text(v.map) && positive(v.games) && positive(v.positions) &&
    Array.isArray(v.cells) && v.cells.length > 0 && v.cells.length % 2 === 0 && v.cells.every(isCellAxis)
}

// A response is atomic. Never splice a different game or roster into a mounted review.
function pairedRows(home: Round[], other: unknown, keys: Set<string>) {
  if (!Array.isArray(other) || other.length !== home.length || !other.every(round)) return false
  const games = new Map<string, string>()
  return home.every((a, i) => {
    const b: Round = other[i]
    const game = gameKey(a)
    if (game !== gameKey(b) || a.number !== b.number || a.patch !== b.patch || a.map !== b.map ||
        a.date !== b.date || (a.startedAt ?? null) !== (b.startedAt ?? null) || a.teamId === b.teamId ||
        a.side === b.side || keys.has(b.key) || (a.won == null ? b.won != null : b.won !== !a.won)) return false
    keys.add(b.key)
    const pair = [a, b]
    const identity = JSON.stringify(pair.map(r => [r.teamId, r.team, r.agents, r.map, r.date, r.startedAt]))
    if (games.has(game) && games.get(game) !== identity) return false
    games.set(game, identity)
    return pair.every(r => {
      if (r.side === 'defender' && r.planted != null) return false
      const agents = r.agents.map(name => name.trim().toLowerCase())
      if (!agents.length) return !r.casts.length && r.issue.includes('Uncertain roster')
      return agents.length === 5 && !agents.includes('') && new Set(agents).size === 5 &&
        r.casts.every(c => r.agents.includes(c.agent)) &&
        new Set(r.casts.map(c => JSON.stringify([c.agent, c.ability]))).size === r.casts.length
    })
  })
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
  if (value.floors !== undefined) {
    const { floors } = value
    if (!Array.isArray(floors) || !floors.every(footprint) || new Set(floors.map((f) => f.map)).size !== floors.length ||
        !floors.every((f) => rounds.some((r) => r.map === f.map))) return false
  }
  if ('opponents' in value && !pairedRows(rounds, value.opponents, keys)) return false
  return !selection || matches.size === selection.count
}
