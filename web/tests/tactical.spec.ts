import { expect, test } from '@playwright/test'

test('the dashboard uses slashed zeroes in controls, metrics and evidence', async ({ page }) => {
  await page.goto('/')
  // CSS can request 'zero' even if a bundled subset omits the glyph. Probe the rendered centre stroke.
  const slash = await page.locator('.metric strong').evaluate(async (element) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    context.font = '600 100px ' + getComputedStyle(element).fontFamily
    context.textAlign = 'center'
    return ['0', 'O'].map((character) => {
      context.clearRect(0, 0, 120, 120)
      context.fillText(character, 60, 96)
      return context.getImageData(60, 60, 1, 1).data[3] > 100
    })
  })
  expect(slash).toEqual([true, false])
  for (const selector of ['.metric strong', '.periodOptions button', '.mapGuide', '.eRow', 'select']) {
    await expect(page.locator(selector).first()).toHaveCSS('font-variant-numeric', /slashed-zero/)
  }
})

test('agent portraits share dense positions and preserve individual cast targets', async ({ page }) => {
  await page.goto('/')
  const plot = page.locator('.arena')
  const portraits = plot.locator('.portrait')
  await expect(plot.locator('.areaName')).toContainText(['Site A', 'Site B', 'Site C', 'Mid'])
  await expect(plot.locator('g[tabindex]')).toHaveCount(40)
  const count = await portraits.count()
  expect(count).toBeGreaterThan(2)
  expect(count).toBeLessThan(40)
  expect(await portraits.evaluateAll((nodes) => nodes.reduce((sum, el) => sum + Number(el.getAttribute('data-count')), 0))).toBe(40)
  const badges = await plot.locator('.pinTotal text').evaluateAll((items) =>
    items.map((badge) => [badge.textContent, badge.closest('.castTarget')?.getAttribute('aria-label')]),
  )
  expect(badges.length).toBeGreaterThan(0)
  for (const [count, label] of badges) expect(label).toContain(count + ' casts')
  await portraits.first().hover()
  await expect(page.locator('.tooltip')).toContainText(/Vesper.*round.*s/)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.locator('.tooltip')).toHaveCount(0)
  await page.getByRole('button', { name: 'Fit map' }).click()
  for (const agent of ['Orbit', 'Reef', 'Vesper']) {
    const picker = page.getByLabel('Ability', { exact: true })
    const value = await picker.locator('option').filter({ hasText: agent }).first().getAttribute('value')
    await picker.selectOption(value!)
    await expect(portraits.first()).toHaveAttribute('data-agent', agent)
    await plot.locator('g[tabindex="0"]').focus()
    await expect(page.locator('.tooltip')).toContainText(agent)
  }
})

test('desktop controls flank the map, with one action per row and compact questions', async ({ page }) => {
  await page.goto('/')
  const rail = page.locator('.toolbar')
  const map = page.locator('.mapCard')
  const [a, b, c] = await Promise.all([rail.boundingBox(), map.boundingBox(), page.locator('.insight').boundingBox()])
  expect(a!.x + a!.width).toBeLessThan(b!.x)
  expect(b!.x + b!.width).toBeLessThan(c!.x)
  await expect(page.locator('header .source')).toHaveText('Demo')
  await expect(page.locator('.reviewCover')).not.toContainText(/Fictional|Original concept art/)
  for (const width of [1440, 960, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    for (const group of ['.topics', '.reviewActions', '.jumpLinks']) {
      const rows = page.locator(group + ' button')
      expect(await rows.count()).toBeGreaterThan(1)
      expect(await rows.evaluateAll((buttons) => buttons.every((el, i) =>
        !i || el.getBoundingClientRect().top >= buttons[i - 1].getBoundingClientRect().bottom - 1,
      ))).toBe(true)
    }
    expect(await page.locator('.topics').evaluate((el) => el.clientHeight < el.scrollHeight)).toBe(true)
  }
})

test('resizing across a layout breakpoint animates controls and settles without overflow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.allSettled(document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished))
  })
  await page.setViewportSize({ width: 900, height: 830 })
  const reflow = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    const animations = document.getAnimations().filter((a) => a.id === 'reflow')
    await Promise.allSettled(animations.map((a) => a.finished))
    return { count: animations.length, fits: document.body.scrollWidth <= innerWidth }
  })
  expect(reflow.count).toBeGreaterThan(0)
  expect(reflow.fits).toBe(true)
})

test('both lineups change team, side, portraits and round evidence together', async ({ page }) => {
  await page.goto('/')
  const lineup = page.getByRole('region', { name: 'Lineups' })
  const players = lineup.locator('button[data-player]')
  await expect(players).toHaveCount(10)
  await expect(lineup.locator('.squad')).toHaveCount(2)
  const avatars = await lineup.locator('.agentPhoto').evaluateAll((els) =>
    els.map((el) => getComputedStyle(el).backgroundPosition))
  expect(new Set(avatars).size).toBe(10)
  await page.getByLabel('Mark round').first().check()
  for (let i = 0; i < 10; i++) {
    const button = players.nth(i)
    const agent = (await button.getAttribute('data-agent'))!
    const player = (await button.getAttribute('data-player'))!
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.scope .team')).toHaveText(i < 5 ? 'Aster GC' : 'Cinder Club')
    await expect(page.getByLabel('Side', { exact: true })).toHaveValue(i < 5 ? 'defender' : 'attacker')
    await expect(page.getByLabel('Ability', { exact: true })).toHaveValue(new RegExp(agent))
    await expect(page.locator('.arena .portrait').first()).toHaveAttribute('data-agent', agent)
    await expect(page.getByTestId('evidence-count')).toHaveText('44 rounds')
    await page.locator('.arena g[tabindex="0"]').focus()
    await expect(page.locator('.tooltip')).toContainText(player)
    await expect(page.locator('.brief b')).toHaveText(i === 0 ? '1' : '0')
  }
  await players.first().click()
  await expect(page.locator('.brief b')).toHaveText('1')
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  await page.getByLabel('Map', { exact: true }).selectOption('Forge')
  await players.last().click()
  await expect(page.getByLabel('Side', { exact: true })).toHaveValue('defender')
  await expect(page.getByTestId('evidence-count')).toHaveText('33 rounds')
  await page.getByRole('button', { name: 'Latest game,', exact: false }).click()
  await expect(page.getByTestId('evidence-count')).toHaveText('11 rounds')
})

test('a small screen can change players and switch to exact cast coordinates', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const roster = page.getByRole('region', { name: 'Lineups' })
  await expect(roster.locator('button[data-player]').first()).toBeHidden()
  await roster.locator('summary').click()
  await roster.locator('button[data-player]').last().click()
  await expect(roster.locator('summary')).toBeFocused()
  const toggle = page.getByRole('button', { name: 'Agent portraits' })
  await toggle.click()
  await expect(page.locator('.portrait')).toHaveCount(0)
  await expect(page.locator('g.castTarget')).not.toHaveCount(0)
  await toggle.click()
  await expect(page.locator('.portrait').first()).toHaveAttribute('data-agent', 'Rill')
})

test('zoomed dragging pans the diagram and Fit restores the initial view without selecting a new area', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const svg = page.locator('.arena')
  const first = await svg.getAttribute('viewBox')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const zoomed = await svg.getAttribute('viewBox')
  const box = (await svg.boundingBox())!
  const x = box.x + box.width * .5
  const y = box.y + box.height * .25
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 85, y + 30, { steps: 8 })
  await page.mouse.up()
  await expect(svg).not.toHaveAttribute('viewBox', zoomed!)
  await expect(page.locator('.plotTag')).toContainText('5 m radius')
  await page.getByRole('button', { name: 'Fit map' }).click()
  await expect(svg).toHaveAttribute('viewBox', first!)
  await expect(page.locator('.arena g[tabindex]')).toHaveCount(40)
  await expect(page.locator('.metric strong')).toHaveText('30%')
})

test('manual boundaries keep grouped counts consistent with every exact cast', async ({ page }) => {
  await page.goto('/')
  const map = page.locator('.arena')
  await map.locator('.portrait').nth(1).click()
  await expect(page.locator('.plotTag')).toContainText('Manual area')
  const actual = await map.locator('.portrait').evaluateAll((pins) =>
    pins.reduce((n, pin) => n + Number(pin.getAttribute('data-inside')), 0))
  const names = map.locator('g.castTarget[aria-label*="Inside area"]')
  expect(actual).toBeGreaterThan(0)
  expect(actual).toBe(await names.count())
  await expect(page.locator('.legend button').first().locator('b')).toHaveText(String(actual))
})

test('site names remain readable around portraits and their count badges', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.portrait').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const name of ['Meridian', 'Basin', 'Forge']) {
    await page.getByLabel('Map', { exact: true }).selectOption(name)
    for (const agent of ['Vesper', 'Cairn', 'Reef', 'Ember']) {
      await page.locator('.lineups summary').click()
      await page.locator('.lineups [data-agent="' + agent + '"]').click()
      const overlaps = await page.locator('.areaName[data-site]').evaluateAll((labels) => {
        const icons = Array.from(document.querySelectorAll('.portraitFace > circle:first-child, .pinTotal circle'))
        return labels.filter((label) => {
          const box = label.getBoundingClientRect()
          return icons.some((pin) => {
            const r = pin.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            return Math.hypot(Math.max(0, box.left - x, x - box.right),
              Math.max(0, box.top - y, y - box.bottom)) < r.width / 2
          })
        }).map((label) => label.textContent)
      })
      expect(overlaps, name + ' · ' + agent).toEqual([])
    }
  }
})

test('expanded player and agent artwork follows the active lineup and period', async ({ page }) => {
  await page.goto('/')
  const toggle = page.getByRole('button', { name: /Lumi as Vesper profile/ })
  const profile = page.getByRole('region', { name: 'Player and agent' })
  await expect(profile).toHaveCount(0)
  await toggle.click()
  await expect(profile).toContainText('Tripwire')
  await expect(profile).toContainText('40 of 44')
  await page.getByRole('button', { name: /^Latest game, / }).click()
  await expect(profile).toContainText('10 of 11')
  await page.locator('.squad [data-player="Roan"]').click()
  await expect(profile).toContainText('Cinder Club')
  await expect(profile).toContainText('Ember')
  await expect(profile).toContainText('Flare')
  await expect(profile).not.toContainText('Vesper')
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const photo of ['.agentPhoto', '.playerPhoto']) {
      const art = profile.locator(photo)
      await expect(art).toHaveCSS('background-image', /data:image\/webp/)
      expect((await art.boundingBox())?.width).toBeGreaterThanOrEqual(66)
    }
    expect(await profile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await page.getByRole('button', { name: /Roan as Ember profile/ }).click()
  await expect(profile).toHaveCount(0)
})
