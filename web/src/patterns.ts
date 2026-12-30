import { abilities, analyze, pool, selected, uniq, type Filters, type Point, type Summary } from './analyze'
import type { Review, Side } from './model'
import { assess, splitGames, type Periods } from './periods'
import { count } from './scouting'
import { callout, zoneCounts } from './zones'

export type Habit = {
  key: string
  f: Filters
  s: Summary
  small: boolean
  // Set only when the latest game sits outside the earlier range and one cast could not change that.
  change: 'below' | 'above' | null
  periods: Periods | null
  place?: string
  other?: { place: string; casts: number }
  window: { label: string; casts: number } | null
  won: Record<'inside' | 'elsewhere', ReturnType<typeof count>>
  floor: number
}

// Lower end of the 95% Wilson interval. A steady 26 of 36 ranks above a lucky 4 of 5.
export function wilson(hits: number, n: number) {
  if (!n) return 0
  const z = 1.96
  const p = hits / n
  const spread = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))
  return (p + (z * z) / (2 * n) - spread) / (1 + (z * z) / n)
}

const windows = ['before 10 s', 'from 10 to 20 s', 'after 20 s']
// A window needs more than half of the casts. Otherwise the timing is mixed.
export function mainBand(bands: number[], labels: string[]) {
  const counts = labels.map((_, i) => bands.filter((b) => b === i).length)
  const top = Math.max(...counts)
  return top * 2 > bands.length ? { label: labels[counts.indexOf(top)], casts: top } : null
}
export const mainWindow = (points: Pick<Point, 'second'>[]) =>
  mainBand(points.map(({ second }) => Math.min(Math.floor(second / 10), 2)), windows)

function read(review: Review, f: Filters): Habit | null {
  const s = analyze(review, f)
  if (!s.center || !s.hits) return null
  const inside = s.points.filter((p) => p.inside)
  const elsewhere = s.points.filter((p) => !p.inside)
  const local = review.source === 'local'
  const place = local ? undefined : callout(f.map, s.center)
  const next = local ? undefined : zoneCounts(f.map, elsewhere).find(([name]) => name !== place)
  const periods = splitGames(s)
  const position = assess(s, periods).level === 'review' ? periods?.range?.position : undefined
  return {
    key: JSON.stringify([f.team, f.map, f.side, f.agent, f.ability]),
    f,
    s,
    small: s.points.length < 10,
    change: position === 'below' || position === 'above' ? position : null,
    periods,
    place,
    other: next && { place: next[0], casts: next[1] },
    window: mainWindow(inside),
    won: { inside: count(inside.map((p) => p.round)), elsewhere: count(elsewhere.map((p) => p.round)) },
    floor: wilson(s.hits, s.points.length),
  }
}

// Every ability on every map for one side. Each row reuses the Utility analysis, so both views always agree.
export function findHabits(review: Review, base: Filters, side: Side): Habit[] {
  const habits: Habit[] = []
  for (const map of uniq(pool(review, base).map((r) => r.map))) {
    const scope = { ...base, map, side, manual: null, focused: undefined }
    for (const { agent, ability } of abilities(selected(review, scope))) {
      const habit = read(review, { ...scope, agent, ability })
      if (habit) habits.push(habit)
    }
  }
  return habits.sort((a, b) =>
    Number(!!b.change) - Number(!!a.change) || b.floor - a.floor || a.key.localeCompare(b.key))
}

// One line for a team facing this setup, one for the team running it. Both only restate the counts.
export function advice({ s, small, change, periods, place, other, window }: Habit) {
  const n = s.points.length
  const latest = periods?.latest
  const spot = place ?? 'the usual spot'
  if (small) return {
    facing: `Too few casts to plan around. Load more games first.`,
    running: `Only ${n} located ${n === 1 ? 'cast' : 'casts'}. Treat this as a question for the next review.`,
  }
  if (change === 'below' && latest) return {
    facing: `Do not count on ${spot}. It held only ${latest.hits} of the ${latest.points.length} latest casts, so scout before you commit.`,
    running: 'Ask whether the move was planned. If it worked, agree on when to use each spot.',
  }
  if (change === 'above' && latest) return {
    facing: `Check ${spot} first. It held ${latest.hits} of the ${latest.points.length} latest casts, more than in any earlier game.`,
    running: 'This spot is getting easier to read. Prepare a second one before the next match.',
  }
  return {
    facing: `Check ${spot} first${window ? ', most often ' + window.label : ''}. ` +
      (n === s.hits
        ? 'Every located cast came from there.'
        : `${n - s.hits} of ${n} casts came from elsewhere, so confirm before you commit.`),
    running: other
      ? `Rehearse a second spot. ${other.place} is the next most used, with ${other.casts} of ${n} casts.`
      : 'Rehearse a second spot so this one is harder to read.',
  }
}
