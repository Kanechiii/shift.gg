import { densest, gameKey, near, type Evidence, type Summary } from './analyze'

export function replayGame(s: Summary, index: number) {
  // analyze withholds the automatic centre for tied starts, ambiguous dates or
  // unordered games. Use that guard, never the centre's coordinates or hit flags.
  if (s.manual || !s.center || !Number.isInteger(index) || index < 1 || index >= s.matches.length) return null
  const match = s.matches[index]
  const earlier = new Set(s.matches.slice(0, index).map(gameKey))
  const prior = s.rows.filter(e => e.cast?.point && earlier.has(gameKey(e.round)))
  const center = densest(prior.map(e => e.cast!.point!))
  if (!center) return null
  const training = new Set(prior.map(e => gameKey(e.round))).size
  const target = gameKey(match)
  const repeats: Evidence[] = []
  const exceptions: Evidence[] = []
  const unavailable: Evidence[] = []
  for (const e of s.rows) {
    if (gameKey(e.round) !== target) continue
    if (!e.cast?.point) unavailable.push(e)
    else if (near(center, e.cast.point)) repeats.push(e)
    else exceptions.push(e)
  }
  return { match: { ...match, hits: repeats.length }, center, training, prior, repeats, exceptions, unavailable }
}

export type Replay = NonNullable<ReturnType<typeof replayGame>>
