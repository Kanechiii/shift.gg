import { expect, test } from '@playwright/test'

test('the map guide shows the correct landscape and the banner follows the team', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.teamBanner .crest')).toHaveAttribute('data-team', 'aster')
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
    await expect(page.locator('.floorPlan image')).toHaveCount(1)
    await expect(page.locator('.areaName[data-site]')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(tip).toHaveCount(0)
  }
  await page.locator('[data-player="Roan"]').click()
  await expect(page.locator('.teamBanner .crest')).toHaveAttribute('data-team', 'cinder')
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

test('Operator events have their own round, endpoints and time, separate from cast playback', async ({
  page,
}) => {
  await page.goto('/')
  const mode = page.getByRole('button', { name: 'Operator events' })
  await mode.click()
  const scrub = page.getByRole('slider', { name: 'Operator timeline' })
  await expect(scrub).toHaveAttribute('max', '8')
  await expect(page.locator('.shotReadout')).toContainText('R1')
  await expect(page.locator('.shotReadout')).toContainText('Vesper')
  await expect(page.locator('.shotReadout')).toContainText('Ember')
  await expect(page.locator('.shotPath')).toHaveAttribute('x1', '26')
  await expect(page.locator('.shotPath')).toHaveAttribute('x2', '46')
  await scrub.press('End')
  await expect(page.locator('.shotReadout')).toContainText('2026-11-16')
  await page.getByRole('button', { name: 'Play events' }).click()
  await expect(scrub).toHaveValue('2')
  await page.getByRole('button', { name: 'Pause events' }).click()
  await page.getByRole('button', { name: /Latest game, 10 casts/ }).click()
  await expect(page.locator('.shotPath')).toHaveCount(0)
  await mode.click()
  await expect(scrub).toHaveAttribute('max', '2')
  await page.setViewportSize({ width: 375, height: 844 })
  await scrub.press('End')
  await expect(scrub).toBeFocused()
  await expect
    .poll(() =>
      scrub.evaluate((input) => {
        const css = getComputedStyle(input)
        const ringTop =
          input.getBoundingClientRect().top - parseFloat(css.outlineWidth) - parseFloat(css.outlineOffset)
        return ringTop - document.querySelector('.shotReadout')!.getBoundingClientRect().bottom
      }),
    )
    .toBeGreaterThanOrEqual(0)
  await scrub.press('Escape')
  await expect(page.getByRole('slider', { name: 'Cast timeline' })).toHaveAttribute('max', '10')
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
})

test('timing and questions share a row, with map and comparison details on demand', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Review focus' })).toHaveCount(0)
  const top = (name: string) =>
    page.getByRole('region', { name }).evaluate((n) => n.getBoundingClientRect().top)
  expect(Math.abs((await top('Cast timing')) - (await top('Review questions')))).toBeLessThan(2)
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
