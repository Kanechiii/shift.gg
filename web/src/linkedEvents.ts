import { gameKey, near, type Evidence } from './analyze'
import type { Cast, Shot } from './model'
import { pairStats } from './pairStats'
import { placeName } from './places'

type Link = { row: Evidence; cast: Cast; shots: Shot[] | null }

// The selected cast and this team's eliminations are already attached to one round.
// Never join on round number or infer a shooter from the buy-end inventory.
export function linkedEvents(rows: Evidence[]) {
  const events: Link[] = []
  const seen = new Set<string>()
  let linked = 0
  let readable = 0
  for (const row of rows) {
    const { round, cast, state } = row
    if (seen.has(round.key)) continue
    seen.add(round.key)
    if (round.issue || state === 'Excluded' || state === 'Unreliable position' || state === 'No observed cast' ||
        !cast?.point?.every(Number.isFinite)) continue
    const shots = round.shots == null ? null : [...round.shots].sort((a, b) => a.second - b.second)
    if (shots) readable++
    if (shots?.length) linked++
    events.push({ row, cast, shots })
  }
  return { events, linked, readable }
}

// Never substitute a later position for an unlocated or simultaneous first event.
export function firstShooter(shots: Shot[] | null | undefined) {
  if (!shots?.length || shots.some(s => !Number.isFinite(s.second) || s.second < 0)) return null
  const first = shots.reduce((a, b) => a.second <= b.second ? a : b)
  if (!first.agent || !first.point?.every(Number.isFinite) ||
      shots.filter(s => s.second === first.second).length !== 1) return null
  return { ...first, point: first.point }
}

// Scan neighbouring observations in the selected timeline, newest first.
// Keep both examples in one game, with matching buy-end inventory.
export function nearbyContrast(events: Link[], local: boolean) {
  for (let i = events.length - 1; i > 0; i--) {
    const a = events[i - 1]
    const b = events[i]
    const x = a.row.round
    const y = b.row.round
    if (gameKey(x) !== gameKey(y) || x.inventory === 'unknown' || x.inventory !== y.inventory ||
        !near(a.cast.point!, b.cast.point!)) continue
    const first = firstShooter(a.shots)
    const second = firstShooter(b.shots)
    if (!first || !second || first.agent !== second.agent || near(first.point, second.point)) continue
    const pair: [Evidence, Evidence] = [a.row, b.row]
    const stats = pairStats(pair)
    const from = placeName(x.map, first.point, local)
    const to = placeName(y.map, second.point, local)
    if (stats && from && to && from !== to)
      return { pair, places: [from, to], agent: first.agent, separation: stats.separation }
  }
  return null
}
