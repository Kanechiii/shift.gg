import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Evidence, Filters, Summary } from './analyze'
import { FindingCard } from './Brief'
import { contrast } from './contrast'
import { operatorFinding, type OperatorUse } from './operator'
import { PairMaps } from './PairMaps'
import { castTime } from './pairStats'
import { date, pct, sideNames, title } from './Panels'
import { assess, splitGames } from './periods'
import { placeName } from './places'
import { observedPlace, operatorRound, RoundMap } from './Rounds'
import type { EvidenceGroup } from './scouting'
import './coachView.css'

type Props = {
  s: Summary
  f: Filters
  team: string
  local: boolean
  pin: EvidenceGroup | null
  pair: [Evidence, Evidence] | null
  marked: Evidence[]
  note: string
  practice?: { objective: string; reviewed: boolean }
  operator?: OperatorUse
  warnings?: string
}

function CastFinding({ s, f, local }: Pick<Props, 's' | 'f' | 'local'>) {
  const periods = splitGames(s)
  const assessment = assess(s, periods)
  const place = s.center && placeName(f.map, s.center, local)
  return <section className="coachFinding" aria-label="Cast finding">
    <h3>{f.ability ? title(f.agent) + ' ' + title(f.ability) : 'Utility'}</h3>
    <strong>{periods ? 'First casts within 5 m' + (place ? ' near ' + place : '') : 'First cast coverage'}</strong>
    {periods && <div className="coachSplit">
      {([periods.earlier, periods.latest]).map(({ hits, points }, i) => (
        <div key={i}>
          {i ? 'Latest game' : 'Earlier'}
          <b>{pct(hits, points.length)}</b>
          <span>{hits} of {points.length}</span>
        </div>
      ))}
    </div>}
    <p>{s.eligible ? s.points.length + ' of ' + s.eligible + ' eligible rounds with a located cast.' : 'No eligible rounds.'}
      {periods && !s.manual && ' Earlier games set the circle.'}</p>
    {assessment.level !== 'review' && <p className="coachCaution">{assessment.reason}</p>}
  </section>
}

function OperatorFinding({ use, local }: { use: OperatorUse; local: boolean }) {
  const { headline, timing } = operatorFinding(use, local)
  return <section className="coachFinding" aria-label="Operator finding">
    <h3>Operator</h3>
    <strong>{headline}</strong>
    {timing && <p>{timing}</p>}
  </section>
}

function RoundFocus({ s, local, pin, operator, rows, label, map }: Pick<Props, 's' | 'local' | 'pin' | 'operator'> & {
  rows: Evidence[]; label: string; map: boolean
}) {
  const [index, select] = useState(0)
  const row = rows[index]
  const { round, suffix, cast } = row
  // A single round can contain eliminations from several cells. Keep only the pinned events.
  const shots = pin ? pin.finding?.shots?.filter(shot => shot.row.round.key === round.key) ?? [] : round.shots
  const weapon = operator && {
    ...operatorRound({ ...round, shots }, local, pin ? null : operator.center),
    use: pin ? { ...operator, center: null } : operator,
  }
  function step(by: number) {
    if (rows[index + by]) select(index + by)
  }
  return <section className="coachRounds" aria-label={label} onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  }}>
    <div className="coachStep">
      <h3>{label}</h3>
      {rows.length > 1 && <>
        <button aria-label="Previous round" aria-disabled={!index} onClick={() => step(-1)}><ChevronLeft /></button>
        <span>{index + 1} of {rows.length}</span>
        <button aria-label="Next round" aria-disabled={index === rows.length - 1} onClick={() => step(1)}><ChevronRight /></button>
      </>}
    </div>
    <div role="status" aria-atomic="true">
      <div className="coachEvent" key={round.key}>
        <strong>{date(round.date)}{suffix}, Round {round.number}</strong>
        {weapon ? weapon.shots.length ? weapon.shots.map((shot, i) => (
          <span key={i}>{shot.agent}, {shot.place}, {castTime(shots![i].second)} after buy end</span>
        )) : <span>{weapon.status}</span> : cast ? (
          <span>{title(cast.ability)}, {observedPlace(round.map, cast.point, local)}, {castTime(cast.second)} from round start</span>
        ) : <span>{row.state === 'Excluded' ? row.reason : row.state}</span>}
      </div>
    </div>
    {map && <>
      {/* The active circle can differ from a replay pin. Never draw it as evidence of that pin. */}
      <RoundMap e={pin ? { ...row, state: 'Observed' } : row} s={pin ? { ...s, center: null } : s}
        local={local} operator={weapon} />
      {local && <p>Estimated coverage. +X up, +Y right. Orientation unverified.</p>}
    </>}
  </section>
}

export function CoachView({ s, f, team, local, pin, pair, marked, note, practice, operator, warnings }: Props) {
  const subject = operator ? 'Operator' : [title(f.agent), title(f.ability)].filter(Boolean).join(' ') || 'Utility'
  const examples = pair ?? (!pin && !operator && !marked.length && !s.manual ? contrast(s) : null)
  const rows = pin?.rows ?? (examples ? [] : marked.length ? marked :
    [...new Set(operator?.shots.map(shot => shot.row))])
  const label = pin ? 'Matching rounds' : marked.length ? 'Marked rounds' : 'Rounds with eliminations'
  const rounds = rows.length > 0 && <RoundFocus {...{ s, local, pin, operator, rows, label }} map={!examples} />
  return <div className="coachView">
    <div className="coachScope">
      <strong>{team}</strong>
      <span>{title(f.map)} {sideNames[f.side]}</span>
      <span>Patch {f.patch}</span>
      <b>{local ? 'Local data. Keep private' : 'Fictional data'}</b>
    </div>
    <div className="coachLayout" data-split={!!examples || !!rounds}>
      <div className="coachLead">
        {pin ? <FindingCard group={pin} subject={subject} /> : operator
          ? <OperatorFinding use={operator} local={local} /> : <CastFinding s={s} f={f} local={local} />}
        {examples && rounds}
        <p>{operator ? 'Shooter positions are estimates. Eliminations cannot show how long angles were held.'
          : 'Estimated caster positions. Final placement is unknown.'}</p>
        {warnings && <p className="coachCaution">{warnings}</p>}
      </div>
      {examples ? <section aria-label={pair ? 'Marked pair' : 'Example pair'}>
        <h3>{pair ? 'Marked pair' : 'Example pair'}</h3>
        <p>{title(f.agent)} {title(f.ability)}. {examples.map(({ round, suffix }, i) =>
          (i ? 'B' : 'A') + ' on ' + date(round.date) + suffix).join(', ')}</p>
        <PairMaps pair={examples} s={pin ? { ...s, center: null } : s} local={local} showShots={!!pair} />
        {pair && practice && (practice.objective.trim() || practice.reviewed) && (
          <section className="coachObjective" aria-label="Practice objective">
            <h3>Practice objective</h3>
            {practice.objective.trim() && <strong>{practice.objective}</strong>}
            <p>{practice.reviewed ? 'Footage reviewed' : 'Footage review pending'}</p>
          </section>
        )}
      </section> : rounds}
    </div>
    {note.trim() && <section className="coachNote" aria-label="Coach note"><h3>Coach note</h3><strong>{note}</strong></section>}
  </div>
}
