import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, X } from 'lucide-react'
import { distance, gameKey, near, type Evidence, type Summary } from './analyze'
import { Deck } from './Deck'
import type { Round, XY } from './model'
import { operatorIssue, operatorUse, type OperatorUse } from './operator'
import { date, sideNames, title } from './Panels'
import { roundFacts } from './scouting'
import { toScreen } from './floor'
import { Ground, useOutline } from './Ground'
import { placeName } from './places'
import { floorTransform, mapFrame } from './zones'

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
  (e.cast?.point && placeName(e.round.map, e.cast.point, local)) || e.state
const tone = (e: Evidence) => (e.state === 'Inside area' ? 'warm' : e.state === 'Elsewhere' ? 'cool' : 'neutral')

// Each round appears in just one filter. All eliminations still appear in its details.
export function operatorStatus(r: Round) {
  if (operatorIssue(r)) return 'Excluded'
  if (r.shots == null) return 'Weapon unreadable'
  if (!r.shots.length) return 'No recorded eliminations'
  return r.shots.some((shot) => shot.point) ? 'Located' : 'Position missing'
}

const metres = (v: number) => String(Number(v.toFixed(1))).replace('-', '−') + ' m'
export function observedPlace(map: string, point: XY | null, local: boolean) {
  if (!point) return 'Position missing'
  const name = placeName(map, point, local)
  if (name) return local ? 'Near ' + name : name
  return 'X ' + metres(point[0]) + ', Y ' + metres(point[1])
}

function eliminationTime(second: number) {
  const display = second.toFixed(1)
  const crossesBand = (second < 20 && display === '20.0') || (second < 40 && display === '40.0')
  return (crossesBand ? '<' : '') + display + ' s after buy'
}

// A holder at the end of buying can differ from the agent who later shoots.
export function operatorRound(r: Round, local: boolean, center: XY | null = null) {
  const possession = operatorIssue(r) ? 'Unknown' : r.holders?.length ? r.holders.map(title).join(', ')
    : { with: 'Holder unknown', without: 'None', unknown: 'Unknown' }[r.inventory]
  const shots = (operatorIssue(r) ? [] : r.shots ?? []).map(({ agent, point, second }) => ({
    agent: title(agent), point, place: observedPlace(r.map, point, local),
    time: eliminationTime(second),
    tone: point && center && near(point, center) ? 'warm' : point ? 'cool' : 'neutral',
  }))
  return { possession, shots, status: operatorStatus(r) }
}

type OperatorRound = ReturnType<typeof operatorRound>
function operatorLabel({ shots, status, possession }: OperatorRound) {
  const events = shots.map(s => [s.agent, s.place, s.time].join(', ')).join('. ')
  return 'Operator eliminations, ' + (events || status) + '. Operator at buy end, ' + possession
}

function gameTone(e: Evidence, operator: boolean) {
  if (!operator) return tone(e)
  if (operatorIssue(e.round) || e.round.shots == null) return 'neutral'
  return e.round.shots.length ? 'warm' : 'cool'
}

// One card per game. Each cell is a round, so a card previews its game before anything opens.
export function GameStrip({ s, shown, game, choose, operator = false }: {
  s: Summary
  operator?: boolean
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
              {rows.map((e) => <i key={e.round.key} data-tone={gameTone(e, operator)} data-off={!open.has(e.round.key) || undefined} />)}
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

export function RoundMap({ e, s, local, operator }: {
  e: Evidence; s: Summary; local: boolean; operator?: OperatorRound & { use: OperatorUse }
}) {
  // Keep the overview's full frame and circle while stepping through filtered rounds.
  const points = operator ? operator.use.located.map((shot) => ({ xy: shot.point! })) : s.points
  const { mid, width } = mapFrame(points, local, useOutline(e.round.map, local))
  const height = width * 0.62
  const [left, top] = [mid[0] - width / 2, mid[1] - height / 2]
  const spot = !operator && e.cast?.point && toScreen(e.cast.point, local)
  const center = operator ? operator.use.center : s.center
  const area = center && toScreen(center, local)
  const located = operator?.shots.filter((shot) => shot.point).length
  return (
    <div className="castMap" aria-hidden={operator ? undefined : true}
      role={operator ? 'img' : undefined}
      aria-label={operator ? (operator.shots.length
        ? `Shooter positions for ${located} of ${operator.shots.length} Operator eliminations`
        : operator.status) : undefined}>
      <svg viewBox={[left, top, width, height].join(' ')}>
        {local ? <Ground map={e.round.map} width={width} /> : <g transform={floorTransform(e.round.map)}><Deck name={e.round.map} /></g>}
        {area && <circle className="castArea" cx={area[0]} cy={area[1]} r="5" strokeWidth={0.006 * width} />}
        {operator?.shots.map((shot, i) => {
          if (!shot.point) return null
          const [x, y] = toScreen(shot.point, local)
          const numbered = operator.shots.length > 1
          return (
            <g key={i}>
              <circle className="roundShot" cx={x} cy={y} r={(numbered ? 0.033 : 0.022) * width}
                data-tone={shot.tone} strokeWidth={0.006 * width} />
              {numbered && <text className="shotNumber" x={x} y={y} textAnchor="middle"
                dominantBaseline="central" fontSize={0.044 * width}>{i + 1}</text>}
            </g>
          )
        })}
      </svg>
      {spot ? (
        <i data-tone={tone(e)} style={{
          '--x': (100 * (spot[0] - left)) / width,
          '--y': (100 * (spot[1] - top)) / width,
        } as CSSProperties} />
      ) : !located && <span>{operator?.status ?? 'No position'}</span>}
    </div>
  )
}

type PaneProps = {
  e: Evidence
  s: Summary
  local: boolean
  use?: OperatorUse
  marked: boolean
  toggle: () => void
  position: string
  back?: () => void
  next?: () => void
  close?: () => void
}
function RoundPane({ e, s, local, use, marked, toggle, position, back, next, close }: PaneProps) {
  const r = e.round
  const { result, plant } = roundFacts(r)
  const detail = use && { ...operatorRound(r, local, use.center), use }
  const reason = (detail ? operatorIssue(r) : e.cast?.point && s.center ? '' : e.reason).replaceAll(' · ', ', ')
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
      <RoundMap e={e} s={s} local={local} operator={detail} />
      <dl key={r.key}>
        {detail ? (
          <>
            <div className="opEvents">
              <dt>Operator eliminations</dt>
              <dd>{detail.shots.length ? (
                <ol>{detail.shots.map((shot, i) => (
                  <li key={i}>
                    {shot.agent}, {shot.time}
                    <span><i className={'dot ' + shot.tone} />{shot.place}</span>
                  </li>
                ))}</ol>
              ) : detail.status}</dd>
            </div>
            <div><dt>Operator at buy end</dt><dd>{detail.possession}</dd></div>
          </>
        ) : (
          <>
            <div><dt>Cast origin</dt><dd><i className={'dot ' + tone(e)} />{place(e, local)}</dd></div>
            {e.cast?.point && <div><dt>Cast time</dt><dd>+{e.cast.second.toFixed(1)} s</dd></div>}
            {e.cast?.point && s.center && (
              <div><dt>From centre</dt><dd>{distance(e.cast.point, s.center).toFixed(1)} m</dd></div>
            )}
          </>
        )}
        <div><dt>Team loadout</dt><dd>{r.loadout == null ? 'Unknown' : r.loadout.toLocaleString('en-US')}</dd></div>
        {!detail && <div><dt>Operator</dt><dd>{r.holders?.length ? r.holders.map(title).join(', ') : { with: 'Yes', without: 'No', unknown: 'Unknown' }[r.inventory]}</dd></div>}
        {!detail && !!r.shots?.length && (
          <div className="wide"><dt>Operator eliminations</dt><dd>
            {r.shots.map((shot) => [
              shot.point && placeName(r.map, shot.point, local), eliminationTime(shot.second),
            ].filter(Boolean).join(', ')).join('; ')}
          </dd></div>
        )}
        {plant && <div><dt>Spike</dt><dd>{plant}</dd></div>}
        {reason && <div className="wide"><dt>Note</dt><dd>{reason}</dd></div>}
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

export function RoundDeck({ rows, s, local, order, limit, reveal, picked, onPick, selectedKeys, toggle, operator, use }: {
  rows: Evidence[]
  s: Summary
  local: boolean
  operator?: boolean
  use?: OperatorUse
  order: Order
  limit: number
  reveal: (from: number) => void
  picked?: string
  onPick?: (key: string) => void
  selectedKeys: string[]
  toggle: (key: string) => void
}) {
  const [localPick, setLocalPick] = useState('')
  function pick(key: string) {
    if (picked === undefined) setLocalPick(key)
    onPick?.(key)
  }
  const [open, setOpen] = useState(false)
  const small = useSyncExternalStore(onSheet, () => matchMedia(sheet).matches)
  useEffect(() => { if (!small) setOpen(false) }, [small])
  const index = Math.max(0, rows.findIndex((e) => e.round.key === (picked ?? localPick)))
  const current = rows[index]
  // A saved pick can move beyond the first page after a sort or filter change.
  useLayoutEffect(() => {
    if (current && index >= limit) reveal(index)
  }, [current, index, limit, reveal])
  function show(next: number) {
    if (!rows[next]) return
    pick(rows[next].round.key)
  }
  const swipe = useSwipe((by) => show(index + by))
  if (!current) return null
  const sample = operator ? use ?? operatorUse(s, current.round.map, local) : undefined
  const pane = (
    <RoundPane e={current} s={s} local={local} use={sample} marked={selectedKeys.includes(current.round.key)}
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
    <div className="roundDeck" data-operator={operator || undefined}>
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
                  const detail = sample && operatorRound(r, local, sample.center)
                  return (
                    <li key={r.key} className="roundCard" data-marked={marked || undefined}
                      data-current={(!small && e === current) || undefined}
                      style={{ '--i': n++ % 12 } as CSSProperties}>
                      <button className="roundFace" aria-pressed={small ? undefined : e === current}
                        aria-haspopup={small ? 'dialog' : undefined}
                        onClick={() => { pick(r.key); if (small) setOpen(true) }}>
                        <strong><span className="srOnly">Round </span>{r.number}</strong>
                        <b data-result={r.won ?? undefined}>{roundFacts(r).result}</b>
                        <span className={grouped ? 'srOnly' : 'cardDate'}>{date(r.date)}{e.suffix}</span>
                        {detail ? (
                          <span className="cardPlace opPlace">
                            <span className="srOnly">Operator eliminations, </span>
                            {detail.shots.length ? detail.shots.map((shot, i) => (
                              <span key={i} className="opShot">
                                <span><i className={'dot ' + shot.tone} />{shot.place}</span>
                                {shot.agent}, {shot.time}
                              </span>
                            )) : detail.status}
                            <span className="opHolder">Buy end, {detail.possession}</span>
                          </span>
                        ) : (
                          <span className="cardPlace">
                            <i className={'dot ' + tone(e)} />
                            {place(e, local) !== e.state && <span className="srOnly">{e.state}, </span>}{place(e, local)}
                            {r.inventory === 'with' && <><Crosshair aria-hidden="true" /><span className="srOnly">, With Operator</span></>}
                          </span>
                        )}
                      </button>
                      <label className="pick" title="Add to brief">
                        <input type="checkbox" checked={marked} onChange={() => toggle(r.key)}
                          aria-label={`Mark round ${r.number} ${r.date}${e.suffix}, Side ${sideNames[r.side]}, ` +
                            (detail ? operatorLabel(detail) : `Inventory ${inventoryLabels[r.inventory]}, Cast origin ${e.state}`)} />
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
