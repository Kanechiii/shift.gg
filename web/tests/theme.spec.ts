import { expect, test } from '@playwright/test'

test('switching themes preserves the review and leaves printed briefs light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' })
  await page.goto('/')
  const toggle = page.getByRole('switch', { name: 'Dark mode' })
  const root = page.locator('html')
  await expect(toggle).not.toBeChecked()
  await expect(root).toHaveCSS('color-scheme', 'light')
  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  const latest = page.getByRole('group', { name: 'Game period' }).getByRole('button', { name: 'Latest game' })
  await latest.click()
  const count = page.getByTestId('evidence-count')
  const before = await count.innerText()
  const mark = page.getByLabel('Mark round').first()
  await mark.check()
  await toggle.press('Space')
  await expect(toggle).toBeChecked()
  await expect(toggle).toBeFocused()
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await expect(latest).toHaveAttribute('aria-pressed', 'true')
  await expect(count).toHaveText(before)
  await expect(mark).toBeChecked()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.themeWave')).toBeHidden()
  await expect(root).toHaveCSS('color-scheme', 'light')
  await page.emulateMedia({ media: 'screen' })
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await page.reload()
  await expect(toggle).not.toBeChecked()
})

test('the switch works without the animation API on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'animate', { value: undefined }))
  await page.goto('/')
  const toggle = page.getByRole('switch', { name: 'Dark mode' })
  await expect(toggle).toBeInViewport({ ratio: 1 })
  await toggle.click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await toggle.click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('the reveal starts at the switch and repeated taps settle on the last choice', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.name))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const toggle = page.getByRole('switch', { name: 'Dark mode' })
  const box = (await toggle.boundingBox())!
  const [x, y] = await toggle.evaluate((button: HTMLButtonElement) => {
    button.click()
    const wave = document.querySelector<HTMLElement>('.themeWave')!
    return [parseFloat(wave.style.left), parseFloat(wave.style.top)]
  })
  await expect(toggle).toBeChecked()
  expect(Math.abs(x - box.x - box.width / 2)).toBeLessThan(2)
  expect(Math.abs(y - box.y - box.height / 2)).toBeLessThan(2)
  await toggle.evaluate((button: HTMLButtonElement) => {
    for (let i = 0; i < 3; i++) button.click()
  })
  await expect(toggle).not.toBeChecked()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('.themeWave')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('the switch morphs and settles with either motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const toggle = page.getByRole('switch', { name: 'Dark mode' })
  await toggle.click()
  await expect(toggle).toBeChecked()
  await expect(toggle.locator('.eclipse')).toHaveCSS('transition-duration', '0.38s, 0.2s')
  await expect(page.locator('.themeWave')).toHaveCount(0)
})

test('the header makes room for the switch at phone and tablet breakpoints', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 390, 420, 421, 460, 461, 761]) {
    await page.setViewportSize({ width, height: 800 })
    const clipped = await page.locator('header .brand, header button').evaluateAll((controls) =>
      controls.filter((el) => el.scrollWidth > el.clientWidth + 2).map((el) => el.className))
    expect.soft(clipped, 'Header at ' + width + 'px').toEqual([])
  }
})
