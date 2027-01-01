import { useId, useState } from 'react'
import { Crosshair, Layers, Minus, Plus, Scan } from 'lucide-react'
import type { Evidence, Summary } from './analyze'
import { Deck } from './Deck'
import { toScreen } from './floor'
import { Ground, useOutline } from './Ground'
import { firstShooter } from './linkedEvents'
import type { XY } from './model'
import { pairFrame } from './pairGeometry'
import { castTime, pairStats } from './pairStats'
import { title } from './Panels'
import { observedPlace } from './Rounds'
import { floorTransform, mapFrame } from './zones'
import './pairMaps.css'

const letters = ['A', 'B']
const steps = [1, 1.5, 2, 3, 4]

export function PairMaps({ pair, s, local, showShots = false }: {
  pair: [Evidence, Evidence]; s: Summary; local: boolean; showShots?: boolean
}) {
  const [level, setLevel] = useState(0)
  const [anchor, setAnchor] = useState<0 | 1>(0)
  const [overlay, setOverlay] = useState(false)
  const [shooters, setShooters] = useState(showShots)
  const id = useId()
  const map = pair[0].round.map
  const shape = useOutline(map, local)
  if (!pairStats(pair)) return null

  const shots = pair.map(({ round }) => firstShooter(round.shots))
  const available = shots.every(shot => !!shot)
  const extended = shooters && available
  const frame = mapFrame(extended ? [...s.points, ...shots.map(shot => ({ xy: shot!.point }))] : s.points, local, shape)
  const area = s.center && toScreen(s.center, local)
  const points: [XY, XY] = [toScreen(pair[0].cast!.point!, local), toScreen(pair[1].cast!.point!, local)]
  const { box, visible } = pairFrame(frame, points, steps[level], anchor)
  const [x, y, width, height] = box
  const hidden = visible.indexOf(false)
  const zoom = steps[level] * 100 + '%'

  // Labels move apart when origins overlap. The dots stay on the measured positions.
  const upper = points[0][1] <= points[1][1] ? 0 : 1
  function marker(i: number) {
    const [px, py] = points[i]
    const offset = i === upper ? -0.08 : 0.08
    const edge = width * 0.04
    const ty = Math.max(y + edge, Math.min(y + height - edge, py + width * offset))
    // Near a top or bottom edge the label moves sideways to keep its own dot readable.
    const shift = Math.abs(ty - py) < width * 0.06 ? width * (px < x + width / 2 ? 0.08 : -0.08) : 0
    const tx = Math.max(x + edge, Math.min(x + width - edge, px + shift))
    const r = width * 0.032
    return (
      <g key={i} data-origin={letters[i]}>
        <line x1={px} y1={py} x2={tx} y2={ty} stroke="currentColor" strokeWidth={width * 0.005} />
        <circle cx={px} cy={py} r={width * 0.014} />
        {i === 0
          ? <circle cx={tx} cy={ty} r={r} />
          : <rect x={tx - r} y={ty - r} width={2 * r} height={2 * r} rx={r * 0.24} />}
        <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central"
          fontSize={0.043 * width}>{letters[i]}</text>
      </g>
    )
  }

  return (
    <div className="pairMaps">
      <div className="pairTools" role="group" aria-label="Shared map controls">
        <div>
          <button type="button" aria-label="Zoom both out" disabled={!level} onClick={() => setLevel(level - 1)}>
            <Minus size={18} />
          </button>
          <span>{zoom}</span>
          <button type="button" aria-label="Zoom both in" disabled={level === steps.length - 1}
            onClick={() => setLevel(level + 1)}><Plus size={18} /></button>
          <button type="button" onClick={() => { setLevel(0); setAnchor(0) }}>
            <Scan size={17} />Fit both maps
          </button>
        </div>
        <div>
          {available && <button type="button" aria-pressed={shooters}
            onClick={() => { setShooters(!shooters); setLevel(0); setAnchor(0) }}>
            <Crosshair size={17} />Operator eliminations
          </button>}
          <button type="button" aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>
            <Layers size={17} />Show differences
          </button>
        </div>
      </div>
      <div className="pairFrames">
        {pair.map(({ round, cast }, i) => {
          const grid = id + 'grid' + i
          const label = letters[i] + ', Round ' + round.number + ' at ' + castTime(cast!.second) + ' from round start'
          const shot = extended && shots[i]
          const xy = shot && toScreen(shot.point, local)
          const inFrame = xy && xy[0] >= x && xy[0] <= x + width && xy[1] >= y && xy[1] <= y + height
          return (
            <figure key={round.key}>
              <figcaption>
                <b>{letters[i]}</b>Round {round.number}
                <span>{visible[i] ? 'Cast at ' + castTime(cast!.second) : 'Out of view'}</span>
              </figcaption>
              <svg className="pairMap" viewBox={box.join(' ')} role="img"
                aria-label={label + (visible[i] ? ', first cast origin' : ', origin out of view') +
                  (shot ? (inFrame ? ', shooter at first Operator elimination' : ', shooter out of view') : '')}>
                {local ? <>
                  <defs>
                    <pattern id={grid} width="10" height="10" patternUnits="userSpaceOnUse">
                      <path d="M10 0H0V10" fill="none" stroke="#466181" vectorEffect="non-scaling-stroke" />
                    </pattern>
                  </defs>
                  <rect x={x} y={y} width={width} height={height} fill={'url(#' + grid + ')'} />
                  <Ground map={map} width={width} />
                </> : <g transform={floorTransform(map)}><Deck name={map} /></g>}
                {area && <circle className="pairArea" cx={area[0]} cy={area[1]} r="5"
                  vectorEffect="non-scaling-stroke" />}
                {overlay && visible[1 - i] && marker(1 - i)}
                {visible[i] && marker(i)}
                {inFrame && <g data-shooter={letters[i]}
                  transform={'translate(' + xy.join(' ') + ') scale(' + width * 0.003 + ')'}>
                  <circle r="8" />
                  <path d="M-12 0h7M5 0h7M0 -12v7M0 5v7" />
                </g>}
              </svg>
              {shot && <div className="pairShot">
                <Crosshair size={18} aria-hidden="true" />
                <span>{title(shot.agent)}, {observedPlace(map, shot.point, local)}{!inFrame && ' (out of view)'}</span>
                <span>{castTime(shot.second)} after buy end</span>
              </div>}
            </figure>
          )
        })}
      </div>
      <div className="pairLegend">
        {hidden !== -1 && <button type="button" onClick={() => setAnchor(hidden === 0 ? 0 : 1)}>
          {letters[hidden]} is out of view. Centre both on {letters[hidden]}
        </button>}
        <span role="status">
          <span className="srOnly">Map zoom {zoom}. {hidden !== -1 && letters[hidden] + ' is out of view. '}</span>
          {overlay ? 'Each map shows all origins in view.' : 'Dots mark first cast origins.'}
          {' Cast times are measured from round start.'}
          {extended && ' Each crosshair marks the shooter at the team’s first Operator elimination.'}
          {area && ' Dashed circle marks the 5 m area.'}
          {local && (shape ? ' Estimated coverage.' : ' Grid only.')}
          {local && ' +X up, +Y right. Orientation unverified.'}
        </span>
      </div>
    </div>
  )
}
