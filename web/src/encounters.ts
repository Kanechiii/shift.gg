import type { Round, Shot, XY } from './model'
import duel from './duel.json'

// Hand-authored examples in the fictional match timeline. Each row is an independent
// event, never extrapolated from the round result, loadout or buy-phase positions.
type Scene = [key: string, second: number, shooter: string, victim: string, origin: XY, target: XY]
const scenes: Scene[] = [
  ['0:0:1', 42.8, 'Vesper', 'Ember', [26, 23], [46, 36]],
  ['0:0:9', 68.3, 'Cairn', 'Reef', [76, 22], [53, 31]],
  ['0:0:17', 54.6, 'Echo', 'Sable', [48, 9], [74, 20]],
  ['0:0:21', 39.2, 'Prism', 'Orbit', [16, 38], [24, 24]],
  ['0:1:3', 50.3, 'Reef', 'Cairn', [36, 24], [52, 37]],
  ['0:1:6', 75.2, 'Sable', 'Vesper', [74, 24], [50, 10]],
  ['0:1:15', 62.8, 'Rill', 'Wisp', [44, 39], [16, 22]],
  ['0:1:16', 37.6, 'Orbit', 'Ember', [73, 25], [52, 39]],
  ['0:2:2', 51.1, 'Wisp', 'Prism', [16, 45], [48, 31]],
  ['0:2:6', 40.7, 'Ember', 'Echo', [43, 30], [77, 43]],
  ['0:2:15', 46.9, 'Orbit', 'Rill', [56, 55], [20, 44]],
  ['0:2:18', 58.2, 'Sable', 'Reef', [21, 39], [54, 30]],
  ['1:0:5', 60.4, 'Reef', 'Prism', [18, 40], [24, 19]],
  ['1:0:9', 74.3, 'Sable', 'Vesper', [22, 21], [49, 37]],
  ['1:0:14', 58.1, 'Orbit', 'Rill', [73, 21], [47, 36]],
  ['1:0:18', 44.6, 'Ember', 'Echo', [18, 28], [50, 10]],
  ['1:1:4', 45.5, 'Vesper', 'Ember', [75, 19], [56, 34]],
  ['1:1:9', 40.8, 'Rill', 'Orbit', [15, 42], [26, 21]],
  ['1:1:16', 64.2, 'Echo', 'Prism', [26, 19], [48, 39]],
  ['1:1:21', 48.3, 'Prism', 'Echo', [71, 23], [52, 33]],
  ['2:0:2', 66.5, 'Wisp', 'Cairn', [52, 36], [76, 24]],
  ['2:0:6', 56.2, 'Prism', 'Vesper', [25, 26], [48, 38]],
  ['2:0:15', 47.7, 'Cairn', 'Reef', [74, 20], [54, 37]],
  ['2:0:20', 39.9, 'Vesper', 'Sable', [48, 11], [25, 28]],
  ['2:2:3', 52.3, 'Echo', 'Rill', [73, 43], [47, 30]],
  ['2:2:9', 47.3, 'Rill', 'Orbit', [25, 42], [49, 27]],
  ['2:2:13', 41.2, 'Orbit', 'Prism', [47, 31], [22, 41]],
  ['2:2:18', 48.5, 'Ember', 'Wisp', [55, 26], [78, 40]],
  ['3:0:3', 56.3, 'Orbit', 'Sable', [16, 39], [22, 24]],
  ['3:0:9', 46.7, 'Ember', 'Reef', [72, 20], [50, 32]],
  ['3:0:15', 61.3, 'Vesper', 'Cairn', [25, 20], [46, 38]],
  ['3:0:21', 52.1, 'Sable', 'Wisp', [77, 23], [49, 36]],
  ['3:1:2', 57.5, 'Reef', 'Ember', [22, 25], [51, 10]],
  ['3:1:6', 38.6, 'Sable', 'Echo', [50, 39], [75, 25]],
  ['3:1:17', 42.7, 'Wisp', 'Prism', [76, 25], [48, 36]],
  ['3:1:21', 59.6, 'Prism', 'Reef', [18, 35], [25, 20]],
  ['3:2:1', 55.3, 'Echo', 'Cairn', [47, 27], [26, 40]],
  ['3:2:6', 53.4, 'Cairn', 'Vesper', [79, 43], [53, 33]],
  ['3:2:13', 62.5, 'Vesper', 'Rill', [21, 44], [48, 54]],
  ['3:2:18', 49.1, 'Rill', 'Wisp', [50, 28], [74, 45]],
  ['0:0:4', 33.6, 'Vesper', 'Prism', [25, 24], [51, 36]],
  ['0:0:6', 47.2, 'Ember', 'Wisp', [18, 44], [26, 26]],
  ['0:0:7', 41.1, 'Vesper', 'Rill', [27, 21], [78, 40]],
  ['0:0:12', 41.2, 'Orbit', 'Ember', [51, 38], [71, 20]],
  ['0:0:12', 46.9, 'Prism', 'Reef', [76, 23], [78, 43]],
  ['0:0:15', 40.4, 'Prism', 'Reef', [73, 20], [61, 47]],
  ['0:0:18', 45.3, 'Cairn', 'Echo', [25, 26], [22, 45]],
  ['0:0:22', 41.9, 'Orbit', 'Rill', [51, 38], [77, 41]],
  ['0:1:3', 85.7, 'Sable', 'Echo', [28, 20], [73, 26]],
  ['0:1:6', 34.8, 'Vesper', 'Ember', [77, 23], [24, 43]],
  ['0:1:9', 39.7, 'Vesper', 'Rill', [74, 23], [79, 44]],
  ['0:1:12', 35.6, 'Prism', 'Orbit', [26, 23], [52, 35]],
  ['0:1:21', 65.2, 'Sable', 'Orbit', [74, 25], [39, 47]],
  ['0:2:3', 43.0, 'Sable', 'Echo', [63, 18], [78, 22]],
  ['0:2:12', 47.3, 'Prism', 'Wisp', [73, 40], [22, 19]],
  ['0:2:20', 61.0, 'Wisp', 'Sable', [69, 43], [27, 40]],
  ['0:2:21', 85.0, 'Prism', 'Vesper', [70, 40], [29, 40]],
  ['1:0:3', 53.8, 'Cairn', 'Orbit', [49, 36], [63, 47]],
  ['1:0:6', 40.8, 'Prism', 'Reef', [73, 21], [22, 44]],
  ['1:0:10', 76.8, 'Vesper', 'Cairn', [77, 40], [61, 46]],
  ['1:0:17', 46.6, 'Vesper', 'Cairn', [26, 24], [59, 46]],
  ['1:0:20', 44.8, 'Vesper', 'Cairn', [26, 21], [22, 46]],
  ['1:0:21', 47.9, 'Ember', 'Vesper', [21, 43], [26, 23]],
  ['1:1:3', 35.3, 'Prism', 'Wisp', [27, 24], [38, 45]],
  ['1:1:9', 48.2, 'Vesper', 'Rill', [50, 36], [31, 22]],
  ['1:1:12', 42.9, 'Ember', 'Wisp', [79, 41], [73, 25]],
  ['1:1:13', 46.1, 'Vesper', 'Sable', [73, 21], [37, 43]],
  ['1:1:15', 33.9, 'Ember', 'Wisp', [81, 43], [41, 47]],
  ['1:1:18', 33.6, 'Ember', 'Vesper', [78, 40], [52, 37]],
  ['1:1:19', 42.1, 'Vesper', 'Sable', [77, 23], [21, 43]],
  ['1:1:22', 80.9, 'Wisp', 'Sable', [21, 40], [39, 47]],
  ['2:0:3', 41.5, 'Cairn', 'Reef', [78, 41], [26, 25]],
  ['2:0:5', 36.3, 'Vesper', 'Ember', [25, 21], [76, 42]],
  ['2:0:8', 58.2, 'Vesper', 'Cairn', [48, 38], [62, 45]],
  ['2:0:9', 38.0, 'Ember', 'Wisp', [22, 43], [75, 42]],
  ['2:0:11', 33.6, 'Vesper', 'Sable', [24, 20], [49, 37]],
  ['2:0:15', 41.6, 'Orbit', 'Prism', [49, 37], [73, 24]],
  ['2:0:21', 79.1, 'Rill', 'Vesper', [69, 20], [75, 43]],
  ['2:2:6', 43.6, 'Vesper', 'Ember', [25, 40], [69, 40]],
  ['2:2:9', 37.1, 'Vesper', 'Ember', [24, 42], [25, 20]],
  ['2:2:15', 78.1, 'Sable', 'Echo', [50, 29], [24, 17]],
  ['2:2:18', 85.1, 'Echo', 'Sable', [49, 28], [72, 42]],
  ['2:2:21', 70.2, 'Prism', 'Reef', [76, 25], [28, 38]],
  ['3:0:3', 36.9, 'Prism', 'Echo', [73, 21], [78, 39]],
  ['3:0:6', 56.3, 'Cairn', 'Echo', [70, 22], [47, 37]],
  ['3:0:8', 39.0, 'Orbit', 'Ember', [47, 34], [75, 40]],
  ['3:0:12', 38.8, 'Vesper', 'Cairn', [23, 24], [60, 47]],
  ['3:0:18', 45.5, 'Vesper', 'Ember', [27, 21], [63, 47]],
  ['3:0:21', 70.7, 'Vesper', 'Prism', [78, 43], [25, 26]],
  ['3:1:3', 44.2, 'Prism', 'Echo', [24, 24], [71, 22]],
  ['3:1:12', 46.7, 'Ember', 'Reef', [79, 43], [25, 42]],
  ['3:1:15', 40.2, 'Ember', 'Echo', [80, 44], [40, 43]],
  ['3:1:18', 40.0, 'Ember', 'Vesper', [79, 42], [39, 46]],
  ['3:1:20', 77.4, 'Reef', 'Prism', [72, 22], [22, 39]],
  ['3:2:3', 50.6, 'Rill', 'Reef', [47, 25], [26, 38]],
  ['3:2:6', 38.9, 'Orbit', 'Sable', [47, 28], [72, 41]],
  ['3:2:9', 37.7, 'Prism', 'Reef', [74, 43], [23, 18]],
  ['3:2:11', 38.6, 'Orbit', 'Prism', [47, 29], [27, 40]],
  ['3:2:12', 33.8, 'Ember', 'Reef', [21, 22], [27, 42]],
  ['3:2:16', 64.4, 'Wisp', 'Ember', [49, 26], [28, 38]],
  ['3:2:19', 34.9, 'Vesper', 'Prism', [24, 42], [21, 17]],
  ['3:2:21', 41.4, 'Ember', 'Echo', [20, 21], [49, 26]],
  ['3:2:22', 46.6, 'Vesper', 'Prism', [27, 41], [60, 18]],
]

// Authored with the timeline. Which agent has the Operator when buying ends, by game and round.
const carriers: Record<string, Record<string, number[]>> = {
  '0:0': { Vesper: [1, 4, 7], Ember: [3, 6], Cairn: [9, 18], Orbit: [12, 22], Prism: [12, 15, 21], Echo: [17] },
  '0:1': { Reef: [3], Sable: [3, 6, 21], Vesper: [6, 9], Ember: [9], Prism: [12, 18], Rill: [15], Orbit: [16] },
  '0:2': { Wisp: [2, 20], Sable: [3, 18], Vesper: [5, 8, 11], Ember: [6, 9], Prism: [12, 15, 21], Orbit: [15] },
  '1:0': { Cairn: [3], Reef: [5], Prism: [6, 15], Sable: [9], Vesper: [10, 17, 20], Orbit: [14], Ember: [18, 21] },
  '1:1': { Prism: [3, 6, 21], Vesper: [4, 9, 13, 19], Rill: [9], Ember: [12, 15, 18], Echo: [16], Wisp: [22] },
  '2:0': { Wisp: [2], Cairn: [3, 15], Vesper: [5, 8, 11, 20], Prism: [6, 12, 18], Ember: [9], Orbit: [15], Rill: [21] },
  '2:2': { Echo: [3, 18], Ember: [3, 12, 18], Vesper: [6, 9], Prism: [6, 21], Rill: [9], Orbit: [13], Sable: [15] },
  '3:0': { Orbit: [3, 8], Prism: [3], Cairn: [6, 15, 18], Ember: [9], Vesper: [12, 15, 18, 21], Rill: [12], Sable: [21] },
  '3:1': { Reef: [2, 14, 20], Prism: [3, 21], Sable: [6], Orbit: [7], Ember: [12, 15, 18], Wisp: [17] },
  '3:2': { Echo: [1], Rill: [3, 18], Orbit: [6, 11], Cairn: [6], Prism: [9], Ember: [12, 15, 21], Vesper: [13, 19, 22], Wisp: [16] },
}

const timeline = new Map<string, Omit<Encounter, 'round'>[]>()
for (const [key, second, shooter, victim, origin, target] of scenes) {
  const id = 'demo:' + key
  timeline.set(id, [...(timeline.get(id) ?? []), { second, shooter, victim, origin, target }])
}

const prefix = duel.teams[1].id + ':'
const base = (key: string) => key.startsWith(prefix) ? key.slice(prefix.length) : key

export type Encounter = { round: Round; second: number; shooter: string; victim: string; origin: XY; target: XY }
export function eventsFor(rows: { round: Round }[]): Encounter[] {
  return rows.flatMap(({ round }) =>
    round.issue ? [] : (timeline.get(base(round.key)) ?? []).map((event) => ({ ...event, round })))
}

// The fictional buy phase always lasts 30 seconds. Local rounds measure their own.
export const buyPhase = 30
export function operatorUse(r: Round): { holders: string[] | null; shots: Shot[] } {
  const id = base(r.key).slice('demo:'.length)
  const at = id.lastIndexOf(':')
  const held = Object.entries(carriers[id.slice(0, at)] ?? {})
    .filter(([agent, rounds]) => r.agents.includes(agent) && rounds.includes(Number(id.slice(at + 1))))
    .map(([agent]) => agent)
  return {
    holders: r.inventory === 'unknown' ? null : held,
    shots: (timeline.get('demo:' + id) ?? []).filter((e) => r.agents.includes(e.shooter))
      .map((e) => ({ agent: e.shooter, point: e.origin, second: Math.round(10 * (e.second - buyPhase)) / 10 })),
  }
}
