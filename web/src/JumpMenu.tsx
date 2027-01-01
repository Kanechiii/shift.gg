import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Search, X, type LucideIcon } from 'lucide-react'

type Destination = { label: string; icon: LucideIcon; go: () => void }

// The menu searches only the visible review's navigation labels. Keep typing local to this component.
export function JumpMenu({ items }: { items: Destination[] }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || event.altKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('dialog[open]') || !trigger.current?.getClientRects().length) return
      if (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches('textarea, select, input:not([type=checkbox])'))) return
      event.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <>
      <button
        className="jumpTrigger ghost"
        ref={trigger}
        aria-keyshortcuts="Control+k Meta+k"
        aria-haspopup="dialog"
        title="Jump to a view or section (Ctrl or ⌘ + K)"
        onClick={() => setOpen(true)}
      >
        <Search size={17} aria-hidden="true" />
        <span>Jump to</span>
        <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      {open && <Destinations items={items} dismiss={() => setOpen(false)} />}
    </>
  )
}

function Destinations({ items, dismiss }: { items: Destination[]; dismiss: () => void }) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [active, highlight] = useState(0)
  const normalize = (label: string) => label.trim().toLowerCase().replace(/[-\s]+/g, ' ')
  const needle = normalize(query)
  const options = items.filter((item) => normalize(item.label).includes(needle))
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active, query])

  function choose(item: Destination) {
    ref.current?.close()
    item.go()
  }
  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !options.length) return
    if (event.key === 'Enter') {
      event.preventDefault()
      choose(options[active])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      highlight((i) => (i + step + options.length) % options.length)
    }
  }
  return (
    <dialog
      ref={ref}
      className="destinations"
      aria-label="Jump to"
      onClose={dismiss}
      onClick={(e) => { if (e.target === ref.current) ref.current.close() }}
    >
      <div className="jumpField">
        <Search size={20} aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          aria-label="Find a destination"
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={options.length ? id + '-' + active : undefined}
          placeholder="Find a view or section"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => { setQuery(e.currentTarget.value); highlight(0) }}
          onKeyDown={navigate}
        />
        <button aria-label="Close" className="ghost close" onClick={() => ref.current?.close()}>
          <X />
        </button>
      </div>
      <div className="jumpResults" role="listbox" aria-label="Destinations" id={id}>
        {options.map((item, i) => (
          <div
            key={item.label}
            role="option"
            id={id + '-' + i}
            aria-selected={i === active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(item)}
          >
            <item.icon size={18} aria-hidden="true" />
            {item.label}
          </div>
        ))}
      </div>
      {!options.length && <p role="status">No destinations found. Try another word.</p>}
      <div className="jumpHint"><kbd>↑</kbd><kbd>↓</kbd> Move <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</div>
    </dialog>
  )
}
