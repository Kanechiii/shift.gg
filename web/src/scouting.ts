import { gameKey, uniq, compareGames, type Summary } from './analyze'
import type { Round } from './model'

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

export function profile(s: Summary) {
  const rounds = s.rows.map((e) => e.round)
  const outcome = (key: Round['inventory']) => count(rounds.filter((r) => r.inventory === key))
  return {
    possession: possession(rounds),
    outcomes: { with: outcome('with'), without: outcome('without'), unknown: outcome('unknown') },
    games: s.matches.map((game) => ({
      game,
      possession: possession(rounds.filter((r) => gameKey(r) === gameKey(game))),
    })),
  }
}

export function facts(r: Round) {
  const result = r.won == null ? 'Result unknown' : r.won ? 'Won' : 'Lost'
  const plant =
    r.side === 'defender'
      ? ''
      : r.planted == null
        ? ' · Plant unknown'
        : r.planted
          ? ' · Plant'
          : ' · No plant'
  const loadout = r.loadout == null ? 'Unknown loadout' : r.loadout.toLocaleString('en-US') + ' loadout'
  return result + plant + ' · ' + loadout
}
