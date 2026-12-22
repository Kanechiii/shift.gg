import { useLayoutEffect, useRef } from 'react'
import { ChevronDown, Shield, Swords } from 'lucide-react'
import { teams, opposite } from './fictional'
import type { Filters } from './analyze'

const wide = '(min-width: 1140px)'

function sprite(portrait: number) {
  return (portrait % 5) * 25 + '% ' + Math.floor(portrait / 5) * 100 + '%'
}

export function profileFor(filters: Filters) {
  const team = teams.find((entry) => entry.id === filters.team)
  const pair = team?.players.find((p) => p.agent === filters.agent && p.ability === filters.ability)
  return team && pair && { ...pair, team: team.name, backgroundPosition: sprite(pair.portrait) }
}

export function Lineups({ filters, change }: { filters: Filters; change: (patch: Partial<Filters>) => void }) {
  const panel = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const selected = profileFor(filters)
  useLayoutEffect(() => {
    const media = matchMedia(wide)
    const resize = () => {
      const block = panel.current
      if (!block) return
      if (!media.matches && block.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true })
      block.open = media.matches
    }
    resize()
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  return (
    <section className="lineups" aria-label="Lineups">
      <details ref={panel}>
        <summary ref={trigger}>
          <strong>Lineups</strong>
          <span>{selected?.player} as {selected?.agent}</span>
          <b>5v5</b>
          <ChevronDown size={15} />
        </summary>
        {teams.map((team) => {
          const side = team.id === filters.team ? filters.side : opposite(filters.side)
          return (
            <div className="squad" key={team.id}>
              <h3>
                {team.name}
                <span>
                  {side === 'defender' ? <Shield size={13} /> : <Swords size={13} />}
                  {side === 'defender' ? 'Defense' : 'Attack'}
                </span>
              </h3>
              {team.players.map(({ player, agent, portrait, ability }) => {
                const active = filters.team === team.id && filters.agent === agent
                const position = sprite(portrait)
                return (
                  <button
                    key={player}
                    aria-pressed={active}
                    data-player={player}
                    data-agent={agent}
                    title={player + ' as ' + agent + ' using ' + ability}
                    onClick={() => {
                      if (!active) change({ team: team.id, side, agent, ability })
                      if (!matchMedia(wide).matches && panel.current) {
                        panel.current.open = false
                        trigger.current?.focus()
                      }
                    }}
                  >
                    <i className="playerPhoto" style={{ backgroundPosition: position }} />
                    <strong>{player}</strong>
                    <span>{agent}</span>
                    <i className="agentPhoto" style={{ backgroundPosition: position }} />
                  </button>
                )
              })}
            </div>
          )
        })}
      </details>
    </section>
  )
}
