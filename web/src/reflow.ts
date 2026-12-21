import { useLayoutEffect, useRef, type RefObject } from 'react'

// Track stable regions, never individual casts or chart values. Offsets describe the destination
// even during an interrupted transform. Read every position before starting any writes.
const groups = [
  '.scope', '.toolbar > .select', '.reset', '.lineups', '.jumpLinks', '.coachFocus',
  '.mapCard', '.insight', '.teamTotals', '.op', '.group', '.flowButtons', '.practiceTopic',
  '.topics', '.finding', '.evidenceActions',
].join(',')
type Position = { left: number; top: number; width: number; height: number }
function position(el: HTMLElement): Position {
  let left = 0
  let top = 0
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft
    top += node.offsetTop
  }
  return { left, top, width: el.offsetWidth, height: el.offsetHeight }
}

export function useReflow(container: RefObject<HTMLElement | null>, view: string) {
  const last = useRef(new Map<HTMLElement, Position>())
  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const quiet = matchMedia('(prefers-reduced-motion: reduce)')
    const running = new Map<HTMLElement, Animation>()
    function stop() {
      running.forEach((motion) => motion.cancel())
      running.clear()
    }
    function layout() {
      const elements = root!.querySelectorAll<HTMLElement>(groups)
      const measured = new Map(Array.from(elements, (el) => [el, position(el)]))
      const from = last.current
      last.current = measured
      if (quiet.matches) return
      const currentY = window.scrollY
      for (const [el, next] of measured) {
        const prev = from.get(el)
        if (!prev || !next.width || !prev.width || next.top > currentY + innerHeight ||
            next.top + next.height < currentY) continue
        const dx = prev.left - next.left
        const dy = prev.top - next.top
        if (Math.hypot(dx, dy) < 5 && Math.abs(prev.width - next.width) < 10) continue
        // A long jump across a breakpoint gets a short glide at the new location.
        // Never carry a control across another panel or scale the evidence.
        const ratio = Math.min(1, 44 / Math.max(1, Math.hypot(dx, dy)))
        const left = Math.max(-next.left, Math.min(innerWidth - next.left - next.width, dx * ratio))
        const top = dy * ratio
        const scale = Math.min(1, Math.max(.965, prev.width / next.width))
        const transform = `translate(${left}px,${top}px) scaleX(${scale})`
        running.get(el)?.cancel()
        const motion = el.animate([
          { transform, opacity: ratio < 1 ? .74 : 1 },
          { transform: 'none', opacity: 1 },
        ], { id: 'reflow', duration: 280, easing: 'cubic-bezier(.16,.8,.2,1)' })
        running.set(el, motion)
        motion.onfinish = () => running.delete(el)
      }
    }
    layout()
    // Browser resize events are coalesced before paint. No animation loop while idle.
    window.addEventListener('resize', layout)
    quiet.addEventListener('change', stop)
    return () => {
      window.removeEventListener('resize', layout)
      quiet.removeEventListener('change', stop)
      stop()
    }
  }, [container, view])
}
