import { gameKey, type Match, type State, type Summary } from './analyze'
import { callout } from './zones'
import { evidenceFindings } from './evidence'
import {
  assess,
  coverageWarning,
  distanceLabel,
  rangeLabel,
  spreadLabel,
  splitGames,
  type Periods,
} from './periods'
import { timing, loadoutGroups, pairedPossession, type Count, type Economy, type EvidenceGroup } from './scouting'

export const topics = {
  area: 'What changed?',
  variation: 'Outside the earlier range?',
  counter: 'What challenges the change?',
  confidence: 'How strong is the evidence?',
  priority: 'What should we practice first?',
  sensitivity: 'Could one cast change it?',
  consistency: 'How consistent were casts?',
  matches: 'Across other matches?',
  timing: 'When were casts recorded?',
  inventory: 'How did the groups compare?',
  loadout: 'How did loadouts compare?',
  quality: 'What is missing?',
}
export type Topic = keyof typeof topics
export type Link = {
  label: string
  game?: Match
  state?: State
  band?: number
  group?: EvidenceGroup
}
export type Finding = { answer: string; advice: string; link?: Link }
const caution = (size: number) => (size < 10 ? 'Small sample. ' : '')

function area(s: Summary, warning: string): Finding {
  const latest = s.matches.at(-1)
  if (!latest || !s.center)
    return {
      answer: 'A comparison needs two chronologically distinct games and a reliable earlier cast.',
      advice: 'Check the dates and positions before comparing areas.',
    }
  if (!latest.qualified)
    return {
      answer: 'The latest game has no qualifying cast.',
      advice: 'Check missing observations before drawing a conclusion.',
    }
  const before = s.points.length - latest.qualified
  const exceptions = latest.qualified > latest.hits
  return {
    answer: `The area contained ${s.hits - latest.hits} of ${before} earlier casts and ${latest.hits} of ${latest.qualified} in the latest game.`,
    advice:
      (warning || caution(Math.min(before, latest.qualified))) +
      (exceptions
        ? 'Compare the latest exceptions with earlier repeats. Check whether timing also changed.'
        : 'All recent observations were inside. Check another game before calling this a pattern.'),
    link: {
      label: exceptions ? 'Review exceptions' : 'Review repeats',
      game: latest,
      state: exceptions ? 'Elsewhere' : 'Inside area',
    },
  }
}

function latestEvidence({ latest, range }: Periods, verb: string) {
  const game = latest.matches[0]
  if (!range || range.position === 'within')
    return { label: verb + ' latest game', game, examples: 'latest game' }
  const lower = range.position === 'below'
  const n = lower ? game.qualified - game.hits : game.hits
  const examples = n + ' ' + (lower ? 'exception' : 'repeat') + (n === 1 ? '' : 's')
  return {
    label: verb + ' ' + examples,
    game,
    examples,
    state: lower ? ('Elsewhere' as const) : ('Inside area' as const),
  }
}

export function reviewFocus(s: Summary, periods = splitGames(s)) {
  const assessment = assess(s, periods)
  const coverage =
    (s.eligible ? s.points.length + ' of ' + s.eligible + ' eligible rounds located' : 'No eligible rounds') +
    ' across ' +
    s.matches.length +
    (s.matches.length === 1 ? ' game' : ' games')
  const limits = {
    manual: 'Exploratory selection',
    unavailable: 'Comparison unavailable',
    thin: 'Limited evidence',
    gaps: 'Check missing origins',
    sensitive: 'Check the range boundary',
  }
  if (assessment.level !== 'review' || !periods?.range) {
    return {
      ...assessment,
      coverage,
      headline: assessment.level === 'review' ? 'Comparison unavailable' : limits[assessment.level],
      link: undefined,
    }
  }
  const { latest, range } = periods
  const headline = `The latest game had ${latest.hits} of ${latest.points.length} inside (${Math.round(latest.rate)}%), ${range.position} the earlier range of ${rangeLabel(range)}`
  return { ...assessment, coverage, headline, link: latestEvidence(periods, 'Review the') }
}

const numbers = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']

// Name a place only on the original diagrams, and only when its own share moved out of the earlier
// range in the same direction. The 5 m circle and a painted site are separate measurements.
function placeOf(s: Summary, map: string, position: 'below' | 'above') {
  const name = s.center && callout(map, s.center)
  if (!name) return undefined
  const rates = s.matches.filter((m) => m.qualified).map((m) => {
    const casts = s.points.filter((p) => gameKey(p.round) === gameKey(m))
    return casts.filter((p) => callout(map, p.xy) === name).length / casts.length
  })
  const latest = rates.pop()!
  return (position === 'below' ? latest < Math.min(...rates) : latest > Math.max(...rates)) ? name : undefined
}

// The headline describes recorded cast origins. It never names a cause or an individual player.
export function stageLine(
  s: Summary,
  periods: Periods | null,
  { agent, map, local }: { agent: string; map: string; local: boolean },
) {
  const { level, reason, headline } = reviewFocus(s, periods)
  if (level !== 'review' || !periods?.range) return { title: headline, detail: reason }
  const { earlier, latest, range } = periods
  const [low, high] = [Math.round(range.low), Math.round(range.high)]
  const detail = `The latest game had ${latest.hits} of ${latest.points.length} inside the usual area. The ${numbers[range.games] ?? range.games} games before had ${low === high ? low + '%' : low + '% to ' + high + '%'}.`
  if (range.position === 'within') return { title: `${agent} casts stayed in their usual range`, detail }
  const hits = earlier.matches.filter((m) => m.qualified).map((m) => m.hits)
  const below = range.position === 'below'
  const plain = below ? latest.hits < Math.min(...hits) : latest.hits > Math.max(...hits)
  const amount = plain ? (below ? 'Fewer' : 'More') : `A ${below ? 'smaller' : 'larger'} share of`
  const place = (!local && placeOf(s, map, range.position)) || 'the usual area'
  return { title: `${amount} ${agent} casts came from ${place}`, detail }
}

function variation(periods: Periods | null, manual: boolean, warning: string): Finding {
  if (manual)
    return {
      answer:
        'Manual area. This comparison is exploratory because the location was selected after viewing the sample.',
      advice: 'Restore the automatic area to check the latest game against an earlier selection.',
    }
  if (!periods?.range)
    return {
      answer: 'The range needs reliable origins from at least two earlier games and the latest game.',
      advice: 'Check game order and position coverage, then widen the sample if possible.',
    }
  const { earlier, latest, range } = periods
  const link = latestEvidence(periods, 'Inspect')
  const answer = `The latest share (${Math.round(latest.rate)}%) was ${range.position} the earlier range (${rangeLabel(range)} across ${range.games} games). Median time after round start was ${earlier.median.toFixed(1)} s in earlier games and ${latest.median.toFixed(1)} s in the latest.`
  if (range.position === 'within')
    return {
      answer,
      advice:
        warning +
        'Compare the latest rounds at similar times before treating a difference from the average as a shift.',
      link,
    }
  return {
    answer,
    advice:
      warning +
      `Check the ${link.examples} against the earlier median time. Look for the same timing in another game before inferring a pattern.`,
    link,
  }
}

function comparison(s: Summary): Finding {
  const { with: a, without: b, unknown } = s.groups
  const missing = `${unknown.total} rounds with unknown inventory are separate.`
  if (!s.center || !a.qualified || !b.qualified)
    return {
      answer: 'Insufficient coverage for an area comparison. ' + missing,
      advice: 'Choose an ability with reliable positions in both groups and an earlier area.',
    }
  return {
    answer: `In the area with Operator ${a.hits} of ${a.qualified}, without ${b.hits} of ${b.qualified}. ${missing}`,
    advice:
      caution(Math.min(a.qualified, b.qualified)) +
      'Review both groups by game. Possession can be recorded after a cast, so a difference cannot establish cause.',
    link: {
      label: 'Review possession',
      group: {
        label: 'Both inventory groups',
        rows: s.rows.filter((e) => e.cast?.point && e.round.inventory !== 'unknown'),
      },
    },
  }
}

function when(s: Summary): Finding {
  if (!s.points.length)
    return {
      answer: 'No reliable cast times for this selection.',
      advice: 'Check eligibility and position coverage.',
    }
  const bands = timing(s)
  const top = Math.max(...bands.map((b) => b.rows.length))
  const leaders = bands.filter((b) => b.rows.length === top)
  const link: Link = { label: 'Review timing' }
  if (leaders.length === 1) link.band = bands.indexOf(leaders[0])
  else {
    const tied = new Set(leaders.flatMap((band) => band.rows))
    link.group = { label: 'Tied timing bands', rows: s.rows.filter((row) => tied.has(row)) }
  }
  return {
    answer:
      leaders.map((b) => b.label).join(' and ') +
      (leaders.length > 1 ? ' tied at ' : ' accounted for ') +
      top +
      ' of ' +
      s.points.length +
      ' qualifying casts.',
    advice:
      caution(s.points.length) +
      'Compare individual times from round start. Each round contributes only its first reliable cast.',
    link,
  }
}

function sensitivity(s: Summary, periods: Periods | null): Finding {
  const { check, reason, level } = assess(s, periods)
  if (!check || !periods?.range)
    return { answer: reason, advice: 'Use an automatic area with two earlier games and a latest game.' }
  const { latest, range } = periods
  const span = check.low === check.high ? check.low + '%' : check.low + '–' + check.high + '%'
  return {
    answer: `Moving at most one cast across the boundary puts the latest share at ${span}. The earlier range is ${rangeLabel(range)}. The comparison ${check.changes ? 'could change' : 'would hold'}.`,
    advice:
      (level === 'thin' || level === 'gaps' ? reason + ' ' : '') +
      `This checks ${latest.points.length} observed positions at a fixed center. It cannot establish a trend.`,
    link: {
      label: 'Check latest casts',
      group: { label: 'Latest casts', rows: latest.rows.filter((e) => e.cast?.point) },
    },
  }
}

function consistency(s: Summary, periods: Periods | null, warning: string): Finding {
  if (!periods)
    return {
      answer: 'Consistency comparison unavailable.',
      advice: 'Choose ordered games with reliable origins in both periods.',
    }
  const { earlier, latest } = periods
  return {
    answer: `${earlier.points.length} earlier and ${latest.points.length} latest casts. ${timingComparison(periods)}${consistencyText(periods)}`,
    advice:
      warning +
      'Spread measures the typical difference from each period’s median cast time. The earlier casts helped set the center, so their distances can be smaller by design.',
    link: {
      label: 'Check reliable casts',
      group: { label: 'Reliable casts', rows: s.rows.filter((e) => e.cast?.point) },
    },
  }
}

function timingComparison({ earlierTimes, latest, small, gaps }: Periods) {
  if (!earlierTimes || small || gaps) return ''
  const { low, high } = earlierTimes
  const time = Number(latest.median.toFixed(1))
  const relation = time < low ? 'earlier than' : time > high ? 'later than' : 'within'
  const span = low === high ? low.toFixed(1) : low.toFixed(1) + '–' + high.toFixed(1)
  return `Latest median ${time.toFixed(1)} s, ${relation} the range of earlier game medians (${span} s). `
}

export function consistencyText(periods: Periods) {
  const { earlier, latest } = periods
  const spread = (x: number | null) => (x == null ? 'unavailable' : spreadLabel(x))
  return `Timing spread ${spread(earlier.timeSpread)} → ${spread(latest.timeSpread)}. Median distance ${distanceLabel(periods)}.`
}

function loadout(s: Summary, economy: Economy): Finding {
  const { cutoff, known, groups } = economy
  const [lower, upper] = groups.filter((g) => g.rows[0].round.loadout != null)
  if (cutoff == null || !lower?.possession.known || !upper?.possession.known)
    return {
      answer: 'Loadout comparison unavailable.',
      advice: 'Both sides of the median need observed loadout and inventory.',
    }
  const ratio = ({ yes, known }: Count) => yes + ' of ' + known
  const rows = s.rows.filter((e) => e.round.loadout != null && e.round.inventory !== 'unknown')
  const pairs = pairedPossession(lower, upper)
  const comparison = pairs.total < 2
    ? 'Fewer than two matches cover both groups.'
    : `Upper group vs lower in ${pairs.total} matches, ${pairs.higher} higher, ${pairs.tied} tied, ${pairs.lower} lower.`
  return {
    answer: `Operator present in ${ratio(lower.possession)} below the median (${cutoff.toLocaleString('en-US')}) and ${ratio(upper.possession)} at or above it. ${comparison}`,
    advice:
      (pairs.small ? 'Small groups within matches. ' : caution(Math.min(lower.possession.known, upper.possession.known))) +
      `Excluded ${s.rows.length - known} unknown loadouts and ${known - rows.length} other unknown inventories. Equipped items count toward loadout, so this cannot establish cause.`,
    link: { label: 'Check known inventory', group: { label: 'Known loadout and inventory', rows } },
  }
}

// Each answer uses the current team selection. No model call or free-text upload.
export function questions(
  s: Summary,
  manual = false,
  periods = splitGames(s),
  economy = loadoutGroups(s),
): Record<Topic, Finding> {
  const exploratory = manual || s.manual
  const coverage = coverageWarning(periods)
  const warning = coverage ? coverage.reason + ' ' : ''
  const range = variation(periods, exploratory, warning)
  return {
    area: exploratory ? range : area(s, warning),
    variation: range,
    sensitivity: exploratory ? range : sensitivity(s, periods),
    consistency: exploratory ? range : consistency(s, periods, warning),
    loadout: loadout(s, economy),
    timing: when(s),
    inventory: exploratory ? range : comparison(s),
    ...evidenceFindings(s, periods, exploratory ? range : undefined),
  }
}
