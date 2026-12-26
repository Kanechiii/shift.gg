import { gameKey, uniq, compareGames, type Evidence, type Summary } from './analyze'
import type { Round } from './model'

export function median(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function count(rows: Round[], field: 'won' | 'planted' = 'won') {
  return {
    yes: rows.filter((r) => r[field] === true).length,
    known: rows.filter((r) => typeof r[field] === 'boolean').length,
    total: rows.length,
  }
}
export type Count = ReturnType<typeof count>

export function overview(rounds: Round[]) {
  const games = new Map<string, Round[]>()
  for (const r of [...rounds].sort(compareGames)) {
    const id = gameKey(r)
    if (!games.has(id)) games.set(id, [])
    games.get(id)!.push(r)
  }
  const history = [...games.values()]
  const values = rounds.flatMap((r) => (r.loadout == null ? [] : [r.loadout]))
  const maps = uniq(rounds.map((r) => r.map))
    .map((map) => {
      const rows = rounds.filter((r) => r.map === map)
      return {
        map,
        games: history.filter((g) => g[0].map === map).length,
        attacker: count(rows.filter((r) => r.side === 'attacker')),
        defender: count(rows.filter((r) => r.side === 'defender')),
      }
    })
    .sort((a, b) => b.games - a.games || a.map.localeCompare(b.map))
  return {
    games: games.size,
    history,
    maps,
    results: count(rounds),
    plants: count(
      rounds.filter((r) => r.side === 'attacker'),
      'planted',
    ),
    loadout: {
      mean: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null,
      known: values.length,
    },
  }
}
export type Overview = ReturnType<typeof overview>

export function timing(s: Summary) {
  const casts = s.rows.filter((e) => e.cast?.point)
  return ['Under 10 s', '10 to <20 s', '20 s or more'].map((label, i) => ({
    label,
    rows: casts.filter((e) => Math.min(Math.floor(e.cast!.second / 10), 2) === i),
  }))
}

function possession(rows: Round[]): Count {
  return {
    yes: rows.filter((r) => r.inventory === 'with').length,
    known: rows.filter((r) => r.inventory !== 'unknown').length,
    total: rows.length,
  }
}

function results(rounds: Round[]) {
  const outcome = (key: Round['inventory']) => count(rounds.filter((r) => r.inventory === key))
  return {
    possession: possession(rounds),
    outcomes: { with: outcome('with'), without: outcome('without'), unknown: outcome('unknown') },
  }
}

export type EvidenceGroup = { label: string; rows: Evidence[] }

export function loadoutGroups(s: Summary) {
  const values = s.rows.flatMap(({ round: r }) => (r.loadout == null ? [] : [r.loadout]))
  const cutoff = median(values)
  const groups: (EvidenceGroup & ReturnType<typeof results>)[] = []
  function add(label: string, rows: Evidence[]) {
    if (rows.length) groups.push({ label, rows, ...results(rows.map((e) => e.round)) })
  }
  if (cutoff != null) {
    add(
      'Below median',
      s.rows.filter(({ round: r }) => r.loadout != null && r.loadout < cutoff),
    )
    add(
      'At or above median',
      s.rows.filter(({ round: r }) => r.loadout != null && r.loadout >= cutoff),
    )
  }
  add(
    'Unknown loadout',
    s.rows.filter(({ round: r }) => r.loadout == null),
  )
  return { cutoff, known: values.length, groups }
}
export type Economy = ReturnType<typeof loadoutGroups>

// Keep the selection's cutoff fixed. Only compare matches with known
// inventory on both sides, even if the pooled groups are well populated.
export function pairedPossession(lower: EvidenceGroup, upper: EvidenceGroup) {
  function groupRates(group: EvidenceGroup) {
    const counts = new Map<string, { yes: number; known: number }>()
    for (const { round: r } of group.rows) {
      if (r.inventory === 'unknown') continue
      const c = counts.get(r.match) ?? { yes: 0, known: 0 }
      c.known++
      if (r.inventory === 'with') c.yes++
      counts.set(r.match, c)
    }
    return counts
  }
  const high = groupRates(upper)
  const result = { higher: 0, tied: 0, lower: 0, total: 0, small: false }
  for (const [match, a] of groupRates(lower)) {
    const b = high.get(match)
    if (!b) continue
    const difference = b.yes * a.known - a.yes * b.known
    result[difference > 0 ? 'higher' : difference < 0 ? 'lower' : 'tied']++
    if (Math.min(a.known, b.known) < 10) result.small = true
    result.total++
  }
  return result
}

function operatorHolders(s: Summary) {
  const positive = s.rows.filter(e => e.round.inventory === 'with')
  const known = positive.filter(e => e.round.operatorAgents?.length)
  const missing = { label: 'Agent unknown', rows: positive.filter(e => !e.round.operatorAgents?.length) }
  const last = s.ordered && s.matches.length > 1 ? gameKey(s.matches.at(-1)!) : null
  const inLatest = (e: Evidence) => gameKey(e.round) === last
  const latest = known.filter(inLatest).length
  const earlier = known.length - latest
  const byAgent = new Map<string, Evidence[]>()
  for (const e of known) for (const agent of e.round.operatorAgents!) {
    if (!byAgent.has(agent)) byAgent.set(agent, [])
    byAgent.get(agent)!.push(e)
  }
  const agents = [...byAgent].map(([agent, rows]) => {
    const n = rows.filter(inLatest).length
    return {
      agent, rows, label: 'Held by ' + agent,
      earlier: last && earlier ? (rows.length - n) + ' of ' + earlier : null,
      latest: latest ? n + ' of ' + latest : null,
    }
  }).sort((a, b) => b.rows.length - a.rows.length || a.agent.localeCompare(b.agent))
  return {
    agents, missing, covered: known.length, compare: !!last,
    small: last ? Math.min(earlier, latest) < 10 : known.length < 10,
    multiple: known.filter(e => e.round.operatorAgents!.length > 1).length,
  }
}

export function profile(s: Summary) {
  const rounds = s.rows.map((e) => e.round)
  return {
    ...results(rounds),
    holders: operatorHolders(s),
    economy: loadoutGroups(s),
    games: s.matches.map((game) => ({
      game,
      possession: possession(rounds.filter((r) => gameKey(r) === gameKey(game))),
    })),
  }
}

export function roundFacts(r: Round) {
  const result = r.won == null ? 'Result unknown' : r.won ? 'Won' : 'Lost'
  const plant =
    r.side === 'defender'
      ? ''
      : r.planted == null
        ? 'Plant unknown'
        : r.planted
          ? 'Plant'
          : 'No plant'
  const loadout = r.loadout == null ? 'Unknown loadout' : r.loadout.toLocaleString('en-US') + ' loadout'
  return { result, plant, loadout }
}

export function facts(r: Round) {
  return Object.values(roundFacts(r)).filter(Boolean).join(', ')
}
