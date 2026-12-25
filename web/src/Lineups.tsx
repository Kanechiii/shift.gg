import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Maximize2, Minimize2, Shield, Swords } from 'lucide-react'
import { teams, opposite, kit, skillCounts } from './fictional'
import { abilities, gameKey, type Evidence, type Filters } from './analyze'
import type { Review, Round } from './model'
import { glide } from './reflow'

const wide = '(min-width: 1140px)'

// Vector versions of the original aster and phoenix marks, shared by the lineup and cover.
export function Crest({ team }: { team: string }) {
  return (
    <svg className="crest" data-team={team} viewBox="0 0 40 40" aria-hidden="true" width="24" height="24">
      {team === teams[0].id ? [0, 90, 180, 270].map(angle => (
        <g key={angle} transform={'rotate(' + angle + ' 20 20)'}>
          <path d="M20 0 26 10 23 17Q20 19 17 17L14 10Z" fill="#302199" />
          <path d="M20 0 26 10 20 15Z" fill="#0786fc" />
          <path d="M20 15 26 10 23 17 20 18Z" fill="#164bc4" />
        </g>
      )) : (
        <>
          {[1, -1].map(dir => (
            <g key={dir} transform={'translate(20 0) scale(' + dir + ' 1)'}>
              <path fill="#ed3514" d="M0 29 7 12 20 2 17 14 11 17 16 16 12 22 5 25 10 25 4 31Z" />
              <path fill="#ff9005" d="M20 2 13 13 3 21 7 12Z M16 16 12 22 5 25Z" />
              <path fill="#bc2130" d="M20 2 17 14 9 18 13 13Z M10 25 4 31 0 29Z" />
            </g>
          ))}
          <path fill="#ff6212" d="M15 7 23 9 26 13 21 12 24 20 20 39 15 21 19 12Z" />
          <path fill="#de2521" d="M15 7 22 10 19 12 21 20 20 39 15 21 18 13Z" />
          <path fill="#ffe493" d="M19 10 23 10 21 11Z M20 16 22 21 20 28 18 21Z" />
        </>
      )}
    </svg>
  )
}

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
  const [expanded, setExpanded] = useState(false)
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
    if (expanded) {
      setExpanded(false)
      requestAnimationFrame(() => {
        panel.current?.closest('.tacticalStage')?.querySelector('.mapCard')
          ?.scrollIntoView({ block: 'nearest', behavior: glide() })
      })
    }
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
      setExpanded(false)
      block.open = media.matches
    }
    resize()
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  return (
    <section className="lineups" aria-label="Lineups" data-expanded={expanded || undefined}
      onKeyDown={event => {
        if (expanded && event.key === 'Escape') {
          setExpanded(false)
          trigger.current?.focus({ preventScroll: true })
        }
      }}>
      <button className="widenLineups" type="button"
        aria-label={expanded ? 'Shrink lineups' : 'Expand lineups'} aria-expanded={expanded}
        title={expanded ? 'Shrink lineups' : 'Expand lineups'}
        onClick={() => {
          if (panel.current) panel.current.open = true
          setExpanded(!expanded)
        }}>
        {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
      <details ref={panel} onToggle={event => { if (!event.currentTarget.open) setExpanded(false) }}>
        <summary ref={trigger}>
          <h2>Lineups</h2>
          <span>{selected ? selected.player + ' as ' + selected.agent : filters.agent}</span>
          <b>{complete ? '5v5' : 'Incomplete'}</b>
          <ChevronDown size={15} />
        </summary>
        <div className="rosters">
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
                  <Crest team={team.id} />{team.name}
                  <span>
                    {side === 'defender' ? <Shield size={13} /> : <Swords size={13} />}
                    {side === 'defender' ? 'Defense' : 'Attack'}
                  </span>
                </h3>
                {team.players.map(({ player, agent, portrait, ability }) => {
                  const active = filters.team === team.id && filters.agent === agent
                  const position = sprite(portrait)
                  const { observed, located } = skillCounts(rows, { agent, ability })
                  const { charges, effect } = kit[agent]
                  const kitNote = effect + ', ' + charges + (charges === 1 ? ' charge' : ' charges') + '.'
                  const counts = observed + ' first casts in ' + rows.length + ' rounds, ' + located + ' located.'
                  return (
                    <button
                      key={player}
                      aria-pressed={active}
                      data-player={player}
                      data-agent={agent}
                      title={ability + ' — ' + kitNote + ' ' + counts}
                      aria-label={[player, agent, ability, counts, kitNote].join(' ')}
                      onClick={() => choose(active ? undefined : { team: team.id, side, agent, ability })}
                    >
                      <i className="playerPhoto" style={{ backgroundPosition: position }} />
                      <strong>{player}</strong>{' '}
                      <span>{agent}</span>{' '}
                      <small className="skillCount">{ability} <b>{observed}</b></small>
                      <i className="agentPhoto" style={{ backgroundPosition: position }} />
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </details>
    </section>
  )
}
