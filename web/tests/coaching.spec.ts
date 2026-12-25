import { expect, test } from '@playwright/test'

test('the latest game opens exactly its latest evidence and respects manual and single game limits', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.coachFocus')).toHaveCount(0)
  const focus = page.locator('.insight')
  await page.getByText('Compare periods', { exact: true }).click()
  await expect(focus).toContainText('3 of 10')
  await expect(focus).toContainText('60–80%')
  await expect(focus).toContainText('40 of 44')
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  await page.getByRole('button', { name: 'Review the 7 exceptions' }).press('Enter')
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await expect(page.locator('.eRow.row').filter({ hasText: 'Nov 16' })).toHaveCount(7)
  await expect(page.getByLabel('Evidence type')).toHaveValue('Elsewhere')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(focus).toContainText('Exploratory')
  await expect(page.locator('.exception')).toHaveCount(0)
  await page.getByRole('button', { name: '4 matches' }).click()
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await boxes.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('Distribution', { exact: true })).toBeVisible()
  await expect(focus).not.toContainText('60–80%')
  await expect(page.locator('.exception')).toHaveCount(0)
})

test('period consistency stays fixed while inspecting a layer and leaves manual areas exploratory', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByText('Compare periods', { exact: true }).click()
  const trend = page.getByRole('group', { name: 'Earlier games vs latest game' })
  await expect(trend).toContainText('Timing spread')
  await expect(trend).toContainText('Median distance')
  const distance = /Earlier .*placed.*2\.7 m.*Latest .*25\.0 m/
  await expect(trend).toContainText(distance)
  const paper = page.getByTestId('print')
  await expect(paper).toContainText(distance)
  await page.getByRole('button', { name: 'How consistent were casts?' }).click()
  await expect(page.locator('.finding')).toContainText(distance)
  await expect(paper).toContainText(distance)
  const text = await trend.innerText()
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await expect(trend).toHaveText(text, { useInnerText: true })
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(trend).toContainText('Exploratory')
  await expect(trend).not.toContainText('Median distance')
  await page.getByRole('button', { name: 'Restore automatic area' }).click()
  await expect(trend).toContainText('Median distance')
})

test('Operator loadout groups link to all contributing rounds and clear with the selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const bands = page.getByRole('region', { name: 'Team loadout' })
  await expect(bands).toContainText('13,800')
  const lower = bands.getByRole('button', { name: /Below median/ })
  const upper = bands.getByRole('button', { name: /At or above median/ })
  await expect(lower).toContainText('12 of 21')
  await expect(lower).toContainText('6 of 12')
  await expect(upper).toContainText('2 of 21')
  await expect(upper).toContainText('2 unknown inventory')
  await expect(upper).toContainText('0 unknown results')
  await expect(upper).toContainText('Small sample')
  await lower.press('Enter')
  const n = page.getByTestId('evidence-count')
  await expect(n).toHaveText('21 rounds')
  await page.getByLabel('Inventory', { exact: true }).selectOption('with')
  await expect(n).toHaveText('12 rounds')
  await upper.click()
  await expect(n).toHaveText('23 rounds')
  const clear = page.getByRole('button', { name: 'Clear evidence group' })
  await expect(clear).toHaveAccessibleName(/Clear evidence group.*At or above median/)
  await clear.click()
  await expect(n).toHaveText('44 rounds')
  await lower.click()
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await expect(clear).toHaveCount(0)
  await expect(n).toHaveText('44 rounds')
})

test('coaching questions open exact denominators, clear stale filters and make no network requests', async ({
  page,
}) => {
  await page.goto('/')
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const q = page.getByRole('region', { name: 'Review questions' })
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  for (const [topic, label, count] of [
    ['Could one cast change it?', 'Check latest casts', 10],
    ['How consistent were casts?', 'Check reliable casts', 40],
    ['How did loadouts compare?', 'Check known inventory', 42],
  ] as const) {
    await q.getByRole('button', { name: topic }).click()
    await q.getByRole('button', { name: label }).press('Enter')
    await expect(page.getByTestId('evidence-count')).toHaveText(count + ' rounds')
    await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
    if (count === 10) await expect(page.locator('.eRow.row').filter({ hasText: 'Nov 16' })).toHaveCount(10)
    if (count === 40) await expect(page.locator('.eRow.row').first()).toContainText('m from center')
    await page.getByRole('button', { name: 'Clear evidence group' }).click()
    await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
  }
  expect(requests).toEqual([])
})

test('coaches can trace the supporting and contrary casts on a narrow screen without network calls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const q = page.getByRole('region', { name: 'Review questions' })
  const count = page.getByTestId('evidence-count')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  for (const [topic, summary, action, total] of [
    ['How strong is the evidence?', '4 of 4 games', 'Check coverage', 40],
    ['Across other matches?', '3 higher, 0 tied, 0 lower', 'Check other matches', 30],
    ['What challenges the change?', '9 of 30 earlier', 'Review counterexamples', 12],
  ] as const) {
    await q.getByLabel('Review question', { exact: true }).selectOption({ label: topic })
    await expect(q).toContainText(summary)
    await q.getByRole('button', { name: action }).press('Enter')
    await expect(count).toHaveText(total + ' rounds')
    await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
  await page.getByRole('button', { name: 'Show more rounds' }).click()
  const rows = page.locator('.eRow.row')
  await expect(rows.filter({ hasText: 'Elsewhere' })).toHaveCount(9)
  await expect(rows.filter({ hasText: 'Nov 16' }).filter({ hasText: 'Inside area' })).toHaveCount(3)
  expect(requests).toEqual([])
})

test('ranked examples preserve pair order and all automatic advice clears on a manual area', async ({ page }) => {
  await page.goto('/')
  const q = page.getByRole('region', { name: 'Review questions' })
  await q.getByRole('button', { name: 'What should we practice first?' }).click()
  await q.getByRole('button', { name: 'Open ranked pairs' }).click()
  const rows = page.locator('.eRow.row')
  await expect(rows).toHaveCount(6)
  await expect(rows.locator('.roundCode')).toHaveText(['R04', 'R20', 'R15', 'R17', 'R19', 'R15'])
  await expect(page.getByTestId('print')).toContainText('2026-11-02 R4')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(page.getByRole('button', { name: 'Clear evidence group' })).toHaveCount(0)
  for (const topic of ['What challenges the change?', 'Across other matches?', 'How strong is the evidence?', 'What should we practice first?']) {
    await q.getByRole('button', { name: topic }).click()
    await expect(q.locator('.finding')).toContainText('exploratory')
    await expect(q.locator('.finding button')).toHaveCount(0)
    await expect(page.getByTestId('print')).not.toContainText('2026-11-02 R4')
  }
})

test('practice opens a time-matched pair without changing coach marks or drafts', async ({ page }) => {
  await page.goto('/')
  const practice = page.getByRole('region', { name: 'Practice topic' })
  await expect(practice).toContainText('Nov 2')
  await expect(practice).toContainText('Nov 16')
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: /Review brief/ }).click()
  await page.getByLabel('Coach note').fill('Check the team call.')
  await page.keyboard.press('Escape')
  await practice.getByRole('button', { name: 'Open practice pair' }).press('Enter')
  await expect(page.getByTestId('evidence-count')).toHaveText('2 rounds')
  const rows = page.locator('.eRow.row')
  await expect(rows.first()).toContainText('R04')
  await expect(rows.last()).toContainText('R20')
  await expect(rows.filter({ hasText: '14.6s' })).toHaveCount(2)
  await page.getByRole('button', { name: /Review brief/ }).click()
  await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(1)
  await expect(page.getByLabel('Coach note')).toHaveValue('Check the team call.')
  await page.keyboard.press('Escape')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(practice).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear evidence group' })).toHaveCount(0)
})

test('review brief separates suggested examples, marked rounds and notes on a single A4 page', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Could one cast change it?' }).click()
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const note = 'Ask the team to recall the two calls independently.'
  await page.getByLabel('Coach note').fill(note)
  const paper = page.getByTestId('print')
  for (const view of [page.getByRole('dialog'), paper]) {
    for (const text of [
      '3 of 10 inside',
      '60–80%',
      '20–40%',
      'Timing spread',
      'Median distance',
      'Suggested practice examples',
      'Nov 2, 2026, R4',
      'Nov 16, 2026, R20',
      '13,800',
      '12 of 21',
      '2 of 21',
      '6 of 12',
      'Small sample',
      'Marked rounds (2)',
    ]) {
      await expect(view).toContainText(text, { timeout: 1500 })
    }
    const marks = view.getByTestId('marked-round')
    await expect(marks).toHaveCount(2)
    await expect(marks.first()).toContainText('Round 12')
    await expect(marks.last()).toContainText('Round 15')
  }
  await page.keyboard.press('Escape')
  await page.emulateMedia({ media: 'print' })
  await expect(paper).toContainText(note)
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})

test('brief drops suggested practice and automatic comparisons for a manual area', async ({ page }) => {
  await page.goto('/')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await page.getByRole('button', { name: 'How consistent were casts?' }).click()
  const paper = page.getByTestId('print')
  await expect(paper).toContainText('Exploratory selection', { timeout: 1500 })
  await expect(paper).not.toContainText(/Practice topic|Median distance|range comparison unchanged/)
  await expect(paper).toContainText('Manual area (Exploratory)')
  await expect(paper).toContainText('13,800')
})

test('every fictional coaching question fits with the marked pair and disclaimer on A4', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const note = 'Confirm who called the change before the next team review.'
  await page.getByLabel('Coach note').fill(note)
  await page.keyboard.press('Escape')
  const topics = page.locator('.topics button')
  await expect(topics).toHaveCount(12)
  const paper = page.getByTestId('print')
  for (const button of await topics.all()) {
    await button.click()
    const topic = await button.innerText()
    await page.emulateMedia({ media: 'print' })
    await expect(paper.getByRole('heading', { name: topic, exact: true })).toBeVisible()
    await expect(paper).toContainText(note)
    await expect(paper.locator('footer')).toBeVisible()
    const pdf = await page.pdf({ format: 'A4' })
    expect.soft(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g), topic).toHaveLength(1)
    await page.emulateMedia({ media: 'screen' })
  }
})

test('tied timing leaders open both bands and clear the previous evidence filters', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await page.getByLabel('Ability', { exact: true }).selectOption({ label: 'Orbit (Smoke)' })
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  const q = page.getByRole('region', { name: 'Review questions' })
  await q.getByRole('button', { name: 'When were casts recorded?' }).click()
  await expect(q).toContainText('tied at 12 of 24')
  await q.getByRole('button', { name: 'Review timing' }).press('Enter')
  await expect(page.getByTestId('evidence-count')).toHaveText('24 rounds')
  await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
  await page.getByRole('button', { name: /Clear evidence group.*Tied timing/ }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('33 rounds')
})

test('return to saved selection survives multiple empty selections and targets the latest draft', async ({
  page,
}) => {
  await page.goto('/')
  const side = page.getByLabel('Side', { exact: true })
  const ability = page.getByLabel('Ability', { exact: true })
  const back = page.getByRole('button', { name: 'Return to saved selection' })
  const marked = page.getByLabel('Mark round').first()
  const brief = page.getByRole('button', { name: /Review brief/ })
  await marked.check()
  await brief.click()
  await page.getByLabel('Coach note').fill('Original note')
  await page.keyboard.press('Escape')
  await side.selectOption('attacker')
  await expect(back).toBeVisible()
  await ability.selectOption({ label: 'Orbit (Smoke)' })
  await expect(back).toBeVisible()
  await back.click()
  await expect(side).toHaveValue('defender')
  await expect(ability.locator('option:checked')).toHaveText('Vesper (Tripwire)')
  await expect(marked).toBeChecked()
  await expect(back).toHaveCount(0)
  await brief.click()
  await expect(page.getByLabel('Coach note')).toHaveValue('Original note')
  await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(1)
  await page.keyboard.press('Escape')

  await side.selectOption('attacker')
  await brief.click()
  await page.getByLabel('Coach note').fill('More recent note')
  await page.keyboard.press('Escape')
  await ability.selectOption({ label: 'Orbit (Smoke)' })
  await side.selectOption('defender')
  await back.click()
  await expect(side).toHaveValue('attacker')
  await expect(marked).not.toBeChecked()
  await brief.click()
  await expect(page.getByLabel('Coach note')).toHaveValue('More recent note')
})
