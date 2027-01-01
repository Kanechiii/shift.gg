import { expect, test } from '@playwright/test'

test('carrier history drills into named agents and unknown inventory separately on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const toggle = page.getByRole('button', { name: 'Carrier history', exact: true })
  await expect(toggle).toBeVisible()
  await toggle.click()
  const history = page.getByRole('region', { name: 'Carrier history' })
  await expect(history).toBeVisible()
  expect(await history.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const rows = [
    ['Nov 6, Orbit, 1 of 3 known carrier rounds at buy end', '14 2026-11-06'],
    ['Nov 12, Wisp, 1 of 4 known carrier rounds at buy end', '2 2026-11-12'],
    ['Nov 2, Unknown inventory, 1 round', '10 2026-11-02'],
  ]
  for (const [name, mark] of rows) {
    await history.getByRole('button', { name, exact: true }).click()
    await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
    await expect(page.getByLabel('Mark round ' + mark)).toBeVisible()
  }
  await expect(page.getByRole('button', { name: /Clear evidence group, Nov 2, Unknown inventory/ })).toBeVisible()
})

test('coverage rehearsal conceals both results and keeps the practice objective with its pair', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  const linked = page.getByRole('button', { name: 'Compare rounds 18 and 21' })
  await linked.click()
  const pair = page.getByRole('region', { name: 'Round comparison', exact: true })
  const rehearse = pair.getByRole('button', { name: 'Rehearse coverage' })
  await expect(rehearse).toBeVisible()
  await rehearse.click()
  await expect(pair.locator('[data-shooter]')).toHaveCount(0)
  await expect(pair.locator('[data-origin]')).toHaveCount(2)
  await expect(pair).not.toContainText(/15\.5 s|40\.7 s|Lost/)
  await expect(pair.getByRole('button', { name: 'Operator eliminations' })).toHaveCount(0)
  const objective = pair.getByLabel('Practice objective')
  const goal = 'Compare both calls after the first cast.'
  await objective.fill(goal)
  const reviewed = pair.getByRole('checkbox', { name: 'Footage reviewed' })
  await expect(reviewed).toBeDisabled()
  await pair.getByRole('button', { name: 'Reveal evidence' }).click()
  await expect(pair.locator('[data-shooter]')).toHaveCount(2)
  await expect(pair).toContainText(/15\.5 s.*40\.7 s/s)
  await expect(reviewed).not.toBeChecked()
  await reviewed.check()
  expect(await pair.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await pair.getByRole('button', { name: 'Review round 15' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
  await expect(page.getByLabel('Mark round 15 2026-11-16')).toBeVisible()
  await pair.getByRole('button', { name: 'Add both to brief' }).click()
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    await expect(view.getByTestId('marked-round')).toHaveCount(2)
    await expect(view).toContainText(goal)
    await expect(view).toContainText('Footage reviewed')
  }
  await page.keyboard.press('Escape')
  await pair.getByRole('button', { name: 'Area examples' }).click()
  await expect(pair).not.toContainText(goal)
  await linked.click()
  await rehearse.click()
  await expect(objective).toHaveValue(goal)
})
