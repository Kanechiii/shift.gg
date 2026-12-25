import { Fold } from './Fold'
import { topics, type Topic, type Finding, type Link } from './questions'
import { Timer, MessagesSquare, ChartColumn, ChevronDown } from 'lucide-react'
import { pct, date, title, sideNames, ShareRing } from './Panels'
import { gameKey, type Summary, type Match, type Filters } from './analyze'
import type { timing, profile } from './scouting'

export function CastTiming({
  s,
  bands,
  selected,
  open,
}: {
  s: Summary
  bands: ReturnType<typeof timing>
  selected: number | null
  open: (i: number) => void
}) {
  const missing = s.rows.filter((e) => e.state === 'Unreliable position').length
  const absent = s.rows.filter((e) => e.state === 'No observed cast').length
  return (
    <section className="card flowCard" aria-label="Cast timing">
      <Fold heading={<><Timer />Cast timing</>}>
      <span className="srOnly">First reliable cast during the buy phase.</span>
      <div className="flowButtons">
        {bands.map(({ label, rows }, i) => (
          <button key={label} aria-pressed={selected === i} disabled={!rows.length} onClick={() => open(i)}>
            <span>
              {label}
            </span>
            <strong>
              {rows.length} <small>{s.points.length ? 'of ' + s.points.length : 'casts'}</small>
            </strong>
            <span className="bar">
              <i style={{ width: s.points.length ? pct(rows.length, s.points.length) : 0 }} />
            </span>
          </button>
        ))}
      </div>
      <p className="flowFoot">
        {[
          s.eligible + ' eligible',
          absent > 0 && absent + ' without an observed cast',
          missing > 0 && missing + ' unlocated',
          s.rows.length > s.eligible && (s.rows.length - s.eligible) + ' excluded',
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

export function ReviewQuestions({
  topic,
  choose,
  finding,
  open,
}: {
  topic: Topic
  choose: (topic: Topic) => void
  finding: Finding
  open: (link: Link) => void
}) {
  const { answer, advice, link } = finding
  return (
    <section id="reviewDetails" tabIndex={-1} className="card guidance" aria-label="Review questions">
      <div>
        <h2>
          <MessagesSquare />
          Review questions
        </h2>
      </div>
      {/* Twelve rows would push the answer off a phone screen. The list keeps every question one tap away. */}
      <label className="select topicPicker">
        <span>{topics[topic]}</span>
        <ChevronDown className="chevron" size={14} />
        <select aria-label="Review question" value={topic} onChange={(e) => choose(e.currentTarget.value as Topic)}>
          {(Object.keys(topics) as Topic[]).map((key) => <option key={key} value={key}>{topics[key]}</option>)}
        </select>
      </label>
      <div className="topics">
        {(Object.keys(topics) as Topic[]).map((key) => (
          <button key={key} aria-pressed={topic === key} onClick={() => choose(key)}>
            {topics[key]}
          </button>
        ))}
      </div>
      <div className="finding">
        <div aria-live="polite" aria-atomic="true">
          <div key={topic} className="findingCopy">
            <strong>{answer}</strong>
            <p>{advice}</p>
          </div>
        </div>
        {link && (
          <button className="matches" onClick={() => open(link)}>
            {link.label}
          </button>
        )}
      </div>
    </section>
  )
}
