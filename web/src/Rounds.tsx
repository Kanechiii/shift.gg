import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, X } from 'lucide-react'
import { distance, gameKey, type Evidence, type Summary } from './analyze'
import { ShotDiagram } from './OperatorProfile'
import type { Encounter } from './encounters'
import { Deck } from './Deck'
import { date, sideNames, title } from './Panels'
import { roundFacts } from './scouting'
import { callout, floorTransform, mapFrame } from './zones'

export type Order = 'date' | 'latest' | 'distance' | 'loadout'
export const orders: [Order, string][] = [
  ['date', 'Oldest first'],
  ['latest', 'Newest first'],
  ['distance', 'Farthest from centre'],
  ['loadout', 'Highest loadout'],
]
// Missing values go last. Equal values keep their play order.
export function arrange(rows: Evidence[], order: Order, center: Summary['center']) {
  if (order === 'date') return rows
  if (order === 'latest') {
    const games = new Map<string, Evidence[]>()
    for (const e of rows) {
      const key = gameKey(e.round)
      if (!games.has(key)) games.set(key, [])
      games.get(key)!.push(e)
    }
    return [...games.values()].reverse().flat()
  }
  const value = (e: Evidence) =>
    order === 'loadout' ? e.round.loadout : e.cast?.point && center ? distance(e.cast.point, center) : null
  return [...rows].sort((a, b) => (value(b) ?? -1) - (value(a) ?? -1))
}

// Headings help when each game keeps several rounds together. A ranked pair reads better side by side.
export function byGame(rows: Evidence[], order: Order) {
  if (order === 'distance' || order === 'loadout') return false
  const games = new Set(rows.map((e) => gameKey(e.round))).size
  const runs = rows.filter((e, i) => !i || gameKey(e.round) !== gameKey(rows[i - 1].round)).length
  return runs === games && (games === 1 || games < rows.length)
}

// Each step ends on a whole game, so no game is cut in half. A flat list simply counts.
export function nextPage(rows: Evidence[], order: Order, from: number, size: number) {
  if (!byGame(rows, order)) return Math.min(rows.length, from + size)
  let end = from
  for (let i = from + 1; i <= rows.length; i++) {
    if (i < rows.length && gameKey(rows[i].round) === gameKey(rows[i - 1].round)) continue
    if (end > from && i - from > size) break
    end = i
  }
  return end
}

export const inventoryLabels = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown inventory' }
const place = (e: Evidence, local: boolean) =>
  (!local && e.cast?.point && callout(e.round.map, e.cast.point)) || e.state
const tone = (e: Evidence) => (e.state === 'Inside area' ? 'warm' : e.state === 'Elsewhere' ? 'cool' : 'neutral')

// One card per game. Each cell is a round, so a card previews its game before anything opens.
export function GameStrip({ s, shown, game, choose, operator }: {
  operator: boolean
  s: Summary
  shown: Evidence[]
  game: string
  choose: (key: string) => void
}) {
  if (s.matches.length < 2) return null
  const open = new Set(shown.map((e) => e.round.key))
  return (
    <div className="gameStrip" role="group" aria-label="Rounds by game">
      <button aria-pressed={!game} onClick={() => choose('')}>
        <b>All rounds</b>
        <strong>{shown.length}</strong>
      </button>
      {s.matches.map((m) => {
        const key = gameKey(m)
        const rows = s.rows.filter((e) => gameKey(e.round) === key)
        const count = rows.filter((e) => open.has(e.round.key)).length
        return (
          <button key={key} aria-pressed={game === key} disabled={!count && game !== key} onClick={() => choose(key)}>
            <b><span className="srOnly">Rounds on </span>{date(m.date)}{m.suffix}</b>
            <strong><span className="srOnly">, </span>{count}<span className="srOnly"> shown</span></strong>
            <span className="cells" aria-hidden="true">
              {rows.map((e) => <i key={e.round.key} data-tone={operator ? e.round.inventory : tone(e)} data-off={!open.has(e.round.key) || undefined} />)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

const sheet = '(max-width: 760px)'
function onSheet(notify: () => void) {
  const media = matchMedia(sheet)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

// A sideways swipe steps through rounds. Vertical movement stays with the page.
function useSwipe(step: (by: number) => void) {
  const from = useRef<[number, number] | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null
    },
    onTouchEnd: (e: TouchEvent) => {
      if (!from.current) return
      const dx = e.changedTouches[0].clientX - from.current[0]
      const dy = e.changedTouches[0].clientY - from.current[1]
      from.current = null
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1)
    },
  }
}

function CastMap({ e, s, local }: { e: Evidence; s: Summary; local: boolean }) {
  const { mid, width } = mapFrame(s.points, local)
  const height = width * 0.62
  const [left, top] = [mid[0] - width / 2, mid[1] - height / 2]
  const view = ([x, y]: [number, number]) => [x, local ? 2 * mid[1] - y : y]
  const spot = e.cast?.point && view(e.cast.point)
  const area = s.center && view(s.center)
  return (
    <div className="castMap" aria-hidden="true">
      <svg viewBox={[left, top, width, height].join(' ')}>
        {!local && <g transform={floorTransform(e.round.map)}><Deck name={e.round.map} /></g>}
        {area && <circle className="castArea" cx={area[0]} cy={area[1]} r="5" strokeWidth={0.006 * width} />}
      </svg>
      {spot ? (
        <i data-tone={tone(e)} style={{
          '--x': (100 * (spot[0] - left)) / width,
          '--y': (100 * (spot[1] - top)) / width,
        } as CSSProperties} />
      ) : <span>No position</span>}
    </div>
  )
}

type PaneProps = {
  shots?: Encounter[]
  e: Evidence
  s: Summary
  local: boolean
  marked: boolean
  toggle: () => void
  position: string
  back?: () => void
  next?: () => void
  close?: () => void
}
function RoundPane({ e, s, local, shots, marked, toggle, position, back, next, close }: PaneProps) {
  const r = e.round
  const shot = shots?.find(x => x.round.key === r.key)
  const { result, plant } = roundFacts(r)
  const reason = e.reason && !(e.cast?.point && s.center) ? e.reason.replaceAll(' · ', ', ') : ''
  return (
    <>
      <div className="paneHead">
        <div aria-live="polite" aria-atomic="true">
          <h3>Round {r.number}</h3>
          <span>{date(r.date, true)}{e.suffix}</span>
        </div>
        <b data-result={r.won ?? undefined}>{result}</b>
        {close && <button className="close ghost" aria-label="Close round" onClick={close}><X /></button>}
      </div>
      {shot && <div className="castMap"><ShotDiagram selected={shot} shots={[shot]} /></div>}
      {!shots && <CastMap e={e} s={s} local={local} />}
      <dl key={r.key}>
        {shot && <div><dt>{shot.shooter} elimination</dt><dd>{callout(r.map, shot.origin)} · +{shot.second.toFixed(1)} s</dd></div>}
        {!shots && <div><dt>Cast origin</dt><dd><i className={'dot ' + tone(e)} />{place(e, local)}</dd></div>}
        {!shots && e.cast?.point && <div><dt>Cast time</dt><dd>+{e.cast.second.toFixed(1)} s</dd></div>}
        {!shots && e.cast?.point && s.center && (
          <div><dt>From centre</dt><dd>{distance(e.cast.point, s.center).toFixed(1)} m</dd></div>
        )}
        <div><dt>Team loadout</dt><dd>{r.loadout == null ? 'Unknown' : r.loadout.toLocaleString('en-US')}</dd></div>
        <div><dt>Operator</dt><dd>{{ with: 'Yes', without: 'No', unknown: 'Unknown' }[r.inventory]}</dd></div>
        {shots && r.operatorAgents && <div className="wide"><dt>Held at buy end</dt><dd>{r.operatorAgents.join(', ')}</dd></div>}
        {plant && <div><dt>Spike</dt><dd>{plant}</dd></div>}
        {!shots && reason && <div className="wide"><dt>Note</dt><dd>{reason}</dd></div>}
      </dl>
      <div className="paneFoot">
        <button className="step" aria-label="Previous round" disabled={!back} onClick={back}><ChevronLeft /></button>
        <button className={marked ? 'matches' : 'action'} onClick={toggle}>
          {marked ? 'Remove from brief' : 'Add to brief'}
        </button>
        <button className="step" aria-label="Next round" disabled={!next} onClick={next}><ChevronRight /></button>
        <small>{position}</small>
      </div>
    </>
  )
}

function RoundSheet({ close, swipe, children }: {
  close: () => void
  swipe: ReturnType<typeof useSwipe>
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className="roundSheet" aria-label="Round details" onCancel={close} {...swipe}
      onClick={(e) => { if (e.target === ref.current) close() }}>
      {children}
    </dialog>
  )
}

export function RoundDeck({ rows, s, local, shots, order, limit, reveal, selectedKeys, toggle }: {
  shots?: Encounter[]
  rows: Evidence[]
  s: Summary
  local: boolean
  order: Order
  limit: number
  reveal: (count: number) => void
  selectedKeys: string[]
  toggle: (key: string) => void
}) {
  const [picked, setPicked] = useState('')
  const [open, setOpen] = useState(false)
  const small = useSyncExternalStore(onSheet, () => matchMedia(sheet).matches)
  useEffect(() => { if (!small) setOpen(false) }, [small])
  const index = Math.max(0, rows.findIndex((e) => e.round.key === picked))
  const current = rows[index]
  function show(next: number) {
    if (!rows[next]) return
    setPicked(rows[next].round.key)
    if (next >= limit) reveal(next)
  }
  const swipe = useSwipe((by) => show(index + by))
  if (!current) return null
  const pane = (
    <RoundPane shots={shots} e={current} s={s} local={local} marked={selectedKeys.includes(current.round.key)}
      toggle={() => toggle(current.round.key)} position={index + 1 + ' of ' + rows.length}
      back={index ? () => show(index - 1) : undefined}
      next={index < rows.length - 1 ? () => show(index + 1) : undefined}
      close={small ? () => setOpen(false) : undefined} />
  )
  const grouped = byGame(rows, order)
  const groups: { key: string; rows: Evidence[] }[] = []
  for (const e of rows.slice(0, limit)) {
    const key = grouped ? gameKey(e.round) : ''
    if (groups.at(-1)?.key !== key) groups.push({ key, rows: [] })
    groups.at(-1)!.rows.push(e)
  }
  let n = 0
  return (
    <div className="roundDeck">
      <div className="roundGroups">
        {groups.map(({ key, rows: list }) => {
          const total = grouped ? rows.filter((e) => gameKey(e.round) === key) : rows
          const known = total.filter((e) => e.round.won != null)
          return (
            <section key={key || 'all'} aria-label={grouped ? 'Game on ' + date(list[0].round.date, true) + list[0].suffix : 'Sorted rounds'}>
              {grouped && (
                <h3>
                  {date(list[0].round.date, true)}{list[0].suffix}
                  {known.length > 0 && <small>{known.filter((e) => e.round.won).length} of {known.length} won</small>}
                </h3>
              )}
              <ul>
                {list.map((e) => {
                  const r = e.round
                  const marked = selectedKeys.includes(r.key)
                  return (
                    <li key={r.key} className="roundCard" data-marked={marked || undefined}
                      data-current={(!small && e === current) || undefined}
                      style={{ '--i': n++ % 12 } as CSSProperties}>
                      <button className="roundFace" aria-pressed={small ? undefined : e === current}
                        aria-haspopup={small ? 'dialog' : undefined}
                        onClick={() => { setPicked(r.key); if (small) setOpen(true) }}>
                        <strong><span className="srOnly">Round </span>{r.number}</strong>
                        <b data-result={r.won ?? undefined}>{roundFacts(r).result}</b>
                        <span className={grouped ? 'srOnly' : 'cardDate'}>{date(r.date)}{e.suffix}</span>
                        <span className="cardPlace">
                          {shots ? r.operatorAgents?.join(', ') ?? inventoryLabels[r.inventory] : <>
                          <i className={'dot ' + tone(e)} />
                          {place(e, local) !== e.state && <span className="srOnly">{e.state}, </span>}{place(e, local)}
                          </>}
                          {r.inventory === 'with' && <><Crosshair aria-hidden="true" /><span className="srOnly">, With Operator</span></>}
                        </span>
                      </button>
                      <label className="pick" title="Add to brief">
                        <input type="checkbox" checked={marked} onChange={() => toggle(r.key)}
                          aria-label={`Mark round ${r.number} ${r.date}${e.suffix}, Side ${sideNames[r.side]}, Inventory ${inventoryLabels[r.inventory]}${shots ? '' : ', Cast origin ' + e.state}`} />
                      </label>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      {!small && <aside className="roundPane" aria-label={'Round details on ' + title(current.round.map)}>{pane}</aside>}
      {small && open && <RoundSheet close={() => setOpen(false)} swipe={swipe}>{pane}</RoundSheet>}
    </div>
  )
}
