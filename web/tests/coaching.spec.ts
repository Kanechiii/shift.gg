import { expect, test } from '@playwright/test'
import { selectFocus } from './ask'
import { topics, type Topic } from '../src/questions'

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
  await focus.getByRole('button', { name: 'Open 7 exceptions' }).press('Enter')
  await expect(page.getByTestId('evidence-count')).toHaveText('7 rounds')
  await expect(page.locator('.roundCard').filter({ hasText: 'Nov 16' })).toHaveCount(7)
  await expect(page.getByLabel('Evidence type')).toHaveValue('Elsewhere')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(focus).toContainText('Exploratory')
  await expect(focus.locator('.exception')).toHaveCount(0)
  await page.getByRole('button', { name: '4 matches' }).click()
  const boxes = page.getByRole('dialog').getByRole('checkbox')
  for (let i = 3; i > 0; i--) await boxes.nth(i).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('Distribution', { exact: true })).toBeVisible()
  await expect(focus).not.toContainText('60–80%')
  await expect(focus.locator('.exception')).toHaveCount(0)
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
  await selectFocus(page, 'consistency')
  await expect(page.locator('.finding')).toContainText(distance)
  await expect(page.getByTestId('print')).toContainText(distance)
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
  await bands.getByRole('button', { name: /Median 13,800/ }).hover()
  await expect(page.getByRole('tooltip')).toContainText('equipped items')
  await page.keyboard.press('Escape')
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

test('brief topics open exact denominators, clear stale filters and make no network requests', async ({
  page,
}) => {
  await page.goto('/')
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const q = page.getByRole('region', { name: 'Brief focus' })
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  for (const [topic, label, count] of [
    ['sensitivity', 'Check latest casts', 10],
    ['consistency', 'Check reliable casts', 40],
    ['loadout', 'Check known inventory', 42],
  ] as const) {
    await selectFocus(page, topic)
    await q.getByRole('button', { name: label }).press('Enter')
    await expect(page.getByTestId('evidence-count')).toHaveText(count + ' rounds')
    await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
    if (count === 10) await expect(page.locator('.roundCard').filter({ hasText: 'Nov 16' })).toHaveCount(10)
    if (count === 40) await expect(page.locator('.roundPane')).toContainText(/From centre\d+\.\d m/)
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
  const q = page.getByRole('region', { name: 'Brief focus' })
  const count = page.getByTestId('evidence-count')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  for (const [topic, summary, action, total] of [
    ['confidence', '4 of 4 games', 'Check coverage', 40],
    ['matches', '3 higher, 0 tied, 0 lower', 'Check other matches', 30],
    ['counter', '9 of 30 earlier', 'Review counterexamples', 12],
  ] as const) {
    await selectFocus(page, topic)
    await expect(q).toContainText(summary)
    await q.getByRole('button', { name: action }).press('Enter')
    await expect(count).toHaveText(total + ' rounds')
    await expect(page.getByLabel('Inventory', { exact: true })).toHaveValue('All')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
  const rows = page.locator('.roundCard')
  await expect(rows.filter({ hasText: 'Elsewhere' })).toHaveCount(9)
  await expect(rows.filter({ hasText: 'Nov 16' }).filter({ hasText: 'Inside area' })).toHaveCount(3)
  expect(requests).toEqual([])
})

test('ranked examples preserve pair order and all automatic advice clears on a manual area', async ({ page }) => {
  await page.goto('/')
  const q = page.getByRole('region', { name: 'Brief focus' })
  await selectFocus(page, 'priority')
  await q.getByRole('button', { name: 'Open ranked pairs' }).click()
  const rows = page.locator('.roundCard')
  await expect(rows).toHaveCount(6)
  await expect(rows.locator('strong')).toHaveText(['Round 4', 'Round 20', 'Round 15', 'Round 17', 'Round 19', 'Round 15'])
  await expect(page.getByTestId('print')).toContainText('2026-11-02 R4')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(page.getByRole('button', { name: 'Clear evidence group' })).toHaveCount(0)
  for (const topic of ['counter', 'matches', 'confidence', 'priority'] as const) {
    await selectFocus(page, topic)
    await expect(q.locator('.finding')).toContainText('exploratory')
    await expect(q.locator('.finding .matches')).toHaveCount(0)
    await expect(page.getByTestId('print')).not.toContainText('2026-11-02 R4')
  }
})

test('practice opens a time-matched pair without changing coach marks or drafts', async ({ page }) => {
  await page.goto('/')
  const practice = page.getByRole('region', { name: 'Practice plan' })
  await expect(practice).toContainText('Nov 2')
  await expect(practice).toContainText('Nov 16')
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: /Review brief/ }).click()
  await page.getByLabel('Coach note').fill('Check the team call.')
  await page.keyboard.press('Escape')
  await practice.getByRole('button', { name: 'Open practice pair' }).press('Enter')
  await expect(page.getByTestId('evidence-count')).toHaveText('2 rounds')
  const rows = page.locator('.roundCard')
  await expect(rows.first()).toContainText('Round 4')
  await expect(rows.last()).toContainText('Round 20')
  for (const row of await rows.all()) {
    await row.locator('.roundFace').click()
    await expect(page.locator('.roundPane')).toContainText('+14.6 s')
  }
  await page.getByRole('button', { name: /Review brief/ }).click()
  await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(1)
  await expect(page.getByLabel('Coach note')).toHaveValue('Check the team call.')
  await page.keyboard.press('Escape')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(practice).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear evidence group' })).toHaveCount(0)
})

test('the brief states one finding, then the rounds to watch and the note, on a single A4 page', async ({
  page,
}) => {
  await page.goto('/')
  await selectFocus(page, 'sensitivity')
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const note = 'Ask the team to recall the two calls independently.'
  await page.getByLabel('Coach note').fill(note)
  const paper = page.getByTestId('print')
  for (const view of [page.getByRole('dialog'), paper]) {
    for (const text of [
      'Usual Tripwire area used less often',
      '21 of 30 earlier casts (70%)',
      '3 of 10 in the latest game (30%)',
      'Earlier games ranged from 60% to 80%.',
      '5 m circle centred at Site A',
      'Cast times are seconds from round start',
      '20–40%',
      'Rounds to watch (2)',
    ]) {
      await expect(view).toContainText(text, { timeout: 1500 })
    }
    // Detail that has its own view stays off the brief.
    await expect(view).not.toContainText(/loadout|Possession|Median|Coverage/)
    const marks = view.getByTestId('marked-round')
    await expect(marks).toHaveCount(2)
    await expect(marks.first()).toContainText(/Round 12.*9\.4 s.*Inside.*Site A/)
    await expect(marks.last()).toContainText(/Round 15.*9\.6 s.*Outside.*Site C/)
  }
  await page.keyboard.press('Escape')
  await page.emulateMedia({ media: 'print' })
  await expect(paper).toContainText(note)
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})

test('the brief suggests a pair until the coach marks a round', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Review brief/ }).click()
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    await expect(view.getByTestId('suggested-round')).toHaveText([/Nov 2, Round 4.*14\.6 s.*Inside/, /Nov 16, Round 20.*14\.6 s.*Outside/])
    await expect(view.getByTestId('marked-round')).toHaveCount(0)
  }
  await expect(page.getByRole('dialog')).toContainText('Mark rounds in Round evidence to replace these.')
  await expect(page.getByTestId('print')).not.toContainText('Mark rounds')
  await page.keyboard.press('Escape')
  await page.getByLabel('Mark round').first().check()
  await expect(page.getByTestId('print').getByTestId('suggested-round')).toHaveCount(0)
  await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(1)
})

test('an unsettled comparison says so in plain words on the brief', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  const paper = page.getByTestId('print')
  await expect(paper).toContainText('No clear change yet')
  await expect(paper).toContainText('Moving one cast across the boundary could change how the latest game compares.')
  await expect(paper).not.toContainText(/used (less|more) often/)
  await expect(paper.getByTestId('suggested-round')).toHaveCount(0)
})

test('brief drops suggested practice and automatic comparisons for a manual area', async ({ page }) => {
  await page.goto('/')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await selectFocus(page, 'consistency')
  const paper = page.getByTestId('print')
  await expect(paper).toContainText('Exploratory selection', { timeout: 1500 })
  await expect(paper).not.toContainText(/Suggested|Median distance|usual area|used (less|more) often|\(latest\)/i)
  await expect(paper).toContainText('Casts inside the manual area')
})

test('every fictional brief topic fits with the marked pair and disclaimer on A4', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pair examples' }).click()
  const note = 'Confirm who called the change before the next team review.'
  await page.getByLabel('Coach note').fill(note)
  await page.keyboard.press('Escape')
  const paper = page.getByTestId('print')
  expect(Object.keys(topics)).toHaveLength(12)
  for (const key of Object.keys(topics) as Topic[]) {
    const topic = topics[key]
    await selectFocus(page, key)
    await page.emulateMedia({ media: 'print' })
    await expect(paper.getByRole('heading', { name: topic === topics.area ? 'What to check' : topic, exact: true })).toBeVisible()
    await expect(paper).toContainText(note)
    await expect(paper.locator('footer')).toBeVisible()
    const pdf = await page.pdf({ format: 'A4' })
    expect.soft(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g), topic).toHaveLength(1)
    await page.emulateMedia({ media: 'screen' })
  }
})

test('tied timing leaders open both bands and clear the previous evidence filters', { tag: '@review' }, async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await page.getByLabel('Ability', { exact: true }).selectOption({ label: 'Orbit (Smoke)' })
  await page.getByLabel('Inventory', { exact: true }).selectOption('unknown')
  const q = page.getByRole('region', { name: 'Brief focus' })
  await selectFocus(page, 'timing')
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

test('Compare starts with inventory evidence on phones and keeps its own brief focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const view = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const guidance = page.getByRole('region', { name: 'Brief focus' })
  await view('Compare')
  const summary = guidance.locator('summary')
  await expect(summary).toContainText(topics.inventory)
  await summary.click()
  await expect(guidance.locator('.finding')).toBeInViewport({ ratio: 0.7 })
  await guidance.getByRole('button', { name: 'Review possession' }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('38 rounds')
  await selectFocus(page, 'timing')
  await view('Utility')
  await expect(summary).toContainText(topics.area)
  await view('Compare')
  await expect(summary).toContainText(topics.timing)
  await expect(page.getByTestId('print')).toContainText(topics.timing)
})

test('practice plan separates supporting casts from exceptions and suppresses manual selections', async ({ page }) => {
  await page.goto('/')
  const plan = page.getByRole('region', { name: 'Practice plan', exact: true })
  await expect(plan).toBeVisible()
  await plan.getByRole('button', { name: 'Closest casts' }).focus()
  await expect(page.getByRole('tooltip')).toContainText('Within two seconds')
  await page.keyboard.press('Escape')
  const count = page.getByTestId('evidence-count')
  for (const [name, n] of [
    ['Earlier, 21 of 30 inside', 21], ['Latest, 7 of 10 outside', 7],
    ['Earlier, 9 of 30 outside', 9], ['Latest, 3 of 10 inside', 3],
  ] as const) {
    await plan.getByRole('button', { name }).click()
    await expect(count).toHaveText(n + ' rounds')
    await expect(page.locator('#roundEvidence')).toBeFocused()
  }
  await page.locator('.arena .castTarget').first().press('Enter')
  await expect(plan).toHaveCount(0)
})
