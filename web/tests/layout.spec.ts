import { expect, test, type Page } from '@playwright/test'
import { ask } from './ask'

async function layout(page: Page, width: number) {
  const errors = await page.evaluate((w) => {
    const out: string[] = []
    if (document.documentElement.scrollWidth > w) out.push('page')
    for (const el of document.querySelectorAll<HTMLElement>(
      'header,.card,.gridrow,.flowButtons,.finding,dialog,button,.evTitle,.topicDecks,.trend,.periodRail,.periodOptions,.briefRows,.briefRounds,.titleRow,.scope,.roundCard,.roundDeck,.roundPane,.filters,.plot,.practiceRounds,.loadoutRate',
    )) {
      const b = el.getBoundingClientRect()
      if (!b.width || !b.height) continue
      // Game cards and phone flashcards scroll sideways on purpose. Their contents must still fit.
      if (el.closest('.gameStrip, .topics')) {
        if (el.scrollWidth > el.clientWidth + 2) out.push('scrolled ' + el.className)
        continue
      }
      if (b.left < -1 || b.right > w + 1 || el.scrollWidth > el.clientWidth + 2)
        out.push((el.className || el.tagName) + ' ' + el.clientWidth + '/' + el.scrollWidth)
    }
    return [...new Set(out)]
  }, width)
  expect.soft(errors, 'at ' + width + ' px').toEqual([])
}

for (const width of [320, 375, 440, 600, 760, 761, 820, 900, 981, 1024, 1280, 1440]) {
  test('all views fit and controls are reachable at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    if (width >= 761) await expect(page.locator('.viewRail nav button > svg:visible')).toHaveCount(5)
    for (const tab of ['Team', 'Habits', 'Utility', 'Operator', 'Compare']) {
      const button = page.getByRole('button', { name: tab, exact: true })
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await layout(page, width)
      if (tab === 'Utility') {
        for (const name of width <= 760 ? ['Cast timing', 'Practice topic'] : [])
          await page.getByRole('region', { name }).locator('summary').click()
        await layout(page, width)
        await page.getByRole('button', { name: 'Open practice pair' }).click()
        await layout(page, width)
        await ask(page, 'How did loadouts compare?')
        await page.getByRole('button', { name: 'Check known inventory' }).click()
        await expect(page.getByTestId('evidence-count')).toHaveText('42 rounds')
        await layout(page, width)
        await page.getByRole('button', { name: /^Latest game, 10 casts$/ }).click()
        await ask(page, 'Outside the earlier range?')
        await layout(page, width)
        await page.getByRole('button', { name: 'Inspect 7 exceptions' }).click()
        await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
        await layout(page, width)
        await ask(page, 'What changed?')
        await page.getByRole('button', { name: 'Review exceptions' }).click()
        await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
        await layout(page, width)
      }
    }
    await page.getByRole('button', { name: 'Review brief' }).click()
    await layout(page, width)
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}

test('the original illustration and typeface load directly from the offline build', async ({ page }) => {
  await page.goto('/')
  expect(
    await page.locator('.floorPlan image').evaluate(async (node) => {
      const image = new Image()
      image.src = node.getAttribute('href') ?? ''
      if (!image.src.startsWith('data:image/webp;base64,')) return false
      await image.decode()
      await document.fonts.ready
      return image.naturalWidth > 300 && image.naturalHeight > 100 && document.fonts.check('14px Inter')
    }),
  ).toBe(true)
})

test('guide, origin legend, evidence filters, pagination and compare callouts work', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Review guide', 'How locations work', 'How counts work']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('Follow the evidence')
    await page.getByRole('button', { name: 'Back to review' }).click()
  }
  const n = page.getByTestId('evidence-count')
  await page.getByRole('button', { name: /Within 5 m 24/ }).click()
  await expect(n).toHaveText('24 rounds')
  await expect(page.locator('.roundCard')).toHaveCount(24)
  await page.getByRole('button', { name: /Beyond 5 m 16/ }).click()
  await expect(n).toHaveText('16 rounds')
  await page.getByRole('button', { name: 'Review rounds' }).click()
  await expect(n).toHaveText('44 rounds')
  await expect(page.locator('.roundCard')).toHaveCount(22)
  await page.getByRole('button', { name: 'Show more rounds' }).click()
  await expect(page.locator('.roundCard')).toHaveCount(44)
  await expect(page.locator('.roundFace').nth(22)).toBeFocused()
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await page.getByRole('button', { name: '2 unknown', exact: true }).click()
  await expect(n).toHaveText('2 rounds')
  await page.getByLabel('Evidence type').selectOption('Inside area')
  await expect(n).toHaveText('0 rounds')
  await page.getByRole('button', { name: 'Clear evidence filters' }).click()
  await expect(n).toHaveText('44 rounds')
  const group = page.locator('.group').first()
  await group.getByRole('button', { name: /Coverage/ }).click()
  await expect(n).toHaveText('14 rounds')
  await group.getByRole('button', { name: /Within 5 m/ }).click()
  await expect(n).toHaveText('8 rounds')
  await group.getByRole('button', { name: /Inspect Nov 2/ }).click()
  await expect(n).toHaveText('3 rounds')
  await page.getByRole('button', { name: /^All rounds/ }).click()
  await expect(n).toHaveText('14 rounds')
})
