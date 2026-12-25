import { expect, test } from '@playwright/test'
import { finishReflow } from './reflow'

test('the backdrop holds the review in place for all four dialogs', async ({ page }) => {
  await page.goto('/')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const root = page.locator('html')
  for (const name of [/^4 matches/, /^Review guide$/, /^Jump to/, /^Review brief/]) {
    const button = page.getByRole('button', { name }).first()
    await button.focus()
    const before = await page.evaluate(() => scrollY)
    await button.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(root).toHaveCSS('overflow-y', 'hidden')
    await page.mouse.move(3, 3)
    await page.mouse.wheel(0, 400)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(root).not.toHaveCSS('overflow-y', 'hidden')
    expect(await page.evaluate(() => scrollY)).toBe(before)
    await page.evaluate(() => window.scrollTo(0, 450))
  }
})

test('both team crests stay clear of match selection at tablet widths', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  for (const width of [721, 740, 760, 761, 768, 820, 960, 961, 1101]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.locator('.reviewCover .teamBanner')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.reviewCover .artCredit')).toHaveCount(0)
    const crests = page.locator('.teamBanner .crest')
    await expect(crests).toHaveCount(2)
    await page.locator('.reviewCover .matches').click({ trial: true })
    await expect.poll(() => crests.evaluateAll(marks => {
      const filters = document.querySelector('.reviewCover .scope')!.getBoundingClientRect()
      return marks.every(mark => {
        const box = mark.getBoundingClientRect()
        return box.right <= filters.left || box.left >= filters.right || box.bottom <= filters.top
      })
    }), { message: 'Crest overlaps the filters at ' + width + 'px' }).toBe(true)
  }
})

test('zoom and point details never cover a visible cast or move the map', async ({ page }) => {
  await page.goto('/')
  for (const width of [320, 901, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await finishReflow(page)
    const map = page.locator('svg.arena')
    for (let level = 1; level <= 3; level++) {
      await page.getByRole('button', { name: 'Zoom in' }).click()
      const size = await map.boundingBox()
      await map.locator('g[tabindex]').first().focus()
      await expect(page.locator('.tooltip')).toBeVisible()
      const covered = await page.locator('.plotTag, .zoom, .tooltip').evaluateAll((ui) => {
        const pins = [...document.querySelectorAll('.arena g[tabindex] circle:last-child')]
        return ui.filter((el) => {
          const r = el.getBoundingClientRect()
          return pins.some((pin) => {
            const p = pin.getBoundingClientRect()
            return p.left < r.right && p.right > r.left && p.top < r.bottom && p.bottom > r.top
          })
        }).map((el) => el.className)
      })
      expect.soft(covered, width + 'px, zoom step ' + level).toEqual([])
      expect((await map.boundingBox())?.height).toBe(size?.height)
    }
    await page.getByRole('button', { name: 'Fit map' }).click()
  }
})

test('the keyboard cast survives pointer exit and Escape dismisses the details', async ({ page }) => {
  await page.goto('/')
  const pin = page.locator('svg.arena g[tabindex]').first()
  await pin.focus()
  const tooltip = page.locator('.tooltip')
  const label = await tooltip.innerText()
  await pin.dispatchEvent('mouseover')
  await pin.dispatchEvent('mouseout')
  await expect(tooltip).toHaveText(label)
  await page.keyboard.press('Escape')
  await expect(tooltip).toHaveCount(0)
  await expect(pin).toBeFocused()
})

test('fictional maps share a bounded amount of decoration without dropping evidence', async ({ page }) => {
  await page.goto('/')
  for (const [view, count] of [['Utility', 40], ['Compare', 38]] as const) {
    await page.getByRole('button', { name: view, exact: true }).click()
    await expect(page.locator('.arena g[tabindex]')).toHaveCount(count)
    for (const map of await page.locator('svg.arena').all()) {
      await expect(map.locator('.areaName[data-site]')).toHaveText(['Site A', 'Site B', 'Site C'])
      // Budget only fixed artwork. Additional rounds may add any number of marks.
      expect(await map.locator('.floorPlan :is(path, rect, polygon)').count()).toBeLessThanOrEqual(32)
    }
  }
})

test('switching views and periods only animates transforms and opacity', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const properties = await page.evaluate(async () => {
    const painted = new Set<string>()
    for (const selector of ['nav button:first-child', 'nav button:nth-child(2)', '.periodOptions button:last-child']) {
      await new Promise(requestAnimationFrame)
      document.querySelector<HTMLButtonElement>(selector)!.click()
      await new Promise(requestAnimationFrame)
      for (const animation of document.getAnimations()) {
        if (!(animation.effect instanceof KeyframeEffect)) continue
        for (const frame of animation.effect.getKeyframes()) {
          for (const key of Object.keys(frame)) {
            if (!['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'].includes(key)) painted.add(key)
          }
        }
      }
    }
    return [...painted]
  })
  expect(properties).toEqual([])
})

test('returning to the active view keeps the current evidence selection', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await page.getByRole('button', { name: 'Within 5 m 3', exact: true }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('3 rounds')
  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('3 rounds')
  await expect(page.getByRole('button', { name: 'Latest game, 10 casts' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.reviewCover')).toBeInViewport()
})

test('compact comparison actions and review questions fit on one line at phone widths', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await page.evaluate(() => document.fonts.ready)
  const actions = page.locator('.sectionLine button, .topics button')
  await expect(actions).toHaveCount(16)
  for (const width of [320, 375, 390, 430, 480, 600, 641, 720]) {
    await page.setViewportSize({ width, height: 780 })
    const wrapped = await actions.evaluateAll((buttons) => buttons.filter((button) => {
      const text = [...button.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
      if (!text) return false
      const range = document.createRange()
      range.selectNodeContents(text)
      return range.getClientRects().length > 1 || button.scrollWidth > button.clientWidth + 1
    }).map((button) => button.textContent))
    expect.soft(wrapped, String(width)).toEqual([])
  }
})

// Runner load and refresh rates vary. Report cadence and gate on the state of the
// rendered controls, geometry and animation lifecycle instead of a machine-specific threshold.
for (const [width, height] of [[390, 844], [1440, 940]]) {
  test('frame cadence and settling after rapid view and period changes at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await expect(page.locator('header .source')).toHaveCount(0)
    const sample = await page.evaluate(async () => {
      const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
      const timed = () => document.getAnimations().filter((a) => a.timeline === document.timeline)
      const settle = () => Promise.allSettled(timed().map((a) => a.finished))
      await document.fonts.ready
      await settle()
      const intervals: number[] = []
      const sequence = [
        ['nav', 0], ['nav', 2], ['nav', 3], ['nav', 1],
        ['.periodOptions', 1], ['.periodOptions', 2], ['.periodOptions', 0],
      ] as const
      for (let pass = 0; pass < 2; pass++) {
        for (const [group, index] of sequence) {
          const button = document.querySelectorAll<HTMLButtonElement>(group + ' button')[index]
          const start = await frame()
          button.click()
          let last = start
          do {
            const now = await frame()
            intervals.push(now - last)
            last = now
          } while (last - start < 500)
          if (!button.matches('[aria-pressed=true]')) throw new Error('Selection did not settle')
        }
      }
      await settle()
      const elapsed = intervals.reduce((sum, d) => sum + d, 0)
      intervals.sort((a, b) => a - b)
      return {
        fps: (1000 * intervals.length / elapsed).toFixed(1),
        p95: intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
        slow: intervals.filter((d) => d > 25).length,
        count: intervals.length,
        active: timed().length,
      }
    })
    console.log(`${width}px: ${sample.fps} fps, p95 ${sample.p95} ms, ${sample.slow}/${sample.count} intervals above 25 ms`)
    expect(sample.active).toBe(0)
    await expect(page.locator('.reviewCover .contours')).toHaveCount(1)
    await expect(page.locator('svg.arena g[tabindex]')).toHaveCount(40)
    await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
  })
}

test('chart lengths are accurate from the first frame during view changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.addStyleTag({ content: '.bar i, .bars { animation-play-state: paused !important }' })
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const bars = page.locator('.bars .bar i')
  await expect(bars.first()).toBeAttached()
  for (const bar of await bars.all()) {
    const delta = await bar.evaluate((el) => Math.abs(el.getBoundingClientRect().width - parseFloat(getComputedStyle(el).width)))
    expect(delta).toBeLessThan(1)
  }
})

test('the zoom buttons stay under the pointer when the cast details close', async ({ page }) => {
  await page.goto('/')
  for (const width of [390, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await finishReflow(page)
    const fit = page.getByRole('button', { name: 'Fit map' })
    await page.getByRole('button', { name: 'Zoom in' }).click()
    const map = page.locator('svg.arena')
    const offset = async () => (await fit.boundingBox())!.y - (await map.boundingBox())!.y
    const rest = await offset()
    await map.locator('g[tabindex]').first().focus()
    await expect(page.locator('.tooltip')).toBeVisible()
    expect(await offset(), width + 'px').toBeCloseTo(rest, 0)
    await fit.click()
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  }
})
