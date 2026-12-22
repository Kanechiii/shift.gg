import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Shield, Swords } from 'lucide-react'
import { teams, opposite } from './fictional'
import { abilities, gameKey, type Evidence, type Filters } from './analyze'
import type { Review, Round } from './model'

const wide = '(min-width: 1140px)'

export function sprite(portrait: number) {
  return (portrait % 5) * 25 + '% ' + Math.floor((portrait % 10) / 5) * 100 + '%'
}

// Use a distinct palette for additional agents beyond the ten original illustrations.
export function tint(index?: number) {
  return index != null && index >= 10 ? 'hue-rotate(' + Math.floor(index / 10) * 137 + 'deg)' : undefined
}

export function profileFor(filters: Filters) {
  const team = teams.find((entry) => entry.id === filters.team)
  const pair = team?.players.find((p) => p.agent === filters.agent && p.ability === filters.ability)
  return team && pair && { ...pair, team: team.name, backgroundPosition: sprite(pair.portrait) }
}

// An illustration is a visual key within this sample. Never associate artwork with a person.
export function illustrations(input: Review) {
  if (input.source !== 'local' || !input.opponents?.length) return undefined
  const looks = new Map<string, number>()
  for (const rows of [input.rounds, input.opponents]) {
    for (const round of rows) for (const agent of round.agents) {
      if (!looks.has(agent)) looks.set(agent, looks.size)
    }
  }
  return looks
}

type Props = {
  filters: Filters
  change: (patch: Partial<Filters>) => void
  input: Review
  rows: Evidence[]
  looks?: Map<string, number>
}

function Squad({ rounds, looks, filters, choose, suffix }: {
  suffix: string
  rounds: Round[]
  looks: Map<string, number>
  filters: Filters
  choose: (patch: Partial<Filters>) => void
}) {
  const first = rounds[0]
  const reliable = rounds.filter(r => !r.issue)
  const options = abilities(reliable)
  return (
    <div className="squad localSquad">
      <h3>
        {first.team}
        <span>
          {first.side === 'defender' ? <Shield size={13} /> : <Swords size={13} />}
          {first.side === 'defender' ? 'Defense' : 'Attack'}
        </span>
      </h3>
      {!first.agents.length && <p>Lineup unavailable</p>}
      {first.agents.map(agent => {
        const portrait = looks.get(agent)!
        const casts = options.filter(c => c.agent === agent)
        const ability = (casts.find(c => c.ability === filters.ability) ?? casts[0])?.ability ?? ''
        const n = reliable.filter(r => r.casts.some(c => c.agent === agent)).length
        const summary = n ? n + (n === 1 ? ' round' : ' rounds') : reliable.length ? 'No casts' : 'Unknown'
        return (
          <button
            key={agent}
            data-agent={agent}
            aria-pressed={filters.team === first.teamId && filters.agent === agent}
            title={n ? summary + ' with observed utility' : 'No reliable utility recorded'}
            onClick={() => choose({
              team: first.teamId, matches: [first.match], side: first.side, map: first.map, agent, ability,
              focused: { game: gameKey(first), back: filters.focused?.back ?? filters,
                label: filters.focused?.label ?? first.date + suffix },
            })}
          >
            <i className="agentPhoto" style={{ backgroundPosition: sprite(portrait), filter: tint(portrait) }} />
            <strong>{agent}</strong>
            <span>{summary}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Lineups({ filters, change, input, rows, looks }: Props) {
  const panel = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const [choice, setChoice] = useState('')
  const games = looks ? [...new Map(rows.map(e => [gameKey(e.round), e])).entries()] : []
  const current = games.find(([key]) => key === choice) ?? games.at(-1)
  const sides: Round[][] = []
  if (current && input.opponents) {
    // Use the same round numbers on both sides, including overtime and side switches.
    const [game, { round }] = current
    const home: Round[] = [], away: Round[] = []
    for (const [i, a] of input.rounds.entries()) {
      if (gameKey(a) !== game) continue
      const b = input.opponents[i]
      if ((a.teamId === round.teamId ? a : b).side !== round.side) continue
      home.push(a)
      away.push(b)
    }
    if (home.length) sides.push(home, away)
  }
  const complete = !looks || (sides.length === 2 && sides.every(group => group[0].agents.length === 5))
  function choose(patch?: Partial<Filters>) {
    if (patch) change(patch)
    if (!matchMedia(wide).matches && panel.current) {
      panel.current.open = false
      trigger.current?.focus()
    }
  }
  const selected = looks ? undefined : profileFor(filters)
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
          <span>{selected ? selected.player + ' as ' + selected.agent : filters.agent}</span>
          <b>{complete ? '5v5' : 'Incomplete'}</b>
          <ChevronDown size={15} />
        </summary>
        {looks ? (
          <>
            {current && (
              <label className="lineupGame">
                Game
                <select aria-label="Lineup game" value={games.indexOf(current)} disabled={games.length === 1}
                  onChange={e => setChoice(games[e.currentTarget.selectedIndex][0])}>
                  {games.map(([key, e], i) => (
                    <option key={key} value={i}>{e.round.date}{e.suffix}</option>
                  ))}
                </select>
              </label>
            )}
            {!sides.length && <p>No rounds on this side.</p>}
            {sides.map(group => (
              <Squad key={group[0].teamId} rounds={group} looks={looks} filters={filters}
                choose={choose} suffix={current?.[1].suffix ?? ''} />
            ))}
          </>
        ) : teams.map((team) => {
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
                    onClick={() => choose(active ? undefined : { team: team.id, side, agent, ability })}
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
