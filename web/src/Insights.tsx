import { Fold } from './Fold'
import { Detail } from './Detail'
import { topicGroups, topics, type Topic, type Finding, type Link } from './questions'
import { Timer, ChevronDown, ChartColumn, ClipboardList, Info, ArrowUpRight } from 'lucide-react'
import { pct, date, title, sideNames, ShareRing } from './Panels'
import { gameKey, type Evidence, type Summary, type Match, type Filters } from './analyze'
import type { timing, profile } from './scouting'

export function CastTiming({
  s,
  rows = s.rows,
  bands,
  selected,
  open,
}: {
  s: Summary
  rows?: Evidence[]
  bands: ReturnType<typeof timing>
  selected: number | null
  open: (i: number) => void
}) {
  // Keep the comparison base stable when one of the three buttons is active.
  const located = bands.reduce((sum, b) => sum + b.rows.length, 0)
  const missing = rows.filter((e) => e.state === 'Unreliable position').length
  const absent = rows.filter((e) => e.state === 'No observed cast').length
  const excluded = rows.filter((e) => e.state === 'Excluded').length
  const eligible = rows.length - excluded
  return (
    <section className="card flowCard" aria-label="Cast timing">
      <Fold heading={<><Timer />Cast timing</>}>
      <span className="srOnly">Only first casts with a reliable position count. Times are seconds from round start.</span>
      <div className="flowButtons">
        {bands.map(({ label, rows }, i) => (
          <button key={label} aria-pressed={selected === i} disabled={!rows.length} onClick={() => open(i)}>
            <span>
              {label}
            </span>
            <strong>
              {rows.length} <small>{located ? 'of ' + located : 'casts'}</small>
            </strong>
            <span className="bar">
              <i style={{ width: located ? pct(rows.length, located) : 0 }} />
            </span>
          </button>
        ))}
      </div>
      <p className="flowFoot">
        {[
          eligible ? `${located} of ${eligible} eligible ${eligible === 1 ? 'round' : 'rounds'} with a located cast` : 'No eligible rounds',
          absent > 0 && absent + ' without an observed cast',
          missing > 0 && missing + ' unlocated',
          excluded > 0 && excluded + ' excluded',
        ].filter(Boolean).join(', ')}
      </p>
      </Fold>
    </section>
  )
}

const stockLabels = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown inventory' }

export function Possession({
  f,
  stats,
  inspect,
}: {
  f: Filters
  stats: ReturnType<typeof profile>
  inspect: (m?: Match, state?: string, stock?: string) => void
}) {
  const group = stats.possession
  return (
    <section id="reviewDetails" tabIndex={-1} aria-label="Possession results" className="card flowCard operatorFacts">
      <div>
        <h2>
          <ChartColumn />
          {title(f.map)} on {sideNames[f.side]}
        </h2>
        <p>
          {group.known
            ? 'Operator present in ' + group.yes + ' of ' + group.known + ' known rounds'
            : 'Possession unavailable'} at buy end, {group.total - group.known} unknown
        </p>
      </div>
      <div className="flowButtons">
        {(['with', 'without', 'unknown'] as const).map((key) => {
          const results = stats.outcomes[key]
          return (
            <button key={key} disabled={!results.total} onClick={() => inspect(undefined, 'All', key)}>
              <ShareRing part={results.yes} total={results.known} />
              <span>
                <span className="srOnly">{key === 'unknown' ? 'Show rounds with ' : 'Show rounds '}</span>
                {stockLabels[key]}
              </span>
              <strong>
                {pct(results.yes, results.known)}{' '}
                <small>{results.known ? 'won ' + results.yes + ' of ' + results.known : 'No results'}</small>
              </strong>
              <small className={results.known === results.total && results.known >= 10 ? 'srOnly' : undefined}>
                {results.known > 0 && results.known < 10 ? 'Small sample, ' : ''}
                {results.total - results.known} unknown results
              </small>
            </button>
          )
        })}
      </div>
      <div>
        <h3>Possession by game</h3>
      </div>
      <div className="bars">
        {stats.games.map(({ game, possession: p }) => (
          <button key={gameKey(game)} onClick={() => inspect(game)}>
            <span>
              <span className="srOnly">Review possession on </span>
              {date(game.date)}
              {game.suffix}
            </span>
            <span className="bar">
              <i style={{ width: p.known ? pct(p.yes, p.known) : 0 }} />
            </span>
            <strong>{p.known ? p.yes + ' of ' + p.known : '—'}</strong>
          </button>
        ))}
      </div>
      <p className="flowFoot">
        Rings and percentages show round wins. Possession is a snapshot at buy end. Purchases are unverified. Round results cannot establish cause.
      </p>
    </section>
  )
}

// The brief follows the chosen topic. Reading a finding never changes the filtered rounds.
export function BriefFocus({ topic, choose, finding, open }: {
  topic: Topic
  choose: (topic: Topic) => void
  finding: Finding
  open: (link: Link) => void
}) {
  const { answer, advice, link } = finding
  return (
    <section className="briefFocus" aria-label="Brief focus">
      <details>
        <summary id="briefFocus">
          <ClipboardList size={17} aria-hidden="true" />
          Brief focus
          <b>{topics[topic]}</b>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="finding">
          <label>
            All selected games
            <select aria-label="Brief topic" value={topic} onChange={e => choose(e.target.value as Topic)}>
              {topicGroups.map(([name, keys]) => (
                <optgroup key={name} label={name}>
                  {keys.map(key => <option key={key} value={key}>{topics[key]}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <div aria-live="polite" aria-atomic="true"><strong key={topic}>{answer}</strong></div>
          <div className="findingLinks">
            <Detail className="reviewTip" detail={<><b>{topics[topic]}</b><span>{advice}</span></>}>
              <Info size={16} aria-hidden="true" />Review tip
            </Detail>
            {link && <button className="matches" onClick={() => open(link)}>
              {link.label}<ArrowUpRight size={16} aria-hidden="true" />
            </button>}
          </div>
        </div>
      </details>
    </section>
  )
}
