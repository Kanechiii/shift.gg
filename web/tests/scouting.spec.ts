import { expect, test } from '@playwright/test'
import { finishReflow } from './reflow'
import { ask } from './ask'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('team overview follows match selection and opens a map and side', async ({ page }) => {
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Team overview' })).toBeVisible()
  const panel = page.getByRole('region', { name: 'Team totals' })
  await expect(panel).toContainText('220 rounds')
  await page.getByRole('button', { name: '4 matches' }).click()
  const matches = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await matches.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(panel).toContainText('66 rounds')
  await page.getByRole('button', { name: 'Review Basin attack' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  await expect(page.getByLabel('Map', { exact: true })).toHaveValue('Basin')
  await expect(page.getByLabel('Side', { exact: true })).toHaveValue('attacker')
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
})

test('timing drill-down is reversible and keeps marks without changing the map sample', async ({ page }) => {
  await page.getByLabel('Mark round').first().check()
  const timing = page.getByRole('region', { name: 'Cast timing' })
  await timing.getByRole('button').nth(1).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('16 rounds')
  await expect(page.getByRole('button', { name: /Centre on/ })).toHaveCount(40)
  await expect(page.locator('.castTarget[data-timing="match"]')).toHaveCount(16)
  await expect(page.locator('.castTarget[data-timing="context"]')).toHaveCount(24)
  await expect(page.getByRole('status', { name: 'Timing on map' })).toContainText('16 of 40')
  await page.getByRole('button', { name: 'Clear time filter' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
  await expect(page.getByLabel('Mark round').first()).toBeChecked()
  await expect(timing.getByRole('button').last()).toBeDisabled()
  await timing.getByRole('button').first().click()
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await expect(page.getByRole('button', { name: 'Clear time filter' })).toHaveCount(0)
  await expect(page.getByTestId('evidence-count')).toHaveText('33 rounds')
})

test('Operator results and per-game history lead back to the correct evidence', async ({ page }) => {
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Possession results' })
  await expect(panel).toContainText('Meridian on Defense')
  await panel.getByRole('button', { name: /^Show rounds with Operator 50% won 7 of 14/i }).click()
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('with')
  await expect(page.locator('.roundCard').first()).toContainText(/Won|Lost/)
  await expect(page.locator('.roundPane')).toContainText(/Team loadout[\d,]+/)
  await panel.getByRole('button', { name: /Review possession on Nov 2/ }).click()
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await expect(panel).toContainText('Meridian on Attack')
  await expect(page.locator('.roundPane')).toContainText(/Plant|No plant/)
  await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
})

test('coach questions change with the evidence and never send a request', async ({ page }) => {
  const outbound: string[] = []
  page.on('request', (r) => outbound.push(r.url()))
  const q = page.getByRole('region', { name: 'Review questions' })
  await expect(q).toContainText('21 of 30')
  await q.getByRole('button', { name: 'Review exceptions' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await expect(page.getByLabel('Evidence type')).toHaveValue('Elsewhere')
  await ask(page, 'When were casts recorded?')
  await expect(q).toContainText('24 of 40')
  await q.getByRole('button', { name: 'Review timing' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('24 rounds')
  await ask(page, 'How did the groups compare?')
  await q.getByRole('button', { name: 'Review possession' }).click()
  const inventory = page.getByLabel('Inventory', { exact: true })
  await expect(inventory).toHaveValue('All')
  await expect(page.getByTestId('evidence-count')).toHaveText('38 rounds')
  await inventory.selectOption('with')
  await expect(page.getByTestId('evidence-count')).toHaveText('13 rounds')
  await inventory.selectOption('without')
  await expect(page.getByTestId('evidence-count')).toHaveText('25 rounds')
  await ask(page, 'What is missing?')
  await q.getByRole('button', { name: 'Review gaps' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('4 rounds')
  await page.getByRole('button', { name: '4 matches' }).click()
  const matches = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await matches.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(q).toContainText('two chronologically')
  await expect(q).not.toContainText('21 of 30')
  await expect(q.getByRole('button', { name: 'Review exceptions' })).toHaveCount(0)
  expect(outbound).toEqual([])
})

test('the brief carries the finding, chosen question, evidence, cautions and the coach note to paper', async ({
  page,
}) => {
  await ask(page, 'When were casts recorded?')
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const modal = page.getByRole('dialog')
  const paper = page.getByTestId('print')
  await page.getByLabel('Coach note').fill('Review the two examples independently.')
  for (const text of [
    'Meridian Defense, Vesper Tripwire',
    '40 of 44 rounds have a located cast',
    'When were casts recorded?',
    '24 of 40 qualifying casts',
    'Positions are estimates. Counts cannot establish cause.',
  ]) {
    await expect(modal).toContainText(text)
    await expect(paper).toContainText(text)
  }
  await expect(modal.getByTestId('marked-round').first()).toContainText('Won')
  await page.emulateMedia({ media: 'print' })
  await expect(paper).toBeVisible()
  await expect(page.locator('header')).toBeHidden()
  await expect(paper).toContainText('Review the two examples independently.')
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.length).toBeGreaterThan(5000)
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await expect(paper).not.toContainText('Review the two examples independently.')
  await expect(paper).not.toContainText('When were casts recorded?')
  await expect(paper.getByTestId('marked-round')).toHaveCount(0)
})

test('game history opens just that side and keeps the full analysis sample', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 730 })
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  const defense = page.getByRole('button', { name: 'Defense 11 rounds, Game 1, Meridian', exact: true })
  await expect(defense).toContainText('Defense 11')
  await defense.press('Enter')
  await expect(page.getByLabel('Side', { exact: true })).toHaveValue('defender')
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
  await expect(page.getByRole('heading', { name: /Round evidence/ })).toBeFocused()
  await expect(page.locator('.roundCard').first()).toContainText('Nov 2')
  await expect(page.getByRole('button', { name: '4 matches' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear evidence filters' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
})

test('review shortcuts keep filters and focus across all three detail views', async ({ page }) => {
  for (const view of ['Utility', 'Operator', 'Compare']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
    const jump = page.getByRole('group', { name: 'Jump to section' })
    const section = view === 'Operator' ? 'Possession results' : 'Review questions'
    await jump.getByRole('button').first().press('Enter')
    await expect(page.getByRole('region', { name: section })).toBeFocused()
    await page.getByLabel('Inventory', { exact: true }).selectOption('with')
    await jump.getByRole('button', { name: /Evidence/ }).press('Enter')
    await expect(page.getByRole('heading', { name: /Round evidence/ })).toBeFocused()
    await expect(page.getByTestId('evidence-count')).toHaveText('14 rounds')
    await page.getByRole('button', { name: 'Back to filters' }).press('Enter')
    await expect(page.getByLabel('Map', { exact: true })).toBeFocused()
  }
})

test('marked-only evidence is reversible and a chart opens its own rows', async ({ page }) => {
  await page.getByLabel('Mark round').first().check()
  const marked = page.getByRole('button', { name: 'Marked only' })
  await marked.click()
  await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
  await page.getByRole('button', { name: 'Open 7 exceptions' }).click()
  await expect(marked).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await page.getByRole('button', { name: 'Clear evidence filters' }).click()
  await marked.click()
  await page.getByLabel('Mark round').first().uncheck()
  await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
  await expect(marked).toBeDisabled()
})

test('a coach can edit marks inside the brief and keep the note and print copy in sync', async ({ page }) => {
  await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Coach note').fill('Check the repeat')
  await dialog.getByRole('button', { name: /Remove Nov 6.*round 12/ }).click()
  await expect(dialog.getByTestId('marked-round')).toHaveCount(1)
  await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(1)
  await expect(page.getByTestId('print')).toContainText('Check the repeat')
  await expect(dialog.getByRole('button', { name: /Remove Nov 16.*round 15/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog.getByLabel('Coach note')).toBeFocused()
  await expect(page.getByTestId('print').locator('button')).toHaveCount(0)
})

test('comparison summary opens only located casts in the chosen group', async ({ page }) => {
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const key = page.getByRole('group', { name: 'Area share by inventory' })
  await key.getByRole('button', { name: /With Operator/ }).click()
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('with')
  await expect(page.getByLabel('Evidence type')).toHaveValue('Inside area')
  await expect(page.getByTestId('evidence-count')).toHaveText(
    (await page.locator('.group .sectionLine b').first().innerText()).split(' of ')[0] + ' rounds',
  )
})

test('inventory results distinguish unknown inventory and link the selected side only', async ({ page }) => {
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const mix = page.locator('.operatorFacts')
  await expect(mix).toContainText('Meridian on Defense')
  await expect(mix).toContainText('14 of 42 known rounds at buy end, 2 unknown')
  await mix.getByRole('button', { name: /^Show rounds with Unknown inventory/ }).press('Enter')
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('unknown')
  await expect(page.getByTestId('evidence-count')).toHaveText('2 rounds')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await expect(mix).toContainText('Meridian on Attack')
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
})

test('compact controls keep reset and the clear icon visible while changing views', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await expect.soft(page.getByRole('button', { name: 'Clear game period' }).locator('svg')).toBeVisible()
  const tab = page.getByRole('button', { name: 'Operator', exact: true })
  await tab.click()
  expect.soft(await tab.evaluate((el) => getComputedStyle(el, '::after').transitionDuration)).toBe('0s')
  const reset = page.getByRole('button', { name: 'Reset filters' })
  const side = page.getByLabel('Side', { exact: true })
  await finishReflow(page)
  expect(Math.abs((await reset.boundingBox())!.y - (await side.boundingBox())!.y)).toBeLessThan(2)
})
