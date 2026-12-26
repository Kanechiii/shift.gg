import { X } from 'lucide-react'
import { date, pct, sideNames, takeaway, title } from './Panels'
import { gameKey, type Evidence, type Filters, type Summary } from './analyze'
import type { Practice } from './contrast'
import type { Periods } from './periods'
import { topics, type Finding, type reviewFocus, type Topic } from './questions'
import { HolderSummary, type teamShots } from './OperatorProfile'
import { roundFacts, type profile } from './scouting'
import { callout } from './zones'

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

function OperatorSummary({ stats }: { stats: ReturnType<typeof profile> }) {
  const { possession: p, holders } = stats
  return <>
    <div className="briefClaim">
      <strong>{p.known ? 'Operator in ' + p.yes + ' of ' + p.known + ' known rounds' : 'Possession unavailable'}</strong>
      <p>{p.total - p.known} unknown inventories. Observed at buy end.</p>
    </div>
    <h3>Operator by agent</h3>
    <HolderSummary stats={stats} />
    {holders.agents.map(a => (
      <p key={a.agent}>
        <b>{a.agent}</b> · {a.rows.length} of {holders.covered}
        {holders.compare && ' · Earlier ' + (a.earlier ?? '—') + ' · Latest ' + (a.latest ?? '—')}
      </p>
    ))}
    <h3>What to check</h3>
    <p>Which lane did the team cover in these rounds? Check the setup in the footage.</p>
    <p className="briefLimits">A snapshot cannot establish a purchase, transfer or angle held.</p>
  </>
}

export function BriefSummary({
  operatorStats,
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
}: {
  operatorStats?: ReturnType<typeof profile>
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
}) {
  const { claim, support } = conclusion(s, f, focus, periods)
  const zone = !local && s.center && !s.manual ? callout(f.map, s.center) : undefined
  // The headline and the bars already answer the opening question, so only its next step is left to say.
  const check = topic === 'area' && focus.level === 'review' && periods?.range && checks[periods.range.position]
  return (
    <>
      <div className="briefTop">
        <h2>
          {title(f.map)} {sideNames[f.side]}
          {operatorStats ? ', Operator' : f.ability ? ', ' + title(f.agent) + ' ' + title(f.ability) : ''}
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
      {operatorStats ? <>
        <OperatorSummary stats={operatorStats} />
        {!local && <p className="briefLimits">Elimination times are seconds from round start.</p>}
        {warnings && <p className="briefLimits">{warnings}</p>}
      </> : <>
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
            ? `The 5 m circle centred at ${zone} covers the most earlier casts. `
            : 'The usual area is the 5 m circle with the most earlier casts. ')}
          {s.eligible > 0 && `${s.points.length} of ${s.eligible} rounds have a located cast. `}
          Cast times are seconds from round start. Locations refer to the caster.
          Positions are estimates. Counts cannot establish cause.
          {warnings && ' ' + warnings}
        </p>
      </>}
    </>
  )
}

const places: Partial<Record<Evidence['state'], string>> = { 'Inside area': 'Inside', Elsewhere: 'Outside' }
const operator = { with: 'Yes', without: 'No', unknown: 'Unknown' }

// The coach's own marks replace the suggested pair, so the page holds one list of rounds.
export function BriefRounds({
  local,
  marked,
  shots,
  plan,
  remove,
}: {
  local: boolean
  marked: Evidence[]
  shots?: ReturnType<typeof teamShots>
  plan: Practice | null
  remove?: (key: string, button: HTMLButtonElement, index: number) => void
}) {
  const own = marked.length > 0
  const rows = own ? marked : plan?.rows ?? []
  const hint = remove && !own && (
    <p>Mark rounds in Round evidence to {rows.length ? 'replace these' : 'add them here'}.</p>
  )
  if (!rows.length) return hint ? <><h3>Rounds to watch</h3>{hint}</> : null
  return (
    <section className="briefRounds">
      <h3>{own ? `Rounds to watch (${rows.length})` : 'Suggested rounds to watch'}</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">Round</th>
            {shots ? <>
              <th scope="col">{local ? 'Agent' : 'Buy end'}</th>
              <th scope="col">{local ? 'Operator' : 'Elimination'}</th>
              <th scope="col">Loadout</th>
            </> : <>
              <th scope="col">Cast at</th>
              <th scope="col">Origin</th>
              <th scope="col">Operator</th>
            </>}
            <th scope="col">Result</th>
            {remove && own && <th><span className="srOnly">Remove</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((e, index) => {
            const shot = shots?.find(s => s.round.key === e.round.key)
            return (
              <tr key={e.round.key} data-testid={own ? 'marked-round' : 'suggested-round'}>
                <th scope="row">
                  {date(e.round.date)}
                  {e.suffix}, Round {e.round.number}
                </th>
                {shots ? <>
                  <td>{e.round.operatorAgents?.join(', ') ?? (local ? '—' : operator[e.round.inventory])}</td>
                  <td>{local ? operator[e.round.inventory] : shot ? <>{shot.shooter} · {callout(e.round.map, shot.origin)}<span className="briefZone">+{shot.second.toFixed(1)} s</span></> : '—'}</td>
                  <td>{e.round.loadout?.toLocaleString('en-US') ?? '—'}</td>
                </> : <>
                  <td>{e.cast?.point ? e.cast.second.toFixed(1) + ' s' : '—'}</td>
                  <td>
                    {places[e.state] ?? e.state}
                    {!local && e.cast?.point && <span className="briefZone">{callout(e.round.map, e.cast.point)}</span>}
                  </td>
                  <td>{operator[e.round.inventory]}</td>
                </>}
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
            )
          })}
        </tbody>
      </table>
      {hint}
    </section>
  )
}
