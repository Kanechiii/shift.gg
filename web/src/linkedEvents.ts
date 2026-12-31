import type { Evidence } from './analyze'
import type { Cast, Shot } from './model'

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
