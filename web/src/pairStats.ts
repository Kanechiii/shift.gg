import { distance, type Evidence } from './analyze'
import type { Cast, XY } from './model'

function located(e: Evidence): e is Evidence & { cast: Cast & { point: XY } } {
  const { state, round, cast } = e
  return !round.issue && (state === 'Inside area' || state === 'Elsewhere' || state === 'Observed')
    && !!cast?.point && cast.point.every(Number.isFinite) && Number.isFinite(cast.second) && cast.second >= 0
}

const seconds = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 6 })
export const castTime = (second: number) => seconds.format(second) + ' s'

export function pairStats([a, b]: [Evidence, Evidence]) {
  const x = a.round
  const y = b.round
  if (!located(a) || !located(b) ||
      x.key === y.key || x.teamId !== y.teamId || x.patch !== y.patch || x.map !== y.map || x.side !== y.side ||
      a.cast.agent !== b.cast.agent || a.cast.ability !== b.cast.ability) return null

  // Use the same microsecond precision as the timing pair selector.
  const gap = Math.round(b.cast.second * 1_000_000) - Math.round(a.cast.second * 1_000_000)
  return {
    timing: gap === 0 ? 'Same cast time' : 'B cast ' + castTime(Math.abs(gap) / 1_000_000) + (gap > 0 ? ' later' : ' earlier'),
    separation: distance(a.cast.point, b.cast.point).toFixed(1) + ' m apart',
  }
}
