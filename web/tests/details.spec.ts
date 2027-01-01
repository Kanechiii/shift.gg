import { expect, test } from '@playwright/test'

test('the self-scout shortcut clears the phone navigation bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Review pattern' }).click()
  await expect(page.locator('#selfScout')).toBeFocused()
  const nav = (await page.locator('header').boundingBox())!
  expect((await page.locator('#selfScout').boundingBox())!.y).toBeGreaterThanOrEqual(nav.y + nav.height)
})

test('the finding opens its self-scout evidence and filtered map labels read naturally', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('region', { name: 'Cast timing' }).getByRole('button', { name: /^Under 10 s/ }).click()
  await expect(page.locator('.mapCard')).toContainText('Portraits count all casts')
  expect(await page.locator('main').innerText()).not.toMatch(/[·•]|\w\s*\/\s*\w/)
  await page.locator('.leadFinding').getByRole('button', { name: 'Review pattern' }).click()
  await expect(page.locator('#selfScout')).toBeFocused()
  await expect(page.locator('#selfScout')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(page.locator('.leadFinding button')).toHaveCount(0)
})

test('the default stays light and the dashboard uses readable labels in all views', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('.mapCard')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  for (const view of ['Team', 'Utility', 'Operator', 'Compare']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    const content = await page.locator('main').innerText()
    expect(content.match(/.{0,14}(?:[·•]|\b\d+\s*\/\s*\d+| \/ ).{0,15}/g), view).toBeNull()
  }
})

test('hover and keyboard reveal context without changing the sample or marks', async ({ page }) => {
  await page.goto('/')
  const team = page.locator('.scope .team')
  const peek = page.getByRole('tooltip')
  await team.hover()
  await expect(peek).toContainText('220 rounds')
  await page.keyboard.press('Escape')
  await expect(peek).toHaveCount(0)
  const marked = page.getByLabel('Mark round').first()
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  const face = page.locator('.roundFace').nth(2)
  await face.press('Enter')
  await expect(page.locator('.roundPane')).toContainText(/Round 14.*Team loadout[\d,]+.*Spike(Plant|No plant)/s)
  await expect(face).toBeFocused()
  await expect(marked).not.toBeChecked()
  await marked.check()
  await expect(page.locator('header .brief b')).toHaveText('1')
})

test('hovered portraits preserve badge and face strokes and keyboard focus', async ({ page }) => {
  await page.goto('/')
  const pin = page.locator('.arena .castTarget').first()
  const strokes = () => pin.locator('circle').evaluateAll((items) =>
    items.map((item) => [getComputedStyle(item).strokeWidth, getComputedStyle(item).stroke]))
  const before = await strokes()
  expect(before.length).toBeGreaterThan(2)
  await pin.hover()
  expect(await strokes()).toEqual(before)
  await expect(page.locator('.tooltip')).toContainText(/Lumi.*Vesper/)
  await expect(page.locator('.tooltip')).toContainText(/24 of 24 inside/)
  await page.keyboard.press('Tab')
  await pin.focus()
  await expect(pin).toBeFocused()
  expect(await strokes()).toEqual(before)
  await expect(page.locator('.reticle')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tooltip')).toHaveCount(0)
  await expect(page.locator('.reticle')).toBeVisible()
})

test('tapped details stay in the viewport and do not mark a round', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 740 } })
  await page.goto('/')
  for (const button of ['.scope .team', '.scope .patch', '.scope .range']) {
    const target = page.locator(button).first()
    await target.tap()
    const tip = page.getByRole('tooltip')
    await expect(tip).toBeVisible()
    const box = (await tip.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(740)
    await target.tap()
    await expect(tip).toHaveCount(0)
  }
  await expect(page.locator('header .brief b')).toHaveText('0')
  await page.close()
})

test('team metrics explain their denominators and keep unknown results separate', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await page.getByRole('button', { name: /Rounds won/ }).first().hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('118 won')
  await expect(tip).toContainText('102 lost')
  await page.getByRole('button', { name: /Plants on attack/ }).hover()
  await expect(tip).toHaveCount(1)
  await expect(tip).toContainText('110 attacking rounds')
  await page.getByRole('heading', { name: 'Team overview' }).click()
  await expect(tip).toHaveCount(0)
})

test('a desktop preview sits beside the agent without obscuring another portrait', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 })
  await page.goto('/')
  await page.locator('.portrait').first().hover()
  const card = page.locator('.tooltip[data-floating]')
  await expect(card).toBeVisible()
  const bounds = await card.boundingBox()
  const map = await page.locator('.plot').boundingBox()
  expect(bounds!.y + bounds!.height).toBeLessThan(map!.y + map!.height)
  const covered = await page.locator('.portrait').evaluateAll((nodes, box) =>
    nodes.some((node) => {
      const r = node.getBoundingClientRect()
      return r.left < box.x + box.width && r.right > box.x && r.top < box.y + box.height && r.bottom > box.y
    }), bounds!)
  expect(covered).toBe(false)
  await page.setViewportSize({ width: 320, height: 740 })
  await expect(card).toHaveCount(0)
})

test('touch previews a portrait before placing the manual area', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
  await page.goto('/')
  const portrait = page.locator('.arena .portrait').first()
  const reset = page.getByRole('button', { name: 'Restore automatic area' })
  await portrait.tap()
  await expect(page.locator('.tooltip')).toContainText('Lumi as Vesper')
  await expect(page.locator('.mapGuide')).toContainText('Tap again to centre')
  await expect(reset).toHaveCount(0)
  await portrait.tap()
  await expect(reset).toBeVisible()
  await reset.tap()
  await expect(reset).toHaveCount(0)
  await page.close()
})

test('opening a round never marks it', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.roundCard').nth(1)
  await row.locator('.roundFace').click()
  await expect(row.locator('.roundFace')).toHaveAttribute('aria-pressed', 'true')
  await expect(row.getByRole('checkbox')).not.toBeChecked()
  await page.locator('.roundPane').getByRole('button', { name: 'Add to brief' }).click()
  await expect(row.getByRole('checkbox')).toBeChecked()
})
