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
    await expect(plot.locator('.areaName[data-site]')).toHaveText(['Site A', 'Site B', 'Site C'])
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

test('Utility restores zoom and pan across tabs and a marked selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const plot = page.locator('svg.arena')
  const initial = await plot.getAttribute('viewBox')
  await page.getByLabel('Mark round').first().check()
  await button('Zoom in').click()
  await button('Zoom in').click()
  const zoomed = await plot.getAttribute('viewBox')
  expect(zoomed).not.toBe(initial)
  await plot.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const { x, y, width, height } = (await plot.boundingBox())!
  await page.mouse.move(x + width * 0.8, y + height * 0.2)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.65, y + height * 0.15, { steps: 4 })
  await page.mouse.up()
  await expect(plot).not.toHaveAttribute('viewBox', zoomed!)
  const panned = await plot.getAttribute('viewBox')
  await button('Compare').click()
  await expect(plot).toHaveCount(2)
  await expect(plot.first()).toHaveAttribute('viewBox', initial!)
  await button('Utility').click()
  await expect(plot).toHaveAttribute('viewBox', panned!)
  await page.getByLabel('Map', { exact: true }).selectOption('Basin')
  await expect(button('Zoom out')).toBeDisabled()
  await button('Return to saved selection').click()
  await expect(plot).toHaveAttribute('viewBox', panned!)
  await button('Fit map').click()
  await expect(plot).toHaveAttribute('viewBox', initial!)
  await button('Zoom in').click()
  await button('Zoom in').click()
  await expect(plot).toHaveAttribute('viewBox', zoomed!)
})

test('earlier recurrence keeps its original denominator while reviewing exceptions', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  await expect(page.locator('.metric b')).toHaveText('21 of 30')
  await page.getByLabel('Evidence type').selectOption('Elsewhere')
  await expect(page.getByTestId('evidence-count')).toHaveText('9 rounds')
  await expect(page.locator('.metric b')).toHaveText('21 of 30')
  await expect(page.locator('.metric strong')).toHaveText('70%')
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
      '<head><meta name="shift-gg-source" content="local">',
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
  // All local views use +Y to the right and +X up. Alignment remains unverified.
  expect(xy[1][0] - xy[0][0]).toBe(110)
  expect(xy[1][1] - xy[0][1]).toBe(-60)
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
      '<head><meta name="shift-gg-source" content="local">',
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
  await expect(team).not.toContainText('0 of 0')
  await expect(page.getByRole('button', { name: 'Review Meridian attack' })).toBeDisabled()
  await page.getByRole('button', { name: 'Review brief' }).click()
  const brief = page.getByRole('dialog')
  await expect(brief).toContainText('Comparison unavailable')
  await expect(brief).not.toContainText('0 of 0')
  await expect(brief).not.toContainText('0%')
})

test('latest game coverage links only the round without an observed cast', async ({ page }) => {
  await page.goto('/')
  const coverage = page.getByRole('group', { name: 'Latest game coverage' })
  await expect(coverage).toContainText('10 of 11 rounds located')
  await expect(page.locator('.metric strong')).toHaveText('30%')
  await page.getByRole('button', { name: 'Earlier games, 30 casts' }).click()
  await expect(coverage).toHaveCount(0)
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await coverage.getByRole('button', { name: /1 without an observed cast/ }).press('Enter')
  await expect(page.getByLabel('Evidence type')).toHaveValue('No observed cast')
  await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
})

test('latest game coverage separates missing positions from unobserved casts on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const rounds = demo.rounds.map((r) =>
    r.date === '2026-11-16' && r.map === 'Meridian' && r.side === 'defender'
      ? { ...r, casts: r.casts.map((cast) => ({ ...cast, point: null })) }
      : r,
  )
  await showRounds(page, rounds)
  const coverage = page.getByRole('group', { name: 'Latest game coverage' })
  await expect(page.locator('.metric strong')).toHaveText('—')
  await expect(coverage).toContainText('0 of 11 rounds located')
  await coverage.getByRole('button', { name: /10 unreliable positions/ }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('10 rounds')
  await coverage.getByRole('button', { name: /1 without an observed cast/ }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('1 round')
  await expect(page.getByLabel('Evidence type')).toHaveValue('No observed cast')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

async function sameDay(
  page: import('@playwright/test').Page,
  { missing = false, unknownOrder = false, separateMatches = false, latestOffset = 0 } = {},
) {
  const base = demo.rounds[0]
  const rounds = [1, 1, 2, 3, 3].map((session, i) => ({
    ...base,
    session,
    match: separateMatches ? 'm' + session : base.match,
    startedAt: unknownOrder ? null : 100 * session,
    number: [1, 2, 1, 1, 2][i],
    key: 'ex-' + i,
    inventory: 'with',
    casts: [
      {
        ...base.casts[0],
        point: missing && session === 3 ? null : [session === 3 ? i + latestOffset : i, 0],
      },
    ],
  }))
  await showRounds(page, rounds)
}

async function showRounds(page: import('@playwright/test').Page, rounds: unknown[]) {
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({
      response,
      body: (await response.text()).replace('<head>', '<head><meta name="shift-gg-source" content="local">'),
    })
  })
  await page.goto('/')
}
test('missing latest positions show unavailable and label earlier baseline in the brief', { tag: '@review' }, async ({
  page,
}) => {
  await sameDay(page, { missing: true })
  await expect(page.locator('.metric strong')).toHaveText('—')
  const paper = page.getByTestId('print')
  await expect(paper).not.toContainText(/used (less|more) often/)
  await expect(paper).toContainText('0 of 2 located')
  await expect(paper).toContainText(/3 of 3 earlier.*place the area/)
  await expect(paper).not.toContainText('supplied')
  await page.locator('#briefFocus').click()
  await expect(page.locator('.finding .matches')).toHaveCount(0)
  const coverage = page.getByRole('group', { name: 'Latest game coverage' })
  await expect(coverage).toContainText('0 of 2 rounds located')
  await coverage.getByRole('button', { name: /2 unreliable positions/ }).click()
  await expect(page.getByLabel('Evidence type')).toHaveValue('Unreliable position')
  await expect(page.getByTestId('evidence-count')).toHaveText('2 rounds')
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

test('narrow map takes two Tabs from the last period control to Zoom in', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const zoom = page.getByRole('button', { name: 'Zoom in' })
  await page.getByRole('group', { name: 'Game period' }).getByRole('button').last().focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('svg.arena g:focus')).toHaveCount(1)
  await page.keyboard.press('Tab')
  await expect(zoom).toBeFocused()
})

test('zoomed map arrows visit only visible casts and wrap in both directions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const plot = page.locator('svg.arena')
  const pins = plot.locator('g[aria-label]')
  const casts = await pins.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { e: x, f: y } = (node as SVGGElement).transform.baseVal.getItem(0).matrix
      return { x, y, name: node.getAttribute('aria-label')! }
    }),
  )
  expect(casts).toHaveLength(40)
  const zoom = page.getByRole('button', { name: 'Zoom in' })
  for (let i = 0; i < 3; i++) await zoom.click()
  const [left, top, width, height] = (await plot.getAttribute('viewBox'))!.split(' ').map(Number)
  const expected = casts.filter(({ x, y }) => x >= left && y >= top && x <= left + width && y <= top + height)
  expect(expected.length).toBeGreaterThan(1)
  expect(expected.length).toBeLessThan(casts.length)
  await expect(pins).toHaveCount(expected.length)
  // Zoom may split a portrait group. The individual cast identity and order must stay fixed,
  // and the newly announced group sizes must account for every visible cast exactly once.
  const groups = await pins.evaluateAll((nodes) => nodes.map((node) => {
    const badge = node.querySelector('.portrait')
    return {
      count: Number(badge?.getAttribute('data-count') ?? 0),
      inside: Number(badge?.getAttribute('data-inside') ?? 0),
      name: node.getAttribute('aria-label'),
    }
  }))
  expect(groups.reduce((n, g) => n + g.count, 0)).toBe(expected.length)
  expect(groups.reduce((n, g) => n + g.inside, 0)).toBe(expected.filter((e) => e.name.includes('Inside area')).length)
  const visible = expected.map((cast, i) => {
    const { count, inside } = groups[i]
    const name = cast.name.replace(/, \d+ casts, \d+ inside$/, '')
    return count > 1 ? name + ', ' + count + ' casts, ' + inside + ' inside' : name
  })
  expect(groups.map((g) => g.name)).toEqual(visible)
  const stops = plot.locator('g[tabindex="0"]')
  expect(await stops.count()).toBe(1)
  await stops.focus()
  for (const name of visible) {
    await expect(plot.locator('g:focus')).toHaveAttribute('aria-label', name)
    await expect(plot.locator('g:focus')).toBeInViewport()
    await page.keyboard.press('ArrowRight')
  }
  const current = plot.locator('g:focus')
  await expect(current).toHaveAttribute('aria-label', visible[0])
  await page.keyboard.press('End')
  await expect(current).toHaveAttribute('aria-label', visible.at(-1)!)
  await page.keyboard.press('Home')
  await expect(current).toHaveAttribute('aria-label', visible[0])
  await page.keyboard.press('ArrowLeft')
  await expect(current).toHaveAttribute('aria-label', visible.at(-1)!)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(current).toHaveAttribute('aria-label', visible.at(-1)!)
  await page.keyboard.press('Enter')
  await expect(page.getByText('Manual area', { exact: true })).toBeVisible()
})

test('Tab skips clipped points at maximum zoom on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const zoom = page.getByRole('button', { name: 'Zoom in' })
  for (let i = 0; i < 3; i++) await zoom.click()
  await page.getByRole('group', { name: 'Game period' }).getByRole('button').last().focus()
  await page.keyboard.press('Tab')
  const focused = page.locator('svg.arena g:focus')
  await expect(focused).toHaveCount(1)
  expect(
    await focused.evaluate((el) => {
      const box = (el as SVGGElement).ownerSVGElement!.getBoundingClientRect()
      const p = el.getBoundingClientRect()
      const x = p.x + p.width / 2,
        y = p.y + p.height / 2
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
    }),
  ).toBe(true)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeFocused()
})

test('unknown order uses aliases in the map and brief only while needed', async ({ page }) => {
  await sameDay(page, { unknownOrder: true, separateMatches: true })
  const paper = page.getByTestId('print').locator('.briefRows b')
  const pins = page.locator('svg.arena g[aria-label]')
  await expect(paper).toHaveText([/Game A/, /Game B/, /Game C/])
  await expect(pins.first()).toHaveAccessibleName(/Game A/)
  await page.getByRole('button', { name: '3 matches' }).click()
  const boxes = page.locator('.matchChoice input')
  await boxes.nth(2).uncheck()
  await boxes.nth(1).uncheck()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(paper).toHaveCount(1)
  await expect(paper).not.toContainText(/Game [A-Z]|G\d/)
  await expect(pins.first()).not.toHaveAccessibleName(/Game [A-Z]|G\d/)
})

for (const unknown of [false, true]) {
  test(
    'stable same-day labels in evidence and print with ' + (unknown ? 'unknown' : 'known') + ' starts',
    async ({ page }) => {
      await sameDay(page, { unknownOrder: unknown, separateMatches: true })
      await page.getByRole('button', { name: '3 matches' }).click()
      await page.locator('.matchChoice input').nth(1).uncheck()
      await page.getByRole('button', { name: 'Done' }).click()
      const third = unknown ? /Game C/ : /G3/
      await expect(page.locator('svg.arena g[aria-label]').last()).toHaveAccessibleName(third)
      const mark = page.getByLabel('Mark round').last()
      await expect(mark).toHaveAccessibleName(third)
      await mark.check()
      await page.emulateMedia({ media: 'print' })
      const brief = page.getByTestId('print')
      await expect(brief.locator('.briefRows b')).toHaveText([unknown ? /Game A/ : /G1/, third])
      await expect(brief.getByTestId('marked-round')).toContainText(third)
      const pdf = await page.pdf({ format: 'A4' })
      expect(pdf.length).toBeGreaterThan(5000)
    },
  )
}

test('map visibility announces zoom, period changes and Fit map at 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const pins = page.locator('svg.arena g[aria-label]')
  const status = page.getByRole('status', { name: 'Map visibility' })
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
  const n = await pins.count()
  expect(n).toBeGreaterThan(0)
  expect(n).toBeLessThan(40)
  await expect(status).toHaveText(n + ' of 40 casts in view')
  await expect(status).toBeVisible()
  await expect(status).toHaveAttribute('aria-live', 'polite')
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await expect(status).toHaveText((await pins.count()) + ' of 10 casts in view')
  await page.getByRole('button', { name: 'Fit map' }).click()
  await expect(status).toHaveText('10 of 10 casts in view')
})

test('visible keyboard instructions describe each map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  for (const view of ['Utility', 'Compare']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    const plots = page.locator('svg.arena')
    await expect(plots).toHaveCount(view === 'Utility' ? 1 : 2)
    for (const plot of await plots.all()) {
      const id = await plot.getAttribute('aria-describedby')
      expect(id).toBeTruthy()
      await expect(page.locator('[id="' + id + '"]')).toBeVisible()
      await expect(plot).toHaveAccessibleDescription(/arrow keys/i)
    }
  }
})

test('an empty zoom window announces the selected total and how to recover', async ({ page }) => {
  await sameDay(page, { latestOffset: 30 })
  await page.getByRole('button', { name: 'Latest game, 2 casts' }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
  const plot = page.locator('svg.arena')
  await expect(plot.locator('g[tabindex]')).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Map visibility' })).toHaveText('0 of 2 casts in view')
  await expect(plot).toHaveAccessibleDescription(/fit map/i)
  await page.getByRole('button', { name: 'Fit map' }).click()
  await expect(plot).toHaveAccessibleDescription(/arrow keys/i)
  await expect(plot.locator('g[tabindex="0"]')).toHaveCount(1)
})

test('the date chart pools rounds and leaves missing results as gaps', async ({ page }) => {
  const source = demo.rounds[0]
  await showRounds(page, [true, null, false, true].map((won, i) => ({
    ...source, won, match: 'm' + i, key: 'partial-' + i, date: '2026-11-0' + (i + 1),
  })))
  await page.locator('nav').getByRole('button', { name: 'Team' }).click()
  await page.getByLabel('Group win rates').selectOption('date')
  await expect(page.locator('.dailyArea path[stroke]')).toHaveCount(1)
  const points = page.locator('.gamePoint')
  await points.nth(1).click()
  await expect(page.locator('.chartReading')).toContainText('No known results')
  await expect(page.locator('.chartReading')).not.toContainText('0%')
  await points.nth(2).press('Enter')
  await expect(page.locator('.chartReading')).toContainText('0%')
  await expect(page.locator('.chartReading')).toContainText('0 of 1 won')
})

test('longer selections page through game bars on phones without inventing dates', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 })
  await showRounds(page, Array.from({ length: 12 }, (_, i) => ({
    ...demo.rounds[0], date: 'Undated', match: 'm' + i, key: 'game-' + i,
  })))
  await page.locator('nav').getByRole('button', { name: 'Team' }).click()
  await expect(page.getByLabel('Group win rates')).toHaveCount(0)
  await expect(page.locator('.gamePoint')).toHaveCount(10)
  await page.getByRole('button', { name: 'Next data points' }).click()
  await expect(page.locator('.gamePoint')).toHaveCount(2)
  await expect(page.locator('.gamePoint').last()).toContainText('G12')
  await page.getByRole('button', { name: 'Previous data points' }).click()
  await expect(page.locator('.gamePoint').first()).toContainText('G1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a supported rise pairs the earlier outside cast with a latest repeat without fictional site names', async ({ page }) => {
  const base = demo.rounds[0]
  const rounds = [7, 6, 10].flatMap((hits, session) =>
    Array.from({ length: 10 }, (_, i) => ({
      ...base,
      key: `rise-${session}-${i}`,
      number: i + 1,
      session: session + 1,
      startedAt: (session + 1) * 100,
      casts: [{ ...base.casts[0], point: i < hits ? [24, 22] : [72, 24] }],
    })),
  )
  await showRounds(page, rounds)
  await page.getByRole('button', { name: 'Pair examples' }).click()
  for (const view of [page.getByRole('dialog'), page.getByTestId('print')]) {
    await expect(view).toContainText('used more often')
    await expect(view).toContainText('13 of 20 earlier casts (65%)')
    await expect(view).toContainText('10 of 10 in the latest game (100%)')
    await expect(view.getByTestId('marked-round')).toHaveText([/G2, Round 7.*Outside/, /G3, Round 1.*Inside/])
    await expect(view).not.toContainText(/Site [ABC]/)
  }
})
