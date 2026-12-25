import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import demo from '../src/demo.json' with { type: 'json' }

const readText = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trim()

test('chart buttons announce the visible results as well as their context', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name })
  await expect.soft(button('Inspect Nov 2')).toHaveAccessibleName(/Inspect Nov 2 7 of 10.*S1/)
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await expect.soft(button('Review Basin attack')).toHaveAccessibleName(/14 of 33 0 unknown/)
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await expect.soft(button('Meridian defense')).toHaveAccessibleName(/14 of 42 2 unknown/)
  await expect.soft(button('Show rounds with Operator')).toHaveAccessibleName(/50% won 7 of 14/)
  await expect(button('Review possession on Nov 2')).toHaveAccessibleName(/Nov 2 3 of 10/)
})

test('standalone file runs offline with a fictional label on screen and paper', async ({ page, context }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url().startsWith('http')) requests.push(req.url())
  })
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  const publicReview = await page.evaluate(() => ({ source: document.documentElement.dataset.source }))
  expect(publicReview.source).toBe('synthetic')
  await expect(page.locator('header .source')).toHaveCount(0)
  await page.getByRole('button', { name: '4 matches' }).click()
  await expect(page.getByRole('dialog')).toContainText('Fictional data')
  await page.keyboard.press('Escape')
  const disclaimer = readText('../README.md').split('\n').find((s) => s.startsWith("shift.gg isn't endorsed"))
  expect(disclaimer).toBeTruthy()
  const notice = page.locator('header').getByRole('button', { name: 'Riot notice' })
  await expect(notice).toBeInViewport()
  await notice.click()
  await expect(page.locator('dialog footer')).toBeVisible()
  await expect(page.locator('dialog footer')).toHaveText(disclaimer!)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('print')).toBeVisible()
  await expect(page.getByTestId('print')).toContainText('Fictional data')
  await expect(page.getByTestId('print').getByText(disclaimer!, { exact: true })).toBeVisible()
  expect(requests).toEqual([])
})
test('the standalone build preserves notices for every locked runtime dependency', () => {
  const notices = readText('../THIRD_PARTY_NOTICES.txt')
  const html = readText('dist/index.html')
  for (const text of [readText('../LICENSE'), notices]) {
    expect(html.includes(text.replaceAll('&', '&amp;').replaceAll('<', '&lt;'))).toBe(true)
  }
  const packages: Record<string, { version: string; dev?: boolean }> =
    JSON.parse(readText('package-lock.json')).packages
  for (const [path, pkg] of Object.entries(packages)) {
    if (!path || pkg.dev) continue
    expect(path).toMatch(/^node_modules\/(?:@[\w-]+\/)?[\w.-]+$/)
    const label = path.slice('node_modules/'.length) + ' ' + pkg.version
    expect(notices.includes(label), label).toBe(true)
    expect(notices.includes(readText(path + '/LICENSE')), label).toBe(true)
  }
})
test('one-file build includes fictional fixture and attribution only', () => {
  expect(readdirSync('dist')).toEqual(['index.html'])
  const html = readFileSync('dist/index.html', 'utf8')
  expect(demo.source).toBe('synthetic')
  expect(demo.rounds.every((r) => r.team === 'Aster GC')).toBe(true)
  for (const token of [
    'Cloud9 GC',
    '13.02',
    'grid_event_id',
    'jsonl.zst',
    'STL_DATA_DIR',
    'val-ability-supplements',
    '2026-08-',
  ])
    expect(html.includes(token), token).toBe(false)
  for (const token of [
    'Aster GC',
    'The Inter Project Authors',
    'Lucide Contributors',
    'shift.gg contributors',
  ])
    expect(html.includes(token), token).toBe(true)
})
for (const failure of ['unavailable', 'incomplete']) {
  test(failure + ' direct review never silently substitutes fictional data', async ({ page }) => {
    await page.route('**/review.json', (r) =>
      failure === 'unavailable'
        ? r.fulfill({ status: 503, body: '' })
        : r.fulfill({ json: { source: 'local', rounds: demo.rounds } }),
    )
    await page.route('**/', async (r) => {
      const response = await r.fetch()
      const body = (await response.text()).replace(
        '<head>',
        '<head><meta name="shift-gg-source" content="local">',
      )
      await r.fulfill({ response, body })
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Review unavailable' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText('Fictional data')
    await expect(page.locator('.lineups, .portrait, .areaName')).toHaveCount(0)
  })
}
test('same-day sessions stay distinct in charts, evidence and print', async ({ page }) => {
  const r = demo.rounds[0]
  const rounds = [2, 1].map((i) => ({ ...r, key: 'fixture' + i, session: i, startedAt: 100 * i }))
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="shift-gg-source" content="local">',
    )
    await r.fulfill({ response, body })
  })
  await page.goto('/')
  const inspect = page.getByRole('button', { name: /Inspect Nov 2/ })
  await expect(inspect).toHaveCount(2)
  for (let i = 0; i < 2; i++) {
    await inspect.nth(i).click()
    await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
    await expect(page.locator('.eRow.row')).toContainText('G' + (i + 1))
    await page.getByLabel('Mark round').first().check()
  }
  const marked = page.getByTestId('print').getByTestId('marked-round')
  await expect(marked).toHaveCount(2)
  await expect(marked.first()).toContainText('G1')
  await expect(marked.last()).toContainText('G2')
})

test('direct review announces loading and safely recovers after a failed request', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  let attempts = 0
  await page.route('**/review.json', async (r) => {
    if (++attempts > 1) return r.fulfill({ json: { ...demo, source: 'local' } })
    await gate
    await r.fulfill({ status: 503, body: 'fictional-error-marker' })
  })
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({
      response,
      body: (await response.text()).replace('<head>', '<head><meta name="shift-gg-source" content="local">'),
    })
  })
  await page.goto('/')
  try {
    await expect(page.getByRole('status')).toContainText('Loading review')
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toContainText('Review unavailable')
  await expect(page.locator('body')).not.toContainText('fictional-error-marker')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.locator('header')).toContainText('Local data')
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
})

test('an incompatible source switch fails closed without showing the fictional dashboard', async ({ page }) => {
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('<head>', '<head><meta name="other-source" content="local">')
    await route.fulfill({ response, body })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Review unavailable' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Fictional data')
  await expect(page.locator('.lineups, .portrait, .areaName')).toHaveCount(0)
})
