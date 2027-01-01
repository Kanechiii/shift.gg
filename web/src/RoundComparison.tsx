import { useImperativeHandle, type Ref } from 'react'
import { GitCompareArrows, Plus, X } from 'lucide-react'
import type { Evidence, Summary } from './analyze'
import { date } from './Panels'
import { PairMaps } from './PairMaps'
import { PairFacts } from './PairFacts'
import type { EvidenceGroup } from './scouting'
import './roundComparison.css'

type Pair = [Evidence, Evidence]
export type PairChoice = { keys: [string, string]; kind: 'area' | 'timing' | 'marked' | 'custom' | 'linked' }
export function selectedPair([a, b]: Pair, kind: PairChoice['kind']): PairChoice {
  return { keys: [a.round.key, b.round.key], kind }
}

const descriptions = {
  area: 'An earlier game and the latest game, on opposite sides of the 5 m circle.',
  timing: 'Closest first casts for the practice pattern, within two seconds across periods.',
  linked: 'Two rounds from one game. First casts within 5 m of each other, first Operator eliminations in different areas.',
  marked: 'Two marked rounds with located first casts, in review order.',
  custom: 'Two rounds from this selection. Changing a round leaves the brief intact.',
}

export function RoundComparison({ s, local, area, timing, marked, choice, select, open, add, reveal }: {
  reveal?: Ref<() => void>
  s: Summary; local: boolean; area: Pair | null; timing?: Pair; marked: Pair | null
  choice: PairChoice | null; select: (next: PairChoice | null) => void
  open: (group: EvidenceGroup) => void; add: (pair: Pair) => void
}) {
  const rows = s.rows.filter(e => e.cast?.point && e.state !== 'Excluded' && e.state !== 'Unreliable position')
  const a = rows.findIndex(e => e.round.key === choice?.keys[0])
  const b = rows.findIndex(e => e.round.key === choice?.keys[1])
  const pair: Pair | null = choice && a !== b && a >= 0 && b >= 0 ? [rows[a], rows[b]] : null
  const kind = choice?.kind === 'marked' && !marked?.every((e, i) => e.round.key === choice.keys[i])
    ? 'custom' : choice?.kind
  const start = () => select(area ? selectedPair(area, 'area') : timing ? selectedPair(timing, 'timing')
    : marked ? selectedPair(marked, 'marked') : selectedPair([rows[0], rows[1]], 'custom'))
  useImperativeHandle(reveal, () => () => {
    if (!pair && rows.length >= 2) start()
  })
  if (rows.length < 2) return null
  return (
    <section aria-labelledby="pairReview" className="card roundComparison">
      <div className="comparisonHead">
        <div>
          <h2 tabIndex={-1} id="pairReview"><GitCompareArrows size={19} />Round comparison</h2>
          <p>{pair && kind ? descriptions[kind] : 'Compare two located first casts on a shared map scale.'}</p>
        </div>
        <button className="matches" aria-expanded={!!pair} aria-controls="compareSnapshots"
          onClick={() => pair ? select(null) : start()}>
          {pair ? <><X size={16} />Close comparison</> : 'Compare two rounds'}
        </button>
      </div>
      <div id="compareSnapshots" hidden={!pair}>
        {pair && choice && <>
          <div className="comparisonChoices" role="group" aria-label="Choose examples">
            {area && <button aria-pressed={kind === 'area'} onClick={() => select(selectedPair(area, 'area'))}>
              Area examples
            </button>}
            {timing && <button aria-pressed={kind === 'timing'} onClick={() => select(selectedPair(timing, 'timing'))}>
              Matched timing
            </button>}
            {marked && <button aria-pressed={kind === 'marked'} onClick={() => select(selectedPair(marked, 'marked'))}>
              From marks
            </button>}
            <span>{rows.length} of {s.eligible} eligible rounds with a located first cast</span>
          </div>
          <div className="comparisonPickers">
            {[a, b].map((index, slot) => (
              <label key={slot}>
                <span>Round {slot ? 'B' : 'A'}</span>
                <select value={index} aria-label={slot ? 'Round B' : 'Round A'}
                  onChange={e => {
                    const row = rows[Number(e.target.value)]
                    if (row && row !== pair[1 - slot]) select(selectedPair(slot ? [pair[0], row] : [row, pair[1]], 'custom'))
                  }}>
                  {rows.map(({ round, suffix }, i) => (
                    <option key={round.key} value={i} disabled={i === (slot ? a : b)}>
                      {date(round.date)}{suffix}, Round {round.number}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <PairMaps key={JSON.stringify([choice.keys, kind === 'linked'])} pair={pair} s={s} local={local}
            showShots={kind === 'linked'} />
          <PairFacts pair={pair} local={local} />
          <div className="comparisonActions">
            <button className="matches" onClick={() => open({ label: 'Compared rounds', rows: rows.filter(row => pair.includes(row)) })}>
              Review these rounds
            </button>
            <button className="action" onClick={() => add(pair)}><Plus size={16} />Add both to brief</button>
          </div>
        </>}
      </div>
    </section>
  )
}
