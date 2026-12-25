import { callout } from './zones'
import type { Practice } from './contrast'
import type { Evidence } from './analyze'
import type { Count, Economy, EvidenceGroup } from './scouting'
import { date, pct } from './Panels'
import { MessagesSquare } from 'lucide-react'
import { Fold } from './Fold'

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
      <Fold heading={<><MessagesSquare size={18} />Practice topic</>}>
      <p>{plan.prompt}</p>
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
      </Fold>
    </section>
  )
}
