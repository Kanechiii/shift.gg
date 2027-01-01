import { useImperativeHandle, useState, type Ref } from 'react'
import { ArrowRight, ArrowUpRight, ChevronDown, ClipboardCheck, Info, Timer } from 'lucide-react'
import type { Filters, Summary } from './analyze'
import type { Practice } from './contrast'
import type { Periods } from './periods'
import type { EvidenceGroup } from './scouting'
import { Detail } from './Detail'
import { date, title } from './Panels'
import { placeName } from './places'
import { rehearsal } from './rehearsalPlan'
import './rehearsal.css'

type Props = {
  plan?: ReturnType<typeof rehearsal>
  pair?: Practice | null
  local?: boolean
  s: Summary
  f: Filters
  periods: Periods | null
  open: (group: EvidenceGroup) => void
  reveal?: Ref<() => void>
}

// A symbol for each side of the radius, not a map of actual coordinates.
function AreaMark({ inside }: { inside: boolean }) {
  return (
    <svg className="areaMark" data-inside={inside} aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
      <circle cx="10" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" fill="none" />
      <circle cx={inside ? 10 : 21} cy={inside ? 12 : 5} r="3" fill="currentColor" />
    </svg>
  )
}

function PracticePair({ pair, local, open }: { pair: Practice; local: boolean; open: Props['open'] }) {
  return (
    <div className="practiceRounds">
      <Detail className="pairTiming" detail={
        <>
          <b>Closest first casts</b>
          <span>Within two seconds of each other, measured from each round start.</span>
          <span>{pair.prompt}</span>
        </>
      }>
        <Timer size={17} />Closest casts<Info size={15} />
      </Detail>
      {pair.rows.map((row, i) => {
        const inside = row.state === 'Inside area'
        const place = row.cast?.point && placeName(row.round.map, row.cast.point, local)
        return (
          <div key={row.round.key} className="practiceCast">
            <AreaMark inside={inside} />
            <div>
              <strong>
                {place ? (local ? 'Near ' : '') + place : inside ? 'Inside 5 m' : 'Outside 5 m'}
                {place && <span className="srOnly">{inside ? ' inside 5 m' : ' outside 5 m'}</span>}
              </strong>
              <span>{i === 0 ? 'Earlier' : 'Latest'} +{row.cast!.second.toFixed(1)} s</span>
            </div>
            <span>{date(row.round.date, true)}{row.suffix}, R{row.round.number}</span>
          </div>
        )
      })}
      <button type="button" className="openPractice" onClick={() => open(pair)}>
        Open practice pair <ArrowUpRight size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

function Steps({ plan, open }: { plan: NonNullable<Props['plan']>; open: Props['open'] }) {
  const steps = [
    { heading: 'Compare calls', prompt: 'Recall the cue before each cast.', choices: plan.support },
    {
      heading: 'Check exceptions',
      prompt: plan.challenge.some(g => g.rows.length)
        ? 'Look for the same call at a different spot.'
        : 'No counterexamples among located casts. Check another game.',
      choices: plan.challenge,
    },
  ]
  return (
    <ol>
      {steps.map(({ heading, prompt, choices }, i) => (
        <li key={heading}>
          <h3><span aria-hidden="true">{i + 1}</span>{heading}</h3>
          <p>{prompt}</p>
          <div>
            {choices.map(({ label, rows, inside }) => (
              <button key={label} disabled={!rows.length} onClick={() => open({ label, rows })}>
                <AreaMark inside={inside} />
                {label}
                {rows.length > 0 && <ArrowUpRight size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </li>
      ))}
      <li>
        <h3><span aria-hidden="true">3</span>Rehearse both calls</h3>
        <p>Swap roles and mix up the order.</p>
        <p className="rehearsalCheck">
          <strong>Pass when</strong> two teammates independently call both casts inside or outside 5 m correctly.
        </p>
      </li>
    </ol>
  )
}

export function Rehearsal({ s, f, periods, pair, local = false, open, plan = rehearsal(s, periods), reveal }: Props) {
  const [expanded, setExpanded] = useState(() => typeof window === 'undefined' || !matchMedia('(max-width: 760px)').matches)
  useImperativeHandle(reveal, () => () => setExpanded(true), [])
  if ((!plan && !pair) || !periods) return null
  return (
    <section className="card rehearsal" aria-label="Practice plan">
      <details open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary id="practicePlan">
          <h2><ClipboardCheck size={18} />Practice plan</h2>
          <span className="practiceTrend">
            <span>{title(f.ability)} within 5 m</span>
            <span className="srOnly">
              on {title(f.map)}, share of located first casts {plan ? (plan.direction === 'below' ? 'fell from' : 'rose from') : 'went from'}
            </span>
            <b>{Math.round(periods.earlier.rate)}%</b>
            <ArrowRight size={16} aria-hidden="true" />
            <span className="srOnly">to</span>
            <b>{Math.round(periods.latest.rate)}%</b>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {pair && <PracticePair pair={pair} open={open} local={local} />}
        {plan ? <Steps plan={plan} open={open} /> : <p>Recall each call independently, then agree on a shared name.</p>}
      </details>
    </section>
  )
}
