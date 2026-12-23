import { expect, test, type Locator, type Page } from '@playwright/test'

const views = {
  Team: 'Team overview',
  Utility: 'Utility review',
  Operator: 'Operator profile',
  Compare: 'Compare utility',
}
type View = keyof typeof views
const names = Object.keys(views) as View[]

const header = (page: Page) => page.locator('header')
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Review views' })
const tab = (page: Page, name: View) => tabs(page).getByRole('button', { name, exact: true })
const guide = (page: Page) => header(page).getByRole('button', { name: 'Review guide', exact: true })
const brief = (page: Page) => header(page).getByRole('button', { name: /^Review brief/ })

async function show(page: Page, view: View) {
  await tab(page, view).click()
  for (const name of names) await expect(tab(page, name)).toHaveAttribute('aria-pressed', String(name === view))
  await expect(page.getByRole('heading', { level: 1, name: views[view], exact: true })).toBeVisible()
}

// Visible, fully on screen, at least the WCAG 2.2 minimum target size and not covered by another layer.
async function reachable(control: Locator, where: string) {
  await expect(control, where).toBeVisible()
  await expect(control, where).toBeInViewport({ ratio: 1 })
  const box = await control.boundingBox()
  expect(Math.min(box?.width ?? 0, box?.height ?? 0), where + ' target size').toBeGreaterThanOrEqual(24)
  const clear = await control.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && el.contains(hit)
  })
  expect(clear, where + ' is not covered').toBe(true)
}

for (const width of [320, 390, 900, 901]) {
  test('review guide is discoverable from every view at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await expect(header(page).getByText('Demo', { exact: true })).toHaveCount(0)
    for (const view of names) {
      const where = view + ' at ' + width + ' px'
      await show(page, view)
      for (const name of names) await reachable(tab(page, name), where + ' · ' + name + ' tab')
      await reachable(brief(page), where + ' · Review brief')
      await reachable(guide(page), where + ' · Review guide')
      await tab(page, 'Compare').focus()
      await page.keyboard.press('Tab')
      await expect(guide(page), where + ' · guide follows the views in focus order').toBeFocused()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog', { name: 'Review guide' })
      await expect(dialog, where).toBeVisible()
      await expect(dialog).toContainText('Follow the evidence')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(tab(page, view), where + ' · view kept').toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('heading', { level: 1, name: views[view], exact: true })).toBeVisible()
    }
  })
}

for (const width of [761, 901, 1440]) {
  test('application header stays one compact row at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const bar = await header(page).boundingBox()
    expect(bar?.height ?? Infinity, 'header height').toBeLessThanOrEqual(60)
    const centres: number[] = []
    const rail = await Promise.all(names.map((name) => tab(page, name).boundingBox()))
    for (const [i, box] of rail.entries()) {
      expect(box!.x).toEqual(rail[0]!.x)
      if (i) expect(box!.y).toBeGreaterThanOrEqual(rail[i - 1]!.y + rail[i - 1]!.height)
    }
    for (const control of [guide(page), brief(page), header(page).getByRole('switch')]) {
      await expect(control).toBeVisible()
      const box = (await control.boundingBox())!
      centres.push(box.y + box.height / 2)
    }
    const spread = Math.max(...centres) - Math.min(...centres)
    expect(spread, 'actions share one row').toBeLessThanOrEqual(4)
  })
}

test('views, guide and brief hold their position across views and a growing brief at 1440 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  // The rail opens wider on hover. Its icons and the header buttons stay anchored.
  const controls = [...names.map((name) => tab(page, name).locator('svg')), guide(page), brief(page)]
  const boxes = () => Promise.all(controls.map(async (control) => (await control.boundingBox())!))
  const before = await boxes()
  const unchanged = async (where: string) => {
    const after = await boxes()
    after.forEach((box, i) => {
      for (const key of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(box[key] - before[i][key]), where + ' · control ' + i + ' · ' + key).toBeLessThanOrEqual(1)
    })
  }
  for (const view of [...names, 'Utility' as const]) {
    await show(page, view)
    await unchanged('after showing ' + view)
  }
  const marks = page.getByLabel('Mark round')
  await marks.first().check()
  await expect(brief(page).locator('b')).toHaveText('1')
  await unchanged('after marking one round')
  for (let i = 1; i < 10; i++) await marks.nth(i).check()
  await expect(brief(page).locator('b')).toHaveText('10')
  await unchanged('after marking ten rounds')
  await expect(brief(page)).toHaveAccessibleName('Review brief 10 marked rounds')
})

test('the brief keeps its title, close and print action in reach while reading on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Review brief' })
  await expect(dialog).toBeVisible()
  const body = dialog.locator('.dialogBody')
  for (const at of [0.5, 1]) {
    await body.evaluate((el, f) => el.scrollTo(0, (el.scrollHeight - el.clientHeight) * f), at)
    for (const control of [
      dialog.getByRole('heading', { name: 'Review brief', exact: true }),
      dialog.getByRole('button', { name: 'Close', exact: true }),
      dialog.getByRole('button', { name: 'Print brief', exact: true }),
    ])
      await expect(control, 'scrolled to ' + at * 100 + '%').toBeInViewport({ ratio: 1 })
  }
  const note = dialog.getByLabel('Coach note')
  await expect(note).toHaveAccessibleDescription(/0 of 700/)
  await note.fill('Fictional note')
  await expect(note).toHaveAccessibleDescription(/14 of 700/)
})

// WCAG 2.2 target size (minimum) for every visible HTML button in each view and the brief.
test('every visible button meets the 24 px minimum target size', async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const small = async (where: string) => {
      const found = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24)
          })
          .map((el) => (el.getAttribute('aria-label') || el.textContent || el.className).trim()),
      )
      expect.soft(found, where).toEqual([])
    }
    for (const view of names) {
      await show(page, view)
      await small(view + ' at ' + width + ' px')
    }
    await brief(page).click()
    await small('brief at ' + width + ' px')
    await page.keyboard.press('Escape')
  }
})

test('views, guide and brief stay in reach while reading evidence on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(tabs(page)).toBeInViewport({ ratio: 1 })
  await expect(guide(page)).toBeInViewport({ ratio: 1 })
  await expect(brief(page)).toBeInViewport({ ratio: 1 })
  // Focus moved back to earlier evidence must not sit underneath the header (WCAG 2.4.11).
  const mark = page.getByLabel('Mark round').first()
  await mark.focus()
  const bar = await header(page).boundingBox()
  const row = await mark.boundingBox()
  expect(row!.y, 'focused round starts below the header').toBeGreaterThanOrEqual(bar!.y + bar!.height)
  const y = await page.evaluate(() => window.scrollY)
  await guide(page).click()
  await expect(page.getByRole('dialog', { name: 'Review guide' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY), 'reading position kept').toBe(y)
})

test('review navigation supports keyboard exploration without changing the view until activation', async ({ page }) => {
  await page.goto('/')
  await tab(page, 'Utility').press('ArrowRight')
  await expect(tab(page, 'Operator')).toBeFocused()
  await expect(tab(page, 'Utility')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Home')
  await expect(tab(page, 'Team')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(tab(page, 'Compare')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tab(page, 'Compare')).toHaveAttribute('aria-pressed', 'true')
  await expect(tab(page, 'Compare')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Team')).toBeFocused()
  await page.keyboard.press('End')
  await expect(tab(page, 'Compare')).toBeFocused()
})

test('the first phone screen includes the finding and most of the map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByRole('region', { name: 'Review focus' })).toBeInViewport({ ratio: 1 })
  await expect(page.locator('svg.arena')).toBeInViewport({ ratio: 0.8 })
  for (const selector of ['.cover h1', '.cover .eyebrow', '.scope', '.focusText summary']) {
    const style = await page.locator(selector).evaluate((el) => {
      const css = getComputedStyle(el)
      return [parseFloat(css.fontSize), Number(css.fontWeight)]
    })
    expect(style[0]).toBeGreaterThanOrEqual(12)
    expect(style[1]).toBeGreaterThanOrEqual(450)
  }
})

test('view changes animate the artwork, keep the controls stable and settle with either motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect(page).toHaveTitle('shift.gg — Match review')
  await expect(page.locator('.brand')).toHaveText('shift.gg')
  await show(page, 'Team')
  const art = page.locator('.contours svg')
  await expect(art).toHaveCSS('animation-name', 'sg-drift')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await show(page, 'Utility')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
  await expect(art).toHaveCSS('animation-name', 'sg-drift')
  await expect(tabs(page).locator('button').first()).toHaveCSS('transition-duration', '0s')
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.timeline === document.timeline).length)).toBe(0)
})

test('the first frame keeps the headline, finding and brief at full contrast', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  // Freeze the opening frame without depending on processor speed or the display refresh rate.
  await page.addStyleTag({
    content: '.metric, .findingCopy, .reviewCover h1, dialog[open] { animation-play-state: paused !important }',
  })
  await show(page, 'Team')
  await show(page, 'Utility')
  for (const selector of ['.reviewCover h1', '.metric', '.findingCopy']) {
    await expect(page.locator(selector).first()).toHaveCSS('opacity', '1')
  }
  await brief(page).click()
  await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1')
})
