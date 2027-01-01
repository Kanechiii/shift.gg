import { useMemo } from 'react'
import { gameKey, type Filters, type Match, type Summary } from './analyze'
import { date, pct } from './Panels'
import { changeLabel, coverageWarning, rangeLabel, type Periods } from './periods'
import { placeName } from './places'
import { predictability } from './predictability'
import { RadiusStudy } from './RadiusStudy'
import type { EvidenceGroup } from './scouting'
import './selfScout.css'

type Props = {
  s: Summary; f: Filters; periods: Periods | null; team: string; local: boolean
  open: (group: EvidenceGroup) => void
}
const gameLabel = (m: Match) => date(m.date, true) + m.suffix
const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')

export function SelfScout({ s, f, periods, team, local, open }: Props) {
  const read = useMemo(() => predictability(s, periods), [s, periods])
  if (!read || !periods || !s.center) return (
    <section aria-label="Self-scout evidence">
      <p>{s.manual ? 'Restore the automatic area to check repeats across games.'
        : 'Select at least two games in a known order with located first casts in the earlier games and the latest game.'}</p>
    </section>
  )
  const { earlier, latest, games, omission, dominance, covered, majority } = read
  const place = placeName(f.map, s.center, local)
  const warning = coverageWarning(periods)
  const range = periods.range
  const omissionLabel = omission && (Math.round(omission.low) === Math.round(omission.high)
    ? Math.round(omission.low) + '%' : Math.round(omission.low) + '–' + Math.round(omission.high) + '%')
  return (
    <section className="selfScout" aria-label="Self-scout evidence">
      <div>
        <h3>Repeat casts within 5 m{place && ' near ' + place}</h3>
        <div className="scoutCompare">
          {([['Earlier', earlier], ['Latest', latest]] as const).map(([label, part]) => (
            <div key={label}>
              <b>{label}</b>
              <strong>{pct(part.repeats.length, part.located)}</strong>
              <span>{part.repeats.length} of {part.located} located</span>
              {(['repeats', 'exceptions'] as const).map(kind => {
                const rows = part[kind]
                const text = count(rows.length, kind === 'repeats' ? 'repeat' : 'exception')
                return (
                  <button key={kind} disabled={!rows.length} aria-label={label + ', ' + text}
                    onClick={() => open({ label: label + ', ' + text, rows })}>
                    <i className="scoutKey" data-state={kind === 'repeats' ? 'Inside area' : 'Elsewhere'} />
                    {text}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <p><strong>{changeLabel(periods.change)}</strong>. The latest share is {range
          ? range.position + ' the earlier range of ' + rangeLabel(range)
          : 'compared with one earlier game with located casts'}.</p>
        {warning && <p className="scoutWarning">{warning.reason}</p>}
      </div>
      <div>
        <h3>Which games support the pattern?</h3>
        <p>{team} repeated the origin in more than half of located casts in {majority} of {covered} earlier {covered === 1 ? 'game' : 'games'} with coverage.</p>
        <div className="scoutGames">
          {games.map(({ match, rows, repeats, located }) => {
            const name = gameLabel(match)
            const missing = rows.length - located
            return (
              <button key={gameKey(match)} onClick={() => open({ label: 'Self-scout, ' + name, rows })}
                aria-label={'Review ' + name + ', ' + repeats.length + ' repeats in ' + located + ' located casts, ' + missing + ' unavailable'}>
                <span>{date(match.date)}{match.suffix}</span>
                <span className="scoutRounds" aria-hidden="true">
                  {rows.map(row => <i key={row.round.key} data-state={row.state} />)}
                </span>
                <b>{located ? repeats.length + ' of ' + located : '—'}</b>
              </button>
            )
          })}
        </div>
        {dominance && <p className="scoutWarning">{gameLabel(dominance.match)} contributed more than half the earlier repeats.</p>}
        <p>{omission ? <>
          Leaving out one earlier game at a time gives <b>{omissionLabel}</b> with the same centre.
          {omission.changes ? ' A single omission changes the comparison.' : ' The comparison holds each time.'}
        </> : 'A second covered earlier game is needed to check how much one game influences the comparison.'}</p>
        <details>
          <summary>How to read this</summary>
          <p>First casts had reliable origins in {s.points.length} of {s.rows.length} rounds.
            The earlier games set the centre. Each mark represents one round in order.
            Solid marks show repeats, shorter marks show exceptions and outlines show unavailable rounds.
            Shares use only located first casts. The change is in percentage points.</p>
        </details>
      </div>
      <RadiusStudy s={s} periods={periods} open={open} />
    </section>
  )
}
