import { useMemo, useState } from 'react'
import { ArrowUpRight, Info, ScanEye } from 'lucide-react'
import { Detail } from './Detail'
import { gameKey, type Filters, type Match, type Summary } from './analyze'
import { date, pct } from './Panels'
import { changeLabel, coverageWarning, rangeLabel, type Periods } from './periods'
import { placeName } from './places'
import { predictability } from './predictability'
import { BlindReplay } from './BlindReplay'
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
  const [testing, test] = useState(false)
  const read = useMemo(() => predictability(s, periods), [s, periods])
  if (!read || !periods || !s.center) return (
    <section className="scoutEmpty" aria-label="Self-scout evidence">
      <p>{s.manual ? 'Restore the automatic area to check repeats across games.'
        : 'Select two or more games in known order with located first casts.'}</p>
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
      <button className="replayToggle" aria-expanded={testing} onClick={() => test(!testing)}>
        <ScanEye size={17} aria-hidden="true" />{testing ? 'Back to self-scout' : 'Test tendency'}
      </button>
      {testing ? <BlindReplay s={s} map={f.map} local={local} open={open} /> : <>
      <div>
        <h3>Repeats within 5 m{place && ' near ' + place}</h3>
        <div className="scoutCompare">
          {([['Earlier', earlier], ['Latest', latest]] as const).map(([label, part]) => (
            <div key={label}>
              {(['repeats', 'exceptions'] as const).map(kind => {
                const rows = part[kind]
                const repeats = kind === 'repeats'
                const text = count(rows.length, repeats ? 'repeat' : 'exception')
                const share = pct(rows.length, part.located)
                const sample = rows.length + ' of ' + part.located + ' located'
                return (
                  <button key={kind} disabled={!rows.length} aria-label={label + ', ' + text}
                    aria-description={share + ', ' + sample}
                    onClick={() => open({ label: label + ', ' + text, rows })}>
                    {repeats ? <>
                      <span><i className="scoutKey" data-state="Inside area" />{label}{rows.length > 0 && <ArrowUpRight size={16} aria-hidden="true" />}</span>
                      <strong>{share}</strong>
                      <span>{sample}</span>
                    </> : <><i className="scoutKey" data-state="Elsewhere" />{text}</>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <p className="scoutChange">
          <strong>Change {changeLabel(periods.change)}</strong>
          {range ? 'Latest ' + range.position + ' the earlier range of ' + rangeLabel(range) : 'against one earlier game'}
        </p>
        {warning && <p className="scoutWarning">{warning.reason}</p>}
      </div>
      <div>
        <div className="scoutHeader">
          <h3>By game</h3>
          <Detail className="scoutDetail" detail={<>
            <b>{team} first casts</b>
            <span>Located<strong>{s.points.length} of {s.rows.length} rounds</strong></span>
            <span>Outlines<strong>{s.rows.length - s.points.length} unavailable</strong></span>
            The earlier games set the centre. Tall marks show repeats and short marks show exceptions.
            Only located casts count. Change is in percentage points.
          </>}>
            {s.points.length} of {s.rows.length} located <Info size={15} aria-hidden="true" />
          </Detail>
        </div>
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
        <div className="scoutSummary">
          <span>Over 50% in <b>{majority} of {covered}</b> earlier {covered === 1 ? 'game' : 'games'}</span>
          {omission ? (
            <Detail className="scoutDetail" detail={<>
              <b>Earlier repeat share</b>
              Leave out each earlier game in turn, keeping the centre fixed.
              {omission.changes ? ' This can change the comparison.' : ' The comparison holds each time.'}
            </>}>
              Omit one game <b>{omissionLabel}</b><Info size={15} aria-hidden="true" />
            </Detail>
          ) : <span>Two earlier games needed to test one game’s influence.</span>}
        </div>
        {omission?.changes && <p className="scoutWarning">Removing one game can change the result.</p>}
      </div>
      <RadiusStudy s={s} local={local} periods={periods} open={open} />
      </>}
    </section>
  )
}
