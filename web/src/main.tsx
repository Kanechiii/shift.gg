import { createRoot } from 'react-dom/client'
import { ReviewPage } from './Review'
import { SampleApp, type Catalog } from './Samples'
import { fictional } from './fictional'
import type { Review } from './model'
import './tokens.css'
import './style.css'
import './review.css'
import './scouting.css'
import './periods.css'
import './coaching.css'

const root = createRoot(document.getElementById('root')!)
async function fetchLocal(path: string) {
  const res = await fetch(path, { cache: 'no-store' })
  if (!res.ok) throw Error()
  return res.json()
}
async function start() {
  const local = document.querySelector('meta[name="roundnote-source"]')?.getAttribute('content') === 'local'
  if (local && document.querySelector('meta[name="roundnote-picker"]')) {
    const catalog: Catalog = await fetchLocal('/catalog.json')
    if (!Array.isArray(catalog.entries) || !catalog.entries.length || !Array.isArray(catalog.reference))
      throw Error()
    document.documentElement.dataset.source = 'local'
    root.render(<SampleApp catalog={catalog} />)
    return
  }
  const review: Review = local ? await fetchLocal('/review.json') : fictional
  if (!review.rounds.length || review.source !== (local ? 'local' : 'synthetic')) throw Error()
  document.documentElement.dataset.source = review.source
  root.render(<ReviewPage review={review} />)
}
start().catch(() =>
  root.render(
    <main className="picker unavailable">
      <h1>Review unavailable</h1>
      <p>Check the local source and team selection, then reload.</p>
      <button className="matches" onClick={() => location.reload()}>
        Retry
      </button>
    </main>,
  ),
)
