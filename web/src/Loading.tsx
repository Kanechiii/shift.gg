import { CoverArt } from './CoverArt'
import { Disclaimer, Mark } from './Review'

// Only the status conveys information. Empty shapes never stand in for actual match data.
export function ReviewLoading() {
  return (
    <>
      <header>
        <div className="frame top">
          <div className="brand"><Mark />shift.gg</div>
          <span className="source local" role="status">Loading review…</span>
          <div className="navSkeleton shimmer" aria-hidden="true"><i /><i /><i /><i /></div>
          <i className="actionsSkeleton" aria-hidden="true" />
        </div>
      </header>
      <main className="frame" aria-busy="true">
        <div className="reviewSkeleton" aria-hidden="true">
          <div className="titleRow cover reviewCover shimmer">
            <CoverArt />
            <i className="stub short" /><i className="stub heading" /><i className="stub" />
          </div>
          <div className="reviewStage tacticalStage">
            <div className="toolbar shimmer"><i /><i /><i /><i /></div>
            <div className="card loadingFocus shimmer">
              <i className="stub short" /><i className="stub" /><i className="stub" />
            </div>
            <div className="workspace">
              <div className="card loadingMap shimmer">
                <i className="stub short" />
                <div className="mapPlaceholder" />
              </div>
              <div className="card loadingCopy shimmer">
                <i className="stub short" /><i className="stub heading" />
                <i className="stub" /><i className="stub short" />
              </div>
            </div>
          </div>
        </div>
        <Disclaimer />
      </main>
    </>
  )
}
