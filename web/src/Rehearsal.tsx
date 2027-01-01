import { ClipboardCheck, ArrowUpRight } from 'lucide-react'
import type { Filters, Summary } from './analyze'
import type { Periods } from './periods'
import type { EvidenceGroup } from './scouting'
import { title } from './Panels'
import { rehearsal } from './rehearsalPlan'
import './rehearsal.css'

export function Rehearsal({ s, f, periods, open, plan = rehearsal(s, periods) }: {
  plan?: ReturnType<typeof rehearsal>
  s: Summary; f: Filters; periods: Periods | null; open: (g: EvidenceGroup) => void
}) {
  if (!plan || !periods) return null
  const hasChallenge = plan.challenge.some(g => g.rows.length)
  const change = plan.direction === 'below' ? 'fell' : 'rose'
  const steps = [
    {
      heading: 'Compare the calls',
      prompt: 'Pick one round from each period. What cue did the team use to call the cast?',
      choices: plan.support,
    },
    {
      heading: 'Challenge the read',
      prompt: hasChallenge
        ? 'Review an exception. Was the same call used from a different origin?'
        : 'No counterexamples among located casts. Check another completed game.',
      choices: plan.challenge,
    },
  ]
  return (
    <section className="card rehearsal" aria-label="Practice plan">
      <h2 id="practicePlan" tabIndex={-1}><ClipboardCheck size={18} />Practice plan</h2>
      <p>
        {title(f.agent)} {title(f.ability)} on {title(f.map)}. Among located first casts, the share inside
        the fixed 5 m circle {change} from {Math.round(periods.earlier.rate)}% in earlier games to {Math.round(periods.latest.rate)}% in the latest game.
      </p>
      <ol>
        {steps.map(({ heading, prompt, choices }, i) => (
          <li key={heading}>
            <h3><span aria-hidden="true">{i + 1}</span>{heading}</h3>
            <p>{prompt}</p>
            <div>
              {choices.map(({ label, rows, total, inside }) => (
                <button key={label} disabled={!rows.length} onClick={() => open({ label, rows })}>
                  <span className="rehearsalBar" aria-hidden="true">
                    <i data-inside={inside} style={{ width: rows.length * 100 / total + '%' }} />
                  </span>
                  {label}
                  {rows.length > 0 && <ArrowUpRight size={15} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </li>
        ))}
        <li>
          <h3><span aria-hidden="true">3</span>Rehearse both calls</h3>
          <p>Agree on a short call for each origin. Swap roles and read the calls in a different order.</p>
          <p className="rehearsalCheck">
            <strong>Pass when</strong> two teammates independently place both calls on the correct side of the circle.
          </p>
        </li>
      </ol>
    </section>
  )
}
