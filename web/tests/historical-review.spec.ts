import { expect, test, type Page } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }

const sample = {
  key: 'one',
  event: 'Fictional Cup',
  stage: 'Playoffs',
  teamId: 'x',
  team: 'Aster GC',
  patch: '13.04',
  date: '2026-11-02',
  maps: ['Meridian'],
}
const other = { ...sample, key: 'two', teamId: 'y', team: 'Nimbus', event: 'Autumn Circuit', patch: '14.12' }
const extra = { ...other, key: 'three', patch: '14.13' }
const list = [sample, other, extra, { ...extra, teamId: 'z', key: 'four', team: 'Nimbus' }]
async function mock(page: Page, fail = false) {
  const seen: string[][] = []
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="shift-gg-source" content="local"><meta name="shift-gg-picker" content="enabled">',
    )
    await route.fulfill({ response, body })
  })
  await page.route('**/catalog.json', (r) => r.fulfill({ json: { entries: list, reference: ['one'] } }))
  await page.route('**/selection.json', (r) => {
    const keys = r.request().postDataJSON().keys
    seen.push(keys)
    if (fail) return r.fulfill({ status: 422 })
    const chosen = list.find((e) => e.key === keys[0])!
    const result = {
      ...demo,
      source: ['local'][0],
      rounds: demo.rounds
        .filter((row) => row.match === 'S1')
        .map((row) => ({ ...row, teamId: chosen.teamId, team: chosen.team, patch: chosen.patch })),
    }
    return r.fulfill({ json: result })
  })
  await page.goto('/')
  // Firefox may finish navigation before the first catalog fetch starts.
  await expect(page.getByRole('heading', { name: 'Choose matches' })).toBeVisible()
  return seen
}
test('indexed selection, cancel, patch change and printed provenance', async ({ page }) => {
  const seen = await mock(page)
  await expect(page.getByRole('combobox', { name: 'Tournament', exact: true })).toHaveValue('Fictional Cup')
  await expect(page.getByText(/isn't endorsed by Riot Games/)).toBeVisible()
  expect(seen).toEqual([])
  await page.getByRole('button', { name: 'Load 1 match', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  expect(seen).toEqual([['one']])
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: 'Change sample' }).click()
  await expect(page.getByRole('combobox', { name: 'Tournament' })).toBeFocused()
  await page.getByRole('combobox', { name: 'Tournament', exact: true }).selectOption('Autumn Circuit')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Change sample' })).toBeFocused()
  await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(1)
  await page.getByRole('button', { name: 'Change sample' }).click()
  await page.getByRole('combobox', { name: 'Tournament', exact: true }).selectOption('Autumn Circuit')
  await page.getByRole('combobox', { name: 'Team', exact: true }).selectOption('y')
  await page.getByRole('combobox', { name: 'Patch', exact: true }).selectOption('14.13')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Load 1 match', exact: true }).click()
  await expect(page.getByTestId('print')).toContainText('Autumn Circuit')
  await expect(page.getByTestId('print')).toContainText('14.13')
  await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(0)
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await expect(page.locator('.titleRow')).toContainText('Nimbus')
  expect(seen).toEqual([['one'], ['three']])
})
test('failed selection stays in the picker, with no demo fallback', async ({ page }) => {
  await mock(page, true)
  await page.getByRole('button', { name: 'Load 1 match', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Could not load')
  await expect(page.getByTestId('print')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('Fictional data')
  await expect(page.locator('.lineups, .portrait, .areaName')).toHaveCount(0)
})
test('long labels fit on a phone and the eight-series cap is enforced', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await mock(page)
  await page.route('**/catalog.json', (r) =>
    r.fulfill({
      json: {
        entries: Array.from({ length: 10 }, (_, i) => ({
          ...sample,
          key: 'a' + i,
          team: 'An extraordinarily long fictional team name',
          event: 'A long fictional competition '.repeat(4),
        })),
        reference: [],
      },
    }),
  )
  await page.reload()
  const boxes = page.getByRole('checkbox')
  await expect(boxes).toHaveCount(10)
  for (let i = 0; i < 8; i++) await boxes.nth(i).check()
  await expect(boxes.nth(8)).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Load 8 matches' })).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
test('pair gives the chronological contrast and keeps existing marks', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
  const rows = page.getByRole('dialog').getByTestId('marked-round')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Nov 6, Round 12')
  await expect(rows.first()).toContainText('Inside')
  await expect(rows.last()).toContainText('Nov 16, Round 15')
  await expect(rows.last()).toContainText('Outside')
  await page.getByLabel('Coach note').fill('Preserve me')
  await page.keyboard.press('Escape')
  await page.getByLabel('Mark round').first().check()
  await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
  await expect(rows).toHaveCount(3)
  await expect(page.getByLabel('Coach note')).toHaveValue('Preserve me')
})

test('the one-action shortcut reproduces the seven-action manual brief', { tag: '@review' }, async ({ page }) => {
  const brief = () => page.getByRole('dialog').getByTestId('marked-round').allTextContents()
  await page.goto('/')
  for (const [day, state] of [
    ['Nov 6', 'Inside area'],
    ['Nov 16', 'Elsewhere'],
  ]) {
    await page.getByRole('button', { name: new RegExp('Inspect ' + day) }).click()
    await page.getByLabel('Evidence type').selectOption(state)
    await page.getByLabel('Mark round').first().check()
  }
  await page.getByRole('button', { name: /Review brief/ }).click()
  const manual = await brief()
  expect(manual).toHaveLength(2)
  await page.reload()
  await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
  expect(await brief()).toEqual(manual)
})

test('a partial reply cannot represent a two-match selection', async ({ page }) => {
  await mock(page)
  const second = { ...sample, key: 'second' }
  await page.route('**/catalog.json', (r) =>
    r.fulfill({ json: { entries: [sample, second], reference: [sample.key, second.key] } }),
  )
  await page.reload()
  await page.getByRole('button', { name: 'Load 2 matches' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('print')).toHaveCount(0)
})

test('an incomplete catalog can be retried without opening a partial picker', async ({ page }) => {
  await mock(page)
  await page.route(
    '**/catalog.json',
    (r) => r.fulfill({ json: { entries: [{ ...sample, maps: null }], reference: [sample.key] } }),
    { times: 1 },
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Review unavailable' })).toBeVisible()
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('heading', { name: 'Choose matches' })).toBeVisible()
})

for (const failure of ['rejected', 'incomplete']) {
  test(failure + ' replacement keeps the original review and draft available on cancel', async ({ page }) => {
    await mock(page)
    await page.getByRole('button', { name: 'Load 1 match' }).click()
    await page.getByLabel('Mark round').first().check()
    await page.getByRole('button', { name: /Review brief/ }).click()
    await page.getByLabel('Coach note').fill('Preserve my original sample')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Change sample' }).click()
    await page.getByRole('combobox', { name: 'Tournament', exact: true }).selectOption('Autumn Circuit')
    await page.getByRole('checkbox').first().check()
    await page.route('**/selection.json', (r) => {
      if (failure === 'rejected') return r.fulfill({ status: 422, body: '' })
      const row = { ...demo.rounds[0], teamId: other.teamId, patch: other.patch, casts: null }
      return r.fulfill({ json: { ...demo, source: 'local', rounds: [row] } })
    })
    await page.getByRole('button', { name: 'Load 1 match' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByTestId('print')).toContainText('Preserve my original sample')
    await expect(page.getByTestId('print').getByTestId('marked-round')).toHaveCount(1)
  })
}

test('the keyboard shortcut cannot open a hidden review over the picker', async ({ page }) => {
  const seen = await mock(page)
  await page.getByRole('button', { name: 'Load 1 match', exact: true }).click()
  await page.getByRole('button', { name: /^Jump to/ }).click()
  await page.getByRole('option', { name: 'Review questions' }).click()
  await expect(page.locator('#reviewDetails')).toBeFocused()
  await page.getByRole('button', { name: 'Change sample' }).click()
  await page.getByRole('button', { name: 'Cancel' }).focus()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Choose matches' })).toBeVisible()
  expect(seen).toEqual([['one']])
})
