import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ListOrdered, RotateCcw } from 'lucide-react'
import type { Evidence } from './analyze'
import { date, title } from './Panels'
import { castTime } from './pairStats'
import { placeName } from './places'
import { shiftRound, type Playlist } from './playlist'
import { operatorRound } from './Rounds'
import { glide } from './reflow'
import { roundFacts } from './scouting'
import './reviewPlaylist.css'

export function ReviewPlaylist({ rows, local, reasons, list, edit, startOpen = false }: {
  startOpen?: boolean
  rows: Evidence[]
  local: boolean
  reasons: Record<string, string>
  list: Playlist
  edit: (next: Playlist) => void
}) {
  const [open, setOpen] = useState(startOpen)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (startOpen) toggle.current?.focus({ preventScroll: true })
  }, [startOpen])
  useLayoutEffect(() => {
    const button = toggle.current
    const body = button?.closest('.dialogBody')
    // Only the content scrolls. Keep the title and Close button in view.
    if (!open || !button || !body) return
    // The parent dialog must finish opening before its body can be measured.
    const frame = requestAnimationFrame(() => body.scrollTo({
      top: body.scrollTop + button.getBoundingClientRect().top - body.getBoundingClientRect().top - 4,
      behavior: glide(),
    }))
    return () => cancelAnimationFrame(frame)
  }, [open])
  const panel = useId()
  const hint = useId()
  if (!rows.length) return null
  const index = Math.max(0, rows.findIndex(e => e.round.key === list.selected))
  const { round, suffix, cast, state, reason } = rows[index]
  const key = round.key
  const reviewed = list.done.includes(key)
  const cue = Object.hasOwn(list.cues, key) ? list.cues[key] : ''
  const { possession, shots, status } = operatorRound(round, local)
  const origin = cast?.point && placeName(round.map, cast.point, local)
  const first = index === 0
  const last = index === rows.length - 1

  function step(delta: number) {
    const next = rows[index + delta]
    if (next) edit({ ...list, selected: next.round.key })
  }

  return (
    <div className="reviewPlaylist" onKeyDown={event => {
      if (!open || event.target instanceof HTMLTextAreaElement || event.altKey || event.ctrlKey ||
          event.metaKey || event.shiftKey) return
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        step(event.key === 'ArrowRight' ? 1 : -1)
      }
    }}>
      <button ref={toggle} className="matches" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <ListOrdered size={17} />{open ? 'Close playlist' : 'Open playlist'}
      </button>
      <section hidden={!open} id={panel} aria-label="Review playlist">
        {open && <>
          <div className="playlistStatus" role="status" aria-atomic="true">
            <span>Round {index + 1} of {rows.length}</span>
            <span>{list.done.length} of {rows.length} reviewed</span>
            <progress aria-label="Rounds reviewed" max={rows.length} value={list.done.length} />
            <strong>{date(round.date)}{suffix}, Round {round.number}</strong>
            <b data-won={round.won}>{roundFacts(round).result}</b>
          </div>
          {/* Keep keyboard focus on the same control when it reaches the end of the list. */}
          <div className="playlistControls">
            <button aria-disabled={first} onClick={() => step(-1)}>
              <ChevronLeft size={16} />Previous round
            </button>
            <button aria-disabled={last} onClick={() => step(1)}>
              Next round<ChevronRight size={16} />
            </button>
          </div>
          <dl className="playlistFacts">
            {Object.hasOwn(reasons, key) ? (
              <div><dt>Marked for</dt><dd>{reasons[key]}</dd></div>
            ) : (
              <div>
                <dt>First cast</dt>
                <dd>{cast ? <>
                  {title(cast.agent)} {title(cast.ability)}, {castTime(cast.second)} from round start
                  <span>{origin && (local ? 'Near ' : '') + origin + ', '}{state}</span>
                </> : state === 'Excluded' ? reason : state}</dd>
              </div>
            )}
            <div><dt>Operator at buy end</dt><dd>{possession}</dd></div>
            <div>
              <dt>Operator eliminations</dt>
              {shots.length ? shots.map((shot, i) => (
                <dd key={i}>{shot.agent}, {shot.time}<span>{shot.place}</span></dd>
              )) : <dd>{status}</dd>}
            </div>
          </dl>
          <label>Discussion cue
            <textarea key={key} rows={2} maxLength={200} spellCheck={false} autoComplete="off"
              value={cue} aria-describedby={hint}
              onChange={event => edit({ ...list, cues: { ...list.cues, [key]: event.currentTarget.value } })} />
          </label>
          <p id={hint}>Cues and progress stay in memory for this selection. Only the order carries over to print.</p>
          <div className="playlistControls">
            <button className="playlistDone" aria-pressed={reviewed}
              onClick={() => edit({ ...list, done: reviewed ? list.done.filter(k => k !== key) : [...list.done, key] })}>
              <Check size={16} />Mark reviewed
            </button>
            {rows.length > 1 && <>
              <button aria-disabled={first} onClick={() => edit(shiftRound(rows, list, index, -1))}>
                <ArrowUp size={15} />Move earlier
              </button>
              <button aria-disabled={last} onClick={() => edit(shiftRound(rows, list, index, 1))}>
                <ArrowDown size={15} />Move later
              </button>
              <button className="playlistReset" aria-disabled={!list.order.length}
                onClick={() => list.order.length && edit({ ...list, order: [], selected: key })}>
                <RotateCcw size={15} />Restore date order
              </button>
            </>}
          </div>
        </>}
      </section>
    </div>
  )
}
