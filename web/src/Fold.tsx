import { useSyncExternalStore, type ReactNode } from 'react'

const narrow = '(max-width: 760px)'
function subscribe(notify: () => void) {
  const media = matchMedia(narrow)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

// Supporting sections start folded on phones. Wider screens show them without an extra control.
export function Fold({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const folded = useSyncExternalStore(subscribe, () => matchMedia(narrow).matches)
  if (!folded) return <><h2>{heading}</h2>{children}</>
  return (
    <details className="fold">
      <summary><h2>{heading}</h2></summary>
      {children}
    </details>
  )
}
