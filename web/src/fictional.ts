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

// Join by stable round key, independently of sort order. Each perspective has its own
// observations. Never infer an opponent cast, position or loadout from the first team.
export const fictional: Review = {
  ...fixture,
  rounds: fixture.rounds.map((r) => {
    const { home } = pairs[r.key]
    return { ...r, ...home, casts: [...r.casts, ...home.casts] }
  }),
}
const rival = teams[1]
const opponents: Round[] = fixture.rounds.map((r) => ({
  ...r,
  ...pairs[r.key].away,
  teamId: rival.id,
  team: rival.name,
  key: rival.id + ':' + r.key,
  agents: rival.players.map((p) => p.agent),
  side: opposite(r.side),
  issue: '',
}))
export const matchReview: Review = { ...fictional, rounds: [...fictional.rounds, ...opponents] }
