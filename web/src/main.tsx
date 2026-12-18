import { createRoot } from 'react-dom/client'
import { ReviewPage } from './Review'
import { SampleApp } from './Samples'
import { isCatalog, isLocalReview } from './local'
import { fictional } from './fictional'
import './tokens.css'
import './style.css'
import './review.css'
import './scouting.css'
import './periods.css'
import './coaching.css'

const root = createRoot(document.getElementById('root')!)
async function fetchLocal(path: string): Promise<unknown> {
  const res = await fetch(path, { cache: 'no-store' })
  if (!res.ok) throw Error()
  return res.json()
}
async function start() {
  const local = document.querySelector('meta[name="roundnote-source"]')?.getAttribute('content') === 'local'
  if (local && document.querySelector('meta[name="roundnote-picker"]')) {
    const catalog = await fetchLocal('/catalog.json')
    if (!isCatalog(catalog)) throw Error()
    document.documentElement.dataset.source = 'local'
    root.render(<SampleApp catalog={catalog} />)
    return
  }
  let review = fictional
  if (local) {
    const response = await fetchLocal('/review.json')
    if (!isLocalReview(response)) throw Error()
    review = response
  } else if (!review.rounds.length || review.source !== 'synthetic') throw Error()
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
