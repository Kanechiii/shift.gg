import { expect, test, type Page } from '@playwright/test'

const list = (page: Page) => page.getByRole('region', { name: 'Habits' })
const detail = (page: Page) => page.getByRole('region', { name: 'Selected habit' })
const show = (page: Page) => page.getByRole('button', { name: 'Habits', exact: true }).click()

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await show(page)
})

test('the supported change leads with its counts and an answer for both teams', async ({ page }) => {
  await expect(list(page).getByRole('listitem').first()).toContainText('Vesper Tripwire')
  await expect(list(page).getByRole('listitem').first()).toContainText('Changed')
  await expect(detail(page)).toContainText('21 of 30 earlier casts, then 3 of 10 in the latest game')
  await expect(detail(page)).toContainText('Do not count on Site A')
  await expect(detail(page)).toContainText('If it is your team')
  await expect(detail(page).locator('.habitDot')).toHaveCount(40)
  await expect(detail(page).locator('.habitDot[data-inside]')).toHaveCount(24)
})

test('the leading habit action opens the latest change while all repeats remain available', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  const actions = detail(page).locator('.habitActions button')
  await expect(actions.first()).toHaveAccessibleName('Latest game, 7 rounds outside 5 m')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await actions.first().press('Enter')
  await expect(page.locator('#roundEvidence')).toBeFocused()
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await expect(page.getByRole('button', { name: 'Latest game, 10 casts' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Evidence type')).toHaveValue('Elsewhere')
  for (const n of [15, 16, 17, 18, 19, 20, 21]) {
    await expect(page.getByLabel('Mark round ' + n + ' 2026-11-16')).toBeVisible()
  }
  await show(page)
  await detail(page).getByRole('button', { name: 'Watch the 24 rounds within 5 m' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('24 rounds')
  await expect(page.getByLabel('Evidence type')).toHaveValue('Inside area')
})

test('every habit opens the same selection and count in Utility', async ({ page }) => {
  await list(page).getByRole('button', { name: 'Show all 15' }).click()
  await expect(list(page).getByRole('listitem')).toHaveCount(15)
  await expect(list(page).getByRole('listitem').nth(8).getByRole('button')).toBeFocused()
  for (const i of [0, 4, 9, 14]) {
    const row = list(page).getByRole('listitem').nth(i).getByRole('button')
    const name = await row.locator('.habitName b').innerText()
    const [hits, total] = (await row.locator('.habitShare span').innerText()).split(' of ')
    await row.click()
    await detail(page).getByRole('button', { name: 'Open in Utility' }).click()
    await expect(page.locator('.legend b').first()).toHaveText(hits)
    await expect(page.locator('.select[data-name=Ability] > span')).toHaveText(name.replace(/^(\S+) (.+)$/, '$1 ($2)'))
    await expect(page.getByRole('status', { name: 'Main finding' })).toContainText(i ? `${hits} of ${total} casts` : '3 of 10 casts')
    await show(page)
    await expect(list(page).getByRole('button', { pressed: true }).locator('.habitName b')).toHaveText(name)
  }
})

test('watching a habit lists exactly the rounds it counted', async ({ page }) => {
  await list(page).getByRole('listitem').nth(1).getByRole('button').click()
  await detail(page).getByRole('button', { name: 'Watch the 26 rounds' }).click()
  await expect(page.locator('#roundEvidence')).toBeFocused()
  await expect(page.getByTestId('evidence-count')).toHaveText('26 rounds')
})

test('team, side and map stay in step with the header and Utility', async ({ page }) => {
  await page.getByRole('button', { name: 'Phoenix GC', exact: true }).click()
  await page.getByRole('group', { name: 'Side' }).getByRole('button', { name: 'Attack' }).click()
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await expect(page.locator('.matchup .current')).toContainText('Phoenix GC')
  await expect(list(page).getByRole('listitem')).toHaveCount(5)
  for (const row of await list(page).getByRole('listitem').all()) await expect(row).toContainText('Forge')
  await detail(page).getByRole('button', { name: 'Open in Utility' }).click()
  await expect(page.getByLabel('Map', { exact: true })).toHaveValue('Forge')
  await expect(page.getByLabel('Side', { exact: true })).toHaveValue('attacker')
})

test('fewer matches recount every habit, and one game asks for more', async ({ page }) => {
  const share = list(page).getByRole('listitem').first().locator('.habitShare span')
  await expect(share).toHaveText('24 of 40')
  await page.getByRole('button', { name: '4 matches' }).click()
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  await boxes.nth(3).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(list(page).locator('em').filter({ hasText: 'Changed' })).toHaveCount(0)
  await page.getByRole('button', { name: '3 matches' }).click()
  await boxes.nth(2).uncheck()
  await boxes.nth(1).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('No repeated spots yet')).toBeVisible()
})

test('marks and notes survive a visit to Habits', async ({ page }) => {
  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await page.getByLabel('Mark round').first().check()
  await show(page)
  await list(page).getByRole('listitem').nth(2).getByRole('button').click()
  await expect(page.getByRole('button', { name: /Review brief 1 marked round/ })).toBeVisible()
})

for (const width of [320, 390, 768, 1440]) {
  test('habits fit and answer a tap at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await list(page).getByRole('listitem').nth(1).getByRole('button').click()
    await expect(detail(page).getByRole('heading').first()).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const small = await page.locator('.habitGrid button:visible, .habitBar button:visible').evaluateAll((all) =>
      all.filter((el) => el.getBoundingClientRect().height < 36).length)
    expect(small).toBe(0)
  })
}
