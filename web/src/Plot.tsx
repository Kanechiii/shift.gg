import { memo, useState, useId } from 'react'
import { Minus, Plus, Scan, LocateFixed, RotateCcw } from 'lucide-react'
import type { Point } from './analyze'
import type { XY } from './model'

const rooms = [
  'M9 16L16 9H29L32 12H38V20H33V30H25V35H14V30H8Z',
  'M37 14V9H47L50 6H57L60 9H66V15H60V22H54V20H47V25H41V20H35V15Z',
  'M65 10H79L89 20V28H84V34H74V31H63V26H59V18H65Z',
  'M42 24H53V28H59V42L55 46H42L38 42V29H42Z',
  'M13 36H22V40H29V46L34 51H30V55H18L10 47V39Z',
  'M68 38H79V35H85L91 41V49L84 56H72L65 49V44H68Z',
  'M37 50H43L46 47H56V50H65V56L60 61H43L37 56Z',
]
const lanes = [
  'M24 33V39L30 45H40L45 50M31 51H39M58 51L65 44H74M82 30V38',
  'M14 28V39M10 24H5V40H13M30 16H43L47 12M49 18V30M30 25L35 30H43M56 31H65V23H70M64 30V40L59 45',
  'M54 14H71M86 24H94V43H87M21 21H29M29 41H35V34M36 12V6H45L50 10M56 10L60 6H73V13',
]
const blockers = [
  '13,18 18,13 23,13 23,17 19,21 13,21',
  '14,26 20,26 20,29 14,29',
  '25,11 29,11 30,13 30,17 25,17',
  '32,20 38,20 38,23 32,23',
  '40,10 45,10 45,14 42,17 40,17',
  '48,12 55,12 55,16 48,16',
  '62,18 66,18 66,24 63,24 62,23',
  '71,12 77,12 80,15 80,17 71,17',
  '75,24 81,24 81,27 75,27',
  '84,21 88,21 88,26 84,26',
  '44,28 49,28 49,32 44,32',
  '53,34 58,34 58,40 53,40',
  '17,39 19,39 19,43 16,46 13,43',
  '22,49 28,49 28,53 22,53',
  '32,35 37,35 37,38 32,38',
  '36,42 42,42 42,46 36,46',
  '69,40 73,40 73,46 69,46',
  '77,48 85,48 81,52 77,52',
  '84,41 89,41 89,45 84,45',
  '47,51 54,51 54,55 47,55',
]
const crates = [
  [11, 23],
  [22, 31],
  [30, 28],
  [33, 17],
  [39, 23],
  [53, 18],
  [63, 13],
  [71, 29],
  [83, 19],
  [81, 37],
  [73, 47],
  [66, 37],
  [56, 30],
  [43, 37],
  [35, 48],
  [24, 41],
  [18, 50],
  [57, 54],
  [42, 53],
]
const steps = [
  [33, 27, 0],
  [20, 36, 90],
  [49, 23, 90],
  [61, 30, 0],
  [78, 34, 90],
  [46, 44, 90],
  [86, 31, 0],
  [28, 48, 90],
]
const sites: [[number, number, string], [number, number, string], [number, number, string]] = [
  [20, 23, 'A'],
  [49, 39, 'B'],
  [76, 20, 'C'],
]

// Batch only the fictional backdrop. Each cast keeps its own position, label and focus target.
const walls = blockers.map((vertices) => 'M' + vertices + 'Z').join(' ')
const boxes = crates.map(([x, y]) =>
  `M${x} ${y}m-1.2 -1.2h2.4v2.4h-2.4zm0 0l2.4 2.4m-2.4 0l2.4 -2.4`,
).join(' ')
const stairs = steps.flatMap(([x, y, angle]) =>
  [-1, -0.5, 0, 0.5, 1].map((offset) =>
    angle === 90 ? `M${x + 2} ${y + offset}h-4` : `M${x + offset} ${y - 2}v4`,
  ),
).join(' ')

const Arena = memo(function Arena({ name }: { name: string }) {
  const transform =
    name === 'Basin' ? 'translate(100 0) scale(-1 1)' : name === 'Forge' ? 'translate(0 64) scale(1 -1)' : ''
  return (
    <g>
      <g transform={transform}>
        {['#131b24', '#667382', '#333f4d'].map((color, i) => (
          <g key={color} fill="none" stroke={color} strokeWidth={[8.1, 6.6, 6.1][i]}>
            {lanes.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        ))}
        {rooms.map((d) => (
          <path key={d} d={d} fill="#364353" stroke="#778697" strokeWidth=".21" />
        ))}
        {lanes.map((d) => (
          <path key={d} d={d} stroke="#364353" strokeWidth="5.85" fill="none" />
        ))}
        {[
          [13, 16, 18, 14],
          [41, 30, 15, 12],
          [65, 15, 18, 14],
        ].map(([x, y, w, h]) => (
          <rect
            key={x}
            x={x}
            y={y}
            width={w}
            height={h}
            fill="#94b3c6"
            fillOpacity=".085"
            stroke="#a9bacd"
            strokeWidth=".16"
            strokeDasharray=".7 .52"
          />
        ))}
        <path d={walls} transform="translate(.45 .7)" fill="#1a222d" />
        <path d={walls} fill="#202a36" stroke="#8491a1" strokeWidth=".2" />
        <path d={boxes} fill="#232e3c" stroke="#8191a4" strokeWidth=".14" />
        <path d={stairs} fill="none" stroke="#aebdcb" opacity=".5" strokeWidth=".18" />
      </g>
      {sites.map(([x, y, t]) => (
        <text
          key={t}
          x={name === 'Basin' ? 100 - x : x}
          y={name === 'Forge' ? 64 - y : y}
          fill="#e2e9f2"
          fontSize="3"
          fontWeight="800"
          textAnchor="middle"
        >
          {t}
        </text>
      ))}
    </g>
  )
})

type Props = {
  points: Point[]
  center: XY | null
  all: Point[]
  local: boolean
  map: string
  manual: boolean
  choose?: (xy: XY | null) => void
}
function pointLabel(p: Point, area: boolean) {
  const state = area ? (p.inside ? 'Inside area' : 'Elsewhere') : 'Recorded'
  return `${p.round.date}${p.suffix} · round ${p.round.number} · ${state} · +${p.second.toFixed(1)} s`
}

export function Plot({ points, center, all, local, map, manual, choose }: Props) {
  const [zoom, setZoom] = useState(1)
  const [pointer, setPointer] = useState<Point | null>(null)
  const [showFocus, setShowFocus] = useState(false)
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
  const active = center ? view(center) : null
  const visible = points.filter(({ xy }) => {
    const [x, y] = view(xy)
    return x >= vb[0] && x <= vb[0] + vb[2] && y >= vb[1] && y <= vb[1] + vb[3]
  })
  const entry = visible.find((p) => p.round.key === focusedKey) ?? visible[0]
  const focus = showFocus && entry?.round.key === focusedKey ? entry : null
  const hover = pointer && visible.includes(pointer) ? pointer : focus
  const plot = (
    <div className={local ? 'plot metricGrid' : 'plot'}>
      <svg
        className="arena"
        viewBox={vb.join(' ')}
        aria-label={map + ' estimated cast origins'}
        role="group"
        aria-describedby={id + 'hint'}
      >
        <defs>
          {['#ff6847', '#46c9ff'].map((color, i) => (
            <radialGradient key={color} id={id + i}>
              <stop stopColor={color} stopOpacity=".85" />
              <stop offset=".34" stopColor={color} stopOpacity=".47" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
          {local && (
            <pattern id={id + 'grid'} width="10" height="10" patternUnits="userSpaceOnUse">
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
        {local ? (
          <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill={'url(#' + id + 'grid)'} />
        ) : (
          <Arena name={map} />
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
                opacity={p.inside ? 0.56 : 0.48}
                fill={'url(#' + id + (p.inside ? '0' : '1') + ')'}
              />
            )
          })}
        </g>
        {active && (
          <g
            transform={'translate(' + active.join(' ') + ')'}
            fill="none"
            stroke="#ff9772"
            strokeWidth={0.22 * u}
          >
            <circle r="5" strokeDasharray={0.7 * u + ' ' + 0.48 * u} />
            <path d="M-6 0H-4.5M6 0H4.5M0 -6V-4.5M0 6V4.5" />
          </g>
        )}
        {visible.map((p, index) => {
          const [x, y] = view(p.xy)
          const interactive = !!(choose && center)
          const select = () => interactive && choose?.(p.xy)
          const label = (interactive ? 'Centre on ' : 'Cast on ') + pointLabel(p, !!center)
          return (
            <g
              key={p.round.key}
              transform={'translate(' + x + ' ' + y + ')'}
              role={interactive ? 'button' : 'img'}
              tabIndex={p === entry ? 0 : -1}
              aria-label={label}
              onFocus={() => {
                setFocusedKey(p.round.key)
                setPointer(null)
                setShowFocus(true)
              }}
              onBlur={() => setShowFocus(false)}
              onMouseEnter={() => setPointer(p)}
              onMouseLeave={() => setPointer(null)}
              onKeyDown={(e) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return
                if (e.key === 'Escape') {
                  setPointer(null)
                  setShowFocus(false)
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
              onClick={select}
            >
              <circle r={1 * u} fill="transparent" />
              <circle
                r={(hover === p ? 0.93 : 0.46) * u}
                fill={p.inside ? '#fff5da' : '#92e6ff'}
                stroke={p.inside ? '#ff7e55' : '#129ec4'}
                strokeWidth={0.14 * u}
              />
            </g>
          )
        })}
      </svg>
      {!visible.length && (
        <span className="emptyMap" id={id + 'hint'}>
          {points.length ? 'No casts in view. Fit map to see all.' : 'No qualifying casts'}
        </span>
      )}
    </div>
  )
  return (
    <div className="mapFrame" data-plot="">
      {plot}
      <div className="mapBar">
        <div className="mapLegend">
          <div className="plotTag">
            <LocateFixed size={15} />
            <span>{manual ? 'Manual area' : center ? '5 m radius' : 'Distribution'}</span>
            {manual && choose && (
              <button aria-label="Restore automatic area" onClick={() => choose(null)}>
                <RotateCcw size={14} />
              </button>
            )}
          </div>
          {local && <span className="scaleLabel">10 m grid</span>}
        </div>
        {points.length > 0 && (
          <div className="mapGuide">
            {visible.length > 0 && (
              <span id={id + 'hint'} className={hover ? 'srOnly' : undefined}>Use arrow keys to browse casts.</span>
            )}
            {hover && <span className="tooltip">{pointLabel(hover, !!center)}</span>}
            {choose && (
              <span role="status" aria-label="Map visibility" aria-live="polite" aria-atomic="true">
                {visible.length} of {points.length} {points.length === 1 ? 'cast' : 'casts'} in view
              </span>
            )}
          </div>
        )}
        {choose && (
          <div className="zoom">
            <button
              aria-label="Zoom in"
              disabled={!points.length || zoom >= 2.5}
              onClick={() => setZoom((z) => z + 0.5)}
            >
              <Plus />
            </button>
            <button aria-label="Zoom out" disabled={zoom === 1} onClick={() => setZoom((z) => z - 0.5)}>
              <Minus />
            </button>
            <button aria-label="Fit map" disabled={!points.length} onClick={() => setZoom(1)}>
              <Scan />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
