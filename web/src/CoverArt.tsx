/// <reference types="vite/client" />
import { useState } from 'react'
import illustration from './cover.webp?inline'

// The illustration is decorative. Its decode must never gate the controls or the data.
export function CoverArt({ credit = false }: { credit?: boolean }) {
  const [state, setState] = useState<'pending' | 'ready' | 'failed'>('pending')
  if (state === 'failed') return null
  const ready = state === 'ready'
  return (
    <>
      <div className={ready ? 'coverArt' : 'coverArt shimmer'} aria-hidden="true">
        <img
          src={illustration}
          alt=""
          decoding="async"
          onLoad={(event) => {
            event.currentTarget.decode().then(() => setState('ready'), () => setState('failed'))
          }}
          onError={() => setState('failed')}
        />
      </div>
      {credit && ready && <span className="artCredit">Original concept art</span>}
    </>
  )
}
