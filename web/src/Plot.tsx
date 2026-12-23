import { memo, useEffect, useState, useId, useLayoutEffect, useRef } from 'react'
import { Minus, Plus, Scan, Play, Pause, SkipBack, SkipForward, LocateFixed, RotateCcw, ScanFace, Keyboard } from 'lucide-react'
import { tint } from './Lineups'
import { callout, sites } from './zones'
import { teams } from './fictional'
import type { Encounter } from './encounters'
import portraits from './agents.webp?inline'
import atlas from './atlas.webp?inline'
import { terrainRow } from './FieldGuide'
import { createPortal } from 'react-dom'
import type { PointerEvent, ReactNode, RefObject } from 'react'
import type { Point } from './analyze'
import type { XY } from './model'

// Coordinates belong only to the original diagrams. Never annotate a local grid with these names.
// Label anchors stay fixed when changing game periods or zoom. Site B sits between two
// lanes, so choose a free edge using the full selection, including space for the count badge.
function areas(name: string, all: Point[]): [number, number, string][] {
  const forge = name === 'Forge'
  const basin = name === 'Basin'
  const edges: XY[] = [[48.5, 45.5], [48, 28], [52, 45], [44, 44], [56, 42]]
  const free = edges.find(([x, y]) => {
    const a = basin ? 100 - x : x
    const b = forge ? 64 - y : y
    const gap = (px: number, py: number) =>
      Math.hypot(Math.max(0, Math.abs(a - px) - 5), Math.max(0, Math.abs(b - py) - 2))
    return all.every(({ xy: [px, py] }) => gap(px, py) > 4.6 && gap(px + 3, py - 3) > 3.1)
  })
  return [
    forge ? [15, 28.5, 'Site A'] : [14, 23, 'Site A'],
    [...(free ?? edges[0]), 'Site B'],
    forge ? [80, 13, 'Site C'] : basin ? [85, 20.5, 'Site C'] : [83.5, 24, 'Site C'],
    forge ? [48, 19.5, 'Mid'] : basin ? [47.5, 21, 'Mid'] : [49.5, 23, 'Mid'],
    [51, forge ? 10 : 7, 'Bridge'],
    [forge ? 18 : 21, basin ? 32.5 : 35, 'West'],
    [81, 32, 'East'],
    [50, 58, 'Spawn'],
  ]
}

const Arena = memo(function Arena({ name, all }: { name: string; all: Point[] }) {
  const transform =
    name === 'Basin' ? 'translate(100 0) scale(-1 1)' : name === 'Forge' ? 'translate(0 64) scale(1 -1)' : ''
  return (
    <g className="floorPlan" aria-hidden="true">
      {/* The painting is decorative. The site overlays retain the exact analytical coordinates. */}
      <svg x="-4" y="-22" width="108" height="108" overflow="hidden">
        <image href={atlas} x="-.5" y={-.55 - 109.1 * terrainRow(name)} width="218.2" height="327.3"
          preserveAspectRatio="none" />
        <rect width="108" height="108" fill="#0b1c33" opacity=".3" />
      </svg>
      <g transform={transform}>
        {sites.map(([x, y, w, h]) => (
          <rect
            key={x}
            x={x}
            y={y}
            width={w}
            height={h}
            fill="#ffe6ad"
            fillOpacity=".085"
            stroke="#ffffffe0"
            strokeWidth=".16"
            strokeDasharray=".7 .52"
          />
        ))}
      </g>
      {areas(name, all).map(([x, y, t], i) => (
        <text
          key={t}
          x={name === 'Basin' ? 100 - x : x}
          y={name === 'Forge' ? 64 - y : y}
          className="areaName"
          dominantBaseline="central"
          data-site={i < 3 || undefined}
          fontSize={i < 3 ? 2.65 : 2.15}
          fontWeight={i < 3 ? 730 : 620}
          textAnchor="middle"
        >
          {t}
        </text>
      ))}
    </g>
  )
})

type Props = {
  encounters?: Encounter[]
  points: Point[]
  center: XY | null
  all: Point[]
  local: boolean
  map: string
  agent: string
  portrait?: number
  manual: boolean
  choose?: (xy: XY | null) => void
}
function pointLabel(p: Point, area: boolean) {
  const state = area ? (p.inside ? 'Inside area' : 'Elsewhere') : 'Recorded'
  return `${p.round.date}${p.suffix}, round ${p.round.number}, ${state}, +${p.second.toFixed(1)} s`
}

// Prefer a nearby preview when the map has room. The fixed readout below
// remains available on phones, during zoom and wherever a card would hide a cast.
function useCastPreview(point: Point | null) {
  const anchor = useRef<SVGGElement>(null)
  const preview = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const pin = anchor.current
    const tip = preview.current
    const plot = pin?.closest('.plot')
    if (!point || !pin || !tip || !plot) return

    const position = () => {
      const bounds = plot.getBoundingClientRect()
      if (bounds.width < 520) {
        delete tip.dataset.floating
        return
      }
      const face = pin.getBoundingClientRect()
      const targets = Array.from(plot.querySelectorAll('.castTarget'), (el) => el.getBoundingClientRect())
      tip.dataset.floating = ''
      const w = tip.offsetWidth
      const h = tip.offsetHeight
      const x = Math.min(bounds.right - w - 10, Math.max(bounds.left + 10, face.left + (face.width - w) / 2))
      const y = face.top + (face.height - h) / 2
      const positions = [[x, face.top - h - 14], [x, face.bottom + 14], [face.right + 14, y], [face.left - w - 14, y]]
      const best = positions.find(([l, t]) =>
        l > bounds.left && l + w < bounds.right && t > bounds.top + 8 && t + h < bounds.bottom - 8 &&
        targets.every((r) => r.right + 6 < l || r.left > l + w + 6 || r.bottom + 6 < t || r.top > t + h + 6))
      if (!best) {
        delete tip.dataset.floating
        return
      }
      tip.style.left = best[0] - bounds.left + 'px'
      tip.style.top = best[1] - bounds.top + 'px'
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(plot)
    return () => {
      observer.disconnect()
      delete tip.dataset.floating
    }
  }, [point])
  return { anchor, preview }
}

// A group represents nearby casts. Its centre is always an observed point, never a synthetic average.
// Use bounded grid neighbourhoods so large samples do not need all-pairs comparisons.
function groupPins(points: Point[], distance: number) {
  const cells = new Map<string, Point[]>()
  const counts = new Map<Point, { total: number; inside: number }>()
  for (const p of points) {
    const [x, y] = p.xy
    const i = Math.floor(x / distance)
    const j = Math.floor(y / distance)
    let anchor: Point | undefined
    for (let a = i - 1; a <= i + 1 && !anchor; a++) {
      for (let b = j - 1; b <= j + 1 && !anchor; b++) {
        anchor = cells.get(a + ',' + b)?.find((q) => Math.hypot(x - q.xy[0], y - q.xy[1]) < distance)
      }
    }
    if (!anchor) {
      const key = i + ',' + j
      cells.set(key, [...(cells.get(key) ?? []), p])
    }
    const pin = anchor ?? p
    const current = counts.get(pin) ?? { total: 0, inside: 0 }
    current.total++
    if (p.inside) current.inside++
    counts.set(pin, current)
  }
  return counts
}

// The camera changes only the presentation. The view box, selection and keyboard targets
// already describe the destination throughout the transition.
function useCamera(left: number, top: number, width: number) {
  const layer = useRef<SVGGElement>(null)
  const previous = useRef({ left, top, width })
  useLayoutEffect(() => {
    const start = previous.current
    previous.current = { left, top, width }
    const k = width / start.width
    if (k === 1 || !layer.current?.animate) return
    const dx = (left - start.left) * k
    const dy = (top - start.top) * k
    const motion = layer.current?.animate(
      [{ transform: `matrix(${k},0,0,${k},${dx},${dy})` }, { transform: 'none' }],
      { duration: 300, easing: 'cubic-bezier(.2,.75,.18,1)' },
    )
    return () => motion?.cancel()
  }, [left, top, width])
  return layer
}

function coordinates(p: Point) {
  return 'X ' + p.xy[0].toFixed(2) + ' m   Y ' + p.xy[1].toFixed(2) + ' m'
}

function Rifle() {
  return (
    <svg width="34" height="16" viewBox="0 0 68 32" aria-hidden="true" fill="currentColor">
      <path d="M2 13h13l6-3h18v2h7v2h16v-1h5v5h-5v-1H43l-6 3H20l-5 4-13 3zM19 19h6l-3 9h-5zm10 0h7l1 7h-8zM17 4h6l2 2h7l5-2h3v6h-4l-4-1h-6l-4 1h-5z" />
    </svg>
  )
}

function Shot({ event }: { event: Encounter }) {
  const clip = useId().replace(/[^a-z0-9]/gi, '')
  const [x1, y1] = event.origin
  const [x2, y2] = event.target
  const member = teams.flatMap((t) => t.players).find((p) => p.agent === event.shooter)!
  const face = member.portrait
  return (
    <g className="shot" aria-hidden="true" pointerEvents="none">
      <defs>
        <clipPath id={clip + 'shot'}>
          <circle r="3.2" />
        </clipPath>
      </defs>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#061939" strokeWidth=".86" />
      <line
        className="shotPath"
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        pathLength="1"
        stroke="#ffda80"
        strokeWidth=".4"
        strokeLinecap="round"
      />
      <g transform={'translate(' + x1 + ' ' + y1 + ')'}>
        <circle r="3.45" fill="#398bff" />
        <image
          href={portraits}
          x={-3.2 - 6.4 * (face % 5)}
          y={-3.2 - 6.4 * Math.floor(face / 5)}
          width="32"
          height="12.8"
          preserveAspectRatio="none"
          clipPath={'url(#' + clip + 'shot)'}
        />
      </g>
      <g transform={'translate(' + x2 + ' ' + y2 + ')'}>
        <circle r="2.35" fill="#ba360f" stroke="#ffdbac" strokeWidth=".22" />
        <path d="M-1 -1L1 1M-1 1L1 -1" stroke="white" strokeWidth=".52" strokeLinecap="round" />
      </g>
    </g>
  )
}

// Playback advances one event at a time. A camera or period change remounts
// the track to discard the previous cursor and timer.
function CastTrack({
  points,
  events,
  map,
  local,
  overlay,
  marker,
}: {
  events: Encounter[]
  points: Point[]
  map: string
  local: boolean
  overlay: RefObject<SVGGElement | null>
  marker: (point: Point, playing: boolean) => ReactNode
}) {
  const [index, seek] = useState<number | null>(null)
  const [playing, play] = useState(false)
  const [showEvents, switchTrack] = useState(false)
  const current = index ?? 0
  const shot = showEvents ? events[current] : undefined
  const count = showEvents ? events.length : points.length
  const last = count - 1
  const p = points[current]
  const place = shot ? callout(map, shot.target) : p && (local ? coordinates(p) : callout(map, p.xy))
  const stamp = shot
    ? shot.shooter +
      ' eliminated ' +
      shot.victim +
      ' with Operator, ' +
      shot.round.date +
      ', round ' +
      shot.round.number +
      ', +' +
      shot.second.toFixed(1) +
      ' s'
    : p
      ? p.round.date + p.suffix + ', round ' + p.round.number + ', +' + p.second.toFixed(1) + ' s'
      : ''
  const action = (playing ? 'Pause ' : 'Play ') + (showEvents ? 'events' : 'casts')
  function chooseTrack(next: boolean) {
    play(false)
    switchTrack(next)
    seek(next ? 0 : null)
  }
  // Only the cursor and controls need to render while scrubbing through dense point clouds.
  const [target, setTarget] = useState<SVGGElement | null>(null)
  useLayoutEffect(() => {
    setTarget(overlay.current)
  }, [overlay])
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (current === last) play(false)
      else seek(current + 1)
    }, 1100)
    const pause = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, current, last])
  function step(i: number) {
    play(false)
    seek(i)
  }
  return (
    <div
      className="castTrack"
      role="group"
      aria-label={showEvents ? 'Operator playback' : 'Cast playback'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') chooseTrack(false)
      }}
    >
      {target &&
        index != null &&
        createPortal(shot ? <Shot key={shot.round.key} event={shot} /> : marker(p, playing), target)}
      {events.length > 0 && (
        <button
          className="eventMode"
          title={showEvents ? 'Return to casts' : 'Operator events'}
          aria-label="Operator events"
          aria-pressed={showEvents}
          onClick={() => chooseTrack(!showEvents)}
        >
          <Rifle />
        </button>
      )}
      {count > 0 && (
        <>
          <div className="playTools">
            <button
              aria-label={showEvents ? 'Previous event' : 'Previous cast'}
              title="Previous"
              disabled={current === 0}
              onClick={() => step(current - 1)}
            >
              <SkipBack size={16} />
            </button>
            <button
              className="playToggle"
              title={action}
              aria-label={action}
              disabled={last === 0}
              onClick={() => {
                if (!playing && (index === null || index === last)) seek(0)
                play(!playing)
              }}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              aria-label={showEvents ? 'Next event' : 'Next cast'}
              title="Next"
              disabled={current === last}
              onClick={() => step(current + 1)}
            >
              <SkipForward size={16} />
            </button>
            <button
              className="clearPlay"
              disabled={index == null}
              aria-label="Clear playback"
              title="Clear playback"
              onClick={() => chooseTrack(false)}
            >
              <RotateCcw size={14} />
            </button>
          </div>
          <div className="trackBody">
            <div className="playStamp">
              {shot ? (
                <span key={shot.round.key} className="shotReadout">
                  <b>{shot.shooter}</b>
                  <Rifle />
                  <span className="srOnly">eliminated</span>
                  <b>{shot.victim}</b>
                  <span>
                    <span className="srOnly">with </span>Operator
                  </span>
                  <span>{place}</span>
                  <span>{shot.round.date}</span>
                  <span>R{shot.round.number}</span>
                  <span>+{shot.second.toFixed(1)} s</span>
                </span>
              ) : index == null ? (
                <b>Cast timeline</b>
              ) : (
                <>
                  <b>{place}</b>
                  <span>
                    {p.round.date}
                    {p.suffix}
                  </span>
                  <span>R{p.round.number}</span>
                  <span>+{p.second.toFixed(1)} s</span>
                </>
              )}
            </div>
            <input
              type="range"
              min={1}
              max={count}
              value={current + 1}
              aria-label={showEvents ? 'Operator timeline' : 'Cast timeline'}
              aria-valuetext={stamp + (place ? ', ' + place : '')}
              onPointerDown={() => step(current)}
              onFocus={() => {
                if (index == null) step(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Home' || e.key === 'End') play(false)
              }}
              onChange={(e) => step(e.currentTarget.valueAsNumber - 1)}
            />
          </div>
        </>
      )}
    </div>
  )
}

export function Plot({ encounters, points, center, all, local, map, agent, portrait, manual, choose }: Props) {
  const [showGuide, toggleGuide] = useState(false)
  const [precise, setPrecise] = useState(false)
  const [zoom, changeZoom] = useState(1)
  const [pan, setPan] = useState<XY>([0, 0])
  const drag = useRef<{ x: number; y: number; scale: number; id: number } | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  function setZoom(next: number) {
    // Keep the diagram and its controls together when the sticky bar clips a scrolled map.
    const bounds = frame.current?.getBoundingClientRect()
    const headerHeight = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    if (bounds && bounds.top < headerHeight && bounds.height + headerHeight < window.innerHeight) {
      frame.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    if (next === 1) setPan([0, 0])
    changeZoom(next)
  }
  const [pointer, setPointer] = useState<Point | null>(null)
  const [focusState, setFocusState] = useState<'none' | 'active' | 'touch' | 'quiet'>('none')
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const xs = all.map((p) => p.xy[0]),
    ys = all.map((p) => p.xy[1])
  const mid: XY =
    local && all.length
      ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
      : [50, 32]
  const width =
    local && all.length
      ? Math.max(30, Math.max(...xs) - Math.min(...xs) + 22, (Math.max(...ys) - Math.min(...ys) + 22) / 0.62)
      : 106
  const h = width * 0.62,
    u = width / 106
  const aim = zoom === 1 ? mid : (center ?? mid)
  const vb = [aim[0] - width / zoom / 2, aim[1] - h / zoom / 2, width / zoom, h / zoom]
  const view = (p: XY): XY => (local ? [p[0], 2 * mid[1] - p[1]] : p)
  if (local && zoom !== 1) vb[1] = view(aim)[1] - h / zoom / 2
  // Clamp against the full map, also permitting a selected origin right at its edge.
  function bounded(x: number, y: number): XY {
    const limit = (v: number, axis: number, extent: number) => {
      const min = mid[axis] - extent / 2 - vb[axis]
      const max = min + extent - vb[axis + 2]
      return Math.max(Math.min(min, 0), Math.min(Math.max(0, max), v))
    }
    return [limit(x, 0, width), limit(y, 1, h)]
  }
  const offset = bounded(...pan)
  const layer = useCamera(vb[0] + offset[0], vb[1] + offset[1], vb[2])
  // Move the composited image while dragging. Commit the new view and rebuild targets once on release.
  function beginDrag(e: PointerEvent<SVGSVGElement>) {
    if (zoom === 1 || e.button !== 0 || !e.isPrimary || (e.target as Element).closest('.castTarget')) return
    const svg = e.currentTarget
    const scale = svg.getScreenCTM()?.a
    if (!scale) return
    svg.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, scale }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const start = drag.current
    if (!start || start.id !== e.pointerId) return
    const svg = e.currentTarget
    const [x, y] = bounded(
      offset[0] + (start.x - e.clientX) / start.scale,
      offset[1] + (start.y - e.clientY) / start.scale,
    )
    if (e.type === 'pointermove') {
      svg.style.transform = `translate(${(offset[0] - x) * start.scale}px,${(offset[1] - y) * start.scale}px)`
      return
    }
    drag.current = null
    svg.style.removeProperty('transform')
    if (e.type === 'pointerup') setPan([x, y])
  }
  const left = vb[0] + offset[0]
  const top = vb[1] + offset[1]
  const active = center ? view(center) : null
  const visible = points.filter(({ xy }) => {
    const [x, y] = view(xy)
    return x >= left && x <= left + vb[2] && y >= top && y <= top + vb[3]
  })
  const overlay = useRef<SVGGElement>(null)
  const shots = !local && zoom === 1 && encounters ? encounters : []
  const entry = visible.find((p) => p.round.key === focusedKey) ?? visible[0]
  const focus = focusState !== 'none' && entry?.round.key === focusedKey ? entry : null
  const hover = pointer && visible.includes(pointer) ? pointer : focusState !== 'quiet' ? focus : null
  const aimMarker = hover ?? focus
  // Only demo markers may show a player handle. Local artwork keys refer to agents.
  const member = local ? undefined : teams.flatMap((team) => team.players).find((p) => p.agent === agent)
  const face = (local ? portrait : member?.portrait) ?? -1
  const size = (3.25 * u) / zoom
  const pins = !precise && face >= 0 ? groupPins(visible, size * 2.55) : null
  const group = hover && pins?.get(hover)
  const { anchor, preview } = useCastPreview(pins && zoom === 1 ? hover : null)
  const plot = (
    <div className={local ? 'plot metricGrid' : 'plot'}>
      <svg
        className="arena"
        onMouseLeave={() => setPointer(null)}
        data-pannable={zoom > 1 || undefined}
        onPointerDown={beginDrag}
        onPointerMove={move}
        onPointerUp={move}
        onPointerCancel={move}
        onLostPointerCapture={move}
        viewBox={[left, top, vb[2], vb[3]].join(' ')}
        aria-label={map + ' estimated cast origins'}
        role="group"
        aria-describedby={id + 'hint'}
      >
        <defs>
          {pins && (
            <pattern id={id + 'face'} patternUnits="userSpaceOnUse" x="-1" y="-1" width="2" height="2">
              <image href={portraits} x={-2 * (face % 5)} y={-2 * Math.floor((face % 10) / 5)} style={{ filter: tint(face) }} width="10" height="4" preserveAspectRatio="none" />
            </pattern>
          )}
          {['#ff6847', 'var(--cast-halo, #1687fb)'].map((color, i) => (
            <radialGradient key={color} id={id + i}>
              <stop stopColor={color} stopOpacity=".85" />
              <stop offset=".34" stopColor={color} stopOpacity=".47" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
          {local && (
            <pattern id={id + 'grid'} y={2 * mid[1]} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M0 10V0H10"
                fill="none"
                stroke="#7794b9"
                strokeOpacity=".5"
                strokeWidth=".8"
                vectorEffect="non-scaling-stroke"
              />
            </pattern>
          )}
        </defs>
        <g ref={layer} className="camera">
          {local ? (
            <rect x={left} y={top} width={vb[2]} height={vb[3]} fill={'url(#' + id + 'grid)'} />
          ) : (
            <Arena name={map} all={all} />
          )}
          {/* Keep the gradients static. Only the data points below handle input. */}
          <g pointerEvents="none" aria-hidden="true">
            {visible.map((p) => {
              const [x, y] = view(p.xy)
              return (
                <circle
                  key={p.round.key}
                  cx={x}
                  cy={y}
                  r={(p.inside ? 5.7 : 4.1) * u}
                  opacity={pins ? 0.19 : p.inside ? 0.56 : 0.48}
                  fill={'url(#' + id + (p.inside ? '0' : '1') + ')'}
                />
              )
            })}
          </g>
          {active && (
            <g
              transform={'translate(' + active.join(' ') + ')'}
              fill="none"
              stroke="var(--area-stroke, #c63e21)"
              strokeWidth={0.22 * u}
            >
              <circle r="5" strokeDasharray={0.7 * u + ' ' + 0.48 * u} />
              <path d="M-6 0H-4.5M6 0H4.5M0 -6V-4.5M0 6V4.5" />
            </g>
          )}
          <g className="castLayer">{visible.map((p, index) => {
            const [x, y] = view(p.xy)
            const cluster = pins?.get(p)
            const count = cluster?.total ?? 0
            const inside = cluster?.inside ?? 0
            const interactive = !!(choose && center)
            const select = () => {
              if (!interactive) return
              setPan([0, 0])
              choose?.(p.xy)
            }
            const label = (interactive ? 'Centre on ' : 'Cast on ') + pointLabel(p, !!center)
              + (!local && callout(map, p.xy) ? ', ' + callout(map, p.xy) : '')
              + (member ? ', ' + member.player + ' as ' + member.agent : local ? ', ' + agent + ', ' + coordinates(p) : '')
              + (count > 1 ? ', ' + count + ' casts' + (center ? ', ' + inside + ' inside' : '') : '')
            return (
              <g
                key={p.round.key}
                transform={'translate(' + x + ' ' + y + ')'}
                ref={hover === p ? anchor : undefined}
                className={pins ? 'castTarget illustrated' : 'castTarget'}
                role={interactive ? 'button' : 'img'}
                tabIndex={p === entry ? 0 : -1}
                aria-label={label}
                onFocus={() => {
                  setFocusedKey(p.round.key)
                  setPointer(null)
                  setFocusState('active')
                }}
                onBlur={() => setFocusState('none')}
                onMouseEnter={() => setPointer(p)}
                onMouseLeave={() => setPointer(null)}
                onKeyDown={(e) => {
                  if (e.altKey || e.ctrlKey || e.metaKey) return
                  if (e.key === 'Escape') {
                    setPointer(null)
                    setFocusState('quiet')
                    return
                  }
                  if (interactive && ['Enter', ' '].includes(e.key)) {
                    e.preventDefault()
                    select()
                    return
                  }
                  const count = visible.length
                  let next: number
                  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % count
                  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index + count - 1) % count
                  else if (e.key === 'Home') next = 0
                  else if (e.key === 'End') next = count - 1
                  else return
                  e.preventDefault()
                  e.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>('g[tabindex]')[next]?.focus()
                }}
                onClick={(e) => {
                  // A touchscreen has no hover state. Preview the cluster before
                  // the second tap changes the coach's comparison area.
                  if (count && e.nativeEvent instanceof window.PointerEvent && e.nativeEvent.pointerType === 'touch') {
                    if (focusState !== 'touch' || focus !== p) {
                      e.currentTarget.focus({ preventScroll: true })
                      setFocusState('touch')
                      return
                    }
                    setFocusState('active')
                  }
                  select()
                }}
              >
                {count ? (
                  <g
                    className="portrait"
                    data-count={count}
                    data-inside={inside}
                    data-agent={agent}
                    aria-hidden="true"
                    transform={'scale(' + size + ')'}
                  >
                    <g className="portraitFace">
                      <circle r="1.04" fill="none" stroke="var(--sg-data-other)" strokeWidth=".09" />
                      {inside > 0 && (
                        <circle r="1.04" fill="none" stroke="var(--sg-data-focus)" strokeWidth=".1" pathLength={count}
                          strokeDasharray={inside + ' ' + (count - inside)} transform="rotate(-90)" />
                      )}
                      <circle r="1" fill={'url(#' + id + 'face)'} />
                      {count > 1 && (
                        <g className="pinTotal">
                          <circle cx=".88" cy="-.86" r=".56" />
                          <text x=".88" y="-.86" dy=".34em" textAnchor="middle" fontSize=".68" fontWeight="750">
                            {count}
                          </text>
                        </g>
                      )}
                    </g>
                  </g>
                ) : !pins ? (
                  <>
                    <circle r={u} fill="transparent" />
                    <circle
                      r={(hover === p ? 0.93 : 0.46) * u}
                      fill={p.inside ? '#fff5da' : '#dff7ff'}
                      stroke={p.inside ? '#bf331b' : '#0568bd'}
                      strokeWidth={0.14 * u}
                    />
                  </>
                ) : <circle r={size} fill="none" pointerEvents="none" />}
              </g>
            )
          })}</g>
          <g ref={overlay} className="playLayer" />
          {aimMarker && pins && (
            <g className="reticle" transform={'translate(' + view(aimMarker.xy).join(' ') + ') scale(' + size + ')'}>
              <path d="M1.31 0A1.31 1.31 0 1 1 0 -1.31" fill="none" stroke="currentColor" strokeWidth=".085" />
              <path d="M-1.54 0h.4 M1.54 0h-.4 M0 -1.54v.4 M0 1.54v-.4" stroke="currentColor" strokeWidth=".11" />
            </g>
          )}
        </g>
      </svg>
      {!visible.length && (
        <span className="emptyMap" id={id + 'hint'}>
          {points.length ? 'No casts in view. Fit map to see all.' : 'No qualifying casts'}
        </span>
      )}
    </div>
  )
  return (
    <div ref={frame} className="mapFrame" data-plot="">
      {plot}
      <div className="mapBar" data-compact={choose && !showGuide && zoom === 1 && !hover || undefined}>
        <div className="mapLegend">
          <div className="plotTag">
            <LocateFixed size={15} />
            <span>{manual ? 'Manual area' : center ? '5 m radius' : 'Distribution'}</span>
            {manual && choose && (
              <button aria-label="Restore automatic area" title="Restore automatic area" onClick={() => { setPan([0, 0]); choose(null) }}>
                <RotateCcw size={14} />
              </button>
            )}
          </div>
          {local && <span className="scaleLabel">10 m grid</span>}
        </div>
        {points.length > 0 && (
          <div className="mapGuide">
            {visible.length > 0 && (
              <span id={id + 'hint'} className={choose && !showGuide ? 'mapHint srOnly' : 'mapHint'}>
                {zoom > 1 ? 'Drag the map or browse casts with arrow keys.' : 'Use arrow keys to browse casts.'}
              </span>
            )}
            {hover && (
              <span ref={preview} className="tooltip">
                <b>{member && member.player + ' as '}{agent}</b>{' '}
                {group && group.total > 1 && <strong>{center
                  ? group.inside + ' of ' + group.total + ' inside'
                  : group.total + ' casts'}</strong>}
                <br />{' '}
                {local && <span>{coordinates(hover)} </span>}
                <span>{hover.round.date}{hover.suffix}</span>{' '}<span>round {hover.round.number}</span>{' '}
                <span>{!local && callout(map, hover.xy)} +{hover.second.toFixed(1)} s</span>
              </span>
            )}
            {choose && (
              <span role="status" aria-label="Map visibility" aria-live="polite" aria-atomic="true">
                {focusState === 'touch' && focus && pins && center && 'Tap again to centre. '}
                {visible.length} of {points.length} {points.length === 1 ? 'cast' : 'casts'} in view
              </span>
            )}
          </div>
        )}
        {choose && (
          <div className="zoom">
            <button
              aria-label="Zoom in" title="Zoom in"
              disabled={!points.length || zoom >= 2.5}
              onClick={() => setZoom(zoom + 0.5)}
            >
              <Plus />
            </button>
            <button aria-label="Zoom out" title="Zoom out" disabled={zoom === 1} onClick={() => setZoom(zoom - 0.5)}>
              <Minus />
            </button>
            <button aria-label="Fit map" title="Fit map" disabled={!points.length} onClick={() => setZoom(1)}>
              <Scan />
            </button>
            {face >= 0 && (
              <button
                aria-label="Agent portraits"
                aria-pressed={!precise}
                title={precise ? 'Show agent portraits' : 'Show exact cast positions'}
                onClick={() => setPrecise(!precise)}
              >
                <ScanFace />
              </button>
            )}
            {visible.length > 0 && (
              <button
                aria-label="Map controls"
                title="Keyboard controls"
                aria-controls={id + 'hint'}
                aria-expanded={showGuide}
                onClick={() => toggleGuide(!showGuide)}
              >
                <Keyboard />
              </button>
            )}
          </div>
        )}
      </div>
      {choose && (visible.length > 1 || shots.length > 0) && (
        <CastTrack key={[left, top, zoom, points.length, points[0]?.round.key, shots.length, shots[0]?.round.key].join(':')}
          events={shots} points={visible} local={local} map={map} overlay={overlay} marker={(event, playing) => (
            <g className="playHead" aria-hidden="true" pointerEvents="none"
              transform={'translate(' + view(event.xy).join(' ') + ') scale(' + size + ')'}>
              {/* Pulse only the ring on automatic steps. Keep the image mounted through scrubbing. */}
              <circle className="playFace" key={playing ? event.round.key : 'scrub'}
                r="1.28" fill="none" stroke="var(--sg-interactive)" strokeWidth=".08" />
              <circle r={pins ? 1 : .28} fill={pins ? 'url(#' + id + 'face)' : 'var(--sg-interactive)'} />
            </g>
          )} />
      )}
    </div>
  )
}
