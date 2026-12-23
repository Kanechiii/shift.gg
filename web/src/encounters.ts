import type { Round, XY } from './model'
import { teams } from './fictional'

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
]

const timeline = new Map(
  scenes.map(
    ([key, second, shooter, victim, origin, target]) =>
      ['demo:' + key, { second, shooter, victim, origin, target }] as const,
  ),
)

export function eventsFor(rows: { round: Round }[]) {
  const prefix = teams[1].id + ':'
  return rows.flatMap(({ round }) => {
    const event = timeline.get(round.key.startsWith(prefix) ? round.key.slice(prefix.length) : round.key)
    return event && !round.issue ? [{ ...event, round }] : []
  })
}

export type Encounter = ReturnType<typeof eventsFor>[number]
