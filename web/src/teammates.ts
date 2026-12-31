import { distance, type Evidence } from './analyze'
import { toScreen } from './floor'
import type { Cast, XY } from './model'

export type TeammateView = {
  rows: Evidence[]
  agent: string
  map: string
  local: boolean
  scale: number
  bounds: [number, number, number, number]
  // Visible primary positions in screen axes may include dimmed, out-of-band casts.
  primary?: XY[]
}
type Pin = {
  agent: string
  ability: string
  xy: XY
  screen: XY
  badge: XY
  start: number
  end: number
  rows: Evidence[]
}

// Try the origin first, then nearby label positions. Only the label can move.
const offsets = [[0, 0], ...[3.5, 5.5, 7.5, 9.5, 11.5, 13.5, 15.5, 17.5, 19.5, 21.5].flatMap(radius =>
  Array.from({ length: 24 }, (_, i) => [radius * Math.cos(i * Math.PI / 12), radius * Math.sin(i * Math.PI / 12)]))]

function blocked(positions: XY[], x: number, y: number, radius: number) {
  const threshold = radius * radius
  return positions.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < threshold)
}

// Locate each teammate's earliest usable cast before clipping. Panning must never
// replace an offscreen origin with a different event from the same round.
export function teammatePins({ rows, agent, map, local, scale, bounds, primary }: TeammateView) {
  const pins: Pin[] = []
  if (!agent || !rows.length) return pins
  const [left, top, width, height] = bounds
  const team = rows[0].round.teamId
  for (const row of rows) {
    const r = row.round
    if (row.state === 'Excluded' || r.issue || r.teamId !== team || r.map !== map || !r.agents.includes(agent)) continue
    const first = new Map<string, Cast>()
    for (const c of r.casts) {
      if (c.agent === agent || !r.agents.includes(c.agent) || !c.point?.every(Number.isFinite)) continue
      if (c.second < (first.get(c.agent)?.second ?? Infinity)) first.set(c.agent, c)
    }
    for (const c of first.values()) {
      const xy = c.point!
      const screen = toScreen(xy, local)
      const [x, y] = screen
      if (x < left || x > left + width || y < top || y > top + height) continue
      // Only combine overlapping markers of the same ability. Keep an observed
      // anchor and the original evidence so opening it cannot change the primary cast.
      const pin = pins.find(p => p.agent === c.agent && p.ability === c.ability && distance(p.screen, screen) < 4.8 * scale)
      if (pin) {
        pin.rows.push(row)
        pin.start = Math.min(pin.start, c.second)
        pin.end = Math.max(pin.end, c.second)
      } else {
        pins.push({ agent: c.agent, ability: c.ability, xy, screen, badge: screen, start: c.second, end: c.second, rows: [row] })
      }
    }
  }
  const occupied = primary ?? rows.flatMap(({ cast }) => cast?.point ? [toScreen(cast.point, local)] : [])
  const labels: XY[] = []
  for (const pin of pins) {
    for (const [dx, dy] of offsets) {
      const x = pin.screen[0] + dx * scale
      const y = pin.screen[1] + dy * scale
      if (Math.min(x - left, left + width - x, y - top, top + height - y) < 3.2 * scale) continue
      if (blocked(occupied, x, y, 7.4 * scale) || blocked(labels, x, y, 6.4 * scale)) continue
      if (dx || dy) pin.badge = [x, y]
      break
    }
    labels.push(pin.badge)
  }
  return pins
}
