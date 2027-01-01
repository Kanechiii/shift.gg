import type { Evidence } from './analyze'

export type Playlist = {
  order: string[]
  selected: string | null
  done: string[]
  cues: Record<string, string>
}

export const queueStart: Playlist = { order: [], selected: null, done: [], cues: {} }
Object.freeze(queueStart.order)
Object.freeze(queueStart.done)
Object.freeze(queueStart.cues)
Object.freeze(queueStart)

// Only current marks can appear. Append newly marked rounds in review chronology.
export function sequence(rows: Evidence[], order: string[]) {
  const remaining = new Map(rows.map(e => [e.round.key, e]))
  if (!order.length && remaining.size === rows.length) return rows
  const sorted: Evidence[] = []
  for (const key of order) {
    const e = remaining.get(key)
    if (e) {
      sorted.push(e)
      remaining.delete(key)
    }
  }
  return sorted.concat([...remaining.values()])
}

export function shiftRound(rows: Evidence[], list: Playlist, index: number, step: -1 | 1): Playlist {
  const target = index + step
  if (!rows[index] || !rows[target]) return list
  const order = rows.map(e => e.round.key)
  const selected = order[index]
  order[index] = order[target]
  order[target] = selected
  return { ...list, order, selected }
}

export function forgetRound(list: Playlist, key: string): Playlist {
  const cues = { ...list.cues }
  delete cues[key]
  return {
    order: list.order.filter(k => k !== key),
    selected: list.selected === key ? null : list.selected,
    done: list.done.filter(k => k !== key),
    cues,
  }
}
