import { X } from 'lucide-react'
import { date, pct, sideNames, takeaway, title } from './Panels'
import { gameKey, type Evidence, type Filters, type Summary } from './analyze'
import type { Practice } from './contrast'
import type { Periods } from './periods'
import { topics, type Finding, type reviewFocus, type Topic } from './questions'
import { roundFacts } from './scouting'
import { placeName } from './places'
import { operatorIssue, operatorFinding, type OperatorUse } from './operator'
import { operatorRound } from './Rounds'

type Focus = ReturnType<typeof reviewFocus>

const cautions: Partial<Record<Focus['level'], string>> = {
  sensitive: 'No clear change yet',
  gaps: 'Some cast positions are missing',
}

// One claim in plain words. Anything short of a sound comparison keeps its own warning.
function conclusion(s: Summary, f: Filters, focus: Focus, periods: Periods | null) {
  if (focus.level !== 'review' || !periods?.range)
    return {
      claim: cautions[focus.level] ?? focus.headline,
      support: s.manual || !s.center || !s.heldOut ? takeaway(s) : focus.reason,
    }
  const { earlier, latest, range } = periods
  const low = Math.round(range.low)
  const high = Math.round(range.high)
  const use = { below: 'less often', above: 'more often', within: 'about as often as before' }[range.position]
  return {
    claim: `Usual ${title(f.ability)} area used ${use}`,
    support:
      `${earlier.hits} of ${earlier.points.length} earlier casts (${Math.round(earlier.rate)}%) and ` +
      `${latest.hits} of ${latest.points.length} in the latest game (${Math.round(latest.rate)}%) began inside the circle. ` +
      (low === high ? `Every earlier game had ${low}%.` : `Earlier games ranged from ${low}% to ${high}%.`),
  }
}

const checks = {
  below: 'Watch the latest casts outside the area. Was the change planned, and who made the call?',
  above: 'Watch the latest casts inside the area. What cue did the team use?',
  within: 'Watch casts at similar times. Does everyone describe the call the same way?',
}

// The rows count located casts inside the area. Without an area they can only report coverage.
function GameRows({ s, periods }: { s: Summary; periods: Periods | null }) {
  const latest = periods && !s.manual ? gameKey(periods.latest.matches[0]) : ''
  return (
    <section className="briefGames">
      <h3>
        {!s.center ? 'Rounds with a located cast' : s.manual ? 'Casts inside the manual area' : 'Casts inside the usual area'}
      </h3>
      <div className="briefRows">
        {s.matches.map((m) => {
          const measured = !!s.center && m.qualified > 0
          return (
            <div key={gameKey(m)} data-latest={gameKey(m) === latest || undefined}>
              <b>
                {date(m.date)}
                {m.suffix}
              </b>
              <span className="briefBar" aria-hidden="true">
                {measured && <i style={{ width: (100 * m.hits) / m.qualified + '%' }} />}
              </span>
              <span>
                {measured
                  ? m.hits + ' of ' + m.qualified
                  : m.eligible
                    ? m.qualified + ' of ' + m.eligible + ' located'
                    : 'No eligible rounds'}
              </span>
              <strong>{measured ? pct(m.hits, m.qualified) : '—'}</strong>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function OperatorSummary({ use, s, local, warnings }: {
  use: OperatorUse
  s: Summary
  local: boolean
  warnings: string
}) {
  const { headline, timing } = operatorFinding(use, local)
  const total = use.shots.length
  const eligible = use.readable + use.unread
  const excluded = s.rows.length - eligible
  const unknown = s.rows.filter(({ round }) => !operatorIssue(round) && round.inventory === 'unknown').length
  const known = eligible - unknown
  const present = s.rows.filter(({ round }) => !operatorIssue(round) && round.inventory === 'with').length
  const unidentified = present - use.held
  const shared = use.holders.reduce((total, holder) => total + holder.count, 0) > use.held
  return (
    <>
      <div className="briefClaim">
        <strong>{headline}</strong>
        {timing && <p>{timing}</p>}
      </div>
      {total > 0 && (
        <section>
          <h3>Recorded Operator eliminations after buying ended</h3>
          <div className="briefRows">
            {use.bands.map(({ label, count }) => (
              <div key={label}>
                <b>{label}</b>
                <span className="briefBar" aria-hidden="true">
                  <i style={{ width: (100 * count) / total + '%' }} />
                </span>
                <span>{count} of {total}</span>
                <strong>{pct(count, total)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
      <h3>Evidence coverage</h3>
      <p>
        {eligible ? `${use.readable} of ${eligible} ${eligible === 1 ? 'round' : 'rounds'} with readable weapon data` : 'No eligible rounds'}
        {' · '}{s.matches.length} {s.matches.length === 1 ? 'game' : 'games'}
        {excluded > 0 && ` · ${excluded} excluded`}
        {unknown > 0 && ` · ${unknown} ${unknown === 1 ? 'round' : 'rounds'} with unknown inventory`}
      </p>
      {known > 0 && (
        <p>
          Operator at buy end in {present} of {known} known {known === 1 ? 'round' : 'rounds'}{excluded > 0 && ' among eligible rounds'}
          {unidentified > 0 && ` · ${unidentified} ${unidentified === 1 ? 'round' : 'rounds'} with unidentified carriers`}
          {use.held > 0 && ' · ' + use.holders.map(({ label, count }) => title(label) + ' ' + count).join(', ')}
          {shared && '. Carriers can share a round.'}
        </p>
      )}
      <p className="briefLimits">
        Operator times start when buying ends. A carrier can differ from the shooter.
        Positions estimate where the shooter stood at elimination. Held angles and missed shots are unobserved.
        {warnings && ' ' + warnings}
      </p>
    </>
  )
}

export function BriefSummary({
  s,
  f,
  team,
  event,
  local,
  span,
  focus,
  periods,
  topic,
  finding,
  warnings,
  operator,
}: {
  s: Summary
  f: Filters
  team: string
  event?: string
  local: boolean
  span: string
  focus: Focus
  periods: Periods | null
  topic: Topic
  finding: Finding
  warnings: string
  operator?: OperatorUse
}) {
  const heading = (
    <div className="briefTop">
      <h2>
        {title(f.map)} {sideNames[f.side]}
        {operator ? ', Operator' : f.ability ? ', ' + title(f.agent) + ' ' + title(f.ability) : ''}
      </h2>
      <p className="sourceLine">
        <b>{local ? 'Local data. Keep private' : 'Fictional data'}</b>
        {[
          event,
          team,
          'Patch ' + f.patch,
          f.focused ? 'One game on ' + f.focused.label : f.matches.length + (f.matches.length === 1 ? ' match' : ' matches'),
          span,
        ].filter(Boolean).map((x) => ' · ' + x)}
      </p>
    </div>
  )
  if (operator) return (
    <>
      {heading}
      <OperatorSummary use={operator} s={s} local={local} warnings={warnings} />
    </>
  )
  const { claim, support } = conclusion(s, f, focus, periods)
  const zone = s.center && !s.manual ? placeName(f.map, s.center, local) : undefined
  // The headline and the bars already answer the opening question, so only its next step is left to say.
  const check = topic === 'area' && focus.level === 'review' && periods?.range && checks[periods.range.position]
  return (
    <>
      {heading}
      <div className="briefClaim">
        <strong>{claim}</strong>
        <p>{support}</p>
      </div>
      {s.matches.length > 0 && <GameRows s={s} periods={periods} />}
      <h3>{check ? 'What to check' : topics[topic]}</h3>
      {!check && <p>{finding.answer}</p>}
      <p>{check || finding.advice}</p>
      <p className="briefLimits">
        {s.center && !s.manual && (zone
          ? `The 5 m circle ${local ? 'near' : 'centred at'} ${zone} covers the most earlier casts. `
          : 'The usual area is the 5 m circle with the most earlier casts. ')}
        {s.eligible > 0 && `${s.points.length} of ${s.eligible} rounds have a located cast. `}
        Cast times are seconds from round start. Locations refer to the caster.
        Positions are estimates. Counts cannot establish cause.
        {warnings && ' ' + warnings}
      </p>
    </>
  )
}

const places: Partial<Record<Evidence['state'], string>> = { 'Inside area': 'Inside', Elsewhere: 'Outside' }
const inventory = { with: 'Yes', without: 'No', unknown: 'Unknown' }

function OperatorEvidence({ e, local, reason }: { e: Evidence; local: boolean; reason: string }) {
  const { shots, possession, status } = operatorRound(e.round, local)
  const buy = {
    with: (e.round.holders?.length ? 'At buy end' : 'Operator held at buy end') + ' · ' + possession,
    without: 'No Operator at buy end',
    unknown: 'Inventory unknown',
  }
  return (
    <td className="briefOperator">
      <strong>{reason}</strong>
      {shots.map(({ agent, time, place }, index) => (
        <span key={index}>{agent} · {time} · {place}</span>
      ))}
      {!shots.length && <span>{status === 'No recorded eliminations' ? 'No Operator elimination recorded' : status}</span>}
      {status !== 'Excluded' && <span>{buy[e.round.inventory]}</span>}
    </td>
  )
}

// Consecutive marks with the same evidence type share headers. Keep the coach's round order
// and the original index so removing a mark restores focus to the right button.
function roundTables(rows: Evidence[], reasons?: Record<string, string>) {
  const tables: { weapon: boolean; entries: { e: Evidence; reason: string; index: number }[] }[] = []
  rows.forEach((e, index) => {
    const key = e.round.key
    const reason = reasons && Object.hasOwn(reasons, key) ? reasons[key] : ''
    const weapon = !!reason
    if (tables.at(-1)?.weapon !== weapon) tables.push({ weapon, entries: [] })
    tables.at(-1)!.entries.push({ e, reason, index })
  })
  return tables
}

// The coach's own marks replace the suggested pair, so the page holds one list of rounds.
export function BriefRounds({
  local,
  marked,
  plan,
  remove,
  reasons,
  operator,
}: {
  local: boolean
  marked: Evidence[]
  plan: Practice | null
  remove?: (key: string, button: HTMLButtonElement, index: number) => void
  reasons?: Record<string, string>
  operator?: boolean
}) {
  const own = marked.length > 0
  const rows = own ? marked : operator ? [] : plan?.rows ?? []
  const hint = remove && !own && (
    <p>Mark rounds in Round evidence to {rows.length ? 'replace these' : 'add them here'}.</p>
  )
  if (!rows.length) return hint ? <><h3>Rounds to watch</h3>{hint}</> : null
  return (
    <section className="briefRounds">
      <h3>{own ? `Rounds to watch (${rows.length})` : 'Suggested rounds to watch'}</h3>
      {roundTables(rows, own ? reasons : undefined).map(({ weapon, entries }) => (
        <table key={entries[0].e.round.key} className={weapon ? 'operatorTable' : 'utilityTable'}>
          <thead>
            <tr>
              <th scope="col">Round</th>
              {weapon ? <th scope="col">Operator evidence</th> : (
                <>
                  <th scope="col">Cast at{operator && ' (from round start)'}</th>
                  <th scope="col">Origin</th>
                  <th scope="col">Operator</th>
                </>
              )}
              <th scope="col">Result</th>
              {remove && own && <th><span className="srOnly">Remove</span></th>}
            </tr>
          </thead>
          <tbody>
            {entries.map(({ e, reason, index }) => (
              <tr key={e.round.key} data-testid={own ? 'marked-round' : 'suggested-round'}>
                <th scope="row">
                  {date(e.round.date)}
                  {e.suffix}, Round {e.round.number}
                </th>
                {reason ? <OperatorEvidence e={e} local={local} reason={reason} /> : (
                  <>
                    <td>{e.cast?.point ? e.cast.second.toFixed(1) + ' s' : '—'}</td>
                    <td>
                      {places[e.state] ?? e.state}
                      {e.cast?.point && <span className="briefZone">{placeName(e.round.map, e.cast.point, local)}</span>}
                    </td>
                    <td>{inventory[e.round.inventory]}</td>
                  </>
                )}
                <td>{e.round.won == null ? 'Unknown' : roundFacts(e.round).result}</td>
                {remove && own && (
                  <td>
                    <button
                      className="removeMark"
                      title="Remove from brief"
                      aria-label={`Remove ${date(e.round.date)}${e.suffix} round ${e.round.number} from brief`}
                      onClick={(event) => remove(e.round.key, event.currentTarget, index)}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {hint}
    </section>
  )
}
