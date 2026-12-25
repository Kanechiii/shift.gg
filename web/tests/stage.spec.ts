import { expect, test, type Page } from '@playwright/test'

const stage = (page: Page) => page.getByRole('region', { name: 'Utility finding' })
const games = (page: Page) => stage(page).getByRole('group', { name: 'Rounds by game' })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
})

test('the finding, its rounds and the map share one dark stage in both themes', async ({ page }) => {
  await expect(stage(page).getByRole('heading', { level: 2 }).first()).toHaveText('Fewer Vesper casts came from Site A')
  await expect(stage(page).getByRole('status', { name: 'Main finding' })).toContainText(
    'The latest game had 3 of 10 inside the usual area. The three games before had 60% to 80%.')
  const paint = () => stage(page).evaluate((el) => {
    const css = getComputedStyle(el)
    return [css.backgroundColor, css.color]
  })
  const light = await paint()
  await page.getByRole('switch', { name: 'Dark mode' }).click()
  expect(await paint()).toEqual(light)
  const [text, map] = await Promise.all([games(page).boundingBox(), page.locator('.mapCard').boundingBox()])
  expect(text!.x + text!.width).toBeLessThan(map!.x)
  expect(map!.width).toBeGreaterThan(780)
  expect(map!.y + map!.height).toBeLessThanOrEqual(900)
})

test('each game is one row of round cells that opens its rounds', async ({ page }) => {
  const rows = games(page).getByRole('button')
  await expect(rows).toHaveCount(4)
  const latest = rows.last()
  await expect(latest).toHaveAccessibleName(/Inspect Nov 16.*3 of 10/)
  await expect(latest.locator('[data-state]')).toHaveCount(11)
  await expect(latest.locator('[data-state="Inside area"]')).toHaveText(['12', '13', '14'])
  await expect(latest.locator('[data-state="Elsewhere"]')).toHaveCount(7)
  await expect(latest.locator('[data-state="No observed cast"]')).toHaveCount(1)
  await latest.click()
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
  await expect(page.locator('#roundEvidence')).toBeFocused()
})

test('the map numbers the latest game by round and keeps true positions for every cast', async ({ page }) => {
  const marks = page.locator('.arena .roundMark')
  await expect(marks.locator('text')).toHaveText(['12', '13', '14', '15', '16', '17', '18', '19', '20', '21'])
  await expect(page.locator('.arena .castTarget')).toHaveCount(40)
  // Neighbouring numbers never cover each other.
  const gaps = await marks.locator('circle').evaluateAll((all) => {
    const at = all.map((el) => el.getBoundingClientRect())
    return at.flatMap((a, i) => at.slice(i + 1).map((b) =>
      Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) - a.width))
  })
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-1)
  await page.getByRole('button', { name: /^Earlier games,/ }).click()
  await expect(marks).toHaveCount(0)
  await expect(page.locator('.arena .castTarget')).toHaveCount(30)
  await page.getByRole('button', { name: /^Latest game,/ }).click()
  await expect(marks).toHaveCount(10)
  await page.getByRole('button', { name: 'Agent portraits' }).click()
  await expect(marks).toHaveCount(0)
  await expect(page.locator('.portrait').first()).toBeVisible()
})

test('a marker that moved aside still selects its recorded position', async ({ page }) => {
  const mark = page.locator('.castTarget:has(.roundMark line)').first()
  const place = await mark.getAttribute('transform')
  await mark.locator('.roundMark circle').click()
  await expect(page.locator('.plotTag')).toContainText('Manual area')
  await expect(page.locator('.arena g[data-area]')).toHaveAttribute('transform', place!)
  await expect(stage(page).getByRole('status', { name: 'Main finding' })).toContainText('Exploratory')
})

test('touch previews a numbered round before it moves the area', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.goto('/')
  const mark = page.locator('.castTarget:has(.roundMark)').last().locator('.roundMark circle')
  expect((await mark.boundingBox())!.width).toBeGreaterThanOrEqual(18)
  await mark.tap()
  await expect(page.locator('.mapGuide')).toContainText('round 21')
  await expect(page.locator('.plotTag')).toContainText('5 m radius')
  await mark.tap()
  await expect(page.locator('.plotTag')).toContainText('Manual area')
  await context.close()
})

test('the views sit in the top bar and move within thumb reach on phones', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Review views' })
  for (const width of [1440, 1024, 768]) {
    await page.setViewportSize({ width, height: 800 })
    const [bar, views] = await Promise.all([page.locator('header').boundingBox(), nav.boundingBox()])
    expect(views!.y + views!.height, 'at ' + width).toBeLessThanOrEqual(bar!.y + bar!.height + 1)
    expect(bar!.height).toBeLessThanOrEqual(64)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const views = (await nav.boundingBox())!
  expect(Math.round(views.y + views.height)).toBe(844)
  for (const button of await nav.getByRole('button').all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await page.locator('main footer').scrollIntoViewIfNeeded()
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  const end = (await page.locator('main footer').boundingBox())!
  expect(end.y + end.height).toBeLessThanOrEqual(views.y)
})

test('a phone reads the finding, map and rounds without a long scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const [said, map, tape] = await Promise.all([
    stage(page).getByRole('status', { name: 'Main finding' }).boundingBox(),
    page.locator('.arena').boundingBox(),
    games(page).boundingBox(),
  ])
  expect(said!.y).toBeLessThan(map!.y)
  expect(map!.y).toBeLessThan(tape!.y)
  expect(map!.y + map!.height).toBeLessThanOrEqual(844)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(844 * 3.4)
})

test('tablet results fill their row', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 })
  const parts = await page.locator('.workspace > *').evaluateAll((all) => all.map((el) => {
    const box = el.getBoundingClientRect()
    const end = Math.max(...[...el.querySelectorAll('*')].map((n) => n.getBoundingClientRect().bottom))
    return { top: box.top, empty: box.bottom - end }
  }))
  for (const part of parts) expect(part.empty).toBeLessThan(90)
})

test('an unchecked box looks available in dark mode', async ({ page }) => {
  await page.getByRole('switch', { name: 'Dark mode' }).click()
  const box = page.getByLabel('Mark round').first()
  const seen = await box.evaluate((el) => {
    const css = getComputedStyle(el)
    return { fill: css.backgroundColor, edge: css.borderTopColor }
  })
  expect(seen.edge).toBe('rgb(130, 151, 179)')
  expect(seen.fill).not.toBe('rgb(59, 59, 59)')
  await box.check()
  await expect(box).toBeChecked()
})

test('the interface uses one spelling', async ({ page }) => {
  await page.getByRole('button', { name: 'What should we practice first?' }).click()
  await expect(page.locator('body')).not.toContainText(/practise|centre|generalis/i)
  await expect(page.locator('.castTarget').first()).toHaveAccessibleName(/^Center on/)
})

test('choosing a player below the stage returns to the finding', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const roster = page.getByRole('region', { name: 'Lineups' })
  await expect(roster.locator('button[data-player]')).toHaveCount(10)
  await roster.locator('[data-player="Roan"]').click()
  await expect(page.locator('.leadFinding')).toBeInViewport()
  await expect(roster.locator('[data-player="Roan"]')).toHaveAttribute('aria-pressed', 'true')
})
