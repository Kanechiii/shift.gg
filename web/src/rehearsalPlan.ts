import type { Summary } from './analyze'
import { assess, type Periods } from './periods'

export function rehearsal(s: Summary, periods: Periods | null) {
  const direction = periods?.range?.position
  if (!periods || !direction || direction === 'within' || assess(s, periods).level !== 'review') return null

  // Each button opens its original rows, with the same fixed area and located
  // denominator as the chart. A missing cast belongs to neither group.
  function groups(period: Periods['earlier'], label: string, supportsInside: boolean) {
    function group(inside: boolean) {
      const rows = period.rows.filter(e => e.state === (inside ? 'Inside area' : 'Elsewhere'))
      return {
        label: label + ', ' + rows.length + ' of ' + period.points.length + (inside ? ' inside' : ' outside'),
        rows, inside, total: period.points.length,
      }
    }
    return { support: group(supportsInside), challenge: group(!supportsInside) }
  }

  const before = groups(periods.earlier, 'Earlier', direction === 'below')
  const after = groups(periods.latest, 'Latest', direction === 'above')
  return {
    direction,
    support: [before.support, after.support],
    challenge: [before.challenge, after.challenge],
  }
}
