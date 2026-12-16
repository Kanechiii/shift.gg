import demo from './demo.json'
import type { Review } from './model'

// Illustrative results for the pinned 22-round games. Only the offline fixture uses this path.
const fixture = demo as unknown as Review
const games = [...new Set(fixture.rounds.map((r) => r.game))]
export const fictional: Review = {
  ...fixture,
  rounds: fixture.rounds.map((r) => {
    const game = games.indexOf(r.game)
    const seed = r.number * 5 + game * 3
    const victory = game % 3 !== 1
    // Split the first 21 rounds 12–9. The last round goes to the winning team.
    const won = (r.number === 22 || seed % 21 < 12) === victory
    return {
      ...r,
      won,
      planted: r.side === 'attacker' ? seed % 7 < (won ? 5 : 2) : null,
      loadout: 4800 + ((seed * 17) % 37) * 500,
    }
  }),
}
