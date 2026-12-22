import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { referenceEnabled } from './reference'

test.use({ serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' })

test('authorized local review supports contrasting marked rounds and an unavailable ability', async ({
  page,
}) => {
  test.skip(!referenceEnabled(process.env), 'Requires the explicit local verifier')
  test.setTimeout(120000)
  const service = spawn(
    process.env.SCOUT_PYTHON!,
    ['-m', 'scout.serve', '--no-browser', '--port', '0'],
    { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] },
  )
  let blocked = false
  try {
    const lines = createInterface({ input: service.stdout })
    const first = await lines[Symbol.asyncIterator]().next()
    const url = String(first.value).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    if (!url) throw Error('Local review failed to open')
    const allowed = new Set([url, url + 'catalog.json', url + 'selection.json'])
    await page.context().route('**/*', (route) => {
      if (allowed.has(route.request().url())) return route.continue()
      blocked = true
      return route.abort()
    })
    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'Choose matches' })).toBeVisible()
    await page.getByRole('button', { name: 'Load 4 matches' }).click()
    await expect(page.locator('header')).toContainText('Local data', { timeout: 90000 })
    await expect(page.getByRole('button', { name: 'Change sample' })).toBeVisible()
    await expect(page.getByLabel('Ability', { exact: true })).toHaveValue(/shear/)
    await expect(page.locator('.scaleLabel')).toHaveText('10 m grid')
    await expect(page.locator('svg.arena .floorPlan, svg.arena .areaName')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Cast timing' })).toBeVisible()
    await page.getByRole('button', { name: 'Team', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Team totals' })).toBeVisible()
    await page.getByRole('button', { name: 'Utility', exact: true }).click()
    expect(await page.locator('.squad button').count() === 10).toBe(true)
    expect(await page.locator('.playerPhoto').count() === 0).toBe(true)
    await page.getByRole('button', { name: 'Agent portraits' }).click()
    const pins = page.locator('svg.arena').getByRole('button')
    const total = await pins.count()
    const period = page.getByRole('group', { name: 'Game period' })
    await period.getByRole('button', { name: 'Earlier games' }).click()
    const earlier = await pins.count()
    await period.getByRole('button', { name: 'Latest game' }).click()
    const latest = await pins.count()
    expect(earlier > 0 && latest > 0 && earlier + latest === total).toBe(true)
    await expect(page.locator('svg.arena .floorPlan, svg.arena .areaName')).toHaveCount(0)
    await page.getByRole('button', { name: 'Outside the earlier range?' }).click()
    await expect(page.locator('.finding strong')).not.toBeEmpty()
    await page.getByRole('button', { name: 'When were casts recorded?' }).click()
    await page.getByRole('button', { name: 'Review timing' }).click()
    await expect(page.getByRole('button', { name: 'Clear time filter' })).toBeVisible()
    await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
    const chosen = await page.getByRole('dialog').getByTestId('marked-round').allTextContents()
    expect(chosen).toHaveLength(2)
    expect(chosen[0]).toContain('Inside area')
    expect(chosen[1]).toContain('Elsewhere')
    await page.getByLabel('Coach note').fill('Compare these two rounds in the recorded games.')
    await page.keyboard.press('Escape')
    await page.emulateMedia({ media: 'print' })
    const paper = page.getByTestId('print')
    await expect(paper).toBeVisible()
    await expect(paper).toContainText('Local data. Keep private')
    await expect(paper.locator('.periodReport tbody tr')).toHaveCount(2)
    await expect(paper).toContainText('Team summary')
    await expect(paper).toContainText('When were casts recorded?')
    await expect(paper.getByTestId('marked-round')).toHaveCount(2)
    expect(await paper.getByTestId('marked-round').allTextContents()).toEqual(chosen)
    expect((await page.pdf({ format: 'A4' })).length).toBeGreaterThan(5000)
    await page.emulateMedia({ media: 'screen' })
    await page.getByRole('button', { name: 'Compare', exact: true }).click()
    await expect(page.getByText('Small sample', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Operator', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Possession results' })).toBeVisible()
    await page.getByRole('button', { name: 'Haven attack' }).click()
    await expect(page.getByText(/Previous ability unavailable/)).toBeVisible()
    await expect(page.getByLabel('Ability', { exact: true })).toHaveValue('')
    await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(0)
    expect(blocked).toBe(false)
  } finally {
    service.kill()
  }
})
