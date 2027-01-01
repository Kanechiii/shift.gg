import { expect, test, type Page } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }

const catalog = {
  entries: [{
    key: 'one', event: 'Fictional Cup', stage: 'Playoffs', teamId: 'x',
    team: 'Aster GC', patch: '13.04', date: '2026-11-02', maps: ['Meridian'],
  }],
  reference: ['one'],
}

async function local(page: Page, picker = false) {
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    const meta = '<meta name="shift-gg-source" content="local">' +
      (picker ? '<meta name="shift-gg-picker" content="enabled">' : '')
    await route.fulfill({ response, body: (await response.text()).replace('<head>', '<head>' + meta) })
  })
}

// Keep each request in flight until the actual pending layout has been checked.
function gate() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => { release = resolve })
  return { wait, release }
}

test('the direct review reserves a responsive map and summary until data arrives', async ({ page }) => {
  const pending = gate()
  const widths = [320, 390, 440, 480, 640, 641, 721, 960, 1440]
  const positions = new Map<number, number[]>()
  const layoutTops = () => page.locator('.reviewCover, .toolbar, .workspace')
    .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)))
  await local(page)
  await page.route('**/review.json', async (r) => {
    await pending.wait
    await r.fulfill({ json: { ...demo, source: 'local' } })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  try {
    await expect(page.getByRole('status')).toHaveText('Loading review…')
    const layout = page.locator('.reviewSkeleton[aria-hidden=true]')
    await expect(layout).toBeVisible()
    await expect(layout.locator('.workspace .card')).toHaveCount(2)
    await expect(page.locator('button, input, select, .arena, .eRow')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('Fictional data')
    await expect(page.locator('.lineups, .portrait, .areaName')).toHaveCount(0)
    await expect(page.locator('footer')).toContainText("isn't endorsed by Riot Games")
    await page.evaluate(() => document.fonts.ready)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      positions.set(width, await layoutTops())
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    const animation = await layout.locator('.shimmer').first().evaluate((el) => {
      const style = getComputedStyle(el, '::after')
      return [style.animationName, style.animationIterationCount]
    })
    expect(animation[0]).toBe('sg-shimmer')
    expect(Number(animation[1])).toBeGreaterThan(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(layout).toBeVisible()
    const name = await layout.locator('.shimmer').first().evaluate((el) =>
      getComputedStyle(el, '::after').animationName)
    expect(name).toBe('none')
  } finally {
    pending.release()
  }
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  await expect(page.locator('.reviewSkeleton, [aria-busy=true], .shimmer')).toHaveCount(0)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    const before = positions.get(width)!
    const after = await layoutTops()
    expect.soft(before[0], 'header at ' + width).toBe(after[0])
    expect.soft(Math.abs(after[1] - before[1]), 'filters at ' + width).toBeLessThan(12)
    // Match metadata varies in length. Allow one line of variation.
    expect.soft(Math.abs(after[2] - before[2]), 'map at ' + width).toBeLessThan(24)
  }
})

test('the catalog reserves the field and row layout on phones and desktop', async ({ page }) => {
  await local(page, true)
  for (const width of [320, 1440]) {
    const pending = gate()
    await page.setViewportSize({ width, height: 820 })
    await page.route('**/catalog.json', async (r) => {
      await pending.wait
      await r.fulfill({ json: catalog })
    }, { times: 1 })
    await page.goto('/')
    const top = () => page.locator('.catalogList').evaluate((el) => el.getBoundingClientRect().top)
    let before: number
    try {
      await expect(page.getByRole('status')).toHaveText('Loading matches…')
      await expect(page.locator('.catalogSkeleton[aria-hidden=true] .catalogFields > *')).toHaveCount(3)
      await expect(page.locator('.catalogSkeleton .catalogList.shimmer')).toBeVisible()
      await expect(page.locator('input, button, select, .reviewSkeleton')).toHaveCount(0)
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      before = await top()
    } finally {
      pending.release()
    }
    await expect(page.getByRole('checkbox')).toBeChecked()
    await expect(page.locator('.catalogSkeleton, .shimmer')).toHaveCount(0)
    expect(Math.abs(await top() - before)).toBeLessThan(2)
  }
})

test('pending selection keeps chosen rows and removes the shimmer on failure and retry', async ({ page }) => {
  await local(page, true)
  const pending = gate()
  let requests = 0
  await page.route('**/catalog.json', (r) => r.fulfill({ json: catalog }))
  await page.route('**/selection.json', async (r) => {
    if (++requests === 1) {
      await pending.wait
      return r.fulfill({ status: 503 })
    }
    return r.fulfill({ json: {
      ...demo, source: 'local',
      rounds: demo.rounds.filter((row) => row.match === 'S1')
        .map((row) => ({ ...row, teamId: 'x', team: 'Aster GC', patch: '13.04' })),
    } })
  })
  await page.goto('/')
  const load = page.getByRole('button', { name: 'Load 1 match' })
  const choice = page.getByRole('checkbox')
  const action = page.locator('.chooseBottom .action')
  await expect(load).toBeEnabled()
  await page.evaluate(() => document.fonts.ready)
  const size = await action.boundingBox()
  await load.click()
  try {
    await expect(page.getByRole('status')).toContainText('Reading the selected matches')
    await expect(choice).toBeChecked()
    await expect(choice).toBeDisabled()
    await expect(action).toBeDisabled()
    await expect(action).toHaveAccessibleName('Loading…')
    await expect(page.locator('.chooseBottom .shimmer')).toBeVisible()
    expect(await action.boundingBox()).toEqual(size)
    await expect(page.locator('.arena, .reviewSkeleton')).toHaveCount(0)
  } finally {
    pending.release()
  }
  await expect(page.getByRole('alert')).toContainText('Could not load')
  await expect(page.locator('.shimmer, [aria-busy=true]')).toHaveCount(0)
  await expect(choice).toBeChecked()
  await load.click()
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  await expect(page.locator('.shimmer, .loadError')).toHaveCount(0)
  expect(requests).toBe(2)
})

test('a slow illustration stays behind match selection and never restarts on theme change', async ({ page }) => {
  await local(page, true)
  await page.route('**/catalog.json', (r) => r.fulfill({ json: catalog }))
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode = async function () {
      if (this.closest('.coverArt')) {
        await new Promise<void>((resolve) => addEventListener('finish-art', () => resolve(), { once: true }))
      }
      await decode.call(this)
    }
  })
  await page.goto('/')
  const pending = page.locator('.coverArt.shimmer')
  await expect(pending).toBeVisible()
  await expect(pending).toHaveCSS('pointer-events', 'none')
  await expect(page.locator('.reviewSkeleton, .catalogSkeleton')).toHaveCount(0)
  const load = page.getByRole('button', { name: 'Load 1 match' })
  await expect(load).toBeEnabled()
  await page.locator('button.themeToggle').click()
  const top = () => load.evaluate((el) => el.getBoundingClientRect().top)
  await page.evaluate(() => document.fonts.ready)
  const before = await top()
  await page.evaluate(() => window.dispatchEvent(new Event('finish-art')))
  await expect(pending).toHaveCount(0)
  await expect(page.locator('.coverArt img')).toBeVisible()
  expect(await top()).toBe(before)
  await expect(load).toBeEnabled()
  await expect(page.locator('.shimmer')).toHaveCount(0)
})

test('a damaged embedded illustration clears the placeholder and leaves the review usable', async ({ page }) => {
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    const body = (await response.text()).replace(/data:image\/webp;base64,[\w+/=]+/g, 'data:image/webp;base64,AA==')
    await r.fulfill({ response, body })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Utility review' })).toBeVisible()
  await expect(page.locator('.coverArt, .artCredit, .shimmer')).toHaveCount(0)
  await page.getByRole('button', { name: 'Latest game, 10 casts' }).click()
  await expect(page.locator('.arena g[tabindex]')).toHaveCount(10)
})
