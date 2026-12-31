import { expect, test, type Page } from '@playwright/test'

const card = (page: Page) => page.getByRole('region', { name: 'Operator position and timing' })
const count = (page: Page) => page.getByTestId('evidence-count')

async function onlyMatch(page: Page, day: number) {
  await page.getByRole('button', { name: /4 matches/ }).click()
  for (const date of [2, 6, 12, 16]) {
    if (date !== day) await page.getByRole('checkbox', { name: new RegExp('Nov ' + date + ',') }).uncheck()
  }
  await page.getByRole('button', { name: 'Done', exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
})

test('the Operator view leads with where, when and who', async ({ page }) => {
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('10 of 14 Operator eliminations came from Site A')
  await expect(card(page)).toContainText('9 of those 10 came in the first 20 s after buying ended.')
  await expect(card(page)).toContainText('14 of 44 readable rounds')
  await expect(card(page)).toContainText('10 rounds at this spot')
  await expect(card(page).locator('.habitDot')).toHaveCount(14)
  await expect(card(page).locator('.habitDot[data-inside]')).toHaveCount(10)
  await expect(card(page).getByRole('group', { name: 'Operator carriers' }).getByRole('button').first())
    .toHaveAccessibleName(/Vesper\s*12 of 14 rounds/)
})

test('one Basin attack elimination opens its round without claiming a pattern', async ({ page }) => {
  await onlyMatch(page, 2)
  await page.getByLabel('Map', { exact: true }).selectOption('Basin')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  const panel = card(page)
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('1 Operator elimination at Site A')
  await expect(panel).toContainText('7.6 s after buying ended.')
  await expect(panel).toContainText('1 of 11 readable rounds')
  await expect(panel).toContainText('Small sample')
  await expect(panel.locator('.habitDot')).toHaveCount(1)
  await expect(panel.locator('.castArea')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Watch the round' }).click()
  await expect(count(page)).toHaveText('1 round')
  await expect(page.locator('.roundPane')).toContainText('7.6 s after buy')
})

test('a timing tie opens both bands without choosing a winner', async ({ page }) => {
  await onlyMatch(page, 6)
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await expect(card(page)).toContainText('20 to <40 s and 40 s or more tied at 1 of 2 each')
  await card(page).getByRole('button', { name: 'Compare tied times' }).click()
  await expect(count(page)).toHaveText('2 rounds')
  await card(page).getByRole('button', { name: /^40 s or more/ }).click()
  await expect(count(page)).toHaveText('1 round')
})

test('each number opens exactly its rounds', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Watch the 10 rounds' }).click()
  await expect(page.locator('#roundEvidence')).toBeFocused()
  await expect(count(page)).toHaveText('10 rounds')
  await expect(page.locator('.roundPane')).toContainText('Vesper')
  await expect(page.locator('.roundPane')).toContainText('s after buy')
  await card(page).getByRole('button', { name: /^Vesper/ }).click()
  await expect(count(page)).toHaveText('12 rounds')
  await card(page).getByRole('button', { name: /^40 s or more/ }).click()
  await expect(count(page)).toHaveText('1 round')
})

test('map, side and team changes recount the card', async ({ page }) => {
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await expect(card(page)).toContainText('Meridian attack')
  await expect(card(page)).toContainText('Small sample')
  await expect(card(page)).toContainText('Too few eliminations to plan around')
})

test('Operator matrix filters the agent at elimination and opens the exact time window', async ({ page }) => {
  const panel = card(page)
  const toggle = panel.getByRole('button', { name: 'Location and timing by agent' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.press('Enter')
  const matrix = panel.getByRole('table', { name: 'Operator eliminations by location and time' })
  await expect(panel).toContainText('14 eliminations in 14 rounds')
  await panel.getByLabel('Agent at elimination').selectOption('Vesper')
  await expect(panel.getByRole('group', { name: 'Operator carriers' })).toContainText('12 of 14')
  await expect(matrix.getByRole('button', { name: /^Site A, Under 20 s/ })).toHaveAccessibleName(/90%, 9 of 10 eliminations in 9 rounds/)
  await expect(matrix.getByRole('button', { name: /^Site A, 40 s or more/ })).toBeDisabled()
  await panel.getByLabel('Team inventory at buy end').selectOption('with')
  await matrix.getByRole('button', { name: /^Site A, 20 to <40 s/ }).click()
  await expect(page.locator('#roundEvidence')).toBeFocused()
  await expect(count(page)).toHaveText('1 round')
  await expect(page.locator('.roundPane')).toContainText('31.3 s after buy')
  await expect(page.getByRole('button', { name: /Clear evidence group, .*Site A.*Vesper.*With Operator/ })).toBeVisible()
})

for (const width of [320, 390, 768, 1440]) {
  test('Operator position fits at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await card(page).getByRole('button', { name: 'Location and timing by agent' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const clipped = await card(page).locator('button, h2, h3, p, strong').evaluateAll((all) =>
      all.filter((el) => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline').length)
    expect(clipped).toBe(0)
    const small = await card(page).locator('button').evaluateAll((all) =>
      all.filter((el) => el.getBoundingClientRect().height < 44).length)
    expect(small).toBe(0)
  })
}
