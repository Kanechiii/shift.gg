import { expect, test, type Page } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }
import { walkable, wander } from '../src/floor.fixture'

test.use({ serviceWorkers: 'block' })

type Spot = { name: string; x: number; y: number }
// The fictional rounds, moved onto a made-up floor and served as a local review.
async function open(page: Page, options: { positions?: number; games?: number; broken?: boolean; saved?: Record<string, Spot[]> } = {}) {
  const { positions = 3520, games = 4, broken = false, saved = {} } = options
  const spots = [[40, 82], [40, 48], [72, 50], [10, 50], [80, 85]]
  const rounds = demo.rounds.map((r) => ({
    ...r,
    casts: r.casts.map((c, i) => {
      if (!c.point) return c
      const [x, y] = spots[(i + (c.point[0] > 40 ? 1 : 0)) % spots.length]
      const point = [x + (c.point[0] % 5), y + (c.point[1] % 5)]
      expect(walkable(point[0], point[1])).toBe(true)
      return { ...c, point }
    }),
  }))
  const maps = [...new Set(rounds.map((r) => r.map))]
  const floors = maps.map((map) => wander(map, positions, games))
  const store = { ...saved }
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds, floors } }))
  await page.route('**/places.json', (r) => {
    if (r.request().method() === 'POST') {
      if (broken) return r.fulfill({ status: 500 })
      const sent = r.request().postDataJSON()
      store[sent.map] = sent.spots
    }
    return r.fulfill({ json: store })
  })
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({
      response,
      body: (await response.text()).replace('<head>', '<head><meta name="shift-gg-source" content="local">'),
    })
  })
  await page.goto('/')
  await expect(page.locator('.arena')).toBeVisible()
  return store
}
const place = (page: Page) => page.getByRole('textbox', { name: 'Name for the marked spot' })

test('a local map shows an outline, and one typed name reaches every view and the printed brief', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const store = await open(page)
  await expect(page.locator('.arena .ground path')).toHaveCount(1)
  await expect(page.locator('.groundNote')).toHaveText('Outline from player positions in 4 games')
  await expect(page.locator('.floorPlan, .areaName')).toHaveCount(0)
  await page.getByRole('button', { name: 'Name this spot' }).click()
  await expect(place(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Type a name first.')
  await place(page).fill('  Garage   steps ')
  await page.keyboard.press('Enter')
  const rename = page.getByRole('button', { name: 'Rename Garage steps' })
  await expect(rename).toBeFocused()
  await expect(page.locator('.arena .spotName')).toHaveText('Garage steps')
  await expect(page.getByRole('group', { name: 'Casts by map area' })).toContainText('Garage steps')
  const [spot] = store.Meridian
  expect(Number.isInteger(spot.x) && Number.isInteger(spot.y)).toBe(true)
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)

  await page.getByRole('button', { name: 'Habits', exact: true }).click()
  const detail = page.getByRole('region', { name: 'Selected habit' })
  await expect(detail.getByRole('heading', { level: 2 })).toContainText('Garage steps')
  await expect(detail.locator('.habitAdvice')).toContainText('Garage steps')
  await expect(detail.locator('.ground path')).toHaveCount(1)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('print')).toContainText('Garage steps')
  await page.emulateMedia({ media: 'screen' })

  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await rename.click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Name this spot' })).toBeFocused()
  await expect(page.locator('.spotName')).toHaveCount(0)
  expect(store.Meridian).toEqual([])
  expect(errors).toEqual([])
})

test('saved names return, a failed save says so, and Escape keeps the old name', async ({ page }) => {
  await open(page, { broken: true, saved: { Meridian: [{ name: 'Far lane', x: 14, y: 50 }] } })
  await expect(page.locator('.arena .spotName')).toHaveText('Far lane')
  await page.getByRole('button', { name: 'Name this spot' }).click()
  await place(page).fill('far LANE')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('already has a spot')
  await place(page).fill('Yard')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('The name was not saved. Try again.')
  await place(page).press('Escape')
  await expect(place(page)).toHaveCount(0)
  await expect(page.locator('.arena .spotName')).toHaveCount(1)
})

test('too few positions keep the plain grid and ask for more games', async ({ page }) => {
  await open(page, { positions: 40, games: 1 })
  await expect(page.locator('.ground path')).toHaveCount(0)
  await expect(page.locator('.groundNote')).toHaveText('Too few positions for an outline. Load more games.')
  await expect(page.locator('.arena pattern').last()).toHaveAttribute('width', '10')
})

for (const width of [390, 1440]) for (const theme of ['light', 'dark'] as const)
  test(`the outline and the name form fit a ${width}px ${theme} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 })
    await open(page, { saved: { Meridian: [{ name: 'Far lane', x: 14, y: 50 }] } })
    if (theme === 'dark') await page.getByRole('switch', { name: 'Dark mode' }).click()
    await page.getByRole('button', { name: 'Name this spot' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const card = (await page.locator('.mapCard').boundingBox())!
    const form = (await page.locator('.nameForm').boundingBox())!
    expect(form.x >= card.x && form.x + form.width <= card.x + card.width).toBe(true)
    if (process.env.GROUND_SHOTS) {
      await page.screenshot({ path: `${process.env.GROUND_SHOTS}/utility-${width}-${theme}.png`, fullPage: width < 500 })
      await page.getByRole('button', { name: 'Habits', exact: true }).click()
      await page.screenshot({ path: `${process.env.GROUND_SHOTS}/habits-${width}-${theme}.png`, fullPage: width < 500 })
    }
  })
