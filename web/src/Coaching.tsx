import { Info } from 'lucide-react'
import { Detail } from './Detail'
import { pct } from './Panels'
import type { Count, Economy, EvidenceGroup } from './scouting'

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
      <span className="rateNumbers">
        <strong>{pct(value.yes, value.known)}</strong>
        {value.known ? ' ' + value.yes + ' of ' + value.known : ' Unavailable'}
      </span>
      {value.known > 0 && value.known < 10 && <small className="thinRate">Small sample</small>}
      <small className={value.known === value.total ? 'srOnly' : undefined}>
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
      <div className="loadoutHead">
        <h2>Team loadout at buy end</h2>
        {cutoff == null ? 'Loadout unavailable' : (
          <Detail className="loadoutBasis" detail={
            <>
              <b>Team loadout</b>
              <span>Includes equipped items. These groups cannot isolate the effect of an Operator.</span>
              <span>Win rates use known results and known inventory only.</span>
            </>
          }>
            <span>Median {cutoff.toLocaleString('en-US')}</span>
            <span>{known} {known === 1 ? 'round' : 'rounds'}</span>
            <Info size={16} aria-hidden="true" />
          </Detail>
        )}
      </div>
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
    </section>
  )
}
