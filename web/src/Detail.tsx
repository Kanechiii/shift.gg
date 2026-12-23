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

// One label for all review filters. Portaling avoids card clipping and transform contexts.
export function ControlHint() {
  const [control, show] = useState<HTMLElement | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let wait: number | undefined
    const hide = () => {
      window.clearTimeout(wait)
      wait = undefined
      show(null)
    }
    const enter = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerType !== 'mouse') return
      const el =
        e.target instanceof Element && e.target.closest<HTMLElement>('.select[data-name], header [data-hint]')
      if (!el || (e instanceof FocusEvent && !(e.target as Element).matches(':focus-visible'))) return
      hide()
      wait = window.setTimeout(() => {
        if (el.isConnected && (el.matches(':hover') || el.matches(':focus-within'))) show(el)
      }, 260)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') hide()
    }
    function move(e: PointerEvent) {
      if (
        e.target instanceof Element &&
        e.target.closest('.select[data-name], header [data-hint]') &&
        wait === undefined
      )
        enter(e)
    }
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerover', enter)
    document.addEventListener('focusin', enter)
    document.addEventListener('keydown', key)
    const events = ['pointerout', 'focusout', 'pointerdown', 'scroll', 'resize']
    events.forEach((name) => window.addEventListener(name, hide, true))
    return () => {
      window.clearTimeout(wait)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerover', enter)
      document.removeEventListener('focusin', enter)
      document.removeEventListener('keydown', key)
      events.forEach((name) => window.removeEventListener(name, hide, true))
    }
  }, [])
  useLayoutEffect(() => {
    if (!control || !tip.current) return
    const box = control.getBoundingClientRect()
    const el = tip.current
    const bar = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    const above = box.top - el.offsetHeight - 7
    const top = above > bar + 5 && !control.closest('header') ? above : box.bottom + 7
    el.style.left =
      Math.max(
        6,
        Math.min(
          box.left + (box.width - el.offsetWidth) / 2,
          document.documentElement.clientWidth - el.offsetWidth - 6,
        ),
      ) + 'px'
    el.style.top = Math.max(4, Math.min(top, innerHeight - el.offsetHeight - 4)) + 'px'
  }, [control])
  return (
    control &&
    createPortal(
      <div ref={tip} className="controlHint" aria-hidden="true">
        {control.dataset.name ?? control.dataset.hint}
      </div>,
      document.body,
    )
  )
}
