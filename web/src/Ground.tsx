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

// Estimated coverage from all observed positions on this map, with the coach's labels.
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
  return (
    <span className="groundNote" role="note" aria-label="Map coverage">
      <strong>{shape ? 'Exploratory outline' : 'Grid only'}</strong>
      {footprint && (
        <>. {footprint.positions.toLocaleString('en-US')} {footprint.positions === 1 ? 'position' : 'positions'} across{' '}
          {footprint.games} {footprint.games === 1 ? 'game' : 'games'}.</>
      )}
      <span>{shape ? 'Coverage across this sample.' : 'Insufficient coverage or drawing limit reached.'}{' '}
        +X up, +Y right. Orientation unverified.</span>
    </span>
  )
}

export function NamePlace({ map, xy }: { map: string; xy: XY }) {
  usePlaces()
  const current = namedHere(map, xy)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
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
  function save(name: string) {
    setProblem('')
    try {
      savePlaces(map, renamed(map, xy, name, current))
      close()
    } catch {
      setProblem('The name was not saved. Try again.')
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
      if (!wrong) save(name)
    }} onKeyDown={(e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }}>
      <label htmlFor={id}>Name for the marked spot</label>
      <input id={id} ref={field} autoFocus spellCheck={false} autoComplete="off" maxLength={maxName} value={text} placeholder="For example, A main"
        aria-invalid={!!problem} aria-describedby={id + 'scope' + (problem ? ' ' + id + 'problem' : '')}
        onChange={(e) => setText(e.currentTarget.value)} />
      <button type="submit" className="saveName">Save</button>
      {current && <button type="button" onClick={() => save('')}>Remove</button>}
      <button type="button" onClick={close}>Cancel</button>
      {problem && <p id={id + 'problem'} role="alert">{problem}</p>}
      <p id={id + 'scope'}>Names last for this review session only. Closing, reloading or opening another review clears them.</p>
    </form>
  )
}
