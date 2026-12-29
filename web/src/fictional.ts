import demo from './demo.json'
import duel from './duel.json'
import { operatorUse } from './encounters'
import type { Review, Round } from './model'

export const teams = duel.teams
export const opposite = (side: Round['side']) => side === 'defender' ? 'attacker' : 'defender'

const fixture = demo as unknown as Review
const pairs = duel.rounds as unknown as Record<string, {
  home: Pick<Round, 'won' | 'planted' | 'loadout' | 'casts'>
  away: Pick<Round, 'won' | 'planted' | 'loadout' | 'casts' | 'inventory'>
}>

// Join by stable round key, independently of sort order. Each perspective has its own
// observations. Never infer an opponent cast, position or loadout from the first team.
export const fictional: Review = {
  ...fixture,
  rounds: fixture.rounds.map((r) => {
    const { home } = pairs[r.key]
    const round = { ...r, ...home, casts: [...r.casts, ...home.casts] }
    return { ...round, ...operatorUse(round) }
  }),
}
const rival = teams[1]
const opponents: Round[] = fixture.rounds.map((r) => {
  const round: Round = {
    ...r,
    ...pairs[r.key].away,
    teamId: rival.id,
    team: rival.name,
    key: rival.id + ':' + r.key,
    agents: rival.players.map((p) => p.agent),
    side: opposite(r.side),
    issue: '',
  }
  return { ...round, ...operatorUse(round) }
})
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
