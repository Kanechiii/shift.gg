import { gameKey, type Evidence, type Summary } from './analyze'
import { rankedPractice } from './contrast'
import { assess, minGameCasts, type Periods } from './periods'
import type { Finding } from './questions'

function group(label: string, name: string, rows: Evidence[]) {
  return rows.length ? { label, group: { label: name, rows } } : undefined
}

function counterexamples({ earlier, latest, range }: Periods): Finding {
  if (!range || range.position === 'within')
    return {
      answer: 'The latest share is within the earlier range. There is no directional change to challenge.',
      advice: 'Compare the timing of repeats before drawing a conclusion.',
    }
  const drop = range.position === 'below'
  const before = earlier.rows.filter((e) => e.state === (drop ? 'Elsewhere' : 'Inside area'))
  const after = latest.rows.filter((e) => e.state === (drop ? 'Inside area' : 'Elsewhere'))
  const rows = [...before, ...after]
  return {
    answer: `${before.length} of ${earlier.points.length} earlier casts were already ${drop ? 'outside' : 'inside'}. ${after.length} of ${latest.points.length} latest casts were still ${drop ? 'inside' : 'outside'}.`,
    advice: rows.length
      ? 'Compare these rounds with the proposed change. Did the team use the same call?'
      : 'No counterexamples in the observed casts. Check another game before generalizing.',
    link: group('Review counterexamples', 'Counterexamples', rows),
  }
}

function coverage(s: Summary) {
  const missing = s.rows.filter((e) => e.state === 'Unreliable position').length
  const absent = s.rows.filter((e) => e.state === 'No observed cast').length
  const located = s.eligible
    ? `${s.points.length} of ${s.eligible} eligible rounds have a reliable origin.`
    : 'No eligible rounds for this selection.'
  return { located, missing: `${missing} missing ${missing === 1 ? 'position' : 'positions'}`, absent }
}

function quality(s: Summary, counts: ReturnType<typeof coverage>): Finding {
  const gaps = s.rows.filter((e) => !e.cast?.point)
  return {
    answer: `${counts.located} ${s.rows.length - s.eligible} excluded, ${counts.absent} without a recorded cast, ${counts.missing}.`,
    advice: gaps.length
      ? 'Check the reason on each round. A missing observation cannot prove an ability went unused.'
      : 'Inspect round coverage again after changing the sample.',
    link: group('Review gaps', 'All coverage gaps', gaps),
  }
}

function confidence(s: Summary, counts: ReturnType<typeof coverage>, reason: string): Finding {
  const thin = new Set(s.matches.filter((g) => g.qualified < minGameCasts).map(gameKey))
  const total = s.matches.length
  const size = total
    ? `${total - thin.size} of ${total} ${total === 1 ? 'game' : 'games'} with at least ${minGameCasts} reliable casts.`
    : ''
  const weak = s.rows.filter((e) => thin.has(gameKey(e.round)) || e.state === 'Unreliable position')
  return {
    answer: [counts.located, size, counts.missing + '.'].filter(Boolean).join(' '),
    advice: reason,
    link: weak.length
      ? group('Inspect limits', 'Small samples and missing positions', weak)
      : group('Check coverage', 'Located casts', s.rows.filter((e) => e.cast?.point)),
  }
}

function priority(s: Summary, periods: Periods): Finding {
  const plans = rankedPractice(s, periods)
  if (!plans.length)
    return {
      answer: 'No comparable pair had cast times within 2 s of each other.',
      advice: 'Check timing differences before selecting examples by hand.',
    }
  const round = (e: Evidence) => `${e.round.date}${e.suffix} R${e.round.number}`
  const order = plans.map(({ rows: [a, b] }, i) => `${i + 1}. ${round(a)} → ${round(b)}`)
  return {
    answer: order.join(', '),
    advice: 'Compare the calls in each pair, closest times first. Each gap is at most 2 s. No round repeats.',
    link: group('Open ranked pairs', 'Practice pairs in order', plans.flatMap((p) => p.rows)),
  }
}

// Games determine the area and range. A match gets only one comparison,
// and no game from the latest match can count as a separate match.
function otherMatches({ earlier, latest }: Periods): Finding {
  const current = latest.matches[0].match
  const rows = earlier.rows.filter((e) => e.round.match !== current && e.cast?.point)
  const totals = new Map<string, { hits: number; casts: number }>()
  for (const { round, state } of rows) {
    const count = totals.get(round.match) ?? { hits: 0, casts: 0 }
    count.casts++
    if (state === 'Inside area') count.hits++
    totals.set(round.match, count)
  }
  if (totals.size < 2)
    return {
      answer: 'This comparison needs at least two other matches.',
      advice: 'Games from the latest match cannot confirm recurrence across matches.',
    }
  const latestShare = Math.round(latest.rate)
  const rates = [...totals.values()].map(({ hits, casts }) => Math.round((100 * hits) / casts))
  const higher = rates.filter((v) => v > latestShare).length
  const lower = rates.filter((v) => v < latestShare).length
  return {
    answer: `In the latest game, ${latestShare}% were inside. Across ${rates.length} other matches, ${higher} higher, ${rates.length - higher - lower} tied, ${lower} lower.`,
    advice: 'Each match counts once at whole percentages. Earlier games helped set the area.',
    link: group('Check other matches', 'Casts from other matches', rows),
  }
}

export function evidenceFindings(s: Summary, periods: Periods | null, manual?: Finding) {
  const assessment = assess(s, periods)
  const counts = coverage(s)
  const blocked: Finding = manual ?? {
    answer: assessment.reason,
    advice: assessment.level === 'sensitive'
      ? 'Check another game before making this a practice priority.'
      : 'Check the sample and missing positions before drawing a conclusion.',
  }
  const ready = !manual && assessment.level === 'review' && periods?.range
  return {
    quality: quality(s, counts),
    confidence: manual ?? confidence(s, counts, assessment.reason),
    counter: ready ? counterexamples(periods) : blocked,
    priority: ready ? priority(s, periods) : blocked,
    matches: ready ? otherMatches(periods) : blocked,
  }
}
