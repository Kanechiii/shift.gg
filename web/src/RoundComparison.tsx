import { useImperativeHandle, useState, type Ref } from 'react'
import { Eye, GitCompareArrows, Plus, ScanEye, X } from 'lucide-react'
import type { Evidence, Summary } from './analyze'
import { date } from './Panels'
import { PairMaps } from './PairMaps'
import { PairFacts } from './PairFacts'
import type { EvidenceGroup } from './scouting'
import { canRehearse, practiceKey, thirdRound, type PracticeLog } from './rehearse'
import './roundComparison.css'

type Pair = [Evidence, Evidence]
export type PairChoice = { collapsed?: boolean; keys: [string, string]; kind: 'area' | 'timing' | 'marked' | 'custom' | 'linked' }
export function selectedPair([a, b]: Pair, kind: PairChoice['kind']): PairChoice {
  return { keys: [a.round.key, b.round.key], kind }
}

const descriptions = {
  area: 'Earlier and latest casts on opposite sides of the 5 m circle.',
  timing: 'First casts within two seconds of each other.',
  linked: 'Nearby casts with recorded Operator eliminations.',
  marked: 'Two marked rounds.',
  custom: 'Two rounds from this selection.',
}

type PracticeProps = {
  practice: PracticeLog
  editPractice: (next: PracticeLog) => void
  open: (group: EvidenceGroup) => void
  add: (pair: Pair) => void
}

function PairReview({ s, local, pair, linked, practice, editPractice, open, add }: PracticeProps & {
  s: Summary; local: boolean; pair: Pair; linked: boolean
}) {
  const [stage, setStage] = useState<'compare' | 'masked' | 'revealed'>('compare')
  const masked = stage === 'masked'
  const extra = stage === 'revealed' && thirdRound(pair, s.rows)
  const key = practiceKey(pair)
  const note = practice[key] ?? { objective: '', reviewed: false }
  function edit(update: Partial<typeof note>) {
    const next = { ...practice, [key]: { ...note, ...update } }
    if (!next[key].objective && !next[key].reviewed) delete next[key]
    editPractice(next)
  }
  return <>
    {canRehearse(pair) && <div className="coveragePractice" data-stage={stage}>
      <button className="matches" onClick={() => setStage(masked ? 'revealed' : 'masked')}>
        {masked ? <><Eye size={16} />Reveal evidence</> : <><ScanEye size={16} />{stage === 'compare' ? 'Rehearse coverage' : 'Rehearse again'}</>}
      </button>
      {stage !== 'compare' && <>
        <label className="practiceCheck">
          <input type="checkbox" disabled={masked} checked={note.reviewed}
            onChange={event => edit({ reviewed: event.target.checked })} />
          Footage reviewed
        </label>
        {extra && <button className="matches" onClick={() => open({
          label: 'Nearby first cast, same Operator shooter', rows: [extra],
        })}>Review round {extra.round.number}</button>}
        <label className="practiceObjective">
          Practice objective
          <textarea rows={2} autoComplete="off" spellCheck={false} maxLength={240} value={note.objective}
            placeholder="Agree on a coverage call for each cast."
            onChange={event => edit({ objective: event.target.value })} />
        </label>
      </>}
    </div>}
    {/* Fit both maps on reveal so zoom cannot hide either first elimination. */}
    <PairMaps key={stage} pair={pair} s={s} local={local} masked={masked} showShots={linked || stage === 'revealed'} />
    <PairFacts pair={pair} local={local} masked={masked} />
    {!masked && <div className="comparisonActions">
      <button className="matches" onClick={() => open({ label: 'Compared rounds', rows: s.rows.filter(row => pair.includes(row)) })}>
        Review these rounds
      </button>
      <button className="action" onClick={() => add(pair)}><Plus size={16} />Add both to brief</button>
    </div>}
  </>
}

export function RoundComparison({ s, local, area, timing, marked, choice, select, open, add, reveal, practice, editPractice }: PracticeProps & {
  reveal?: Ref<() => void>
  s: Summary; local: boolean; area: Pair | null; timing?: Pair; marked: Pair | null
  choice: PairChoice | null; select: (next: PairChoice | null) => void
}) {
  const rows = s.rows.filter(e => e.cast?.point && e.state !== 'Excluded' && e.state !== 'Unreliable position')
  const a = rows.find(e => e.round.key === choice?.keys[0])
  const b = rows.find(e => e.round.key === choice?.keys[1])
  const pair: Pair | null = a && b && a !== b ? [a, b] : null
  const kind = choice?.kind === 'marked' && !marked?.every((e, i) => e.round.key === choice.keys[i])
    ? 'custom' : choice?.kind
  const start = () => select(area ? selectedPair(area, 'area') : timing ? selectedPair(timing, 'timing')
    : marked ? selectedPair(marked, 'marked') : selectedPair([rows[0], rows[1]], 'custom'))
  const expanded = !!pair && !choice?.collapsed
  function show() {
    if (choice && pair) {
      if (choice.collapsed) select({ ...choice, collapsed: false })
    } else if (rows.length >= 2) start()
  }
  useImperativeHandle(reveal, () => show)
  if (rows.length < 2) return null
  return (
    <section aria-labelledby="pairReview" className="card roundComparison">
      <div className="comparisonHead">
        <div>
          <h2 tabIndex={-1} id="pairReview"><GitCompareArrows size={19} />Round comparison</h2>
          {expanded && kind && <p>{descriptions[kind]}</p>}
        </div>
        <button className="matches" aria-expanded={expanded} aria-controls="compareSnapshots"
          onClick={() => expanded && choice ? select({ ...choice, collapsed: true }) : show()}>
          {expanded ? <><X size={16} />Close comparison</> : 'Compare two rounds'}
        </button>
      </div>
      <div id="compareSnapshots" hidden={!expanded}>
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
          <PairPickers rows={rows} pair={pair} change={next => select(selectedPair(next, 'custom'))} />
          <PairReview key={JSON.stringify([choice.keys, kind === 'linked'])} pair={pair} s={s} local={local}
            linked={kind === 'linked'} practice={practice} editPractice={editPractice} open={open} add={add} />
        </>}
      </div>
    </section>
  )
}

export function PairPickers({ rows, pair, change, label = 'Round' }: {
  rows: Evidence[]; pair: Pair; change: (next: Pair) => void; label?: string
}) {
  return (
    <div className="comparisonPickers">
      {pair.map((current, slot) => (
        <label key={slot}>
          <span>{label} {slot ? 'B' : 'A'}</span>
          <select value={rows.indexOf(current)} aria-label={label + (slot ? ' B' : ' A')}
            onChange={e => {
              const row = rows[Number(e.target.value)]
              if (row && row !== pair[1 - slot]) change(slot ? [pair[0], row] : [row, pair[1]])
            }}>
            {rows.map(({ round, suffix }, i) => (
              <option key={round.key} value={i} disabled={rows[i] === pair[1 - slot]}>
                {date(round.date)}{suffix}, Round {round.number}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  )
}
