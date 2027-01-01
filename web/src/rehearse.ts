import { gameKey, near, type Evidence } from './analyze'
import { firstShooter } from './linkedEvents'
import { pairStats } from './pairStats'

type Pair = [Evidence, Evidence]
export type PracticeLog = Record<string, { objective: string; reviewed: boolean }>
export const practiceKey = (pair: Pair) => JSON.stringify(pair.map(e => e.round.key).sort())

export function canRehearse(pair: Pair) {
  return !!pairStats(pair) && pair.every(e => firstShooter(e.round.shots))
}

// One more comparable observation in review order. No filtering on the result
// or on which location the shooter occupied at the recorded elimination.
export function thirdRound([a, b]: Pair, rows: Evidence[]) {
  const game = gameKey(a.round)
  const stock = a.round.inventory
  const shooter = firstShooter(a.round.shots)?.agent
  if (!pairStats([a, b]) || game !== gameKey(b.round) || stock === 'unknown' || stock !== b.round.inventory ||
      !shooter || shooter !== firstShooter(b.round.shots)?.agent) return
  return rows.find(e => gameKey(e.round) === game && e.round.inventory === stock &&
    e.round.key !== b.round.key && pairStats([a, e]) &&
    near(a.cast!.point!, e.cast!.point!) && near(b.cast!.point!, e.cast!.point!) &&
    firstShooter(e.round.shots)?.agent === shooter)
}
