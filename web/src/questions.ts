import type { Match, State, Summary } from './analyze'
import { rangeLabel, splitGames, type Periods } from './periods'
import { timing } from './scouting'

export const topics = {
  area: 'What changed?',
  variation: 'Outside the earlier range?',
  timing: 'When were casts recorded?',
  inventory: 'How did the groups compare?',
  quality: 'What is missing?',
}
export type Topic = keyof typeof topics
export type Link = { label: string; game?: Match; state?: State; band?: number; inventory?: 'with' }
export type Finding = { answer: string; advice: string; link?: Link }
const caution = (size: number) => (size < 10 ? 'Small sample. ' : '')

function area(s: Summary): Finding {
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
    answer: `The area contained ${s.hits - latest.hits}/${before} earlier casts and ${latest.hits}/${latest.qualified} in the latest game.`,
    advice:
      caution(Math.min(before, latest.qualified)) +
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

function variation(periods: Periods | null, manual: boolean): Finding {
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
  const game = latest.matches[0]
  const answer = `The latest share (${Math.round(latest.rate)}%) was ${range.position} the earlier range (${rangeLabel(range)} across ${range.games} games). Median time after round start was ${earlier.median.toFixed(1)} s in earlier games and ${latest.median.toFixed(1)} s in the latest.`
  const warning = periods.small ? 'Small sample. ' : ''
  if (range.position === 'within')
    return {
      answer,
      advice:
        warning +
        'Compare the latest rounds at similar times before treating a difference from the average as a shift.',
      link: { label: 'Inspect latest game', game },
    }
  const lower = range.position === 'below'
  const n = lower ? game.qualified - game.hits : game.hits
  const examples = n + ' ' + (lower ? 'exception' : 'repeat') + (n === 1 ? '' : 's')
  return {
    answer,
    advice:
      warning +
      `Check the ${examples} against the earlier median time. Look for the same timing in another game before inferring a pattern.`,
    link: { label: 'Inspect ' + examples, game, state: lower ? 'Elsewhere' : 'Inside area' },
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
    answer: `In the area with Operator ${a.hits}/${a.qualified}, without ${b.hits}/${b.qualified}. ${missing}`,
    advice:
      caution(Math.min(a.qualified, b.qualified)) +
      'Review both groups by game. Possession can be recorded after a cast, so a difference cannot establish cause.',
    link: { label: 'Review possession', inventory: 'with' },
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
  return {
    answer:
      leaders.map((b) => b.label).join(' and ') +
      (leaders.length > 1 ? ' tied at ' : ' accounted for ') +
      top +
      '/' +
      s.points.length +
      ' qualifying casts.',
    advice:
      caution(s.points.length) +
      'Compare individual times from round start. Each round contributes only its first reliable cast.',
    link: { label: 'Review timing', band: bands.indexOf(leaders[0]) },
  }
}

function quality(s: Summary): Finding {
  const state = (['Excluded', 'Unreliable position', 'No observed cast'] as const).find((type) =>
    s.rows.some((r) => r.state === type),
  )
  return {
    answer: s.eligible
      ? `${s.points.length}/${s.eligible} eligible rounds have a reliable origin. ${s.rows.length - s.eligible} excluded.`
      : 'No eligible rounds for this selection.',
    advice: state
      ? 'Start with “' + state + '”. A missing observation cannot prove an ability went unused.'
      : 'Inspect round coverage again after changing the sample.',
    link: state ? { label: 'Review gaps', state } : undefined,
  }
}

// Each answer uses the current team selection. No model call or free-text upload.
export function questions(s: Summary, manual = false, periods = splitGames(s)): Record<Topic, Finding> {
  const exploratory = manual || s.manual
  const range = variation(periods, exploratory)
  return {
    area: exploratory ? range : area(s),
    variation: range,
    timing: when(s),
    inventory: exploratory ? range : comparison(s),
    quality: quality(s),
  }
}
