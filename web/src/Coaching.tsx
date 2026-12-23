import { callout } from './zones'
import type { Practice } from './contrast'
import type { Evidence } from './analyze'
import type { Count, Economy, EvidenceGroup } from './scouting'
import { date, pct } from './Panels'
import { ListChecks, MessagesSquare } from 'lucide-react'
import type { reviewFocus } from './questions'

export function ReviewFocus({
  focus,
  open,
}: {
  focus: ReturnType<typeof reviewFocus>
  open: (state?: string) => void
}) {
  const { headline, reason, coverage, link } = focus
  return (
    <section className="card coachFocus" aria-label="Review focus">
      <div className="focusLabel">
        <ListChecks size={17} />
        Review focus
      </div>
      <div className="focusText">
        <strong>{headline}</strong>
        {link ? (
          <details>
            <summary>{coverage}</summary>
            <p>{reason}</p>
          </details>
        ) : (
          <p>{coverage}. {reason}</p>
        )}
      </div>
      {link && (
        <button type="button" onClick={() => open(link.state)}>
          {link.label}
        </button>
      )}
    </section>
  )
}

function Rate({
  label,
  value,
  unknown = 'results',
}: {
  label: string
  value: Count
  unknown?: 'results' | 'inventory'
}) {
  return (
    <span className="loadoutRate">
      <span>{label}</span>
      <strong>{pct(value.yes, value.known)}</strong>
      {value.known ? ' ' + value.yes + ' of ' + value.known : ' Unavailable'}
      <small className={value.known === value.total && value.known >= 10 ? 'srOnly' : undefined}>
        {value.known > 0 && value.known < 10 && 'Small sample, '}
        {value.total - value.known} unknown {unknown}
      </small>
    </span>
  )
}

export function Loadouts({
  economy,
  open,
  active,
}: {
  economy: Economy
  open: (group: EvidenceGroup) => void
  active?: string
}) {
  const { cutoff, known, groups } = economy
  return (
    <section className="card loadouts" aria-label="Team loadout">
      <h2>Team loadout at buy end</h2>
      <p>
        {cutoff == null
          ? 'Loadout unavailable.'
          : `Median ${cutoff.toLocaleString('en-US')} across ${known} observed ${known === 1 ? 'round' : 'rounds'}.`}
      </p>
      {groups.map((group) => (
        <button
          key={group.label}
          className="loadoutRow"
          aria-pressed={group.label === active}
          onClick={() => open(group)}
        >
          <span className="loadoutName">
            <strong>{group.label}</strong>
            <small>
              {group.rows.length} {group.rows.length === 1 ? 'round' : 'rounds'}
            </small>
          </span>
          <Rate label="Operator present" value={group.possession} unknown="inventory" />
          <Rate label="Wins with Operator" value={group.outcomes.with} />
          <Rate label="Wins without Operator" value={group.outcomes.without} />
        </button>
      ))}
      <p>
        Unknown inventory stays outside both win rates. Wins use known results only. Team loadout includes
        equipped items, so these groups cannot isolate an Operator effect.
      </p>
    </section>
  )
}

export function example(e: Evidence) {
  return `${date(e.round.date, true)}${e.suffix}, R${e.round.number} at +${e.cast!.second.toFixed(1)} s`
}

export function PracticeTopic({ plan, open, local }: { local: boolean; plan: Practice; open: (group: EvidenceGroup) => void }) {
  return (
    <section className="card practiceTopic" aria-label="Practice topic">
      <div>
        <h2>
          <MessagesSquare size={18} />
          Practice topic
        </h2>
        <p>{plan.prompt}</p>
      </div>
      <div className="practiceRounds">
        {plan.rows.map((row, i) => (
          <div key={row.round.key}>
            <span>{i === 0 ? 'Earlier' : 'Latest'}</span>
            <strong>{example(row)}</strong>
            <span>
              <i className={'dot ' + (row.state === 'Inside area' ? 'warm' : 'cool')} />
              {!local && row.cast?.point ? callout(row.round.map, row.cast.point) ?? row.state : row.state}
            </span>
          </div>
        ))}
        <small>Closest casts within 2 seconds.</small>
      </div>
      <button className="matches" type="button" onClick={() => open(plan)}>
        Open practice pair
      </button>
    </section>
  )
}

function fraction(value: Count) {
  if (!value.known) return 'unavailable'
  return value.yes + ' of ' + value.known + (value.known < 10 ? '*' : '')
}

export function LoadoutBrief({ economy }: { economy: Economy }) {
  const { cutoff, groups } = economy
  if (cutoff == null) return <p>Team loadout unavailable.</p>
  const small = groups.some(({ possession, outcomes }) =>
    [possession, outcomes.with, outcomes.without].some((v) => v.known > 0 && v.known < 10),
  )
  return (
    <>
      <p>
        <b>Team loadout median {cutoff.toLocaleString('en-US')}</b>
        {small && '. * Small sample (under 10 known rounds)'}
      </p>
      {groups.map(({ label, possession, outcomes }) => (
        <p key={label}>
          {label} had Operator present {fraction(possession)}, wins with {fraction(outcomes.with)}, wins
          without {fraction(outcomes.without)}
          {possession.total > possession.known &&
            ', ' + (possession.total - possession.known) + ' unknown inventory'}
        </p>
      ))}
    </>
  )
}

export function PracticeBrief({ plan }: { plan: Practice }) {
  return (
    <section className="practiceBrief">
      <h3>Suggested practice examples</h3>
      <p>{plan.prompt}</p>
      <p>{plan.rows.map((row) => example(row) + ' (' + row.state + ')').join('. ')}</p>
    </section>
  )
}
