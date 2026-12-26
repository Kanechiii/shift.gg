import demo from './demo.json'
import duel from './duel.json'
import type { Review, Round } from './model'

export const teams = duel.teams
export const opposite = (side: Round['side']) => side === 'defender' ? 'attacker' : 'defender'

const fixture = demo as unknown as Review
const pairs = duel.rounds as unknown as Record<string, {
  home: Pick<Round, 'won' | 'planted' | 'loadout' | 'casts'>
  away: Pick<Round, 'won' | 'planted' | 'loadout' | 'casts' | 'inventory'>
}>

// Independent fictional buy-end observations. Missing keys have no agent attribution.
// The later shooter can differ from the agent carrying the weapon when buying ended.
const assignments = new Map<string, string[]>()
function assign(team: string, agent: string, games: Record<string, number[]>) {
  for (const [game, rounds] of Object.entries(games)) for (const number of rounds) {
    const key = team + 'demo:' + game + ':' + number
    assignments.set(key, [...(assignments.get(key) ?? []), agent])
  }
}
assign('', 'Vesper', {
  '0:0': [1, 4, 7], '1:0': [17, 20], '2:0': [5, 8], '3:0': [15],
  '0:1': [3, 6], '1:1': [4, 9], '3:1': [14, 17], '3:2': [13, 16],
})
assign('', 'Orbit', {
  '0:0': [12, 17, 22], '1:0': [5, 10, 14], '2:0': [2, 15, 20], '3:0': [3, 8, 12, 18, 21],
  '0:1': [9, 16], '1:1': [13, 16, 19, 22], '3:1': [2, 7, 20], '3:2': [1, 6, 11, 19, 22],
})
assign('', 'Wisp', { '0:2': [2, 5, 8, 11, 15, 20], '2:2': [3, 6, 9, 13, 18], '3:2': [13] })
assign('phoenix:', 'Cairn', { '0:0': [3, 6, 9, 12], '2:0': [3, 6, 9, 15, 18], '3:0': [12, 15] })
assign('phoenix:', 'Sable', { '0:0': [15, 18, 21], '1:0': [3, 6, 9, 15, 18, 21], '3:0': [3, 6, 9, 18, 21] })

// Join by stable round key, independently of sort order. Each perspective has its own
// observations. Never infer an opponent cast, position or loadout from the first team.
export const fictional: Review = {
  ...fixture,
  rounds: fixture.rounds.map((r) => {
    const { home } = pairs[r.key]
    return { ...r, ...home, operatorAgents: assignments.get(r.key), casts: [...r.casts, ...home.casts] }
  }),
}
const rival = teams[1]
const opponents: Round[] = fixture.rounds.map((r) => ({
  ...r,
  ...pairs[r.key].away,
  teamId: rival.id,
  team: rival.name,
  operatorAgents: assignments.get(rival.id + ':' + r.key),
  key: rival.id + ':' + r.key,
  agents: rival.players.map((p) => p.agent),
  side: opposite(r.side),
  issue: '',
}))
export const matchReview: Review = { ...fictional, rounds: [...fictional.rounds, ...opponents] }

// Fictional starting charges describe a kit, never a measurement of purchases or use.
export const kit: Record<string, { effect: string; charges: number }> = {
  Vesper: { effect: 'Detect crossings', charges: 2 },
  Orbit: { effect: 'Screen a lane', charges: 2 },
  Reef: { effect: 'Mark an approach', charges: 1 },
  Echo: { effect: 'Scan a corridor', charges: 1 },
  Wisp: { effect: 'Cut a sightline', charges: 1 },
  Ember: { effect: 'Blind an entry', charges: 2 },
  Sable: { effect: 'Conceal a crossing', charges: 2 },
  Cairn: { effect: 'Guard a flank', charges: 1 },
  Prism: { effect: 'Disrupt vision', charges: 2 },
  Rill: { effect: 'Slow a push', charges: 1 },
}

const byKey = new Map(matchReview.rounds.map(r => [r.key, r]))
export function skillCounts(rows: { round: Round }[], member: { agent: string; ability: string }) {
  const home = teams[0].players.some(p => p.agent === member.agent)
  let observed = 0, located = 0
  for (const { round } of rows) {
    const base = round.teamId === rival.id ? round.key.slice(rival.id.length + 1) : round.key
    const key = home ? base : rival.id + ':' + base
    const source = byKey.get(key)
    if (!source || source.issue) continue
    const cast = source.casts.find(c => c.agent === member.agent && c.ability === member.ability)
    if (cast) observed++
    if (cast?.point) located++
  }
  return { observed, located }
}
