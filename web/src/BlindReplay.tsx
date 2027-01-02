import { useMemo, useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { near, type Evidence, type Summary } from './analyze'
import { Deck } from './Deck'
import { toScreen } from './floor'
import { Ground, useOutline } from './Ground'
import { date, pct } from './Panels'
import { placeName } from './places'
import { replayGame, type Replay } from './replay'
import type { EvidenceGroup } from './scouting'
import { floorTransform, mapFrame } from './zones'

type Props = { s: Summary; map: string; local: boolean; open: (group: EvidenceGroup) => void }
const count = (n: number, name: string) => n + ' ' + name + (n === 1 ? '' : 's')

function ReplayMap({ map, local, result, revealed }: Pick<Props, 'map' | 'local'> & { result: Replay; revealed: boolean }) {
  const { center, prior, repeats, exceptions } = result
  const rows = revealed ? [...repeats, ...exceptions] : prior
  const points = [center, ...rows.map(row => row.cast!.point!)].map(xy => ({ xy }))
  const { mid, width } = mapFrame(points, local, useOutline(map, local))
  const height = width * 0.62
  const [x, y] = toScreen(center, local)
  const r = width * 0.012
  return (
    <div className="castMap habitMap">
      <svg role="img" aria-label={(revealed ? 'Revealed' : 'Earlier') + ' first cast origins and the fixed 5 m circle'}
        viewBox={[mid[0] - width / 2, mid[1] - height / 2, width, height].join(' ')}>
        {local ? <Ground map={map} width={width} /> : <g transform={floorTransform(map)}><Deck name={map} /></g>}
        <circle className="castArea" cx={x} cy={y} r="5" strokeWidth={r * 0.4} />
        <g className="replayPoints" key={String(revealed)}>
          {rows.map(({ cast, round }) => {
            const point = cast!.point!
            const [cx, cy] = toScreen(point, local)
            return near(point, center)
              ? <circle key={round.key} className="habitDot" data-inside cx={cx} cy={cy} r={r} strokeWidth={r * 0.3} />
              : <rect key={round.key} className="habitDot" x={cx - r} y={cy - r} width={2 * r} height={2 * r} strokeWidth={r * 0.3} />
          })}
        </g>
      </svg>
    </div>
  )
}

export function BlindReplay({ s, map, local, open }: Props) {
  const [index, choose] = useState(s.matches.length - 1)
  const [revealed, reveal] = useState(false)
  const result = useMemo(() => replayGame(s, index), [s, index])
  return (
    <section className="blindReplay" aria-label="Blind replay">
      <div className="replayControl">
        <h3>Blind replay</h3>
        <label>Game to test
          <select value={index} onChange={e => { choose(Number(e.target.value)); reveal(false) }}>
            {s.matches.slice(1).map((match, i) => (
              <option key={i} value={i + 1}>{date(match.date, true)}{match.suffix}</option>
            ))}
          </select>
        </label>
        {result ? <>
          <b><LockKeyhole size={16} aria-hidden="true" />5 m circle from {count(result.training, 'earlier game')}</b>
          <button className="replayToggle" aria-pressed={revealed} onClick={() => reveal(!revealed)}>
            {revealed ? <><EyeOff size={16} />Hide casts</> : <><Eye size={16} />Reveal casts</>}
          </button>
          <div aria-live="polite">
            {revealed && <ReplayResult result={result} s={s} map={map} local={local} open={open} />}
          </div>
        </> : <p role="status">No earlier positions to set a circle.</p>}
      </div>
      {result && <figure>
        <ReplayMap key={index} result={result} map={map} local={local} revealed={revealed} />
        <figcaption>{revealed ? date(result.match.date, true) + result.match.suffix : 'Earlier games'} first cast origins</figcaption>
      </figure>}
    </section>
  )
}

function ReplayResult({ result, s, map, local, open }: Props & { result: Replay }) {
  const { repeats, exceptions, unavailable, center, training, match } = result
  const total = repeats.length + exceptions.length
  const place = !local && placeName(map, center, false)
  const moved = s.center && (center[0] !== s.center[0] || center[1] !== s.center[1])
  const label = date(match.date, true) + match.suffix
  const review = (rows: Evidence[], inside: boolean) => {
    const area = (inside ? 'Inside' : 'Outside') + ' the 5 m circle' + (place ? ' near ' + place : '')
    open({
      rows, label: label + ', ' + area,
      finding: { kind: 'Utility', hits: rows.length, total, unit: 'located first casts', small: total < 10,
        context: area, basis: label + '. Circle set by ' + count(training, 'earlier game') + '.' },
    })
  }
  return (
    <div className="replayResult">
      {total ? <>
        <strong>{pct(repeats.length, total)}</strong>
        <span>{repeats.length} of {total} inside 5 m</span>
        {total < 10 && <b className="scoutWarning">Small sample</b>}
        <button disabled={!repeats.length} onClick={() => review(repeats, true)}>
          <i className="scoutKey" data-state="Inside area" />Review {count(repeats.length, 'repeat')}
        </button>
        <button disabled={!exceptions.length} onClick={() => review(exceptions, false)}>
          <i className="scoutKey" data-state="Elsewhere" />Review {count(exceptions.length, 'exception')}
        </button>
      </> : <span>No located casts in this game.</span>}
      {unavailable.length > 0 && <button onClick={() => open({ label: label + ', Unavailable', rows: unavailable })}>
        {unavailable.length} unavailable
      </button>}
      {moved && <p>Round cards use the full review circle. The replay centre differs.</p>}
    </div>
  )
}
