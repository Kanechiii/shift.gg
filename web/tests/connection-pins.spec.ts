import { expect, test, type Page } from '@playwright/test'

async function checkPin(page: Page, details: string[], teamTotal?: string) {
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    const pin = view.getByRole('region', { name: 'Pinned finding', includeHidden: true })
    for (const text of details) await expect(pin).toContainText(text)
    if (teamTotal) await expect(view).toContainText(teamTotal)
    await expect(view.getByTestId('marked-round')).toHaveCount(0)
  }
}

test('a pinned Operator cell keeps its own denominator, rounds and selection apart from team totals', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await page.getByRole('button', { name: 'Location and timing by agent' }).click()
  await page.getByLabel('Agent at elimination').selectOption('Vesper')
  await page.getByRole('button', { name: /^Site A, Under 20 s/ }).click()
  const count = page.getByTestId('evidence-count')
  await expect(count).toHaveText('9 rounds')
  await expect(page.getByRole('button', { name: 'Pin finding', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pin finding', exact: true }).click()
  const details = ['9 of 10', '90%', '9 rounds', 'Site A', 'Vesper', 'Under 20 s', 'buy end']
  await checkPin(page, details, '9 of 14')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Clear evidence group/ }).click()
  await expect(count).not.toHaveText('9 rounds')
  const brief = page.getByRole('dialog')
  const open = page.getByRole('button', { name: /^Review brief/ })
  await open.click()
  await brief.getByRole('button', { name: 'Open 9 rounds' }).click()
  await expect(count).toHaveText('9 rounds')
  await expect(page.getByRole('button', { name: /^Clear evidence group, .*Site A.*Vesper/ })).toBeVisible()
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await open.click()
  const pin = page.getByRole('region', { name: 'Pinned finding', includeHidden: true })
  await expect(pin).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Return to saved selection' }).click()
  await open.click()
  await checkPin(page, details, '9 of 14')
  await brief.getByLabel('Coach note').fill('Review the early eliminations.')
  await brief.getByRole('button', { name: 'Unpin finding' }).click()
  await expect(pin).toHaveCount(0)
  await expect(brief.getByLabel('Coach note')).toHaveValue('Review the early eliminations.')
})

test('a phone brief pins only the matching first casts and keeps the small sample warning', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  const latest = page.getByRole('group', { name: 'Latest split' })
  await latest.getByRole('button', { name: 'With inventory, 3 of 4 at Site C' }).click()
  await page.getByRole('button', { name: 'Pin finding', exact: true }).click()
  await checkPin(page, ['3 of 4', '75%', '3 rounds', 'Site C', 'Latest', 'With Operator', 'Tripwire', 'Small sample'])
  const brief = page.getByRole('dialog')
  for (const el of [brief, brief.getByRole('region', { name: 'Pinned finding' })]) {
    expect(await el.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  }
  await brief.getByRole('button', { name: 'Open 3 rounds' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('3 rounds')
  for (const number of [15, 18, 21]) await expect(page.getByLabel('Mark round ' + number + ' 2026-11-16')).toBeVisible()
})
