import { expect, test, type Page } from '@playwright/test'
import { finishReflow } from './reflow'

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Review views' }).getByRole('button', { name, exact: true })
const settled = (page: Page) => page.evaluate(() => Promise.allSettled(
  document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished)))

test('each view opens the Riot notice directly in the guide without a dashboard footer', async ({ page }) => {
  await page.goto('/')
  for (const view of ['Team', 'Habits', 'Utility', 'Operator', 'Compare']) {
    await tab(page, view).click()
    await expect(page.locator('main footer')).toHaveCount(0)
    const trigger = page.getByRole('button', { name: 'Review guide and Riot notice', exact: true })
    await expect(trigger).toContainText('Riot notice')
    await trigger.click()
    const guide = page.getByRole('dialog')
    const notice = guide.getByText(/shift.gg isn't endorsed by Riot Games/)
    await expect(notice).toBeInViewport({ ratio: 1 })
    await expect(guide.locator('details[open]')).toHaveCount(0)
    await guide.getByText('Follow the evidence', { exact: true }).click()
    await expect(guide.locator('details[open]')).toContainText('Brief focus')
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
})

test('location and count help open their own guide entries', async ({ page }) => {
  await page.goto('/')
  for (const [button, topic] of [['How locations work', 'Cast locations'], ['How counts work', 'Cast counts']]) {
    const trigger = page.getByRole('button', { name: button })
    await trigger.click()
    await expect(page.locator('dialog details[open] summary')).toHaveText(topic)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
})

test('reduced motion stops every animation, smooth scroll and scripted transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  // Count anything that starts, including short effects that finish between two checks.
  await page.evaluate(() => {
    const seen = window as unknown as { started: number; smooth: number }
    seen.started = 0
    seen.smooth = 0
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) { seen.started++; return animate.apply(this, args) }
    for (const name of ['animationstart', 'transitionrun']) document.addEventListener(name, () => seen.started++, true)
    const into = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function (options) {
      if (typeof options === 'object' && options.behavior === 'smooth') seen.smooth++
      return into.call(this, options)
    }
    const to = window.scrollTo
    window.scrollTo = ((options: ScrollToOptions) => {
      if (options.behavior === 'smooth') seen.smooth++
      Reflect.apply(to, window, [options])
    }) as typeof window.scrollTo
  })
  await page.getByRole('switch', { name: 'Dark mode' }).click()
  await expect(page.locator('.themeWave')).toHaveCount(0)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Expand lineups' }).click()
  await page.locator('[data-player="Kest"]').click()
  await page.getByRole('group', { name: 'Jump to section' }).getByRole('button', { name: /Evidence/ }).click()
  await expect(page.getByRole('heading', { name: /Round evidence/ })).toBeInViewport()
  for (const view of ['Team', 'Operator', 'Compare']) await tab(page, view).click()
  await tab(page, 'Team').click()
  await page.getByRole('button', { name: 'Expand chart' }).click()
  await page.setViewportSize({ width: 900, height: 830 })
  await page.getByRole('button', { name: 'Review guide' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => {
    const { started, smooth } = window as unknown as { started: number; smooth: number }
    return { started, smooth }
  })).toEqual({ started: 0, smooth: 0 })
  await expect(page.locator('.lightPass')).toHaveCSS('animation-name', 'none')
})

test('round evidence holds the twelve brief topics in a single folded control', async ({ page }) => {
  for (const width of [1440, 1024, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/')
    await expect(page.locator('main')).not.toContainText('Review questions')
    await expect(page.locator('.flashcard')).toHaveCount(0)
    const focus = page.locator('.evidence .briefFocus')
    await expect(focus.locator('.finding')).toBeHidden()
    await focus.locator('summary').click()
    const topics = focus.getByLabel('Brief topic')
    await expect(topics).toBeInViewport({ ratio: 1 })
    const labels = await topics.locator('option').allTextContents()
    expect(new Set(labels).size).toBe(12)
    expect(labels.join('')).not.toContain('?')
    expect(await focus.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
})

test('round cards are named lists grouped by game', async ({ page }) => {
  await page.goto('/')
  const games = page.locator('.roundGroups').getByRole('region', { name: /^Game on Nov/ })
  await expect(games).toHaveCount(2)
  await expect(games.first().getByRole('listitem')).toHaveCount(11)
  await expect(games.first().getByRole('listitem').first().getByRole('button')).toHaveAccessibleName(/Round 1 Won Nov 2 Inside area, Site A/)
})

test('evidence actions share a row and desktop columns end close together', async ({ page }) => {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const y = await page.locator('.evidence .filters > *').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
    expect(y).toHaveLength(5)
    await expect(page.getByLabel('Round outcome', { exact: true })).toBeVisible()
    expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2)
    await finishReflow(page)
    await settled(page)
    const bottom = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!
      return box.y + box.height
    }
    const gap = (await bottom('.insight')) - (await bottom('.workspace .flowCard'))
    expect(Math.abs(gap), 'space under the map at ' + width).toBeLessThan(2)
    for (const view of ['Operator', 'Compare']) {
      await tab(page, view).click()
      const tops = await page.locator('.jumpLinks button').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
      expect(Math.max(...tops) - Math.min(...tops), view + ' section links').toBeLessThan(2)
    }
    await tab(page, 'Team').click()
    await settled(page)
    expect(Math.abs((await bottom('.history')) - (await bottom('.teamGrid .op'))), 'Team columns at ' + width).toBeLessThan(110)
  }
})

test('game history starts with five games and can show the rest', async ({ page }) => {
  await page.goto('/')
  await tab(page, 'Team').click()
  const games = page.locator('.historyGame')
  await expect(games).toHaveCount(5)
  await page.getByRole('button', { name: 'Show all 10 games' }).press('Enter')
  await expect(games).toHaveCount(10)
  await expect(games.nth(5).locator('summary')).toBeFocused()
})

test('map zoom keeps keyboard focus when a limit disables the pressed button', async ({ page }) => {
  await page.goto('/')
  const near = page.getByRole('button', { name: 'Zoom in' })
  const far = page.getByRole('button', { name: 'Zoom out' })
  for (let i = 0; i < 3; i++) await near.press('Enter')
  await expect(near).toBeDisabled()
  await expect(far).toBeFocused()
  for (let i = 0; i < 3; i++) await far.press('Enter')
  await expect(far).toBeDisabled()
  await expect(near).toBeFocused()
})

test('phone controls have comfortable targets and longer sections start folded', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  for (const selector of ['.zoom button', '.zoneList button', 'header nav button', '.top .help',
    '.top .themeToggle', '.top .jumpTrigger', '.top .brief']) {
    for (const box of await page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON())))
      expect(box.height, selector).toBeGreaterThanOrEqual(43.5)
  }
  for (const [name, action] of [['Cast timing', /^Under 10 s/], ['Practice plan', 'Open practice pair']] as const) {
    const section = page.getByRole('region', { name })
    const button = section.getByRole('button', { name: action })
    await expect(button).toBeHidden()
    await section.locator('summary').press('Enter')
    await expect(button).toBeVisible()
  }
})

test('the finding leads the Utility view and follows the selection', async ({ page }) => {
  await page.goto('/')
  const lead = page.locator('.leadFinding')
  await expect(lead).toContainText('3 of 10 casts came from the usual spot in the latest game (30%), below the earlier range of 60–80%')
  expect((await lead.boundingBox())!.y).toBeLessThan((await page.locator('.mapCard').boundingBox())!.y)
  await page.locator('svg.arena g[aria-label]').first().press('Enter')
  await expect(lead).toContainText('treat it as exploratory')
  await expect(lead).not.toContainText('below the earlier range')
})

test('coral marks the comparison area only, while results and possession use their own marks', async ({ page }) => {
  await page.goto('/')
  const token = (name: string) => page.evaluate((key) => {
    const probe = document.createElement('i')
    probe.style.color = 'var(' + key + ')'
    document.body.append(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    return value
  }, name)
  const coral = await token('--sg-data-focus')
  await tab(page, 'Team').click()
  for (const selector of ['.teamGrid .gridrow .bar i', '.strip .win', '.strip .loss'])
    for (const color of await page.locator(selector).evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor)))
      expect(color, selector).not.toBe(coral)
  // Wins and losses must differ without color.
  const [win, loss] = await Promise.all(['.win', '.loss'].map((kind) =>
    page.locator('.historyGame[open] .strip ' + kind).first().boundingBox()))
  expect(win!.height).toBeGreaterThan(loss!.height + 2)
  await tab(page, 'Operator').click()
  const possession = await token('--sg-data-possession')
  await expect(page.locator('.op .gridrow .bar i').first()).toHaveCSS('background-color', possession)
  await expect(page.locator('.operatorFacts .bars .bar i').first()).toHaveCSS('background-color', possession)
  await expect(page.getByText('Meridian on Defense', { exact: true })).toHaveCount(1)
})

test('leaving the page warns only while a draft exists', async ({ page }) => {
  await page.goto('/')
  const blocked = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  expect(await blocked()).toBe(false)
  await page.getByLabel('Mark round').first().check()
  expect(await blocked()).toBe(true)
  await page.getByLabel('Side', { exact: true }).selectOption('attacker')
  expect(await blocked(), 'saved selection').toBe(true)
  await page.getByRole('button', { name: 'Return to saved selection' }).click()
  await page.getByLabel('Mark round').first().uncheck()
  expect(await blocked()).toBe(false)
})

test('the marked count stays readable with forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/')
  await page.getByLabel('Mark round').first().check()
  const [text, surface] = await page.locator('.brief b').evaluate((el) => {
    const probe = document.createElement('i')
    probe.style.cssText = 'forced-color-adjust:none;color:Canvas'
    document.body.append(probe)
    const canvas = getComputedStyle(probe).color
    probe.remove()
    return [getComputedStyle(el).color, canvas]
  })
  expect(text).not.toBe(surface)
})
