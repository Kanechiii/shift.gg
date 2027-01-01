import { expect, test, type Page } from '@playwright/test'

const trigger = (page: Page) => page.getByRole('button', { name: /^Jump to/ })
const search = (page: Page) => page.getByRole('combobox', { name: 'Find a destination' })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Jump to', exact: true })

test('quick navigation finds the current evidence without clearing the period or marks', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await page.getByLabel('Mark round').first().check()
  await page.keyboard.press('Control+k')
  await expect(search(page)).toBeFocused()
  await search(page).fill('evid')
  await expect(panel(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('#roundEvidence')).toBeFocused()
  await expect(page.locator('#roundEvidence')).toBeInViewport()
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
  await expect(page.getByLabel('Mark round').first()).toBeChecked()
  await trigger(page).click()
  await search(page).fill('brief')
  await expect(panel(page).getByRole('option', { selected: true })).toHaveText('Review brief')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Review brief' })).toBeVisible()
  await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(1)
  await page.getByLabel('Coach note').fill('Fictional note')
  await page.keyboard.press('Control+k')
  await expect(page.getByLabel('Coach note')).toHaveValue('Fictional note')
  await expect(panel(page)).toHaveCount(0)
})

test('the destination menu supports empty results, arrow keys and Escape on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await search(page).fill('unavailable')
  await expect(panel(page).getByRole('status')).toContainText('No destinations')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(search(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger(page)).toBeFocused()
  await trigger(page).click()
  await expect(search(page)).toHaveValue('')
  await page.keyboard.press('ArrowUp')
  await expect(panel(page).getByRole('option', { selected: true })).toBeInViewport()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page).getByRole('option', { selected: true })).toBeInViewport()
  await search(page).fill('operator')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Operator', exact: true })).toBeFocused()
  await trigger(page).click()
  await panel(page).getByRole('option', { name: 'Possession results' }).click()
  await expect(page.locator('#reviewDetails')).toBeFocused()
  await trigger(page).click()
  await panel(page).getByRole('option', { name: 'Team overview' }).click()
  await trigger(page).click()
  await expect(panel(page).getByRole('option', { name: /evidence|questions|results/i })).toHaveCount(0)
  await expect(panel(page).getByRole('option', { name: 'Utility review' })).toBeVisible()
  expect(await panel(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('each view has a distinct decorative trace and the moving parts leave text and focus intact', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const tracings = new Set<string>()
  for (const view of ['Utility', 'Team', 'Habits', 'Operator', 'Compare']) {
    const button = page.getByRole('button', { name: view, exact: true })
    await button.click()
    const art = page.locator('.contours')
    await expect(art).toHaveAttribute('aria-hidden', 'true')
    await expect(art).toHaveCSS('pointer-events', 'none')
    await expect(art.locator('.lightPass')).toHaveCSS('animation-name', 'sg-light')
    const path = await art.locator('svg path').first().getAttribute('d')
    expect(path).toBeTruthy()
    tracings.add(path!)
    await expect(button).toBeFocused()
    await expect(page.locator('.reviewCover h1')).toHaveCSS('opacity', '1')
  }
  expect(tracings.size).toBe(5)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await trigger(page).click()
  await expect(panel(page)).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.timeline === document.timeline).length)).toBe(0)
})

test('the header stays clear during a smooth evidence jump', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const progress = () => page.locator('header').evaluate((el) => {
    const transform = getComputedStyle(el, '::after').transform
    return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).a
  })
  await page.evaluate(() => { document.addEventListener('scroll', () => { document.body.dataset.frames = String(Number(document.body.dataset.frames || 0) + 1) }) })
  expect(await progress()).toBe(0)
  await trigger(page).click()
  await panel(page).getByRole('option', { name: 'Round evidence' }).click()
  await expect(page.locator('#roundEvidence')).toBeFocused()
  expect(await progress()).toBe(0)
  await expect.poll(() => page.evaluate(() => Number(document.body.dataset.frames || 0))).toBeGreaterThan(1)
  await expect(page.locator('#roundEvidence')).toBeInViewport()
  const top = await page.locator('#roundEvidence').boundingBox()
  const bar = await page.locator('header').boundingBox()
  expect(top!.y).toBeGreaterThanOrEqual(bar!.height)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await progress()).toBe(0)
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(progress).toBe(0)
})

test('the header action includes its displayed shortcut and stays clear of adjacent controls', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 381, 761, 811, 981, 1061, 1201, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    const action = page.locator('header .jumpTrigger')
    const key = action.locator('kbd')
    const caption = (await key.isVisible()) ? 'Jump to ' + await key.innerText() : 'Jump to'
    await expect(action).toHaveAccessibleName(caption)
    const fits = await page.locator('header').evaluate((header) => {
      const boxes = [...header.querySelectorAll('button, .brand, .source')].map((el) => el.getBoundingClientRect())
      return boxes.every((a, index) => a.left >= 0 && a.right <= header.clientWidth + header.getBoundingClientRect().left &&
        boxes.slice(index + 1).every((b) => a.right <= b.left || b.right <= a.left || a.top >= b.bottom || b.top >= a.bottom))
    })
    expect(fits, 'header controls at ' + width).toBe(true)
  }
})

test('the desktop review shares one inset from the header through the evidence', async ({ page }) => {
  await page.goto('/')
  const insets = await page.evaluate(() =>
    ['.reviewCover', '.mapCard .cardHead', '.periodRail', '.insight', '.evTitle', '.roundDeck', '.gameStrip'].map(
      (selector) => getComputedStyle(document.querySelector(selector)!).paddingLeft,
    ),
  )
  expect(new Set(insets).size).toBe(1)
})

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, viewport: { width: 640, height: 320 } })

  test('a short screen can reach the match picker and return to the same review', async ({ page }) => {
    await page.goto('/')
    await trigger(page).tap()
    await panel(page).getByRole('option', { name: 'Select matches' }).tap()
    await expect(page.getByRole('dialog', { name: 'Select matches' })).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Utility review', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
})

test('an evidence jump cannot take focus back from a later map selection', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  // Move focus after the evidence renders but before the next animation frame.
  // A deferred jump would steal the following Enter key from the selected cast.
  const focus = await page.locator('.insight .exception').evaluate(async (action: HTMLButtonElement) => {
    action.click()
    await Promise.resolve()
    const pin = document.querySelector<SVGGElement>('.castTarget')!
    pin.focus({ preventScroll: true })
    await new Promise(requestAnimationFrame)
    return document.activeElement === pin
  })
  expect(focus).toBe(true)
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await page.keyboard.press('Enter')
  await expect(page.locator('.insight')).toContainText('Exploratory')
  await expect(page.locator('.insight .exception')).toHaveCount(0)
})

test('shortcuts reveal self-scouting, practice and comparison without changing the sample', async ({ page }) => {
  await page.goto('/')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const jump = async (query: string) => {
    await trigger(page).click()
    await search(page).fill(query)
    await expect(panel(page).getByRole('option')).toHaveCount(1)
    await search(page).press('Enter')
  }
  await page.getByLabel('Connection area').selectOption('Site A')
  await page.getByRole('button', { name: 'Earlier timeline' }).click()
  await page.getByRole('button', { name: 'Next linked rounds' }).click()
  await page.getByRole('button', { name: 'Collapse connections' }).click()
  await jump('self scout')
  await expect(page.getByRole('button', { name: 'Self-scout', exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: 'Self-scout evidence' })).toContainText('21 of 30 located')
  await jump('tactical connections')
  await expect(page.getByLabel('Connection area')).toHaveValue('Site A')
  await expect(page.getByRole('button', { name: 'Earlier timeline' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Previous linked rounds' })).toBeEnabled()
  await page.locator('#practicePlan').click()
  await expect(page.getByRole('button', { name: 'Open practice pair' })).toBeHidden()
  await jump('practice plan')
  await expect(page.getByRole('button', { name: 'Open practice pair' })).toBeVisible()
  await expect(page.locator('#practicePlan')).toBeFocused()
  await jump('round comparison')
  await expect(page.locator('#pairReview')).toBeFocused()
  await expect(page.locator('.pairMap')).toHaveCount(2)
  await page.getByRole('button', { name: 'Matched timing' }).click()
  await jump('round comparison')
  await expect(page.locator('.pairFacts')).toContainText('23.5 m apart')
  await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
})

test('navigation offers the playlist only with marks and opens it with keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await trigger(page).click()
  await expect(panel(page).getByRole('option', { name: 'Review playlist' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByLabel('Mark round').first().check()
  await page.keyboard.press('Control+k')
  await search(page).fill('playlist')
  await expect(panel(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  const close = page.getByRole('button', { name: 'Close playlist' })
  await expect(close).toBeFocused()
  await expect(close).toBeInViewport()
  await expect(page.getByRole('region', { name: 'Review playlist' })).toContainText('0 of 1 reviewed')
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Mark round').first()).toBeChecked()
})

test('a jump to the Operator matrix keeps its filters, with no utility-only destinations', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await trigger(page).click()
  await expect(panel(page).getByRole('option', { name: /Self-scout|Round comparison|Practice plan/ })).toHaveCount(0)
  await search(page).fill('location and timing')
  await expect(panel(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  const toggle = page.getByRole('button', { name: 'Location and timing by agent' })
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const agent = page.getByLabel('Agent at elimination')
  await agent.selectOption('Vesper')
  const inventory = page.getByLabel('Team inventory at buy end')
  await inventory.selectOption('with')
  await trigger(page).click()
  await panel(page).getByRole('option', { name: 'Location and timing by agent' }).click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(agent).toHaveValue('Vesper')
  await expect(inventory).toHaveValue('with')
})

test('opening a phone section admits the next Tab while the animation is running', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  for (const [summary, control] of [
    ['#practicePlan', '.practiceRounds .pairTiming'],
    ['.periodCompare > summary', '.trendDetails > summary'],
    ['#briefFocus', '[aria-label="Brief topic"]'],
  ]) {
    await page.locator(summary).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.locator(control)).toBeFocused()
  }
})
