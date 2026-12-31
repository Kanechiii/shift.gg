import { analyze, densest, near, uniq, type Evidence, type Filters, type Summary } from './analyze'
import { mainBand } from './patterns'
import type { Review, Shot, XY } from './model'
import { placeName } from './places'

export type OperatorShot = Shot & { row: Evidence; inside: boolean }
export type OperatorGroup = { label: string; rows: Evidence[]; count: number }
export type OperatorUse = {
  shots: OperatorShot[]
  located: OperatorShot[]
  center: XY | null
  place?: string
  small: boolean
  // At least half of the located eliminations share the circle. Anything less is spread out.
  repeats: boolean
  bands: OperatorGroup[]
  window: { label: string; casts: number } | null
  // Rounds where every holder is known, then the rounds each agent held it.
  held: number
  holders: OperatorGroup[]
  unread: number
}

export const bandLabels = ['Under 20 s', '20 to <40 s', '40 s or more']
const windows = ['in the first 20 s', 'from 20 to 40 s', 'after 40 s']
const band = (second: number) => Math.min(Math.floor(second / 20), 2)
const rowsOf = (shots: OperatorShot[]) => uniq(shots.map((s) => s.row))

// Uses every selected round on one map and side. The chosen ability never changes the answer.
export function operatorUse(s: Summary, map: string, local: boolean): OperatorUse {
  const rows = s.rows.filter((e) => !e.round.issue)
  const shots = rows.flatMap((row) => (row.round.shots ?? []).map((shot) => ({ ...shot, row, inside: false })))
  const located = shots.filter((shot) => shot.point)
  // Two eliminations have to share a circle before it counts as a spot.
  const best = densest(located.map((shot) => shot.point!))
  const center = best && located.filter((shot) => near(best, shot.point!)).length > 1 ? best : null
  for (const shot of located) shot.inside = !!center && near(center, shot.point!)
  const known = rows.filter((e) => e.round.holders?.length)
  const agents = uniq(known.flatMap((e) => e.round.holders!))
  return {
    shots,
    located,
    center,
    place: center ? placeName(map, center, local) : undefined,
    small: located.length < 10,
    repeats: !!center && located.filter((shot) => shot.inside).length * 2 >= located.length,
    bands: bandLabels.map((label, i) => {
      const some = shots.filter((shot) => band(shot.second) === i)
      return { label, rows: rowsOf(some), count: some.length }
    }),
    window: mainBand(located.filter((shot) => shot.inside).map((shot) => band(shot.second)), windows),
    held: known.length,
    holders: agents
      .map((label) => {
        const list = known.filter((e) => e.round.holders!.includes(label))
        return { label, rows: list, count: list.length }
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    unread: rows.filter((e) => e.round.shots == null).length,
  }
}

export function insideRows(use: OperatorUse) {
  return rowsOf(use.located.filter((shot) => shot.inside))
}

// Both lines restate the counts. Neither says why the team plays this way.
export function operatorAdvice(use: OperatorUse) {
  const hits = use.located.filter((shot) => shot.inside).length
  const n = use.located.length
  const spot = use.place ?? 'the marked spot'
  if (!use.center || use.small) return {
    facing: 'Too few eliminations to plan around. Load more games first.',
    running: `Only ${n} located ${n === 1 ? 'elimination' : 'eliminations'}. Treat this as a question for the next review.`,
  }
  if (!use.repeats) return {
    facing: `Do not plan around one angle. The most used spot held only ${hits} of ${n} eliminations.`,
    running: 'No single angle gives you away. Check whether the rounds you lost came from one of them.',
  }
  const lead = use.holders[0]
  return {
    facing: `Expect the Operator near ${spot}${use.window ? ' ' + use.window.label : ''}. ` +
      (hits === n ? 'Every located elimination came from there.'
        : `${n - hits} of ${n} came from elsewhere, so clear it before you commit.`),
    running: lead && lead.count * 2 > use.held
      ? `Rehearse a second angle and a second carrier. ${lead.label} had it in ${lead.count} of ${use.held} rounds.`
      : 'Rehearse a second angle so this one is harder to read.',
  }
}

export function readOperator(review: Review, f: Filters) {
  return operatorUse(analyze(review, f), f.map, review.source === 'local')
}
