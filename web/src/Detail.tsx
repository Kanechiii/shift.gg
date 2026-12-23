import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Props = { className: string; children: ReactNode; detail: ReactNode }

// A preview never takes focus or changes the underlying selection. Keep it outside
// clipped artwork and animated panels, with only the open preview listening globally.
export function Detail({ className, children, detail }: Props) {
  const id = useId()
  const anchor = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [mode, setMode] = useState<'closed' | 'preview' | 'pinned'>('closed')
  const open = mode !== 'closed'

  function reveal(pin = false) {
    window.clearTimeout(timer.current)
    window.dispatchEvent(new CustomEvent('shift-detail', { detail: id }))
    setMode((old) => pin || old === 'pinned' ? 'pinned' : 'preview')
  }
  function leave() {
    if (mode === 'preview' && !anchor.current?.matches(':focus-visible')) {
      timer.current = window.setTimeout(() => setMode('closed'), 150)
    }
  }

  useLayoutEffect(() => {
    if (!open) return
    const button = anchor.current!
    const tip = bubble.current!
    const close = () => setMode('closed')
    function position() {
      const rect = button.getBoundingClientRect()
      const { clientWidth, clientHeight } = document.documentElement
      const x = rect.left + (rect.width - tip.offsetWidth) / 2
      const below = rect.bottom + 8
      const above = rect.top - tip.offsetHeight - 8
      const preferAbove = button.closest('.row') && above > 110
      const y = preferAbove || below + tip.offsetHeight > clientHeight - 8 ? above : below
      tip.style.left = Math.max(8, Math.min(x, clientWidth - tip.offsetWidth - 8)) + 'px'
      tip.style.top = Math.max(8, y) + 'px'
      if (rect.bottom < 0 || rect.top > clientHeight) close()
    }
    position()
    function scroll() {
      if (button === document.activeElement) position()
      else close()
    }
    function dismiss(e: Event) {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return
      if (e instanceof CustomEvent && e.detail === id) return
      if (e instanceof PointerEvent && (button.contains(e.target as Node) || tip.contains(e.target as Node))) return
      close()
    }
    window.addEventListener('shift-detail', dismiss)
    window.addEventListener('keydown', dismiss)
    window.addEventListener('pointerdown', dismiss)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', scroll, true)
    return () => {
      window.clearTimeout(timer.current)
      window.removeEventListener('shift-detail', dismiss)
      window.removeEventListener('keydown', dismiss)
      window.removeEventListener('pointerdown', dismiss)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', scroll, true)
    }
  }, [open, id])

  return (
    <>
      <button
        type="button"
        className={'detail ' + className}
        ref={anchor}
        aria-describedby={open ? id : undefined}
        onPointerEnter={() => window.clearTimeout(timer.current)}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' && !open) reveal() }}
        onPointerLeave={leave}
        onFocus={() => reveal()}
        onBlur={() => setMode('closed')}
        onClick={() => mode === 'pinned' ? setMode('closed') : reveal(true)}
      >
        {children}
      </button>
      {open && createPortal(
        <div
          id={id}
          className="detailPopover"
          role="tooltip"
          ref={bubble}
          onPointerEnter={() => window.clearTimeout(timer.current)}
          onPointerLeave={leave}
        >
          {detail}
        </div>,
        document.body,
      )}
    </>
  )
}
