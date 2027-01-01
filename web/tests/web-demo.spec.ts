import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const site = 'http://127.0.0.1:4261/shift.gg/'

test.use({ serviceWorkers: 'block' })

for (const width of [1440, 390]) {
  test('the hosted page works without any other request at ' + width + ' px', async ({ context, page }) => {
    test.skip(!process.env.SCOUT_PYTHON, 'Run the fictional verifier to supply Python')
    execFileSync(process.env.SCOUT_PYTHON!, ['-m', 'tools.web_demo'], { cwd: '..' })
    const body = readFileSync('../build/site/index.html', 'utf8')
    const requests: string[] = []
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await context.route('**/*', (route) => {
      requests.push(route.request().url())
      return route.request().url() === site ? route.fulfill({ contentType: 'text/html', body }) : route.abort()
    })
    await page.setViewportSize({ width, height: 900 })
    await page.goto(site)
    const label = await page.locator('header .brand').evaluate((e) => getComputedStyle(e, '::after').content)
    expect(label).toContain('Fictional data')
    await page.getByRole('button', { name: 'Review guide' }).click()
    await expect(page.getByRole('dialog').getByText(/isn't endorsed by Riot Games/)).toBeInViewport()
    await page.keyboard.press('Escape')
    for (const name of ['Team', 'Habits', 'Operator', 'Compare', 'Utility'])
      await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Self-scout', exact: true }).click()
    const radius = page.getByRole('region', { name: 'Radius check' })
    await expect(radius).toContainText('Lower at all four radii')
    await expect(radius.getByRole('row').nth(1)).toContainText('17 of 30')
    await page.getByRole('button', { name: 'Pair examples', exact: true }).click()
    await expect(page.getByRole('dialog').getByTestId('marked-round')).toHaveCount(2)
    await page.getByRole('button', { name: 'Open playlist' }).click()
    await page.getByLabel('Discussion cue').fill('Check the timing difference')
    await page.getByRole('button', { name: 'Compare marked rounds' }).click()
    await expect(page.locator('.pairFacts')).toContainText('41.4 m apart')
    await expect(page.getByTestId('print')).not.toContainText('Check the timing difference')
    // The policy blocks requests even from the page's own code.
    expect(await page.evaluate((url) => fetch(url + 'review.json').then(() => 'sent', () => 'blocked'), site))
      .toBe('blocked')
    expect(requests).toEqual([site])
    expect(errors.filter((e) => !e.includes('review.json'))).toEqual([])
  })
}
