import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react'
import { date, pct, title } from './Panels'
import { count, type Overview } from './scouting'
import { stillMotion } from './reflow'

type History = Overview['history']
const pageSize = 10

// The history's game numbers are identifiers. Only connect dates with an established order.
function rates(history: History, daily: boolean) {
  if (!daily) return history.map((rows, index) => ({
    ...count(rows), name: title(rows[0].map), when: rows[0].date, label: 'G' + (index + 1),
  }))
  const days = new Map<string, History>()
  for (const game of history) {
    const day = game[0].date
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(game)
  }
  return Array.from(days.keys()).sort().map((when) => {
    const games = days.get(when)!
    return {
      ...count(games.flat()), when,
      name: games.length === 1 ? '1 game' : games.length + ' games', label: date(when),
    }
  })
}
type Datum = ReturnType<typeof rates>[number]

function ratio(d: Datum) {
  return d.known ? (100 * d.yes) / d.known : null
}

function score(d: Datum) {
  if (!d.known) return 'No known results'
  return d.yes + ' of ' + d.known + ' won' + (d.total > d.known ? ', ' + (d.total - d.known) + ' unknown' : '')
}

// A fixed 0–100% axis and gaps at missing observations keep the shapes comparable.
function Area({ points }: { points: Datum[] }) {
  const id = useId()
  return (
    <svg className="dailyArea" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
        </linearGradient>
      </defs>
      {points.slice(1).map((point, i) => {
        const a = ratio(points[i]), b = ratio(point)
        if (a === null || b === null) return null
        const step = 100 / points.length
        const left = (i + .5) * step, right = left + step
        const line = 'M' + left + ' ' + (100 - a) + ' L' + right + ' ' + (100 - b)
        return (
          <g key={point.when}>
            <path d={line + ' V100 H' + left + ' Z'} fill={'url(#' + id + ')'} />
            <path d={line} stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </g>
        )
      })}
    </svg>
  )
}

export function WinChart({ history }: { history: History }) {
  const [daily, setDaily] = useState(false)
  const [selected, select] = useState(0)
  const [expanded, expand] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const chart = useRef<HTMLElement>(null)
  const previous = useRef<DOMRect | null>(null)
  function resize(next: boolean) {
    previous.current = chart.current?.getBoundingClientRect() ?? null
    expand(next)
  }
  useLayoutEffect(() => {
    const el = chart.current, before = previous.current
    if (!el || !before) return
    previous.current = null
    const after = el.getBoundingClientRect()
    if (!after.width || !after.height || !el.animate || stillMotion()) return
    const x = before.left - after.left, y = before.top - after.top
    const motion = el.animate([
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + before.width / after.width + ',' + before.height / after.height + ')', opacity: .6 },
      { transform: 'none', opacity: 1 },
    ], { duration: 340, easing: 'cubic-bezier(.2,.78,.2,1)' })
    return () => motion.cancel()
  }, [expanded])
  const dated = history.every(([r]) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(r.date)))
  const byDate = dated && daily
  const series = useMemo(() => rates(history, byDate), [history, byDate])
  if (!series.length) return null
  const active = Math.min(selected, series.length - 1)
  const start = Math.floor(active / pageSize) * pageSize
  const visible = series.slice(start, start + pageSize)
  const current = series[active]
  const heading = byDate ? 'Win rate by date' : 'Win rate by game'
  return (
    <section ref={chart} className="card winChart" aria-label={heading} data-expanded={expanded}
      onKeyDown={event => {
        if (expanded && event.key === 'Escape') {
          resize(false)
          toggle.current?.focus()
        }
      }}>
      <div className="chartControls">
        <h2>{heading}</h2>
        {dated && (
          <select
            aria-label="Group win rates"
            value={byDate ? 'date' : 'game'}
            onChange={(e) => {
              setDaily(e.target.value === 'date')
              select(0)
            }}
          >
            <option value="game">Game</option>
            <option value="date">Date</option>
          </select>
        )}
        <button ref={toggle} className="ghost chartExpand" aria-expanded={expanded}
          aria-label={expanded ? 'Collapse chart' : 'Expand chart'} onClick={() => resize(!expanded)}>
          {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
      </div>
      <div className="chartReading" aria-live="polite" aria-atomic="true">
        <strong>{pct(current.yes, current.known)}</strong>
        <div>
          <b>{current.name}</b>
          <span>{date(current.when, true)}</span>
          <small>{score(current)}</small>
        </div>
        {series.length > pageSize && (
          <div className="chartPager">
            <button disabled={!start} className="ghost" aria-label="Previous data points"
              onClick={() => select(start - pageSize)}><ChevronLeft size={17} /></button>
            <button disabled={start + pageSize >= series.length} className="ghost" aria-label="Next data points"
              onClick={() => select(start + pageSize)}><ChevronRight size={17} /></button>
          </div>
        )}
      </div>
      <div className="series" key={heading + start} data-daily={byDate}>
        <div className="ticks" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
        {byDate && <Area points={visible} />}
        {visible.map((point, i) => {
          const value = ratio(point)
          const index = start + i
          return (
            <button
              key={index}
              className="gamePoint"
              aria-label={(byDate ? date(point.when, true) : point.label) + ', ' + point.name + ', ' + score(point)}
              aria-pressed={active === index}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') select(index) }}
              onFocus={() => select(index)}
              onClick={() => select(index)}
            >
              {value === null ? <b>—</b> : byDate
                ? <i className="dayDot" style={{ bottom: value + '%' }} />
                : <i className="winPillar"><i style={{ height: value + '%' }} /></i>}
              <span aria-hidden="true">{point.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
