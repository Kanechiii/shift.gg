import type { Page } from '@playwright/test'

// Resize events run before paint. Read final positions after the dashboard's layout
// transforms finish, without waiting on the scroll timeline or disabling animations.
export function finishReflow(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    const animations = document.getAnimations().filter((a) => a.id === 'reflow')
    await Promise.allSettled(animations.map((a) => a.finished))
    return animations.length
  })
}
