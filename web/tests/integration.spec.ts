import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'

test.use({ serviceWorkers: 'block' })

test('generated matches survive a failed change and reach a printable brief', async ({ context, page }) => {
  test.skip(!process.env.SCOUT_PYTHON, 'Run the fictional verifier to supply Python')
  const env = { ...process.env }
  delete env.STL_DATA_DIR
  delete env.SHIFT_GG_REFERENCE
  const server = spawn(process.env.SCOUT_PYTHON!, ['-m', 'tests.fictional_server'], {
    cwd: '..',
    env,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const closed = once(server, 'close')
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]()
  try {
    const port = (await lines.next()).value
    test.skip(port === 'closed', 'The local service is outside its access period')
    expect(port).toMatch(/^\d+$/)
    const url = 'http://127.0.0.1:' + port + '/'
    const allowed = new Set([url, url + 'catalog.json', url + 'selection.json', url + 'places.json'])
    const requests: string[] = []
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.name))
    await context.route('**/*', (route) => {
      const request = route.request()
      if (!allowed.has(request.url())) {
        errors.push('unexpected request')
        return route.abort()
      }
      requests.push(request.method() + ' ' + new URL(request.url()).pathname)
      return route.continue()
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await page.getByRole('combobox', { name: 'Team', exact: true }).selectOption({ label: 'Comets' })
    const boxes = page.getByRole('checkbox')
    await expect(boxes).toHaveCount(8)
    expect(requests).toEqual(['GET /', 'GET /catalog.json'])
    const theme = page.getByRole('switch', { name: 'Dark mode' })
    await theme.click()
    await expect(theme).toBeChecked()
    await boxes.first().check()
    await page.getByRole('button', { name: 'Load 1 match' }).click()
    await expect(page.locator('header').getByRole('switch')).toBeChecked()
    await page.getByLabel('Mark round').first().check()
    await page.getByRole('button', { name: /Review brief/ }).click()
    const note = 'Keep this fictional draft'
    await page.getByLabel('Coach note').fill(note)
    await page.keyboard.press('Escape')
    const change = page.getByRole('button', { name: 'Change sample' })
    await change.press('Enter')
    await theme.click()
    await expect(theme).not.toBeChecked()
    await boxes.last().check()
    const failed = page.waitForResponse(url + 'selection.json')
    await page.getByRole('button', { name: 'Load 2 matches' }).click()
    expect((await failed).status()).toBe(422)
    await expect(page.getByRole('alert')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(theme).not.toBeChecked()
    const paper = page.getByTestId('print')
    await expect(paper).toContainText(note)
    await expect(paper.getByTestId('marked-round')).toHaveCount(1)
    await expect.soft(change).toBeFocused()

    server.stdin.write('restore\n')
    expect((await lines.next()).value).toBe('ready')
    await change.click()
    for (const box of await boxes.all()) await box.check()
    await page.getByRole('button', { name: 'Load 8 matches' }).click()
    await page.getByRole('button', { name: 'Team', exact: true }).click()
    const totals = page.getByRole('region', { name: 'Team totals' })
    await expect(totals).toContainText('104 of 192 known')
    await expect(paper).not.toContainText(note)
    await expect(paper.getByTestId('marked-round')).toHaveCount(0)
    await page.getByRole('button', { name: 'Review North attack' }).click()
    const count = page.getByTestId('evidence-count')
    await expect(count).toHaveText('96 rounds')
    await page.getByRole('button', { name: 'Operator', exact: true }).click()
    const operator = page.getByRole('region', { name: 'Operator position and timing' })
    await expect(operator.getByRole('heading', { level: 2 })).toHaveText('48 of 48 Operator eliminations came from one spot')
    await expect(operator).toContainText('Expect the Operator near the marked spot in the first 20 s.')
    await expect(operator.getByRole('button', { name: /^Vesper/ })).toContainText('48 of 48')
    await expect(operator.locator('.peekDeck')).toHaveCount(0)
    await operator.getByRole('button', { name: 'Watch the 48 rounds' }).click()
    await expect(count).toHaveText('48 rounds')
    await page.getByRole('button', { name: 'Utility', exact: true }).click()
    await expect(count).toHaveText('96 rounds')
    const lineup = page.locator('.lineups summary')
    await expect(lineup).toContainText('5v5')
    await lineup.click()
    await expect(page.getByLabel('Lineup game').locator('option')).toHaveCount(8)
    await expect(page.locator('.squad button')).toHaveCount(10)
    await expect(page.locator('.playerPhoto')).toHaveCount(0)
    await page.getByLabel('Lineup game').selectOption({ index: 0 })
    await page.locator('.squad [data-agent="Breeze"]').click()
    await expect(page.getByText('Reviewing one game on 2026-01-01', { exact: false })).toBeVisible()
    await expect(count).toHaveText('12 rounds')
    await page.getByRole('button', { name: 'Breeze profile' }).click()
    const profile = page.getByRole('region', { name: 'Agent profile' })
    await expect(profile).toContainText('Skybirds')
    await expect(profile).toContainText('Gust')
    await expect(page.locator('.floorPlan, .areaName, .mapProfile, .skillGuide, .shotReadout, .peekDeck, .teamBanner .crest')).toHaveCount(0)
    const marker = page.locator('svg.arena .portrait[data-agent="Breeze"]').first()
    await expect(marker).toBeVisible()
    await marker.hover()
    await expect(page.getByText(/X -[0-9]+\.00 m\s+Y [0-9]+\.00 m/)).toBeVisible()
    await lineup.click()
    await page.locator('.squad [data-agent="Mist"]').click()
    await expect(page.locator('.profileTrigger')).toContainText('Mist')
    await expect(page.locator('svg.arena .portrait')).toHaveCount(0)
    await page.getByRole('button', { name: 'Return to sample' }).click()
    await expect(count).toHaveText('96 rounds')
    await page
      .getByRole('group', { name: 'Game period' })
      .getByRole('button', { name: 'Latest game' })
      .click()
    await expect(page.getByTestId('evidence-count')).toHaveText('12 rounds')
    await expect(theme).not.toBeChecked()
    await page.getByLabel('Mark round').first().check()
    await page.emulateMedia({ media: 'print' })
    await expect(paper).toBeVisible()
    await expect(paper).toContainText('Local data. Keep private')
    await expect(paper.getByTestId('marked-round')).toHaveCount(1)
    expect(requests.slice(2).filter((r) => r !== 'GET /places.json')).toEqual(Array(3).fill('POST /selection.json'))
    expect(await context.cookies()).toEqual([])
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
    expect(errors).toEqual([])
  } finally {
    server.stdin.end()
    expect((await closed)[0]).toBe(0)
  }
})
