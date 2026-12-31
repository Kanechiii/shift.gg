import { expect, test, type Page } from '@playwright/test'
import demo from '../src/demo.json' with { type: 'json' }
import { walkable, wander } from '../src/floor.fixture'

test.use({ serviceWorkers: 'block' })

// The fictional rounds, moved onto a made-up floor and served as a local review.
async function open(page: Page, options: { positions?: number; games?: number; withoutShots?: boolean } = {}) {
  const { positions = 3520, games = 4 } = options
  const spots = [[40, 82], [40, 48], [72, 50], [10, 50], [80, 85]]
  const rounds = demo.rounds.map((r) => ({
    ...r,
    ...(options.withoutShots ? { shots: [] } : {}),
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
  await page.route('**/review.json', (r) => r.fulfill({ json: { ...demo, source: 'local', rounds, floors } }))
  await page.route('**/', async (r) => {
    const response = await r.fetch()
    await r.fulfill({
      response,
      body: (await response.text()).replace('<head>', '<head><meta name="shift-gg-source" content="local">'),
    })
  })
  await page.goto('/')
  await expect(page.locator('.arena')).toBeVisible()
}
const place = (page: Page) => page.getByRole('textbox', { name: 'Name for the marked spot' })
const coverage = (page: Page) => page.getByRole('note', { name: 'Map coverage' })
async function nameSpot(page: Page, name: string) {
  await page.getByRole('button', { name: 'Name this spot' }).click()
  await place(page).fill(name)
  await place(page).press('Enter')
  await expect(page.getByRole('button', { name: 'Rename ' + name })).toBeFocused()
}

test('a local map shows an outline, and one typed name reaches every view and the printed brief', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await expect(page.locator('.arena .ground path')).toHaveCount(1)
  await expect(coverage(page)).toContainText('Exploratory outline')
  await expect(coverage(page)).toContainText('4 games')
  await expect(coverage(page)).toContainText('3,520 positions')
  await expect(coverage(page)).toContainText('Orientation unverified')
  await expect(page.locator('.floorPlan, .areaName')).toHaveCount(0)
  await page.getByRole('button', { name: 'Name this spot' }).click()
  await expect(place(page)).toBeFocused()
  await expect(place(page)).toHaveAttribute('spellcheck', 'false')
  await expect(place(page)).toHaveAttribute('autocomplete', 'off')
  await expect(place(page)).toHaveAccessibleDescription(/review session.*reload/i)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('Type a name first.')
  await place(page).fill('  Garage   steps ')
  await page.keyboard.press('Enter')
  const rename = page.getByRole('button', { name: 'Rename Garage steps' })
  await expect(rename).toBeFocused()
  await expect(page.locator('.arena .spotName')).toHaveText('Garage steps')
  await expect(page.getByRole('group', { name: 'Casts by map area' })).toContainText('Garage steps')

  await page.getByRole('button', { name: 'Habits', exact: true }).click()
  const detail = page.getByRole('region', { name: 'Selected habit' })
  await expect(detail.getByRole('heading', { level: 2 })).toContainText('Garage steps')
  await expect(detail.locator('.habitAdvice')).toContainText('Garage steps')
  await expect(detail.locator('.ground path')).toHaveCount(1)
  await expect(coverage(page)).toContainText('Orientation unverified')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('print')).toContainText('Garage steps')
  await page.emulateMedia({ media: 'screen' })

  await page.getByRole('button', { name: 'Utility', exact: true }).click()
  await rename.click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Name this spot' })).toBeFocused()
  await expect(page.locator('.spotName')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('names stay in memory, Escape cancels edits and reload clears the review', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET' || new URL(request.url()).pathname.endsWith('/places.json')) {
      requests.push(request.method() + ' ' + new URL(request.url()).pathname)
    }
  })
  await open(page)
  await nameSpot(page, 'Far lane')
  await page.getByRole('button', { name: 'Rename Far lane' }).click()
  await place(page).fill('Yard')
  await place(page).press('Escape')
  await expect(page.locator('.arena .spotName')).toHaveText('Far lane')
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Name this spot' })).toBeVisible()
  await expect(page.locator('.arena .spotName')).toHaveCount(0)
  expect(requests).toEqual([])
})

test('renaming or removing the selected area clears its evidence filter', async ({ page }) => {
  await open(page)
  const areas = page.getByRole('group', { name: 'Casts by map area' })
  const count = page.getByTestId('evidence-count')
  const all = await count.innerText()
  await nameSpot(page, 'Garage')
  for (const name of ['Garage', 'Yard']) {
    await areas.getByRole('button', { name: new RegExp('^' + name + ' ') }).click()
    const chip = page.getByRole('button', { name: 'Clear evidence group, ' + name })
    await expect(chip).toBeVisible()
    await page.getByRole('button', { name: 'Rename ' + name }).click()
    if (name === 'Garage') {
      await place(page).fill('Yard')
      await place(page).press('Enter')
    } else {
      await page.getByRole('button', { name: 'Remove', exact: true }).click()
    }
    await expect(chip).toHaveCount(0)
    await expect(count).toHaveText(all)
  }
})

test('too few positions keep the plain grid with the unverified orientation visible', async ({ page }) => {
  await open(page, { positions: 40, games: 1 })
  await expect(page.locator('.ground path')).toHaveCount(0)
  await expect(coverage(page)).toContainText('Grid only')
  await expect(coverage(page)).toContainText('Orientation unverified')
  await expect(page.locator('.arena pattern').last()).toHaveAttribute('width', '10')
})

for (const width of [390, 1440]) for (const theme of ['light', 'dark'] as const)
  test(`the outline and the name form fit a ${width}px ${theme} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 })
    await open(page)
    if (theme === 'dark') await page.getByRole('switch', { name: 'Dark mode' }).click()
    await nameSpot(page, 'Far lane')
    await page.getByRole('button', { name: 'Rename Far lane' }).click()
    await expect(coverage(page)).toBeVisible()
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

test('Operator discloses coverage even without any eliminations', async ({ page }) => {
  await open(page, { withoutShots: true })
  await page.getByRole('button', { name: 'Operator', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Operator position and timing' })
  await expect(panel.locator('.ground path')).toHaveCount(1)
  await expect(panel.getByRole('note', { name: 'Map coverage' })).toContainText('Orientation unverified')
})
