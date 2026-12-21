import { createRoot } from 'react-dom/client'
import { LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react'
import { Disclaimer, ReviewPage } from './Review'
import { SampleApp } from './Samples'
import { isCatalog, isLocalReview } from './local'
import { fictional } from './fictional'
import './tokens.css'
import './style.css'
import './review.css'
import './scouting.css'
import './periods.css'
import './coaching.css'
import './navigation.css'

const root = createRoot(document.getElementById('root')!)
async function fetchLocal(path: string): Promise<unknown> {
  const res = await fetch(path, { cache: 'no-store' })
  if (!res.ok) throw Error()
  return res.json()
}
async function start() {
  // An older server may inject an incompatible switch. Never substitute a fictional review.
  const source = document.querySelector('meta[name$="-source"]')
  const local = source?.matches('[name="shift-gg-source"][content="local"]')
  if (source && !local) throw Error()
  if (local) {
    root.render(
      <main className="picker unavailable">
        <div className="loadingReview" role="status">
          <LoaderCircle className="spin" size={20} aria-hidden="true" />
          Loading review…
        </div>
        <Disclaimer />
      </main>,
    )
  }
  if (local && document.querySelector('meta[name="shift-gg-picker"]')) {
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
      <div role="alert">
        <TriangleAlert size={24} aria-hidden="true" />
        <h1>Review unavailable</h1>
        <p>Check the local source and team selection, then reload.</p>
      </div>
      <button className="matches" onClick={() => location.reload()}>
        <RotateCcw size={15} aria-hidden="true" />
        Retry
      </button>
      <Disclaimer />
    </main>,
  ),
)
