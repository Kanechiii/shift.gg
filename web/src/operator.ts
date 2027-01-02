import { analyze, compareGames, densest, gameKey, near, uniq, type Evidence, type Filters, type Summary } from './analyze'
import { mainBand } from './patterns'
import type { Review, Round, Shot, XY } from './model'
import { placeName } from './places'
import { median } from './scouting'

// The ability supplement affects cast origins only. Weapon events have their own evidence.
export const operatorIssue = (r: Round) => r.issue === 'Missing ability supplement' ? '' : r.issue

export type OperatorShot = Shot & { row: Evidence; inside: boolean }
export type OperatorGroup = { label: string; rows: Evidence[]; count: number }
export type OperatorUse = {
  shots: OperatorShot[]
  located: OperatorShot[]
  center: XY | null
  place?: string
  small: boolean
  // At least half of the located eliminations share the circle across two or more rounds.
  repeats: boolean
  bands: OperatorGroup[]
  window: { label: string; casts: number } | null
  // Only positive inventory rounds can be in a carrier share.
  present: number
  // Rounds where every holder is known, then the rounds each agent held it.
  held: number
  holders: OperatorGroup[]
  unread: number
  readable: number
}

export const bandLabels = ['Under 20 s', '20 to <40 s', '40 s or more']
const windows = ['in the first 20 s', 'from 20 s to under 40 s', 'at 40 s or later']
export const operatorBand = (second: number) => Math.min(Math.floor(second / 20), 2)
const rowsOf = (shots: OperatorShot[]) => uniq(shots.map((s) => s.row))
const roundCount = (n: number) => n + (n === 1 ? ' round' : ' rounds')
const minimumRounds = 10
const majority = (shots: OperatorShot[]) => mainBand(shots.map((shot) => operatorBand(shot.second)), windows)

export function timeGroups(shots: OperatorShot[]) {
  return bandLabels.map((label, i) => {
    const some = shots.filter((shot) => operatorBand(shot.second) === i)
    return { label, rows: rowsOf(some), count: some.length, shots: some }
  })
}

// Each elimination has one location and time. A round can support several cells.
export function operatorMatrix(use: OperatorUse, local: boolean, agent = '', inventory: Round['inventory'] | '' = '') {
  const shots = use.shots.filter((s) => (!agent || s.agent === agent) && (!inventory || s.row.round.inventory === inventory))
  const groups = new Map<string, OperatorShot[]>()
  const missing = 'Position missing'
  for (const shot of shots) {
    const name = shot.point && placeName(shot.row.round.map, shot.point, local)
    const label = !shot.point ? missing : name ? (local ? 'Near ' + name : name)
      : shot.inside ? 'Marked circle' : 'Other positions'
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label)!.push(shot)
  }
  const areas = [...groups].map(([label, events]) => {
    const rounds = rowsOf(events).length
    return { label, count: events.length, rounds, small: rounds < minimumRounds, cells: timeGroups(events) }
  }).sort((a, b) => Number(a.label === missing) - Number(b.label === missing) ||
    b.count - a.count || a.label.localeCompare(b.label))
  const rows = rowsOf(shots)
  const loadouts = rows.flatMap(({ round }) => round.loadout == null ? [] : [round.loadout])
  return {
    agents: uniq(use.shots.map((s) => s.agent)).sort(),
    areas, count: shots.length, rounds: rows.length,
    missingInventory: rows.filter(({ round }) => round.inventory === 'unknown').length,
    knownLoadout: loadouts.length, loadout: median(loadouts),
  }
}

function carrierCounts(rows: Evidence[]) {
  const present = rows.filter((e) => e.round.inventory === 'with')
  const known = present.filter((e) => e.round.holders?.length)
  const agents = uniq(known.flatMap((e) => e.round.holders!))
  return {
    present: present.length,
    held: known.length,
    holders: agents
      .map((label) => {
        const list = known.filter((e) => e.round.holders!.includes(label))
        return { label, rows: list, count: list.length }
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  }
}

// Inventory at buy end stands on its own, even in rounds without an elimination.
export function carrierHistory(rows: Evidence[]) {
  const games = new Map<string, Evidence[]>()
  const seen = new Set<string>()
  for (const e of rows) {
    if (operatorIssue(e.round) || seen.has(e.round.key)) continue
    seen.add(e.round.key)
    const key = gameKey(e.round)
    if (!games.has(key)) games.set(key, [])
    games.get(key)!.push(e)
  }
  return [...games].sort(([, a], [, b]) => compareGames(a[0].round, b[0].round)).map(([key, game]) => {
    const { round, suffix } = game[0]
    const counts = carrierCounts(game)
    const [first, second] = counts.holders
    return {
      key, date: round.date, suffix, ...counts,
      leader: first && first.count !== second?.count ? first.label : null,
      unknownCarrier: game.filter(e => e.round.inventory === 'with' && !e.round.holders?.length),
      unknownInventory: game.filter(e => e.round.inventory === 'unknown'),
    }
  })
}

// Uses every selected round on one map and side. The chosen ability never changes the answer.
export function operatorUse(s: Summary, map: string, local: boolean): OperatorUse {
  const rows = s.rows.filter((e) => !operatorIssue(e.round))
  const shots = rows.flatMap((row) => (row.round.shots ?? []).map((shot) => ({ ...shot, row, inside: false })))
  const located = shots.filter((shot) => shot.point)
  // Two eliminations have to share a circle before it counts as a spot.
  const best = densest(located.map((shot) => shot.point!))
  const center = best && located.filter((shot) => near(best, shot.point!)).length > 1 ? best : null
  for (const shot of located) shot.inside = !!center && near(center, shot.point!)
  const inside = located.filter((shot) => shot.inside)
  const repeats = rowsOf(inside).length >= 2 && inside.length * 2 >= located.length
  const labelPoint = center ?? (located.length === 1 ? best : null)
  const timed = repeats ? inside : shots
  return {
    shots,
    located,
    center,
    place: labelPoint ? placeName(map, labelPoint, local) : undefined,
    small: rowsOf(located).length < minimumRounds,
    repeats,
    bands: timeGroups(shots),
    window: rowsOf(timed).length > 1 ? majority(timed) : null,
    ...carrierCounts(rows),
    unread: rows.filter((e) => e.round.shots == null).length,
    readable: rows.filter((e) => e.round.shots != null).length,
  }
}

export function carrierCoverage({ held, present, holders }: OperatorUse) {
  if (!present) return 'No rounds with confirmed possession.'
  const overlap = holders.reduce((n, h) => n + h.count, 0) > held
  return `Carriers known in ${held} of ${roundCount(present)} with an Operator.` +
    (overlap ? ' A round can include several carriers.' : '')
}

export function insideRows(use: OperatorUse) {
  return rowsOf(use.located.filter((shot) => shot.inside))
}

// A repeated spot has its own clock. Otherwise include every timed elimination, even unlocated ones.
function timing(use: OperatorUse) {
  const shots = use.repeats ? use.located.filter((shot) => shot.inside) : use.shots
  const counts = bandLabels.map((_, i) => shots.filter((shot) => operatorBand(shot.second) === i).length)
  const top = Math.max(...counts)
  const leaders = counts.flatMap((count, i) => count && count === top ? [i] : [])
  return { shots, top, leaders }
}

export function tiedRows(use: OperatorUse) {
  const { shots, leaders } = timing(use)
  return leaders.length > 1 ? rowsOf(shots.filter((shot) => leaders.includes(operatorBand(shot.second)))) : []
}

// A callout labels the centre. Its boundary can cross the circle in either direction.
export const operatorCircle = (place?: string) => place ? 'a 5 m circle near ' + place : 'one 5 m circle'

function headline(use: OperatorUse, local: boolean) {
  const total = use.shots.length
  const n = use.located.length
  if (!total) return use.readable ? 'No Operator eliminations recorded'
    : use.unread ? 'No readable Operator records' : 'No eligible Operator rounds'
  if (total === 1) {
    const place = use.place ? (local ? 'near ' : 'at ') + use.place : 'with a recorded position'
    return '1 Operator elimination ' + (n ? place : 'without a position')
  }
  if (!n) return `No positions for ${total} Operator eliminations`
  if (n === 1) return `1 of ${total} Operator eliminations has a known position`
  if (rowsOf(use.shots).length === 1) return `${total} Operator eliminations in 1 round`
  const label = n === total ? 'Operator eliminations' : 'located Operator eliminations'
  if (!use.center) return `${n} ${label}, all over 5 m apart`
  const hits = use.located.filter((shot) => shot.inside).length
  return `${hits} of ${n} ${label} came from ${operatorCircle(use.place)}`
}

function timeLine(use: OperatorUse) {
  if (!use.shots.length) return use.readable
    ? `${use.readable} readable ${use.readable === 1 ? 'round' : 'rounds'}.` : ''
  if (use.shots.length === 1) {
    const time = use.shots[0].second
    const shown = Number(time.toFixed(3))
    return `${operatorBand(time) === operatorBand(shown) ? '' : '<'}${shown} s after buying ended.`
  }
  const { shots, top, leaders } = timing(use)
  if (leaders.length > 1) {
    const names = leaders.map((i) => bandLabels[i])
    const last = names.pop()
    return `${names.join(', ')} and ${last} tied at ${top} of ${shots.length} each after buying ended${use.repeats ? ' at this spot' : ''}.`
  }
  const scope = use.repeats ? 'those ' : ''
  return `${top} of ${scope}${shots.length} came ${windows[leaders[0]]} after buying ended.`
}

export function operatorFinding(use: OperatorUse, local: boolean) {
  const clock = timeLine(use)
  let sample = ''
  let coverage = ''
  const warnings: string[] = []
  const n = use.shots.length
  if (n) {
    const rounds = rowsOf(use.shots).length
    const spot = use.center ? `, ${roundCount(insideRows(use).length)} at this spot` : ''
    sample = use.readable === 1 ? 'Only 1 readable round' : `${rounds} of ${use.readable} readable rounds`
    coverage = use.readable === 1 ? sample + '.' : sample + ' had an elimination' + spot + '.'
    if (use.located.length > 1 && use.located.length < n) warnings.push(`${n - use.located.length} of ${n} without a position.`)
    if (rounds < minimumRounds) warnings.push('Small sample.')
    else if (use.small && use.located.length) warnings.push('Small position sample.')
  }
  if (use.unread) warnings.push(`${roundCount(use.unread)} without readable weapon data.`)
  // The printed brief and on-screen badges use the same counts, including unknowns.
  const timing = [clock, coverage, ...warnings].filter(Boolean).join(' ')
  return { headline: headline(use, local), timing, clock, sample, coverage, warnings }
}

// Position, time and buy-end possession each have their own supporting sample.
export function operatorAdvice(use: OperatorUse) {
  const hits = use.located.filter((shot) => shot.inside).length
  const n = use.located.length
  const rounds = rowsOf(use.shots).length
  const lead = use.holders[0]
  let facing = 'Too few eliminations to plan around. Review more rounds first.'
  let running = `Only ${roundCount(rounds)} with an elimination. Check the next game for another example.`
  const locatedRounds = rowsOf(use.located).length
  const atSpot = insideRows(use).length
  if (!use.small && use.repeats && atSpot * 2 < locatedRounds) {
    // A burst of eliminations in one round can outweigh many different setups.
    facing = `This spot accounts for ${hits} of ${n} located eliminations, but only ${atSpot} of ${locatedRounds} rounds with positions. Compare other rounds first.`
    running = 'Check whether a few multi-elimination rounds explain the concentration.'
  } else if (!use.small && use.repeats) {
    facing = `Practise clearing the marked spot. ` +
      (hits === n ? 'Every located elimination came from there.' : `${n - hits} of ${n} came from elsewhere.`)
    running = `Review the ${roundCount(atSpot)} at this spot. Rehearse a second position.`
  } else if (!use.small) {
    facing = `Compare several approaches. At most ${hits || 1} of ${n} located eliminations shared a marked circle.`
    running = `Compare the ${roundCount(locatedRounds)} with positions before choosing a drill.`
  } else if (rounds >= minimumRounds) {
    const all = majority(use.shots)
    facing = all ? `Review the timing. ${all.casts} of ${use.shots.length} came ${all.label} after buying ended.`
      : 'Compare the time bands before choosing a timing drill.'
    running = `Review timing across ${roundCount(rounds)}. Only ${n} of ${use.shots.length} positions are known.`
  }
  if (use.held >= minimumRounds && lead && lead.count * 2 > use.held && lead.count > (use.holders[1]?.count ?? 0)) {
    running = `${lead.label} had the Operator at buy end in ${lead.count} of ${use.held} rounds with known carriers. Rehearse a second carrier.`
  }
  return { facing, running }
}

export function readOperator(review: Review, f: Filters) {
  return operatorUse(analyze(review, f), f.map, review.source === 'local')
}
