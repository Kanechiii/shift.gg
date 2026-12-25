import { expect, test, type Page } from '@playwright/test'

const period = (page: Page, label: string) =>
  page
    .getByRole('group', { name: 'Game period' })
    .getByRole('button', { name: new RegExp('^' + label + ', [0-9]+ casts?$') })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('switch periods at fixed scale, inspect matching evidence and preserve saved rounds', async ({
  page,
}) => {
  const plot = page.locator('svg.arena')
  const pins = plot.getByRole('button')
  const counts = page.getByTestId('evidence-count')
  await expect(pins).toHaveCount(40)
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: /Review brief/ }).click()
  await page.getByLabel('Coach note').fill('One note, both periods')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const box = await plot.getAttribute('viewBox')
  const zoomedCount = await pins.count()
  expect(zoomedCount).toBeLessThan(40)
  const summary = page.getByRole('status', { name: 'Game period summary' })
  const ring = plot.locator('g:has(>circle[r="5"])')
  const centre = await ring.getAttribute('transform')
  await period(page, 'Earlier games').press('Enter')
  await expect(summary).toHaveText('30 casts across 3 games')
  const earlierCount = await pins.count()
  expect(earlierCount).toBeGreaterThan(0)
  expect(earlierCount).toBeLessThan(zoomedCount)
  await expect(counts).toHaveText('33 rounds')
  await expect(page.locator('.metric strong')).toHaveText('70%')
  await period(page, 'Latest game').click()
  await expect(plot).toHaveAttribute('viewBox', box!)
  await expect(ring).toHaveAttribute('transform', centre!)
  await expect(summary).toHaveText('10 casts across 1 game')
  await expect(pins).toHaveCount(zoomedCount - earlierCount)
  await page.getByRole('button', { name: 'Fit map' }).click()
  await expect(pins).toHaveCount(10)
  await period(page, 'Earlier games').click()
  await expect(pins).toHaveCount(30)
  await period(page, 'Latest game').click()
  await expect(counts).toHaveText('11 rounds')
  await expect(page.locator('.metric strong')).toHaveText('30%')
  await page.getByRole('button', { name: 'Beyond 5 m 7' }).click()
  await expect(counts).toHaveText('7 rounds')
  await expect(page.locator('.eRow.row')).toHaveCount(7)
  await expect(page.locator('.eRow.row').filter({ hasText: 'Nov 16' })).toHaveCount(7)
  await page.getByRole('button', { name: 'Clear game period' }).click()
  await expect(counts).toHaveText('16 rounds')
  await expect(pins).toHaveCount(40)
  await page.getByRole('button', { name: /Review brief/ }).click()
  await expect(page.getByLabel('Coach note')).toHaveValue('One note, both periods')
  await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(1)
})

test('period controls reset after analysis changes and disappear without a valid comparison', async ({
  page,
}) => {
  await period(page, 'Latest game').click()
  await page.getByLabel('Map', { exact: true }).selectOption('Basin')
  await expect(period(page, 'All games')).toHaveAttribute('aria-pressed', 'true')
  await period(page, 'Earlier games').click()
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('33 rounds')
  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await page.getByRole('button', { name: '4 matches' }).click()
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await boxes.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('group', { name: 'Game period' })).toHaveCount(0)
  await expect(page.getByText('Distribution', { exact: true })).toBeVisible()
})

test('show the earlier range and median times beside the map and flag a moved area', async ({ page }) => {
  await page.getByText('Compare periods', { exact: true }).click()
  const trends = page.getByRole('group', { name: 'Earlier games vs latest game' })
  await expect(trends).toContainText('60–80%')
  await expect(trends).toContainText('8.8 s → 10.6 s')
  await expect(trends).toContainText('−40 pp')
  await period(page, 'Latest game').click()
  await expect(trends).toContainText('60–80%')
  await page.locator('svg.arena').getByRole('button').last().press('Enter')
  await expect(trends).toContainText('Manual area')
  await expect(trends).not.toContainText('−40 pp')
})

test('open the matching latest rounds from the variation question without a network request', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const guidance = page.getByRole('region', { name: 'Review questions' })
  const question = guidance.getByRole('button', { name: 'Outside the earlier range?' })
  await period(page, 'Earlier games').click()
  await question.click()
  await expect(guidance).toContainText('below')
  await guidance.getByRole('button', { name: 'Inspect 7 exceptions' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await expect(page.locator('.eRow.row').filter({ hasText: 'Nov 16' })).toHaveCount(7)
  await expect(period(page, 'Latest game')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('svg.arena').getByRole('button').last().press('Enter')
  await question.click()
  await expect(guidance).toContainText('Manual area')
  await expect(guidance.locator('.finding button')).toHaveCount(0)
  expect(requests).toEqual([])
})

test('the brief compares both periods on screen and on paper, even when one layer is active', async ({
  page,
}) => {
  await period(page, 'Latest game').click()
  await page.getByRole('button', { name: 'Outside the earlier range?' }).click()
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const note = 'Check coverage and compare the two rounds.'
  await page.getByLabel('Coach note').fill(note)
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    const table = view.locator('table.periodReport')
    await expect(table).toContainText('All selected games')
    const earlier = table.locator('tbody tr').first()
    const latest = table.locator('tbody tr').last()
    for (const text of ['Earlier', '21 of 30', '70%', '30 of 33', '8.8 s'])
      await expect(earlier).toContainText(text)
    for (const text of ['Latest', '3 of 10', '30%', '10 of 11', '10.6 s']) await expect(latest).toContainText(text)
    await expect(view).toContainText('−40 pp')
    await expect(view.getByTestId('marked-round')).toHaveCount(2)
  }
  await page.keyboard.press('Escape')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('print').getByRole('table')).toBeVisible()
  await expect(page.getByTestId('print')).toContainText(note)
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})

test('the brief labels exploratory results and removes stale comparisons for one game', async ({ page }) => {
  const paper = page.getByTestId('print')
  await page.locator('svg.arena').getByRole('button').last().press('Enter')
  await expect(paper).toContainText('Manual area (Exploratory)')
  await page.getByRole('button', { name: '4 matches' }).click()
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await boxes.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(paper.locator('.periodReport')).toHaveCount(0)
  await expect(paper).not.toContainText('Exploratory')
  await expect(paper).toContainText('Choose two games')
})

test('manual findings are qualified everywhere including the printed table', async ({ page }) => {
  await page.locator('svg.arena').getByRole('button').last().press('Enter')
  const q = page.locator('.finding')
  await expect(q).toContainText(/exploratory/i)
  await expect(q.locator('button')).toHaveCount(0)
  const paper = page.getByTestId('print')
  await expect(paper.locator('caption')).toContainText(/manual/i)
  await expect(paper).not.toContainText(
    /rose from|fell from|held at|Area change|recent observations were inside/,
  )
  await expect(page.locator('.trend')).not.toContainText(' pp')
})

test('mobile period counts and evidence fields are accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const latest = page.getByRole('button', { name: /Latest game.*10/ })
  await expect(latest).toBeVisible()
  await latest.click()
  await expect(page.locator('.periodRail').getByRole('status')).toHaveAccessibleName('Game period summary')
  expect(await page.locator('.periodRail').ariaSnapshot()).toContain('10 casts across 1 game')
  const row = await page.locator('.eRow.row').first().ariaSnapshot()
  for (const label of ['Side', 'Inventory', 'Cast origin']) expect(row).toContain(label)
})

test('returning to an area restores the coach note and marks without stale evidence', async ({ page }) => {
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: /Review brief/ }).click()
  await page.getByLabel('Coach note').fill('Automatic selection only')
  await page.keyboard.press('Escape')
  await page.locator('svg.arena').getByRole('button').last().press('Enter')
  const paper = page.getByTestId('print')
  await expect(paper).not.toContainText('Automatic selection only')
  await expect(page.locator('header').getByRole('button', { name: 'Return to saved selection' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore automatic area' }).click()
  await expect(paper).toContainText('Automatic selection only')
  await expect(paper.getByTestId('marked-round')).toHaveCount(1)
  await page.reload()
  await expect(paper).not.toContainText('Automatic selection only')
})

test('default headline compares the latest game separately from the fitted area', async ({ page }) => {
  await expect(page.locator('.metric strong')).toHaveText('30%')
  await expect(page.locator('.insight h2')).toContainText('Latest game')
  await expect(page.locator('svg.arena').getByRole('button')).toHaveCount(40)
})

test('notes stay with their selection even when matches are restored in another order', async ({ page }) => {
  const brief = page.getByRole('button', { name: /Review brief/ })
  await brief.click()
  await page.getByLabel('Coach note').fill('Original selection')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '4 matches' }).click()
  const first = page.getByRole('dialog').getByRole('checkbox').first()
  await first.uncheck()
  await first.check()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('print')).toContainText('Original selection')
  await page.getByLabel('Map', { exact: true }).selectOption('Basin')
  await expect(page.getByTestId('print')).not.toContainText('Original selection')
  await page.getByRole('button', { name: 'Return to saved selection' }).click()
  await expect(page.getByTestId('print')).toContainText('Original selection')
})
