import { expect, test } from '@playwright/test'

const titles = [
  ['Team', '.history h2', 'Game history'],
  ['Habits', '.habitList h2', 'Most repeated spots'],
  ['Utility', '#tacticalLinks', 'Tactical connections'],
  ['Operator', '.opIntro h2', 'Possession by map'],
  ['Compare', '#pairReview', 'Round comparison'],
] as const

for (const width of [320, 1366]) {
  test('section titles stand out without changing the evidence at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    for (const [view, selector, name] of titles) {
      await page.getByRole('button', { name: view, exact: true }).click()
      const section = page.locator('main').locator(selector)
      await expect(section).toHaveAccessibleName(name)
      await expect(section).toHaveCSS('text-transform', 'uppercase')
      expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 1), name).toBe(true)
      if (view === 'Utility') {
        await expect(page.getByRole('heading', { name: /Round evidence/ })).toHaveCSS('text-transform', 'uppercase')
        await expect(page.getByTestId('evidence-count')).toHaveCSS('text-transform', 'none')
      }
      if (view === 'Habits' || view === 'Operator') {
        await expect(page.locator('.habitText h2')).toHaveCSS('text-transform', 'none')
      }
    }
  })
}
