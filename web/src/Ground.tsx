import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { outline, toScreen, type Footprint } from './floor'
import type { XY } from './model'
import { maxName, namedHere, nameProblem, renamed, savePlaces, spotsOn, usePlaces } from './places'

export const Footprints = createContext<Footprint[] | undefined>(undefined)
export function useFootprint(map: string, local: boolean) {
  const all = useContext(Footprints)
  return local ? all?.find((f) => f.map === map) : undefined
}
export const useOutline = (map: string, local: boolean) => outline(useFootprint(map, local))

// The ground a team has walked on, with the names a coach gave it. Never game artwork.
export function Ground({ map, width }: { map: string; width: number }) {
  const shape = useOutline(map, true)
  usePlaces()
  return (
    <g className="ground" aria-hidden="true">
      {shape && <path d={shape.path} fillRule="evenodd" vectorEffect="non-scaling-stroke" />}
      {spotsOn(map).map((spot) => {
        const [x, y] = toScreen([spot.x, spot.y], true)
        return (
          <text key={spot.name} className="spotName" x={x} y={y + 0.052 * width} fontSize={0.026 * width}
            strokeWidth={0.007 * width} textAnchor="middle">{spot.name}</text>
        )
      })}
    </g>
  )
}

export function GroundNote({ map }: { map: string }) {
  const footprint = useFootprint(map, true)
  const shape = outline(footprint)
  if (!footprint || !shape) return <span className="groundNote">Too few positions for an outline. Load more games.</span>
  const games = footprint.games
  return (
    <span className="groundNote">
      {games === 1 ? 'Rough outline from 1 game. Load more to fill gaps.' : `Outline from player positions in ${games} games`}
    </span>
  )
}

export function NamePlace({ map, xy }: { map: string; xy: XY }) {
  usePlaces()
  const current = namedHere(map, xy)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  // Closing the form hands focus back. Moving the area does not take it.
  const closed = useRef(false)
  const id = useId()
  const [x, y] = xy
  useEffect(() => setOpen(false), [map, x, y])
  useEffect(() => {
    if (open) field.current?.select()
    else if (closed.current) trigger.current?.focus()
    closed.current = false
  }, [open])
  function close() {
    closed.current = true
    setOpen(false)
  }
  async function save(name: string) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await savePlaces(map, renamed(map, xy, name, current))
      close()
    } catch {
      setProblem('The name was not saved. Try again.')
    } finally {
      setBusy(false)
    }
  }
  if (!open) return (
    <button ref={trigger} type="button" className="nameSpot" onClick={() => {
      setText(current?.name ?? '')
      setProblem('')
      setOpen(true)
    }}>
      <MapPin size={15} />{current ? 'Rename ' + current.name : 'Name this spot'}
    </button>
  )
  return (
    <form className="nameForm" onSubmit={(e) => {
      e.preventDefault()
      const name = text.trim().replace(/\s+/g, ' ')
      const wrong = nameProblem(map, name, current)
      setProblem(wrong ?? '')
      if (!wrong) void save(name)
    }} onKeyDown={(e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }}>
      <label htmlFor={id}>Name for the marked spot</label>
      <input id={id} ref={field} autoFocus autoComplete="off" maxLength={maxName} value={text} placeholder="For example, A main"
        aria-invalid={!!problem} aria-describedby={problem ? id + 'problem' : undefined}
        onChange={(e) => setText(e.currentTarget.value)} />
      <button type="submit" className="saveName" disabled={busy}>Save</button>
      {current && <button type="button" disabled={busy} onClick={() => save('')}>Remove</button>}
      <button type="button" onClick={close}>Cancel</button>
      {problem && <p id={id + 'problem'} role="alert">{problem}</p>}
    </form>
  )
}
