import { expect, test } from 'vitest'
import { analyze, defaults, distance, type Evidence } from './analyze'
import { fictional } from './fictional'
import type { Cast, XY } from './model'
import { teammatePins, type TeammateView } from './teammates'

function cast(agent: string, point: XY | null, second: number, ability = 'Smoke'): Cast {
  return { agent, point, second, ability }
}
function row(key: string, ...casts: Cast[]): Evidence {
  return {
    round: { ...fictional.rounds[0], key, casts },
    state: 'No observed cast', reason: 'No matching event', suffix: '',
  }
}
const view: Omit<TeammateView, 'rows'> = {
  map: 'Meridian', agent: 'Vesper', local: false, bounds: [0, 0, 100, 64], scale: 1,
}

test('each teammate contributes only their earliest located cast across abilities, including ties', () => {
  const one = row('one',
    cast('Vesper', [5, 5], 2), cast('Orbit', [30, 30], 18), cast('Orbit', null, 1),
    cast('Orbit', [10, 12], 8, 'Screen'), cast('Orbit', [2, 2], 8), cast('Reef', [50, 52], 0),
    cast('Wisp', null, 4), cast('Ember', [12, 18], 7))
  const pins = teammatePins({ ...view, rows: [one] })
  expect(pins).toMatchObject([
    { agent: 'Orbit', ability: 'Screen', xy: [10, 12], start: 8, end: 8, rows: [one] },
    { agent: 'Reef', xy: [50, 52], start: 0, end: 0, rows: [one] },
  ])
  expect(one.cast).toBeUndefined()
})

test('only eligible rounds from the selected team, map and lineup contribute', () => {
  const rows = ['one', 'other', 'away', 'excluded', 'issue', 'absent'].map(key => row(key, cast('Orbit', [4, 8], 10)))
  rows[1].round.teamId = 'rivals'
  rows[2].round.map = 'Basin'
  rows[3].state = 'Excluded'
  rows[4].round.issue = 'Missing buy boundary'
  rows[5].round.agents = ['Orbit']
  expect(teammatePins({ ...view, rows })).toMatchObject([{ rows: [rows[0]] }])
  expect(teammatePins({ ...view, rows, agent: '' })).toEqual([])
  expect(teammatePins({ ...view, rows: [] })).toEqual([])
})

test('nearby markers carry the original rows for the displayed agent and ability only', () => {
  const a = row('a', cast('Orbit', [25, 25], 11))
  const b = row('b', cast('Orbit', [26, 25], 4))
  const c = row('c', cast('Orbit', [80, 20], 6))
  const d = row('d', cast('Orbit', [25, 25], 2, 'Screen'))
  const e = row('e', cast('Reef', [25, 25], 3, 'Beacon'))
  expect(teammatePins({ ...view, rows: [a, b, c, d, e] })).toMatchObject([
    { xy: [25, 25], rows: [a, b], start: 4, end: 11 },
    { xy: [80, 20], rows: [c] }, { rows: [d] }, { rows: [e] },
  ])
  expect(teammatePins({ ...view, rows: [b] })).toMatchObject([{ xy: [26, 25], rows: [b] }])
})

test('local coordinates use the map axes and clipping never substitutes a later cast', () => {
  const a = row('a', cast('Orbit', [-10, 20], 1), cast('Orbit', [-2, 3], 4))
  const local = { ...view, local: true, rows: [a] }
  expect(teammatePins(local)).toMatchObject([{ xy: [-10, 20], screen: [20, 10] }])
  expect(teammatePins({ ...local, bounds: [0, 0, 5, 5] })).toEqual([])
})

test('crowded labels leave primary pins tappable without shifting the recorded origins', () => {
  const point: XY = [2, 2]
  const a = row('a', cast('Orbit', point, 2), cast('Reef', point, 3))
  a.cast = cast('Vesper', point, 5)
  const [orbit, reef] = teammatePins({ ...view, rows: [a] })
  for (const pin of [orbit, reef]) {
    expect(pin.screen).toEqual(point)
    const [x, y] = pin.badge
    expect(Math.hypot(x - 2, y - 2)).toBeGreaterThan(7)
    expect(Math.min(x, y)).toBeGreaterThan(3)
  }
  expect(Math.hypot(orbit.badge[0] - reef.badge[0], orbit.badge[1] - reef.badge[1])).toBeGreaterThan(6)
})

test('a dimmed cast outside the time band can displace the badge without contributing a teammate round', () => {
  const a = row('a', cast('Orbit', [-20, 30], 5))
  const [pin] = teammatePins({ ...view, rows: [a], local: true, primary: [[30, 20]] })
  expect(pin.screen).toEqual([30, 20])
  expect(pin.rows).toEqual([a])
  expect(Math.hypot(pin.badge[0] - 30, pin.badge[1] - 20)).toBeGreaterThan(7)
})

test('badges on the full example do not overlap primary markers, site labels or each other', () => {
  const { rows, points } = analyze(fictional, defaults(fictional))
  const landmarks: XY[] = [[14, 23], [48.5, 45.5], [83.5, 24], [49.5, 23], [51, 7], [21, 35], [81, 32], [50, 58]]
  const labels = landmarks.flatMap(([x, y]) => [-3, 0, 3].map((dx): XY => [x + dx, y]))
  const primary = [...labels, ...points.map(p => p.xy)]
  const pins = teammatePins({ ...view, rows, primary, bounds: [-3, -.86, 106, 65.72] })
  for (const pin of pins) {
    expect(primary.every(p => distance(p, pin.badge) >= 7.4), pin.agent).toBe(true)
    expect(pins.every(p => p === pin || distance(p.badge, pin.badge) >= 6.4), pin.agent).toBe(true)
  }
})

test('a dense corner uses free slots beyond the local search without moving the observed casts', () => {
  const origin: XY = [1, 1]
  const a = row('a', cast('Orbit', origin, 2), cast('Reef', origin, 3))
  const primary: XY[] = []
  for (let x = 0; x <= 24; x += 6) {
    for (let y = 0; y <= 24; y += 6) primary.push([x, y])
  }
  const scene = { ...view, rows: [a], primary }
  const pins = teammatePins(scene)
  expect(pins).toHaveLength(2)
  for (const pin of pins) {
    expect(pin.screen).toEqual(origin)
    expect(pin.rows).toEqual([a])
    expect(primary.every(p => distance(pin.badge, p) >= 7.4)).toBe(true)
    const [x, y] = pin.badge
    expect(Math.min(x, 100 - x, y, 64 - y)).toBeGreaterThanOrEqual(3.2)
    expect(distance(origin, pin.badge)).toBeLessThan(40)
  }
  expect(distance(pins[0].badge, pins[1].badge)).toBeGreaterThanOrEqual(6.4)
  expect(teammatePins(scene)).toEqual(pins)
})

test('diagonally adjacent square tap targets stay separate even with a zoomed viewport', () => {
  for (const scale of [1, 0.5]) {
    const x = 31, y = 17
    const a = row('a', cast('Orbit', [x, y], 2), cast('Reef', [x + 5 * scale, y + 5 * scale], 3))
    const [one, two] = teammatePins({ ...view, scale, rows: [a] })
    const gap = Math.max(Math.abs(one.badge[0] - two.badge[0]), Math.abs(one.badge[1] - two.badge[1]))
    expect(gap).toBeGreaterThanOrEqual(6.4 * scale)
    expect(one.badge).toBe(one.screen)
    expect(two.screen).toEqual([x + 5 * scale, y + 5 * scale])
  }
})
