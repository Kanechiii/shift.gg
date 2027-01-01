import { expect, test } from '@playwright/test'
import { selectFocus } from './ask'
import { testGrid } from '../src/floor.fixture'
import demo from '../src/demo.json' with { type: 'json' }

const count = 'evidence-count'

test('Operator rounds preview the shooter when a cast is missing or came from elsewhere', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const strip = page.getByRole('group', { name: 'Rounds by game' })
  const pane = page.locator('.roundPane')
  for (const [date, n, second, x] of [['Nov 12', 11, '3.6', 24], ['Nov 16', 15, '31.3', 25]] as const) {
    await strip.getByRole('button', { name: new RegExp(date) }).click()
    const round = page.locator('.roundCard').filter({ has: page.getByLabel('Mark round ' + n + ' ') })
    await expect(round).toContainText('Site A')
    await expect(round).toContainText('Vesper')
    await expect(round).toContainText(second + ' s after buy')
    await expect(round.getByRole('checkbox')).toHaveAccessibleName(/Operator.*Site A/)
    await round.locator('.roundFace').click()
    await expect(pane).toContainText('Site A')
    await expect(pane).toContainText(second + ' s after buy')
    await expect(pane).not.toContainText(/Cast origin|No matching event|Site C|9\.6 s/)
    const marker = pane.locator('.roundShot')
    await expect(marker).toHaveAttribute('cx', String(x))
    await expect(marker).toHaveAttribute('cy', '20')
    await expect(pane.locator('.castMap svg')).toHaveAttribute('viewBox',
      (await page.locator('.operatorUse .castMap svg').getAttribute('viewBox'))!)
  }
})

test('Operator details preserve multiple shooters, unknown positions, unreadable weapons and empty rounds', async ({ page }) => {
  const shots = [
    { agent: 'Vesper', point: testGrid(-2, 4), second: 19.96 },
    { agent: 'Orbit', point: null, second: 29 },
    { agent: 'Vesper', point: testGrid(7, -11), second: 48 },
  ]
  const rounds = [shots, null, [], [shots[1]]].map((list, i) => ({
    ...demo.rounds[0], key: 'sample-' + i, number: i + 1, shots: list, holders: ['Reef'],
  }))
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({ response, body: (await response.text()).replace('<head>',
      '<head><meta name="shift-gg-source" content="local">') })
  })
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await expect(page.getByTestId(count)).toHaveText('4 rounds')
  const face = page.locator('.roundFace').first()
  await expect(face).toContainText(/Vesper.*<20\.0 s after buy.*Orbit.*29\.0 s after buy.*Vesper.*48\.0 s after buy/)
  await expect(face).toContainText('Buy end, Reef')
  expect(await face.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await face.click()
  const pane = page.getByRole('dialog', { name: 'Round details' })
  const markers = pane.locator('.roundShot')
  await expect(markers).toHaveCount(2)
  const numbers = pane.locator('.shotNumber')
  await expect(numbers).toHaveText(['1', '3'])
  const fill = await markers.first().evaluate(el => getComputedStyle(el).fill)
  await expect(numbers.first()).not.toHaveCSS('fill', fill)
  await expect(markers.first()).not.toHaveCSS('stroke', 'none')
  await expect(markers.first()).toHaveAttribute('cx', '20')
  await expect(markers.first()).toHaveAttribute('cy', '10')
  await expect(markers.last()).toHaveAttribute('cx', '-55')
  await expect(markers.last()).toHaveAttribute('cy', '-35')
  await expect(pane.locator('.castMap svg')).toHaveAttribute('viewBox',
    (await page.locator('.operatorUse .castMap svg').getAttribute('viewBox'))!)
  await expect(pane.getByRole('listitem')).toHaveCount(3)
  await expect(pane.getByRole('listitem').nth(1)).toContainText(/Orbit.*29\.0 s after buy.*Position missing/)
  await expect(pane).toContainText(/Operator at buy end.*Reef/)
  expect(await pane.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  for (const label of ['Weapon unreadable', 'No recorded eliminations', 'Position missing']) {
    await pane.getByRole('button', { name: 'Next round' }).click()
    await expect(pane).toContainText(label)
    await expect(markers).toHaveCount(0)
  }
  await expect(pane).toContainText('29.0 s after buy')
  await pane.getByRole('button', { name: 'Close round' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await face.click()
  await expect(pane).toContainText('<20.0 s after buy')
})

test('game cards preview the filters and stay in step with the rest of the review', async ({ page }) => {
  await page.goto('/')
  const strip = page.getByRole('group', { name: 'Rounds by game' })
  const latest = strip.getByRole('button', { name: /Nov 16/ })
  await expect(strip.getByRole('button')).toHaveCount(5)
  await expect(latest.locator('[data-tone=warm]')).toHaveCount(3)
  await page.getByLabel('Evidence type').selectOption('Inside area')
  await expect(latest).toHaveAccessibleName(/3 shown/)
  await expect(latest.locator('i:not([data-off])')).toHaveCount(3)
  await latest.click()
  await expect(page.getByTestId(count)).toHaveText('3 rounds')
  await expect(page.locator('.roundCard')).toHaveCount(3)
  await page.locator('.insight').getByRole('button', { name: /Inspect.*Nov 6/ }).click()
  await expect(strip.getByRole('button', { name: /Nov 6/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(count)).toHaveText('11 rounds')
  await strip.getByRole('button', { name: /All rounds/ }).click()
  await expect(page.getByTestId(count)).toHaveText('44 rounds')
})

test('sorting reorders the cards without losing marks', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Mark round 1 2026-11-02').check()
  const sort = page.getByLabel('Sort rounds')
  await sort.selectOption('latest')
  await expect(page.locator('.roundGroups h3').first()).toContainText('Nov 16, 2026')
  await sort.selectOption('loadout')
  await expect(page.locator('.roundGroups h3')).toHaveCount(0)
  const loadout = async () => Number((await page.locator('.roundPane dl > div').filter({ hasText: 'Team loadout' }).locator('dd').innerText()).replace(/\D/g, ''))
  const first = await loadout()
  await page.getByRole('button', { name: 'Next round' }).click()
  expect(await loadout()).toBeLessThanOrEqual(first)
  await sort.selectOption('distance')
  const far = () => page.locator('.roundPane dl > div').filter({ hasText: 'From centre' }).locator('dd').innerText()
  const farthest = parseFloat(await far())
  await page.getByRole('button', { name: 'Next round' }).click()
  expect(parseFloat(await far())).toBeLessThanOrEqual(farthest)
  await page.getByRole('button', { name: /Marked only/ }).click()
  await expect(page.getByTestId(count)).toHaveText('1 round')
  await expect(page.getByLabel('Mark round')).toBeChecked()
})

test('the reviewed round follows sorting, compatible filters, view changes and a saved selection', async ({ page }) => {
  await page.goto('/')
  const sort = page.getByLabel('Sort rounds')
  await sort.selectOption('latest')
  const mark = page.getByLabel('Mark round 15 2026-11-16')
  const face = page.locator('.roundCard').filter({ has: mark }).locator('.roundFace')
  await face.press('Enter')
  await expect(face).toBeFocused()
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  // On the oldest-first list this game falls beyond the initial page.
  await sort.focus()
  await sort.selectOption('date')
  await expect(sort).toBeFocused()
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  const inventory = page.getByLabel('Inventory', { exact: true })
  await inventory.selectOption('with')
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await inventory.selectOption('without')
  await expect(face).toHaveCount(0)
  await expect(page.locator('.roundFace').first()).toHaveAttribute('aria-pressed', 'true')
  await inventory.selectOption('All')
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.roundPane')).toContainText('31.3 s after buy')
  await mark.check()
  const map = page.getByLabel('Map', { exact: true })
  await map.selectOption('Basin')
  await page.locator('.roundFace').nth(1).click()
  await page.getByRole('button', { name: 'Return to saved selection' }).click()
  await expect(map).toHaveValue('Meridian')
  await expect(mark).toBeChecked()
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.roundPane h3')).toHaveText('Round 15')
  await expect(page.locator('.roundPane .paneHead')).toContainText('Nov 16, 2026')
})

test('stepping past the last card reveals the next game', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.roundCard')).toHaveCount(22)
  await page.locator('.roundFace').last().click()
  await page.getByRole('button', { name: 'Next round' }).click()
  await expect(page.locator('.roundCard')).toHaveCount(44)
  await expect(page.locator('.roundPane h3')).toHaveText('Round 1')
  await expect(page.locator('.roundCard[data-current]')).toHaveCount(1)
})

test('the preview places a cast where the main map places it', async ({ page }) => {
  await page.goto('/')
  for (const map of ['Meridian', 'Basin', 'Forge']) {
    await page.getByLabel('Map', { exact: true }).selectOption(map)
    await page.getByRole('button', { name: 'Agent portraits' }).evaluate((el) => {
      if (el.getAttribute('aria-pressed') === 'true') (el as HTMLElement).click()
    })
    await page.locator('.castMap').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    const at = (frame: string, mark: string) => page.evaluate(([frame, mark]) => {
      const f = document.querySelector(frame)!.getBoundingClientRect()
      const m = document.querySelector(mark)!.getBoundingClientRect()
      return [(m.x + m.width / 2 - f.x) / f.width, (m.y + m.height / 2 - f.y) / f.height]
    }, [frame, mark])
    const [x, y] = await at('.castMap', '.castMap > i')
    const [mainX, mainY] = await at('svg.arena', 'svg.arena .castTarget circle:last-child')
    expect(x, map).toBeCloseTo(mainX, 1)
    expect(y, map).toBeCloseTo(mainY, 1)
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a round opens in a sheet that steps, marks and returns focus', async ({ page }) => {
    await page.goto('/')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    const face = page.locator('.roundFace').nth(2)
    await face.tap()
    const sheet = page.getByRole('dialog', { name: 'Round details' })
    await expect(sheet).toContainText('Round 3')
    const box = (await sheet.boundingBox())!
    expect(box.width).toBeLessThanOrEqual(390)
    await sheet.getByRole('button', { name: 'Next round' }).tap()
    await expect(sheet).toContainText('Round 4')
    await sheet.evaluate((el) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 500 })
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(300)], changedTouches: [touch(300)], bubbles: true }))
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(120)], bubbles: true }))
    })
    await expect(sheet).toContainText('Round 5')
    await sheet.getByRole('button', { name: 'Add to brief' }).tap()
    await sheet.getByRole('button', { name: 'Close round' }).tap()
    await expect(sheet).toHaveCount(0)
    await expect(face).toBeFocused()
    await expect(page.locator('header .brief b')).toHaveText('1')
    await expect(page.getByLabel('Mark round 5 2026-11-02')).toBeChecked()
  })

  test('brief focus opens on touch without horizontal scrolling or changing marks', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Mark round').first().check()
    await page.locator('#briefFocus').tap()
    await page.getByLabel('Brief topic').selectOption('sensitivity')
    await expect(page.locator('.finding')).toBeInViewport()
    await expect(page.locator('.finding')).toContainText('Moving at most one cast')
    await page.getByRole('button', { name: 'Review tip' }).tap()
    await expect(page.getByRole('tooltip')).toBeInViewport()
    await page.locator('#briefFocus').tap()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await expect(page.getByLabel('Mark round').first()).toBeChecked()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('brief focus stays inside evidence, follows the keyboard and prints its selected topic', async ({ page }) => {
  await page.goto('/')
  const summary = page.locator('.evidence #briefFocus')
  await summary.press('Enter')
  await page.keyboard.press('Tab')
  const topics = page.getByLabel('Brief topic')
  await expect(topics).toBeFocused()
  await topics.selectOption('counter')
  await expect(summary).toContainText('Counterexamples')
  await expect(page.locator('.finding')).toHaveCount(1)
  await expect(page.getByTestId('print')).toContainText('Counterexamples')
  await summary.press('Enter')
  await expect(page.locator('.finding')).toBeHidden()
  await expect(summary).toBeFocused()
  await summary.press('Space')
  await expect(topics).toHaveValue('counter')
  const tip = page.getByRole('button', { name: 'Review tip' })
  await tip.hover()
  await expect(page.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
})

test('a slow frame never pulls the keyboard back to the brief focus control', async ({ page }) => {
  await page.addInitScript(() => {
    window.requestAnimationFrame = (run) => window.setTimeout(() => run(performance.now()), 400)
  })
  await page.goto('/')
  await selectFocus(page, 'consistency')
  const evidence = page.locator('.finding').getByRole('button', { name: 'Check reliable casts' })
  await evidence.focus()
  // Outlast the delayed frame before pressing the key.
  await page.waitForTimeout(600)
  await expect(evidence).toBeFocused()
  await evidence.press('Enter')
  await expect(page.getByTestId(count)).toHaveText('40 rounds')
})
