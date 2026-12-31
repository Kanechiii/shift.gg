import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { Fold } from './Fold'
import { glide } from './reflow'
import { topicDecks, topics, type Topic, type Finding, type Link } from './questions'
import { Timer, MessagesSquare, ChartColumn, RotateCw } from 'lucide-react'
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

// The selected question also prints in the brief, so the deck and the open card both follow it.
export function ReviewQuestions({
  topic,
  choose,
  findings,
  open,
}: {
  topic: Topic
  choose: (topic: Topic) => void
  findings: Record<Topic, Finding>
  open: (link: Link) => void
}) {
  const [closed, setClosed] = useState<Topic | null>(null)
  const id = useId()
  const deck = useRef<HTMLDivElement>(null)
  const [label, cards] = topicDecks.find(([, list]) => list.includes(topic))!
  // Reveal a restored card in a horizontal phone deck without scrolling the page.
  useLayoutEffect(() => {
    const row = deck.current
    if (!row || row.scrollWidth <= row.clientWidth) return
    const card = row.querySelector<HTMLElement>('[data-open]')
    if (!card) return
    row.scrollLeft = card.getBoundingClientRect().left - row.getBoundingClientRect().left
      + row.scrollLeft - (row.clientWidth - card.offsetWidth) / 2
  }, [label])
  function turn(key: Topic, show: boolean) {
    // The pressed side turns away. Move the keyboard to the side that faces the reader
    // within this event, since a late frame could take focus from the reader's next step.
    flushSync(() => {
      setClosed(show ? null : key)
      if (key !== topic) choose(key)
    })
    const card = deck.current?.querySelector<HTMLElement>('[data-topic="' + key + '"]')
    card?.querySelector<HTMLElement>(show ? '.flashTitle' : '.flashFront')?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: glide() })
  }
  return (
    <section id="reviewDetails" tabIndex={-1} className="card guidance" aria-label="Review questions">
      <div className="guideHead">
        <h2>
          <MessagesSquare />
          Review questions
        </h2>
        <div className="topicDecks" role="group" aria-label="Question decks">
          {topicDecks.map(([name, list]) => (
            <button key={name} aria-pressed={name === label} onClick={() => {
              if (name === label) return
              setClosed(null)
              choose(list[0])
            }}>{name}</button>
          ))}
        </div>
      </div>
      <div className="topics" ref={deck} key={label}>
        {cards.map((key, i) => {
          const shown = key === topic && closed !== key
          const { answer, advice, link } = findings[key]
          return (
            <article key={key} className="flashcard" data-topic={key} data-open={shown || undefined}
              style={{ '--i': i } as CSSProperties}>
              <div className="flashTurn">
                <button className="flashFront" aria-expanded={shown} inert={shown} onClick={() => turn(key, true)}>
                  <span>{topics[key]}</span>
                  <RotateCw aria-hidden="true" />
                </button>
                <div className={shown ? 'flashBack finding' : 'flashBack'} inert={!shown}>
                  <button className="flashTitle" aria-expanded={shown} aria-describedby={id + key}
                    onClick={() => turn(key, false)}>
                    <span>{topics[key]}</span>
                    <RotateCw aria-hidden="true" />
                  </button>
                  <div id={id + key}>
                    <strong>{answer}</strong>
                    <p>{advice}</p>
                  </div>
                  {link && <button className="matches" onClick={() => open(link)}>{link.label}</button>}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
