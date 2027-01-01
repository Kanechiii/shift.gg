import { useMemo, useState } from 'react'
import { ChartNoAxesCombined, ChevronLeft, ChevronRight, Grid2X2, MapPin, Users } from 'lucide-react'
import { density, type DensityCell } from './density'
import { toScreen } from './floor'
import type { Evidence } from './analyze'
import { changeLabel, type Periods } from './periods'
import type { EvidenceGroup } from './scouting'
import { placeName, usePlaces } from './places'
import './heatmap.css'

const options = [
  ['origins', 'Cast origins', MapPin],
  ['frequency', 'Cast frequency', Grid2X2],
  ['change', 'Change by cell', ChartNoAxesCombined],
  ['team', 'Teammate casts', Users],
] as const
export type Layer = typeof options[number][0]

export function Layers({ value, set, compare, agent }: {
  value: Layer; set: (layer: Layer) => void; compare: boolean; agent: string
}) {
  return (
    <div role="group" aria-label="Map layer" className="mapLayers">
      {options.map(([layer, label, Icon]) => (
        <button key={layer} aria-pressed={value === layer} onClick={() => set(layer)}
          disabled={layer === 'change' && !compare || layer === 'team' && !agent}>
          <Icon size={15} aria-hidden="true" />{label}
        </button>
      ))}
    </div>
  )
}

const coords = (c: DensityCell) => 'X ' + c.x + '–' + (c.x + 10) + ' m, Y ' + c.y + '–' + (c.y + 10) + ' m'
const ratio = (count: number, total: number) => count + ' of ' + total
const cellKey = (c: DensityCell) => c.x + ',' + c.y
function label(c: DensityCell, total: number) {
  if (c.delta === null) return Math.round(c.rows.length * 100 / total) + '%'
  return changeLabel(c.delta).replace(' pp', '')
}

export function useHeatmap(layer: Layer, rows: Evidence[], periods: Periods | null, open: (g: EvidenceGroup) => void) {
  const [key, select] = useState('')
  const compare = layer === 'change'
  const data = useMemo(() => {
    if (layer === 'frequency') return density(rows)
    if (layer !== 'change' || !periods) return null
    const keys = new Set(rows.map(e => e.round.key))
    return density(periods.latest.rows.filter(e => keys.has(e.round.key)),
      periods.earlier.rows.filter(e => keys.has(e.round.key)))
  }, [rows, periods, layer])
  const cells = !data || (compare && !(data.base && data.total)) ? [] : data.cells
  const index = Math.max(0, cells.findIndex(c => cellKey(c) === key))
  const active = cells[index]
  if (!data) return null
  return {
    compare, cells, active, index, total: data.total, base: data.base,
    show: (c: DensityCell) => select(cellKey(c)),
    inspect: (c: DensityCell, side?: 'earlier' | 'latest') => {
      select(cellKey(c))
      const rows = side === 'earlier' ? c.earlier : side === 'latest' ? c.rows : [...c.earlier, ...c.rows]
      if (rows.length) open({ label: '10 m cell, ' + (side ? side + ' casts, ' : '') + coords(c), rows })
    },
  }
}

export type Heat = NonNullable<ReturnType<typeof useHeatmap>>
export function HeatCells({ heat, local, bounds }: {
  heat: Heat; local: boolean; bounds: [number, number, number, number]
}) {
  const [left, top, w, h] = bounds
  const { cells, active, total, base, compare, show, inspect } = heat
  const centre = (c: DensityCell) => toScreen([c.x + 5, c.y + 5], local)
  const shown = cells.filter(c => {
    const [x, y] = centre(c)
    return x + 5 > left && x - 5 < left + w && y + 5 > top && y - 5 < top + h
  })
  const first = shown.includes(active) ? active : shown[0]
  const magnitude = (c: DensityCell) => compare ? Math.abs(c.delta ?? 0) : c.rows.length
  const high = cells.reduce((m, c) => Math.max(m, magnitude(c)), 0)
  return (
    <g className="heatCells">
      {shown.map((c, i) => {
        const delta = c.delta ?? 0
        const text = label(c, total)
        const counts = (compare ? ratio(c.earlier.length, base) + ' earlier to ' : '') + ratio(c.rows.length, total)
        const description = coords(c) + ', ' + counts + (compare ? ' latest, ' + text + ' percentage points' : ', ' + text)
        const activate = () => inspect(c)
        return (
          <g key={cellKey(c)} className="heatCell" role="button" tabIndex={c === first ? 0 : -1}
            aria-label={'Review ' + description} aria-pressed={c === active}
            transform={'translate(' + centre(c).join(' ') + ')'}
            data-trend={compare ? delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat' : 'count'}
            onPointerDown={e => e.stopPropagation()}
            // Scrolling to the evidence can move cells under a stationary cursor.
            onPointerMove={e => { if (e.pointerType === 'mouse' && !e.buttons && c !== active) show(c) }}
            onFocus={() => show(c)}
            onClick={activate}
            onKeyDown={e => {
              if (e.altKey || e.ctrlKey || e.metaKey) return
              const last = shown.length - 1
              const keys: Record<string, number> = {
                ArrowRight: i < last ? i + 1 : 0, ArrowDown: i < last ? i + 1 : 0,
                ArrowLeft: i ? i - 1 : last, ArrowUp: i ? i - 1 : last, Home: 0, End: last,
              }
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                activate()
              } else if (Object.hasOwn(keys, e.key)) {
                e.preventDefault()
                e.currentTarget.parentElement?.querySelectorAll<SVGGElement>('.heatCell')[keys[e.key]]?.focus()
              }
            }}>
            <title>{description}</title>
            <rect x="-4.84" y="-4.84" width="9.68" height="9.68" rx=".92"
              fillOpacity={.2 + .77 * Math.sqrt(magnitude(c) / (high || 1))} />
            {w <= 175 && <text textAnchor="middle" dy=".35em" fontSize={text.length > 4 ? 2.65 : 3.2}>{text}</text>}
          </g>
        )
      })}
    </g>
  )
}

function PeriodCasts({ period, count, total, review }: {
  period: string; count: number; total: number; review: () => void
}) {
  const share = count * 100 / total
  const percent = +share.toFixed(1) + '%'
  const sample = ratio(count, total) + (total === 1 ? ' cast' : ' casts')
  return (
    <button disabled={!count} onClick={review} aria-label={period + ', ' + percent + ', review ' + sample}>
      <span className="heatSample">
        <span>{period} <b>{percent}</b></span>
        <span>{sample}</span>
        <span className="heatBar" aria-hidden="true"><span style={{ width: share + '%' }} /></span>
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  )
}

export function HeatLegend({ heat, local, map }: { heat: Heat; local: boolean; map: string }) {
  usePlaces()
  const { active: cell, cells, show, inspect, compare, total, base, index } = heat
  const names = cell && new Set([...cell.earlier, ...cell.rows].map(e => placeName(map, e.cast!.point!, local)))
  const name = names?.size === 1 && [...names][0]
  return (
    <section className="heatLegend" aria-label="Cell evidence">
      {!cell ? (
        <p>{compare ? 'Both periods need located casts. Check the game period and evidence filters.' : 'No located casts in this selection.'}</p>
      ) : (
        <>
          <div className="heatHeader">
            <div className="heatSummary" aria-live="polite" aria-atomic="true">
              <strong>{name || '10 m cell'}</strong>
              {cell.delta === null ? (
                <span><b>{label(cell, total)}</b> of located casts</span>
              ) : (
                <span data-trend={cell.delta > 0 ? 'up' : cell.delta < 0 ? 'down' : 'flat'}>
                  {cell.delta > 0 ? 'More frequent' : cell.delta < 0 ? 'Less frequent' : 'No change'}{' '}
                  <b>{changeLabel(cell.delta)}</b>
                </span>
              )}
              <span className="heatCoords">{coords(cell)}</span>
            </div>
            <div className="heatPager">
              <button aria-label="Previous cell" disabled={cells.length < 2}
                onClick={() => show(cells[(index + cells.length - 1) % cells.length])}><ChevronLeft size={16} /></button>
              <b>Cell {ratio(index + 1, cells.length)}</b>
              <button aria-label="Next cell" disabled={cells.length < 2}
                onClick={() => show(cells[(index + 1) % cells.length])}><ChevronRight size={16} /></button>
            </div>
          </div>
          <div className="heatActions">
            {compare ? (
              <>
                <PeriodCasts period="Earlier" count={cell.earlier.length} total={base} review={() => inspect(cell, 'earlier')} />
                <PeriodCasts period="Latest" count={cell.rows.length} total={total} review={() => inspect(cell, 'latest')} />
              </>
            ) : (
              <button onClick={() => inspect(cell)}>
                Review <b>{ratio(cell.rows.length, total)}</b> {total === 1 ? 'cast' : 'casts'}
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <p>
            {compare && (total < 10 || base < 10) && <strong>Small sample. </strong>}
            {compare && 'Change in percentage points (pp) compares the latest share with the earlier share. '}
            Each 10 m cell shows the caster’s position at the first recorded cast per round. Device placement is unverified.
          </p>
        </>
      )}
    </section>
  )
}
