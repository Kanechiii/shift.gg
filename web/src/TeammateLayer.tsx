import { useMemo, useState } from 'react'
import { placeName } from './places'
import type { EvidenceGroup } from './scouting'
import { teammatePins, type TeammateView } from './teammates'
import './teammates.css'

export function Teammates({ rows, agent, local, map, scale, bounds, primary, open }: TeammateView & {
  open: (group: EvidenceGroup) => void
}) {
  const [left, top, width, height] = bounds
  const pins = useMemo(() => teammatePins({ rows, agent, local, map, scale, primary, bounds: [left, top, width, height] }),
    [rows, agent, local, map, scale, primary, left, top, width, height])
  const [focused, setFocused] = useState('')
  const lineup = useMemo(() => [...new Set(rows.flatMap(e => e.round.agents))].sort(), [rows])
  const key = (p: typeof pins[number]) => JSON.stringify([p.rows[0].round.key, p.agent])
  const entry = pins.find(p => key(p) === focused) ?? pins[0]
  if (!pins.length) return (
    <text className="teammateEmpty" x={left + width / 2} y={top + 5 * scale} fontSize={2.85 * scale}
      textAnchor="middle" pointerEvents="none">No located teammate casts in view</text>
  )
  return (
    <g className="teammateLayer" role="group" aria-label="First located teammate casts">
      {/* A fixed leader connects displaced labels to the recorded origin. Only labels handle input. */}
      <g pointerEvents="none" aria-hidden="true" className="teammateOrigins">
        {pins.map(p => p.screen !== p.badge && (
          <g key={key(p)}>
            <line x1={p.screen[0]} y1={p.screen[1]} x2={p.badge[0]} y2={p.badge[1]} strokeWidth={.19 * scale} />
            <circle cx={p.screen[0]} cy={p.screen[1]} r={.43 * scale} strokeWidth={.16 * scale} />
          </g>
        ))}
      </g>
      {pins.map((p, i) => {
        const n = p.rows.length
        const place = placeName(map, p.xy, local)
        const label = p.agent + ' ' + p.ability + (n === 1 ? ' cast' : ' casts') + (place ? ' near ' + place : '')
        const time = p.start.toFixed(1) + (p.start === p.end ? '' : '–' + p.end.toFixed(1))
        const detail = label + ', ' + n + (n === 1 ? ' round' : ' rounds') + ', ' + time + ' s from round start'
        const inspect = () => open({ label, rows: p.rows })
        return (
          <g key={key(p)} className="teammatePin" transform={'translate(' + p.badge.join(' ') + ') scale(' + scale + ')'}
            role="button" tabIndex={entry === p ? 0 : -1} aria-label={'Review ' + detail}
            data-agent={p.agent} data-count={n} data-tint={lineup.indexOf(p.agent) % 5} onFocus={() => setFocused(key(p))}
            onPointerDown={event => event.stopPropagation()} onClick={inspect}
            onKeyDown={event => {
              if (event.altKey || event.ctrlKey || event.metaKey) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                inspect()
                return
              }
              let next: number
              if (event.key === 'Home') next = 0
              else if (event.key === 'End') next = pins.length - 1
              else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (i + 1) % pins.length
              else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (i + pins.length - 1) % pins.length
              else return
              event.preventDefault()
              event.currentTarget.parentElement?.querySelectorAll<SVGGElement>('.teammatePin')[next]?.focus()
            }}>
            <title>{detail}</title>
            <rect x="-3.2" y="-3.2" width="6.4" height="6.4" rx="1.3" fill="transparent" />
            <g className="teammateBadge" aria-hidden="true">
              <rect x="-2.55" y="-1.6" width="5.1" height="3.2" rx="1" />
              <text textAnchor="middle" dy=".35em" fontWeight="750" fontSize={n < 100 ? 1.88 : 1.5}>
                {p.agent.slice(0, 1).toUpperCase()}{n}
              </text>
            </g>
          </g>
        )
      })}
    </g>
  )
}
