import { useId, useSyncExternalStore } from 'react'
import { stillMotion } from './reflow'

// The picker and a hidden review can coexist. Share only appearance for this document.
const listeners = new Set<() => void>()
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
const isDark = () => document.documentElement.dataset.theme === 'dark'

// Animate one translucent layer. Keep the dashboard live and the chart geometry fixed.
function waveFrom(button: HTMLButtonElement) {
  document.querySelector('.themeWave')?.remove()
  if (!button.animate || stillMotion() || matchMedia('(forced-colors: active)').matches) return

  const bounds = button.getBoundingClientRect()
  const x = bounds.left + bounds.width / 2
  const y = bounds.top + bounds.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const wave = document.createElement('div')
  wave.className = 'themeWave'
  wave.setAttribute('aria-hidden', 'true')
  wave.style.left = x + 'px'
  wave.style.top = y + 'px'
  wave.style.width = 2 * radius + 'px'
  document.body.append(wave)
  const animation = wave.animate(
    [{ transform: 'scale(.01)', opacity: .2 }, { transform: 'scale(1)', opacity: 0 }],
    { duration: 420, easing: 'cubic-bezier(.16,.64,.32,1)', fill: 'both' },
  )
  animation.onfinish = animation.oncancel = () => wave.remove()
}

function switchTheme(button: HTMLButtonElement) {
  waveFrom(button)
  const root = document.documentElement
  root.dataset.theme = isDark() ? 'light' : 'dark'
  const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (bar) bar.content = getComputedStyle(root).getPropertyValue('--sg-surface-0').trim()
  listeners.forEach((notify) => notify())
}

export function ThemeToggle({ hint = true }: { hint?: boolean }) {
  const dark = useSyncExternalStore(subscribe, isDark)
  const mask = useId()
  return (
    <button
      type="button"
      className="themeToggle"
      role="switch"
      aria-label="Dark mode"
      aria-checked={dark}
      title={!hint ? undefined : dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={(event) => switchTheme(event.currentTarget)}
    >
      <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
        <mask id={mask}>
          <rect width="24" height="24" fill="white" />
          <circle className="eclipse" cx="16" cy="8" r="7.5" fill="black" />
        </mask>
        <g mask={'url(#' + mask + ')'}>
          <circle className="orb" cx="12" cy="12" r="9" fill="currentColor" />
        </g>
        <path className="rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          d="M12 2v1.5M12 20.5V22M2 12h1.5M20.5 12H22M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1" />
      </svg>
    </button>
  )
}
