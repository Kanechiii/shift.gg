/// <reference types="vite/client" />
import { useState } from 'react'
import splash from './splash.webp?inline'
import illustration from './cover.webp?inline'

// The illustration is decorative. Its decode must never gate the controls or the data.
export function CoverArt({ duel = false }: { duel?: boolean }) {
  const [state, setState] = useState<'pending' | 'ready' | 'failed'>('pending')
  if (state === 'failed') return null
  const ready = state === 'ready'
  return (
    <div className={ready ? 'coverArt' : 'coverArt shimmer'} aria-hidden="true">
      <img
        src={duel ? splash : illustration}
        alt=""
        decoding="async"
        onLoad={(event) => {
          event.currentTarget.decode().then(() => setState('ready'), () => setState('failed'))
        }}
        onError={() => setState('failed')}
      />
    </div>
  )
}
