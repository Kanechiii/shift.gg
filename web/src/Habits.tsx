import { useMemo, useRef, type CSSProperties, type RefObject } from 'react'
import { ChevronDown, Layers3, Map as MapIcon, Repeat2, ScanSearch, Shield, Swords } from 'lucide-react'
import { gameKey, uniq, type Filters } from './analyze'
import { Deck } from './Deck'
import { advice, findHabits, type Habit } from './patterns'
import { profileFor, sprite, tint } from './Lineups'
import type { Review, Side } from './model'
import { date, pct, sideNames, title } from './Panels'
import { glide } from './reflow'
import type { Count } from './scouting'
import { floorTransform, mapFrame } from './zones'
import { toScreen } from './floor'
import { Ground, GroundNote, NamePlace, useOutline } from './Ground'
import { circleLabel, usePlaces } from './places'

// Eight rows match the height of the open habit. A phone shows five so the detail stays close.
const firstHabits = () => (matchMedia('(max-width: 900px)').matches ? 5 : 8)
export type HabitView = { side: Side; map: string; key: string; all: boolean }
type OpenHabit = (f: Filters, rounds: boolean, latestState?: 'Inside area' | 'Elsewhere') => void

function Portrait({ f, looks }: { f: Filters; looks?: Map<string, number> }) {
  const look = looks?.get(f.agent)
  const position = look === undefined ? profileFor(f)?.backgroundPosition : sprite(look)
  return position ? <i className="agentPhoto" style={{ backgroundPosition: position, filter: tint(look) }} /> : null
}

// One bar per game in play order, so a drop in the latest game shows before any text is read.
function GameBars({ h }: { h: Habit }) {
  return (
    <span className="habitGames" aria-hidden="true">
      {h.s.matches.map((m) => (
        <span key={gameKey(m)}>
          <i style={{ height: m.qualified ? pct(m.hits, m.qualified) : 0 }} />
        </span>
      ))}
    </span>
  )
}

function HabitMap({ h, local }: { h: Habit; local: boolean }) {
  const { mid, width } = mapFrame(h.s.points, local, useOutline(h.f.map, local))
  const height = width * 0.62
  const [x, y] = toScreen(h.s.center!, local)
  return (
    <div className="castMap habitMap" role="img"
      aria-label={`${h.s.hits} of ${h.s.points.length} casts ${circleLabel(h.place, local)}`}>
      <svg viewBox={[mid[0] - width / 2, mid[1] - height / 2, width, height].join(' ')}>
        {local ? <Ground map={h.f.map} width={width} /> : <g transform={floorTransform(h.f.map)}><Deck name={h.f.map} /></g>}
        <circle className="castArea" cx={x} cy={y} r="5" strokeWidth={0.005 * width} />
        {h.s.points.map((p) => {
          const [cx, cy] = toScreen(p.xy, local)
          return (
            <circle key={p.round.key} className="habitDot" data-inside={p.inside || undefined}
              cx={cx} cy={cy} r={0.0095 * width} strokeWidth={0.0032 * width} />
          )
        })}
      </svg>
    </div>
  )
}

const record = (c: Count) => (c.known ? `${c.yes} of ${c.known}` : 'Unknown')

export function Habits({ review, base, looks, view, setView, chooseTeam, open }: {
  review: Review
  base: Filters
  looks?: Map<string, number>
  view: HabitView
  setView: (view: HabitView) => void
  chooseTeam: (team: string) => void
  open: OpenHabit
}) {
  const local = review.source === 'local'
  const places = usePlaces()
  // Names come from the coach, so a new one rewrites the same counts.
  const found = useMemo(() => findHabits(review, base, view.side), [review, base, view.side, places])
  const teams = useMemo(() => [...new Map(review.rounds
    .filter((r) => r.patch === base.patch && base.matches.includes(r.match))
    .map((r) => [r.teamId, r.team])).entries()], [review, base])
  const maps = uniq(review.rounds.filter((r) => r.teamId === base.team && base.matches.includes(r.match)).map((r) => r.map))
  const map = maps.includes(view.map) ? view.map : ''
  const habits = map ? found.filter((h) => h.f.map === map) : found
  const current = habits.find((h) => h.key === view.key) ?? habits[0]
  // A selection can sit below the fold after a filter change. Keep it on screen.
  const first = firstHabits()
  const all = view.all || habits.indexOf(current) >= first
  const shown = all ? habits : habits.slice(0, first)
  const detail = useRef<HTMLElement>(null)
  const list = useRef<HTMLOListElement>(null)
  function choose(key: string) {
    setView({ ...view, key })
    if (matchMedia('(max-width: 900px)').matches)
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start', behavior: glide() }))
  }
  return (
    <>
      <div className="toolbar habitBar" role="group" aria-label="Habit filters">
        {teams.length > 1 && (
          <div className="topicDecks" role="group" aria-label="Team">
            {teams.map(([id, name]) => (
              <button key={id} aria-pressed={id === base.team} onClick={() => {
                if (id !== base.team) chooseTeam(id)
              }}>{name}</button>
            ))}
          </div>
        )}
        <div className="topicDecks" role="group" aria-label="Side">
          {(['defender', 'attacker'] as const).map((side) => (
            <button key={side} aria-pressed={side === view.side}
              onClick={() => setView({ ...view, side, key: '', all: false })}>
              {side === 'defender' ? <Shield size={15} /> : <Swords size={15} />}{sideNames[side]}
            </button>
          ))}
        </div>
        <label className="select" data-name="Map">
          <MapIcon />
          <span>{map ? title(map) : 'All maps'}</span>
          <ChevronDown className="chevron" size={14} />
          <select aria-label="Map" value={map}
            onChange={(e) => setView({ ...view, map: e.currentTarget.value, key: '', all: false })}>
            <option value="">All maps</option>
            {maps.map((m) => <option key={m} value={m}>{title(m)}</option>)}
          </select>
        </label>
      </div>
      {!current ? (
        <p className="card blank" role="status">
          No repeated spots yet. Select at least two games in a known order with located casts.
        </p>
      ) : (
        <div className="habitGrid">
          <section className="card habitList" aria-label="Habits">
            <h2><Repeat2 />Most repeated spots</h2>
            <p>Changes come first, then the spots with the most support.</p>
            <ol ref={list}>
              {shown.map((h) => (
                <li key={h.key}>
                  <button aria-pressed={h === current} onClick={() => choose(h.key)}>
                    <Portrait f={h.f} looks={looks} />
                    <span className="habitName">
                      <b>{title(h.f.agent)} {title(h.f.ability)}</b>
                      <span>{h.place ? h.place + ', ' : ''}{title(h.f.map)}</span>
                    </span>
                    {h.change && <em>Changed</em>}
                    {h.small && <em>Small sample</em>}
                    <GameBars h={h} />
                    <span className="habitShare">
                      <b>{pct(h.s.hits, h.s.points.length)}</b>
                      <span>{h.s.hits} of {h.s.points.length}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {!all && habits.length > first && (
              <button className="more" onClick={() => {
                setView({ ...view, all: true })
                requestAnimationFrame(() =>
                  list.current?.querySelectorAll<HTMLElement>('button')[first]?.focus())
              }}>
                Show all {habits.length} <ChevronDown size={15} />
              </button>
            )}
          </section>
          <HabitDetail key={current.key} h={current} local={local} open={open} panel={detail} />
        </div>
      )}
    </>
  )
}

function HabitDetail({ h, local, open, panel }: {
  h: Habit
  local: boolean
  open: OpenHabit
  panel: RefObject<HTMLElement | null>
}) {
  const { s, f, window: main, change, periods } = h
  const { facing, running } = advice(h)
  const latestState = change === 'below' ? 'Elsewhere' : 'Inside area'
  const latestCount = change && periods
    ? periods.latest.rows.filter(e => e.state === latestState).length : 0
  return (
    <section className="card habitDetail" aria-label="Selected habit" ref={panel}>
      <div className="habitText">
        <h2>
          {change && periods
            ? `${title(f.agent)} moved ${change === 'below' ? 'away from' : 'towards'} ${h.place ?? 'the usual spot'}`
            : `${title(f.agent)} keeps using ${h.place ?? 'one spot'}`}
        </h2>
        <p>
          {change && periods
            ? `${title(f.ability)}, ${title(f.map)} ${sideNames[f.side].toLowerCase()}. ${periods.earlier.hits} of ${periods.earlier.points.length} earlier casts, then ${periods.latest.hits} of ${periods.latest.points.length} in the latest game.`
            : `${title(f.ability)}, ${title(f.map)} ${sideNames[f.side].toLowerCase()}. ${s.hits} of ${s.points.length} located casts came from the same 5 m circle.`}
        </p>
      </div>
      <HabitMap h={h} local={local} />
      <dl className="habitFacts">
        <div>
          <dt>Timing there</dt>
          <dd>{main ? <>{main.label[0].toUpperCase() + main.label.slice(1)} <span>{main.casts} of {s.hits}</span></> : 'Mixed'}</dd>
        </div>
        <div>
          <dt>Rounds won from there</dt>
          <dd>{record(h.won.inside)}</dd>
        </div>
        <div>
          <dt>Rounds won from elsewhere</dt>
          <dd>{record(h.won.elsewhere)}</dd>
        </div>
      </dl>
      <div className="habitGamesRow" role="group" aria-label="Casts from this spot by game">
        {s.matches.map((m) => (
          <div key={gameKey(m)} style={{ '--share': m.qualified ? pct(m.hits, m.qualified) : 0 } as CSSProperties}>
            <span>{date(m.date)}{m.suffix}</span>
            <b>{m.qualified ? m.hits + ' of ' + m.qualified : '—'}</b>
          </div>
        ))}
      </div>
      <div className="habitAdvice">
        <div><h3>If you face it</h3><p>{facing}</p></div>
        <div><h3>If it is your team</h3><p>{running}</p></div>
      </div>
      <div className="habitActions">
        {latestCount > 0 && (
          <button className="action" onClick={() => open(f, true, latestState)}>
            <ScanSearch size={16} />Latest game, {latestCount} {latestCount === 1 ? 'round' : 'rounds'}{' '}
            {latestState === 'Elsewhere' ? 'outside' : 'within'} 5 m
          </button>
        )}
        <button className={latestCount ? 'matches' : 'action'} onClick={() => open(f, true)}>
          <ScanSearch size={16} />Watch the {s.hits} {s.hits === 1 ? 'round' : 'rounds'} within 5 m
        </button>
        <button className="matches" onClick={() => open(f, false)}>
          <Layers3 size={16} />Open in Utility
        </button>
        {local && <NamePlace map={f.map} xy={s.center!} />}
        {local && <GroundNote map={f.map} />}
      </div>
      <p className="habitNote">Dots show where the caster stood. Results do not show cause.</p>
    </section>
  )
}
