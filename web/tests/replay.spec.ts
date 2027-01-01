import { expect, test } from '@playwright/test'

test('blind replay hides each held-out game until reveal and pins only its exceptions', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  await page.getByLabel('Mark round 1 2026-11-02').check()
  await page.getByRole('button', { name: 'Self-scout', exact: true }).click()
  const start = page.getByRole('button', { name: 'Test tendency' })
  await expect(start).toBeVisible()
  await start.click()
  const replay = page.getByRole('region', { name: 'Blind replay' })
  const game = replay.getByLabel('Game to test')
  await expect(game).toHaveValue('3')
  await expect(replay).not.toContainText('3 of 10')
  for (const [value, date, score] of [['1', 'Nov 6', '8 of 10'], ['2', 'Nov 12', '6 of 10'], ['3', 'Nov 16', '3 of 10']]) {
    await game.selectOption(value)
    await expect(game.locator('option:checked')).toContainText(date)
    await expect(replay).not.toContainText(score)
    await expect(replay.getByRole('button', { name: /Review .* exception/ })).toHaveCount(0)
    await replay.getByRole('button', { name: 'Reveal casts' }).click()
    await expect(replay).toContainText(score)
    expect(await replay.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await replay.getByRole('button', { name: 'Review 7 exceptions' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  for (const n of [15, 16, 17, 18, 19, 20, 21]) await expect(page.getByLabel('Mark round ' + n + ' 2026-11-16')).toBeVisible()
  await page.getByRole('button', { name: 'Pin finding', exact: true }).click()
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    const pin = view.getByRole('region', { name: 'Pinned finding', includeHidden: true })
    for (const detail of ['7 of 10', '70%', 'Nov 16', /outside/i]) await expect(pin).toContainText(detail)
    await expect(view.getByTestId('marked-round')).toHaveCount(1)
    await expect(view.getByTestId('marked-round')).toContainText('Nov 2, Round 1')
  }
})

test('challenging a connection compares both periods and opens the single opposing round', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  const links = page.getByRole('region', { name: 'Tactical connections' })
  const challenge = links.getByRole('button', { name: 'Challenge finding' })
  await expect(challenge).toBeVisible()
  await challenge.click()
  const counter = links.getByRole('region', { name: 'Counter-evidence' })
  for (const detail of ['Latest', '3 of 4', '0 of 6', 'Earlier', '1 of 9', '2 of 19']) await expect(counter).toContainText(detail)
  expect(await counter.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await counter.getByRole('button', { name: 'Review 1 exception', exact: true }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
  await expect(page.getByLabel('Mark round 12 2026-11-16')).toBeVisible()
})
