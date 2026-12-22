import { ThemeToggle } from './ThemeToggle'
import { CoverArt } from './CoverArt'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, Database, RotateCcw } from 'lucide-react'
import { uniq } from './analyze'
import { ReviewPage, Mark, Disclaimer } from './Review'
import { date, title } from './Panels'
import type { Review } from './model'
import { isLocalReview, type Catalog, type Entry } from './local'

type Loaded = { review: Review; event: string; keys: string[] }
type Choice = Pick<Entry, 'event' | 'teamId' | 'patch'>

function PickerFrame({ children, loading = false }: { children: ReactNode; loading?: boolean }) {
  return (
    <main className="picker">
      <div className="pickerTop">
        <div className="brand">
          <Mark />
          shift.gg
        </div>
        {loading ? (
          <span className="source" role="status">Loading matches…</span>
        ) : (
          <span className="source">Local data</span>
        )}
        {loading ? <span className="themeToggle shimmer" aria-hidden="true" /> : <ThemeToggle />}
      </div>
      <section className="card indexCard" aria-busy={loading}>
        <div className="cover titleRow">
          <CoverArt />
          <div className="eyebrow">
            <Database size={14} />
            Historical review
          </div>
          <h1>Choose matches</h1>
          <p>Completed games from your local index</p>
        </div>
        {children}
      </section>
      <p className="localNotice">
        For eligible team members only. Keep the review and any printed copies private. The illustration is
        fictional.
      </p>
      <Disclaimer />
    </main>
  )
}

export function CatalogLoading() {
  return (
    <PickerFrame loading>
      <div className="catalogSkeleton" aria-hidden="true">
        <div className="catalogFields shimmer">
          {[0, 1, 2].map((i) => (
            <div className="fieldPlaceholder" key={i}><i className="stub short" /><i /></div>
          ))}
        </div>
        <div className="chooseBar"><i className="stub short" /></div>
        <div className="catalogList shimmer">
          {[0, 1, 2, 3].map((i) => (
            <div className="choice" key={i}><i /><i className="stub" /><i className="stub" /><i className="stub" /></div>
          ))}
        </div>
      </div>
    </PickerFrame>
  )
}

function Picker({
  catalog,
  current,
  onClose,
  onLoad,
}: {
  catalog: Catalog
  current: Loaded | null
  onClose: () => void
  onLoad: (value: Loaded) => void
}) {
  const { entries, reference } = catalog
  const preset = current?.keys ?? reference
  const initial = entries.find((e) => e.key === preset[0]) ?? entries[0]
  const [filter, setFilter] = useState<Choice>(initial)
  const [keys, setKeys] = useState(preset)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const tournament = entries.filter((e) => e.event === filter.event)
  const teams = new Map(tournament.map((e) => [e.teamId, e.team]))
  const byTeam = tournament.filter((e) => e.teamId === filter.teamId)
  const options = byTeam.filter((e) => e.patch === filter.patch).sort((a, b) => b.date.localeCompare(a.date))
  const same = !!current && keys.length === current.keys.length && keys.every((k) => current.keys.includes(k))
  function select(next: Choice) {
    setFilter(next)
    setKeys([])
    setError('')
  }
  function restore() {
    const choice = entries.find((e) => e.key === reference[0])
    if (choice) {
      select(choice)
      setKeys(reference)
    }
  }
  useEffect(() => {
    if (!current) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [current, busy, onClose])
  async function open() {
    if (same) {
      onClose()
      return
    }
    if (!keys.length || busy) return
    setBusy(true)
    setError('')
    try {
      const answer = await fetch('/selection.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ keys }),
      })
      if (!answer.ok) throw Error()
      const review: unknown = await answer.json()
      if (!isLocalReview(review, { ...filter, count: keys.length })) throw Error()
      onLoad({ review, event: filter.event, keys })
    } catch {
      setError(
        'Could not load this sample. Check the selected files, active access and local server, then try again.',
      )
      setBusy(false)
    }
  }
  return (
    <PickerFrame>
      <div className="catalogFields">
        <label>
          Tournament
          <select
            autoFocus={!!current}
            disabled={busy}
            value={filter.event}
            onChange={(e) => select(entries.find((t) => t.event === e.target.value)!)}
          >
            {uniq(entries.map((e) => e.event))
              .sort()
              .map((event) => (
                <option key={event}>{event}</option>
              ))}
          </select>
        </label>
        <label>
          Team
          <select
            disabled={busy}
            value={filter.teamId}
            onChange={(e) => select(tournament.find((t) => t.teamId === e.target.value)!)}
          >
            {[...teams]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                  {[...teams.values()].filter((v) => v === name).length > 1 ? ', ' + id : ''}
                </option>
              ))}
          </select>
        </label>
        <label>
          Patch
          <select
            disabled={busy}
            value={filter.patch}
            onChange={(e) => select({ ...filter, patch: e.target.value })}
          >
            {uniq(byTeam.map((e) => e.patch))
              .sort()
              .map((p) => (
                <option key={p}>{p}</option>
              ))}
          </select>
        </label>
      </div>
      <div className="chooseBar">
        <strong>
          {options.length} {options.length === 1 ? 'match' : 'matches'} available
        </strong>
        {reference.length > 0 && (
          <button className="ghost" onClick={restore} disabled={busy}>
            <RotateCcw size={14} />
            Reference sample
          </button>
        )}
      </div>
      <div className="catalogList" aria-busy={busy}>
        {options.map((item) => (
          <label className="choice" key={item.key}>
            <input
              type="checkbox"
              disabled={busy || (!keys.includes(item.key) && keys.length >= 8)}
              checked={keys.includes(item.key)}
              onChange={() => {
                setError('')
                setKeys((a) => (a.includes(item.key) ? a.filter((k) => k !== item.key) : [...a, item.key]))
              }}
            />
            <span>
              <CalendarDays size={15} />
              {date(item.date, true)}
            </span>
            <span>{item.stage || 'Completed'}</span>
            <strong>{item.maps.map(title).join(', ')}</strong>
          </label>
        ))}
      </div>
      <div className="chooseBottom">
        <span role="status">
          {busy
            ? 'Reading the selected matches…'
            : current && !same
              ? 'A successful sample change clears all notes and marks.'
              : keys.length + ' of 8 selected'}
        </span>
        {current && (
          <button className="matches" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        )}
        <button
          className={busy ? 'action shimmer' : 'action'}
          disabled={busy || !keys.length}
          onClick={open}
        >
          {same ? 'Return to review' : (
            <span className="loadLabel" aria-hidden={busy}>
              Load {keys.length} {keys.length === 1 ? 'match' : 'matches'} <ArrowRight size={16} />
            </span>
          )}
          {busy && <span className="readingLabel">Loading…</span>}
        </button>
      </div>
      {error && (
        <p className="loadError" role="alert">
          {error}
        </p>
      )}
    </PickerFrame>
  )
}

export function SampleApp({ catalog }: { catalog: Catalog }) {
  const [loaded, load] = useState<Loaded | null>(null)
  const [choosing, choose] = useState(true)
  const trigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!choosing) {
      trigger.current?.focus()
      trigger.current = null
    }
  }, [choosing])
  const toggle = (open: boolean) => {
    choose(open)
    window.scrollTo(0, 0)
  }
  return (
    <>
      {choosing && (
        <Picker
          catalog={catalog}
          current={loaded}
          onClose={() => toggle(false)}
          onLoad={(v) => {
            trigger.current = null
            load(v)
            toggle(false)
          }}
        />
      )}
      {loaded && (
        <div hidden={choosing}>
          <ReviewPage
            key={JSON.stringify(loaded.keys)}
            review={loaded.review}
            event={loaded.event}
            browse={(button) => {
              trigger.current = button
              toggle(true)
            }}
          />
        </div>
      )}
    </>
  )
}
