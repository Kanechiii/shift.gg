import { expect, test } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }

test('all fictional maps render, respond to keyboard and reset zoom on map change', async ({ page }) => {
  await page.goto('/')
  const plot = page.locator('.arena')
  const zoomIn = page.getByRole('button', { name: 'Zoom in' })
  const zoomOut = page.getByRole('button', { name: 'Zoom out' })
  for (const map of ['Meridian', 'Basin', 'Forge']) {
    await page.getByLabel('Map', { exact: true }).selectOption(map)
    await expect(plot).toHaveAttribute('aria-label', map + ' estimated cast origins')
    await expect(plot.locator('text')).toHaveText(['A', 'B', 'C'])
    await expect(zoomOut).toBeDisabled()
    const original = await plot.getAttribute('viewBox')
    const marker = plot.getByRole('button').first()
    await marker.focus()
    await expect(page.locator('.tooltip')).toBeVisible()
    await marker.press('Space')
    await expect(page.getByText('Manual area', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Restore automatic area' }).click()
    for (let i = 0; i < 3; i++) await zoomIn.click()
    await expect(zoomIn).toBeDisabled()
    await expect(plot).not.toHaveAttribute('viewBox', original!)
    await zoomOut.click()
    await expect(zoomIn).toBeEnabled()
    await page.getByRole('button', { name: 'Fit map' }).click()
    await expect(plot).toHaveAttribute('viewBox', original!)
    await zoomIn.click()
  }
})

test('the local grid keeps a common metre scale, orientation and no fictional map', async ({ page }) => {
  const points = [
    [-50, -30],
    [10, 80],
    [120, 18],
    [30, 75],
  ]
  const base = demo.rounds[0]
  const rounds = points.map((point, i) => ({
    ...base,
    key: 'mock-' + i,
    number: i + 1,
    match: 'demo' + i,
    game: 'demo' + i,
    startedAt: 100 + i,
    inventory: i % 2 ? 'without' : 'with',
    casts: [{ ...base.casts[0], point }],
  }))
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="roundnote-source" content="local">',
    )
    await r.fulfill({ response, body })
  })
  await page.goto('/')
  const plot = page.locator('.arena')
  await expect(plot.locator('text')).toHaveCount(0)
  await expect(plot.locator('pattern')).toHaveAttribute('width', '10')
  await expect(page.locator('.scaleLabel')).toHaveText('10 m grid')
  const xy = await plot.locator('g[role=button]').evaluateAll((nodes) =>
    nodes.map((el) => {
      const m = (el as SVGGElement).transform.baseVal.getItem(0).matrix
      return [m.e, m.f]
    }),
  )
  const [left, top, w, h] = (await plot.getAttribute('viewBox'))!.split(' ').map(Number)
  expect(xy).toHaveLength(4)
  for (const [x, y] of xy) expect(x >= left && x <= left + w && y >= top && y <= top + h).toBe(true)
  expect(xy[1][0] - xy[0][0]).toBe(60)
  expect(xy[1][1] - xy[0][1]).toBe(-110)
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const boxes = await plot.evaluateAll((els) => els.map((e) => e.getAttribute('viewBox')))
  expect(boxes.length).toBe(2)
  expect(boxes[0]).toBe(boxes[1])
  await expect(page.locator('svg.arena pattern')).toHaveCount(2)
})

test('no reliable cast, result or inventory never appears as zero percent or a guessed origin', async ({
  page,
}) => {
  const base = demo.rounds[0]
  const rounds = [{ ...base, won: null, planted: null, loadout: null, inventory: 'unknown', casts: [] }]
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="roundnote-source" content="local">',
    )
    await r.fulfill({ response, body })
  })
  await page.goto('/')
  await expect(page.getByText('No qualifying casts', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
  await expect(page.getByRole('button', { name: /Centre on/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  const team = page.getByRole('region', { name: 'Team totals' })
  await expect(team).not.toContainText('0%')
  await expect(team).not.toContainText('0/0')
  await expect(page.getByRole('button', { name: 'Review Meridian attack' })).toBeDisabled()
  await page.getByRole('button', { name: 'Review brief' }).click()
  const brief = page.getByRole('dialog')
  await expect(brief).toContainText('Unavailable')
  await expect(brief).not.toContainText('0/0')
  await expect(brief).not.toContainText('0%')
})

async function sameDay(page: import('@playwright/test').Page, missing = false) {
  const base = demo.rounds[0]
  const rounds = [1, 1, 2, 3, 3].map((session, i) => ({
    ...base,
    session,
    startedAt: 100 * session,
    number: [1, 2, 1, 1, 2][i],
    key: 'ex-' + i,
    inventory: 'with',
    casts: [{ ...base.casts[0], point: missing && session === 3 ? null : [i, 0] }],
  }))
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({
      response,
      body: (await response.text()).replace('<head>', '<head><meta name="roundnote-source" content="local">'),
    })
  })
  await page.goto('/')
}
test('missing latest positions show unavailable and label earlier baseline in the brief', async ({
  page,
}) => {
  await sameDay(page, true)
  await expect(page.locator('.metric strong')).toHaveText('—')
  const paper = page.getByTestId('print')
  await expect(paper).not.toContainText('3/3 qualifying rounds inside')
  await expect(paper).toContainText('0/2 reliable')
  await expect(paper).toContainText(/3\/3 earlier.*place the area/)
  await expect(paper).not.toContainText('supplied')
  await expect(page.locator('.finding button')).toHaveCount(0)
})
test('same-day point names expose game and state, including keyboard access on comparison plots', async ({
  page,
}) => {
  await sameDay(page)
  const pins = page.locator('svg.arena g[aria-label]')
  await expect(pins).toHaveCount(5)
  const names = await pins.evaluateAll((nodes) => nodes.map((e) => e.getAttribute('aria-label')))
  expect(new Set(names).size).toBe(5)
  for (const name of names) expect(name).toMatch(/G[123].*(Inside area|Elsewhere)/)
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await pins.first().focus()
  await expect(pins.first()).toBeFocused()
  await expect(page.locator('.tooltip')).toContainText('G1')
  await expect(page.locator('.group .flag')).toHaveCount(0)
})

test('thin possession cells flag small counts and the brief scopes its warning to Operator', async ({
  page,
}) => {
  await sameDay(page)
  const paper = page.getByTestId('print')
  await expect(paper).not.toContainText('Insufficient coverage')
  await expect(paper).not.toContainText('supplied')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Meridian defense' })).toContainText('Small sample')
})
