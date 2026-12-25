import { expect, test } from '@playwright/test'
import { ask } from './ask'

const count = 'evidence-count'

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
    await expect(page.locator('header .brief b')).toHaveText('1')
    await expect(page.getByLabel('Mark round 5 2026-11-02')).toBeChecked()
  })

  test('flashcards swipe sideways and never widen the page', async ({ page }) => {
    await page.goto('/')
    const deck = page.locator('.topics')
    expect(await deck.evaluate((el) => el.scrollWidth > el.clientWidth * 2)).toBe(true)
    expect(await deck.evaluate((el) => getComputedStyle(el).scrollSnapType)).toContain('x')
    await ask(page, 'Could one cast change it?')
    await expect(page.locator('.finding')).toBeInViewport()
    await expect(page.locator('.finding')).toContainText('Moving at most one cast')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('a flashcard turns both ways, keeps the keyboard and prints its question', async ({ page }) => {
  await page.goto('/')
  const guidance = page.getByRole('region', { name: 'Review questions' })
  const front = page.locator('.flashFront').filter({ hasText: 'What challenges the change?' })
  await front.press('Enter')
  const title = page.locator('.finding .flashTitle')
  await expect(title).toBeFocused()
  await expect(title).toHaveText('What challenges the change?')
  await expect(page.locator('.finding')).toHaveCount(1)
  await expect(page.getByTestId('print')).toContainText('What challenges the change?')
  await title.press('Enter')
  await expect(page.locator('.finding')).toHaveCount(0)
  await expect(front).toBeFocused()
  await guidance.getByRole('button', { name: 'Strength', exact: true }).click()
  await expect(page.locator('.finding .flashTitle')).toHaveText('How strong is the evidence?')
})

test('a slow frame never pulls the keyboard back to a flashcard title', async ({ page }) => {
  await page.addInitScript(() => {
    window.requestAnimationFrame = (run) => window.setTimeout(() => run(performance.now()), 400)
  })
  await page.goto('/')
  await ask(page, 'How consistent were casts?')
  const evidence = page.locator('.finding').getByRole('button', { name: 'Check reliable casts' })
  await evidence.focus()
  // Outlast the delayed frame before pressing the key.
  await page.waitForTimeout(600)
  await expect(evidence).toBeFocused()
  await evidence.press('Enter')
  await expect(page.getByTestId(count)).toHaveText('40 rounds')
})
