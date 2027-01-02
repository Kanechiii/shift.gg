import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

test('offline rehearsal carries the same evidence into Coach view and paper, then starts clean', async ({ page, context }) => {
  const requests: string[] = []
  context.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url())
  })
  await context.setOffline(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const url = pathToFileURL(resolve('dist/index.html')).href
  await page.goto(url)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Cast frequency')
  await expect(page.getByRole('region', { name: 'Cell evidence' })).toContainText('24 of 40')
  await click('Self-scout')
  await click('Test tendency')
  await click('Reveal casts')
  await click('Review 7 exceptions')
  await click('Pin finding')
  await page.keyboard.press('Escape')
  await click('Utility and Operator')
  await click('Challenge finding')
  await click('Review 1 exception')
  await expect(page.getByLabel('Mark round 12 2026-11-16')).toBeVisible()
  await click('Compare rounds 18 and 21')
  await click('Rehearse coverage')
  const comparison = page.getByRole('region', { name: 'Round comparison', exact: true })
  await expect(comparison.locator('[data-shooter]')).toHaveCount(0)
  await click('Reveal evidence')
  const objective = 'Name who covers East.'
  const note = 'Compare the two calls.'
  const cue = 'Ask about the second round.'
  await comparison.getByRole('textbox', { name: 'Practice objective' }).fill(objective)
  await click('Add both to brief')
  await page.getByLabel('Coach note').fill(note)
  await click('Open playlist')
  await page.getByLabel('Discussion cue').fill(cue)
  await click('Coach view')
  const view = page.getByRole('dialog', { name: 'Coach view' })
  const details = [
    'Fictional data', 'Outside the 5 m circle near Site A', '3 earlier games', '7 of 10',
    'Round 18', 'Round 21', objective, note, 'Footage review pending',
  ]
  for (const result of [view, page.getByTestId('print')]) {
    for (const text of details) await expect(result).toContainText(text)
    await expect(result).not.toContainText(cue)
  }
  await expect(view.locator('[data-shooter]')).toHaveCount(2)

  // The next volunteer uses another tab in the same browser, without clearing anything.
  const fresh = await context.newPage()
  await fresh.goto(url)
  await fresh.getByRole('button', { name: 'Review brief 0 marked rounds' }).click()
  const brief = fresh.getByRole('dialog')
  await expect(brief.getByLabel('Coach note')).toHaveValue('')
  await expect(brief.getByRole('region', { name: 'Pinned finding' })).toHaveCount(0)
  await expect(brief).not.toContainText(objective)
  await expect(view).toContainText(note)
  expect(requests).toEqual([])
})
