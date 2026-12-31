import { expect, test } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }
import duel from '../src/duel.json' with { type: 'json' }

test('the map guide shows the correct landscape and the banner follows the team', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.teamBanner .current .crest')).toHaveAttribute('data-team', 'aster')
  await expect(page.locator('.teamBanner .crest')).toHaveCount(2)
  await expect(page.locator('.teamBanner')).toContainText('Phoenix GC')
  await expect(page.locator('.reviewCover img, .coachFocus')).toHaveCount(0)
  for (const [map, landmark] of [
    ['Meridian', 'Observatory'],
    ['Forge', 'Foundry'],
    ['Basin', 'Spillway'],
  ]) {
    await page.getByLabel('Map', { exact: true }).selectOption(map)
    const guide = page.locator('.mapProfile')
    await guide.hover()
    const tip = page.getByRole('tooltip')
    await expect(tip).toContainText(landmark)
    await expect(tip.locator('.vista')).toBeVisible()
    await expect(page.locator('.floorPlan .peekDeck')).toBeVisible()
    await expect(page.locator('.floorPlan image')).toHaveCount(1)
    await expect(page.locator('.areaName[data-site]')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(tip).toHaveCount(0)
  }
  await page.locator('[data-player="Roan"]').click()
  await expect(page.locator('.teamBanner .current .crest')).toHaveAttribute('data-team', 'phoenix')
})

test('each cutaway contains every located cast on both fictional teams', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Meridian', 'Basin', 'Forge']) {
    await page.getByLabel('Map', { exact: true }).selectOption(name)
    const casts = demo.rounds
      .filter((r) => r.map === name)
      .flatMap((round) => {
        const { home, away } = duel.rounds[round.key as keyof typeof duel.rounds]
        return [...round.casts, ...home.casts, ...away.casts].flatMap((c) => (c.point ? [c.point] : []))
      })
    expect(casts.length).toBeGreaterThan(0)
    const outside = await page.locator('.arena .peekDeck clipPath path').evaluate((el, points) => {
      const floor = el as SVGPathElement
      const deck = floor.closest<SVGGElement>('.peekDeck')!
      const camera = deck.closest<SVGGElement>('.camera')!
      const inverse = deck.getCTM()!.inverse().multiply(camera.getCTM()!)
      return points.filter(([x, y]) => !floor.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse)))
    }, casts)
    expect(outside, name).toEqual([])
  }
})

test('the role and four illustrated skills follow the active profile', async ({ page }) => {
  await page.goto('/')
  await page.locator('.profileTrigger').click()
  for (const row of await page.locator('.squad button[data-agent]').all()) {
    if ((await row.getAttribute('aria-pressed')) !== 'true') await row.click()
    const agent = (await row.getAttribute('data-agent'))!
    const guide = page.locator('.skillGuide')
    await expect(guide).toHaveAttribute('data-kit', agent)
    await expect(guide.locator('button svg')).toHaveCount(4)
    await expect(guide.locator('button').first()).toHaveAttribute('aria-pressed', 'true')
    await guide.locator('button').last().press('Enter')
    await expect(guide).toContainText('Ultimate')
    await expect(page.getByLabel('Ability', { exact: true })).toHaveValue(new RegExp(agent))
  }
})

test('the evidence filter hint clears the sticky bar and rounded edges', async ({ page }) => {
  await page.goto('/')
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    await page.getByLabel('Evidence type').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.getByLabel('Evidence type').hover()
    const tip = page.locator('.controlHint')
    await expect(tip).toHaveText('Evidence type')
    await expect(tip).toBeInViewport({ ratio: 1 })
    expect(
      await tip.evaluate(
        (el) =>
          el.getBoundingClientRect().top >= document.querySelector('header')!.getBoundingClientRect().bottom,
      ),
    ).toBeTruthy()
    await page.keyboard.press('Escape')
    await expect(tip).toHaveCount(0)
  }
})

test('only a recorded shot appears on its round preview', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.castTrack, .mapFrame input[type=range], .shotReadout')).toHaveCount(0)
  const pins = page.locator('.castTarget')
  const shot = page.locator('.mapGuide .tooltip .shotReadout')
  await pins.first().hover()
  await expect(shot).toContainText('Operator')
  await expect(page.locator('.mapGuide .tooltip')).toHaveAttribute('data-floating', '')
  await expect(shot).toContainText('Vesper')
  await expect(shot).toContainText('Ember')
  await expect(shot).toContainText('12.8 s after buy')
  await expect(shot.locator('svg')).toBeVisible()
  await page.mouse.move(1, 1)
  await expect(shot).toHaveCount(0)
  await pins.first().focus()
  await expect(shot).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(shot).toHaveCount(0)
  await page.keyboard.press('Home')
  await expect(shot).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(shot).toHaveCount(0)
})

test('lineups can widen inline, retain square faces and return to the map', async ({ page }) => {
  await page.goto('/')
  const lineups = page.locator('.lineups')
  const start = (await lineups.boundingBox())!.width
  const expand = page.getByRole('button', { name: 'Expand lineups' })
  await expand.click()
  await expect.poll(async () => (await lineups.boundingBox())!.width).toBeGreaterThan(start * 2)
  await expect(page.locator('.squad button[data-agent]')).toHaveCount(10)
  expect(
    await page
      .locator('.squad .agentPhoto')
      .evaluateAll((nodes) => nodes.every((n) => n.clientWidth >= 42 && n.clientWidth === n.clientHeight)),
  ).toBe(true)
  await page.locator('[data-player="Roan"]').click()
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expand.press('Enter')
  await page.keyboard.press('Escape')
  await expect(lineups.locator('summary')).toBeFocused()
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.scope .team')).toHaveText('Phoenix GC')
  await expect(page.locator('.mapCard')).toBeInViewport()
})

test('timing sits under the map before the questions, with map and comparison details on demand', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Review focus' })).toHaveCount(0)
  const top = (name: string) =>
    page.getByRole('region', { name }).evaluate((n) => n.getBoundingClientRect().top)
  const map = (await page.locator('.mapCard').boundingBox())!
  const timing = (await page.getByRole('region', { name: 'Cast timing' }).boundingBox())!
  expect(timing.y).toBeGreaterThan(map.y + map.height)
  expect(Math.abs(timing.x - map.x)).toBeLessThan(2)
  expect(await top('Review questions')).toBeGreaterThan(await top('Cast timing'))
  await expect(page.locator('.trend')).not.toBeVisible()
  await page.getByText('Compare periods', { exact: true }).click()
  await expect(page.locator('.trend')).toBeVisible()
  const guide = page.getByRole('button', { name: 'Map controls' })
  await expect(guide).toHaveAttribute('aria-expanded', 'false')
  await guide.click()
  await expect(page.locator('.mapHint:not(.srOnly)')).toBeInViewport()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.locator('.mapHint')).toContainText('Drag the map')
  await guide.click()
  await expect(page.locator('.mapHint:not(.srOnly)')).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Map visibility' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await top('Review questions')).toBeGreaterThan(await top('Cast timing'))
})

test('cast timing follows the latest game and evidence filters without filtering its own denominator', async ({ page }) => {
  await page.goto('/')
  const timing = page.getByRole('region', { name: 'Cast timing' })
  const early = timing.getByRole('button', { name: /^Under 10 s/ })
  const latest = page.getByRole('button', { name: 'Latest game, 10 casts' })
  const count = page.getByTestId('evidence-count')
  const clear = page.getByRole('button', { name: 'Clear time filter' })
  await expect(early).toContainText('24 of 40')
  await latest.click()
  await expect(early).toContainText('5 of 10')
  await expect(timing.locator('.flowFoot')).toContainText('10 of 11 eligible rounds with a located cast')
  await early.click()
  await expect(count).toHaveText('5 rounds')
  await expect(early).toHaveAttribute('aria-pressed', 'true')
  await expect(early).toContainText('5 of 10')
  await expect(latest).toHaveAttribute('aria-pressed', 'true')
  await clear.click()
  await expect(count).toHaveText('11 rounds')
  const origin = page.getByLabel('Evidence type')
  await origin.selectOption('Elsewhere')
  await expect(early).toContainText('3 of 7')
  await expect(timing.locator('.flowFoot')).toHaveText('7 of 7 eligible rounds with a located cast')
  await early.click()
  await expect(count).toHaveText('3 rounds')
  await expect(early).toContainText('3 of 7')
  await expect(origin).toHaveValue('Elsewhere')
  await expect(latest).toHaveAttribute('aria-pressed', 'true')
  await clear.click()
  await expect(count).toHaveText('7 rounds')
  await expect(latest).toHaveAttribute('aria-pressed', 'true')
})
