import type { Evidence } from './analyze'
import { castTime, pairStats } from './pairStats'
import { title } from './Panels'
import { placeName } from './places'
import { inventoryLabels, operatorRound } from './Rounds'
import { roundFacts } from './scouting'
import './pairFacts.css'

export function PairFacts({ pair, local }: { pair: [Evidence, Evidence]; local: boolean }) {
  const stats = pairStats(pair)
  if (!stats) return null

  const columns = pair.map(({ round, cast, state }) => {
    const place = placeName(round.map, cast!.point!, local)
    const { possession, status, shots } = operatorRound(round, local)
    return {
      cast: <>{title(cast!.agent)} {title(cast!.ability)}<span>{place ? (local ? 'Near ' + place : place) : state}</span></>,
      time: castTime(cast!.second),
      loadout: round.loadout?.toLocaleString('en-US') ?? 'Unknown loadout',
      buy: <>{inventoryLabels[round.inventory]}{round.inventory === 'with' && <span>{possession}</span>}</>,
      eliminations: shots.length ? shots.map((shot, i) => (
        <div key={i}>{shot.agent}, {shot.time}<span>{shot.place}</span></div>
      )) : status,
      result: <b data-won={round.won}>{roundFacts(round).result}</b>,
    }
  })
  const rows = [
    ['First cast', 'cast'], ['From round start', 'time'], ['Team loadout', 'loadout'],
    ['At buy end', 'buy'], ['Operator eliminations', 'eliminations'], ['Result', 'result'],
  ] as const

  return (
    <section className="pairFacts" aria-label="Round comparison facts">
      <div className="pairDelta" aria-live="polite" aria-atomic="true">
        <strong>{stats.timing}</strong>
        <strong>{stats.separation}</strong>
        <span>Straight-line distance between cast origins. This does not measure a route.</span>
      </div>
      <table aria-label="First casts and team results">
        <thead><tr><th scope="col">Evidence</th><th scope="col">Round A</th><th scope="col">Round B</th></tr></thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {columns.map((column, i) => <td key={i}>{column[key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
