import { expect, test, type Page } from '@playwright/test'

const card = (page: Page) => page.getByRole('region', { name: 'Operator position and timing' })
const count = (page: Page) => page.getByTestId('evidence-count')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
})

test('the Operator view leads with where, when and who', async ({ page }) => {
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('10 of 14 Operator eliminations came from Site A')
  await expect(card(page)).toContainText('9 of those 10 came in the first 20 s after buying ended.')
  await expect(card(page).locator('.habitDot')).toHaveCount(14)
  await expect(card(page).locator('.habitDot[data-inside]')).toHaveCount(10)
  await expect(card(page).getByRole('group', { name: 'Operator carriers' }).getByRole('button').first())
    .toHaveAccessibleName(/Vesper\s*12 of 14 rounds/)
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

for (const width of [320, 390, 768, 1440]) {
  test('Operator position fits at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const clipped = await card(page).locator('button, h2, h3, p, strong').evaluateAll((all) =>
      all.filter((el) => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline').length)
    expect(clipped).toBe(0)
    const small = await card(page).locator('button').evaluateAll((all) =>
      all.filter((el) => el.getBoundingClientRect().height < 44).length)
    expect(small).toBe(0)
  })
}
